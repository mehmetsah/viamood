/**
 * POST /api/v1/payment/havale/create
 *
 * Storefront custom checkout → Havale/EFT siparişi.
 * Shopify'da "pending" (ödenmemiş) gerçek sipariş açar, sipariş kodunu (order.name)
 * ve sepetteki tedarikçi(ler)in IBAN bilgilerini döndürür.
 *
 * Per-vendor model: müşteri her tedarikçinin kendi IBAN'ına havale yapar; tedarikçi
 * (Via Mood ürünü ise admin) ödemeyi görünce AWS panelinden onaylar → sipariş ilerler.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getAllowedOrigins } from '@/lib/cors';
import { env } from '@/lib/env';
import { getStore, type StorefrontOrderBody } from '@/lib/store';
import { govdedenGirdi, istemciBilgisi, metaPurchaseArkaPlanda } from '@/lib/meta/capi-bagla';
import { resolveVendorIbans } from '@/lib/shopify/vendor-ibans';
import { trustedDiscountDetailed } from '@/lib/shopify/discount-resolve';
import { obfDenetle, OBF_ONAY_YOK } from '@/lib/odeme/obf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DEFAULT_ORIGIN = env.STOREFRONT_URL;
const ALLOWED_ORIGINS = getAllowedOrigins();

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : DEFAULT_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) });
}

export async function POST(req: NextRequest) {
  const headers = { 'Content-Type': 'application/json', ...corsHeaders(req.headers.get('origin')) };

  let body: StorefrontOrderBody;
  try {
    body = (await req.json()) as StorefrontOrderBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400, headers });
  }

  const missing: string[] = [];
  if (!body.first_name?.trim()) missing.push('first_name');
  if (!body.last_name?.trim()) missing.push('last_name');
  if (!body.phone?.trim()) missing.push('phone');
  if (!body.email?.includes('@')) missing.push('email');
  if (!body.address1?.trim()) missing.push('address1');
  if (!body.city?.trim()) missing.push('city');
  if (!body.province?.trim()) missing.push('province');
  if (!body.line_items?.length) missing.push('line_items');
  if (missing.length) {
    return NextResponse.json({ ok: false, error: 'missing_fields', missing }, { status: 422, headers });
  }

  // ⛔ #996137 — ÖBF onayı olmadan SİPARİŞ AÇILMAZ. Bu yolda gerçek sipariş kuruluyor.
  {
    const obf = obfDenetle(body);
    if (!obf.ok) {
      console.warn('[havale/create] ÖBF onayı yok — sipariş açılmadı', { sebep: obf.sebep });
      return NextResponse.json({ ok: false, ...OBF_ONAY_YOK }, { status: 422, headers });
    }
  }

  // İNDİRİM SUNUCUDA YENİDEN HESAPLANIR — istemciden gelen tutara GÜVENİLMEZ.
  // (11 Ağu 2026 açığı: kapsam okunmadığı için tek ürüne tanımlı kupon tüm sepete
  //  uygulanıp toplamı sıfırlıyordu.) Kupon ürün-bazlıysa yalnız hak eden satırlara,
  //  o satırların tutarıyla sınırlı uygulanır; hak eden yoksa 0.
  // Kupon reddedilirse SESSİZCE devam etme (Yunus, 27 Ağu 2026 — OZEL10): müşteri sepette
  // indirimi görüp ödeme adımında indirimsiz tutarla karşılaşıyordu. Sebebi göster, ödeme başlatma.
  const disc = await trustedDiscountDetailed(body.discount_code, body.line_items ?? [], {
    email: body.customer_email || body.email,
    phone: body.phone,
    customerId: body.customer_id,
  });
  if (disc.rejected) {
    return NextResponse.json(
      { ok: false, error: 'discount_rejected', message: `Kupon uygulanamadı: ${disc.rejected}` },
      { status: 422, headers },
    );
  }
  body.discount_amount = disc.amountTl;

  // Tedarikçi IBAN'larını çöz (sipariş oluşturmadan önce — hata olsa bile bilgi gösterilir)
  let vendors: Awaited<ReturnType<typeof resolveVendorIbans>> = [];
  try {
    vendors = await resolveVendorIbans(body.line_items, body.shipping_cost ?? 0);
  } catch (e) {
    console.error('[havale] vendor iban resolve hatası:', e);
  }

  // Shopify pending sipariş oluştur
  const created = await (await getStore()).createStorefrontOrder(body, 'havale');
  if (!created.ok) {
    return NextResponse.json(
      { ok: false, error: 'order_create_failed', detail: created.error },
      { status: 502, headers },
    );
  }

  // #994827 Meta CAPI Purchase — event_id 'via-pur-'+order_code ('#' düşer, temanın `kod`u);
  // havale ödeme beklese de tema başarı sayfasında
  // Purchase atıyor; sunucu onunla AYNI event_id'yi taşımazsa Meta iki kez sayar.
  // Jeton yoksa NO-OP; arka planda — yanıtı bekletmez.
  metaPurchaseArkaPlanda(govdedenGirdi(body, created, istemciBilgisi(req.headers)));

  return NextResponse.json(
    {
      ok: true,
      order_code: created.orderName,
      order_name: created.orderName,
      email: body.customer_email || body.email, // takip linki siparişin GERÇEK e-postasıyla kurulsun
      order_id: created.orderId,
      total: created.total,
      vendors,
    },
    { status: 200, headers },
  );
}
