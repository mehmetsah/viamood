/**
 * GET /api/v1/payment/paytr/order-name?draft=<draftOrderId>
 *
 * Başarı sayfası (siparis-alindi) için: PayTR taslağı callback ile tamamlandıysa
 * GERÇEK Shopify sipariş adını (#1032) döner — müşteri e-postadaki numarayla
 * aynı numarayı görsün. Tamamlanmadıysa {completed:false} (sayfa poll eder).
 *
 * #996130-SAAT (madde 2 · «1 saat kuralı», Yunus 1 Ara): yanıta SUNUCUDA hesaplanmış
 * `yas_sn` (siparişin yaşı, saniye) ve `olusturma` (Shopify created_at) eklendi.
 * Tema bu değere bakarak Meta Purchase ve GA4 purchase olaylarını yalnız sipariş
 * 1 saatten yeniyse gönderir. Yaş MÜŞTERİNİN SAATİNDEN hesaplanamaz (telefon saati
 * yanlış olabilir) — tek doğruluk kaynağı burası.
 *
 * İKİNCİ KİP (yeni): `?siparis=<sipariş numarası>` — havale ve kapıda ödeme
 * yollarında başarı sayfasına TASLAK id'si değil SİPARİŞ NUMARASI geliyor
 * (via-checkout.liquid'deki vmTesekkureGit: order_code/order_name) ve bu uç o
 * numarayla sorgulanamıyordu. Bu kip YALNIZ yaş döner: ne kalem, ne tutar, ne
 * durum linki — yeni yüzey en küçük tutuldu.
 *
 * MEVCUT ALANLAR DEĞİŞMEDİ: `draft` kipi aynen çalışır, yanıtına yalnız iki alan
 * EKLENDİ (ok/completed/name/status_url/total/items aynı).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getAllowedOrigins } from '@/lib/cors';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DEFAULT_ORIGIN = env.STOREFRONT_URL;
const ALLOWED = getAllowedOrigins();
function cors(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED.includes(origin) ? origin : DEFAULT_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}
export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req.headers.get('origin')) });
}

export async function GET(req: NextRequest) {
  const headers = { 'Content-Type': 'application/json', ...cors(req.headers.get('origin')) };
  const draft = (req.nextUrl.searchParams.get('draft') ?? '').trim();
  // #996130-SAAT: havale/kapıda yolunda taslak id YOK, sipariş numarası var.
  const siparis = (req.nextUrl.searchParams.get('siparis') ?? '').trim().replace(/^#/, '');
  if (!/^\d{5,20}$/.test(draft) && !/^\d{1,20}$/.test(siparis)) {
    return NextResponse.json({ ok: false, error: 'draft param geçersiz' }, { status: 422, headers });
  }
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ ok: false }, { status: 200, headers });

  /** Siparişin yaşı — SUNUCU saatiyle, saniye. Geçersiz tarihte null. */
  const yasHesapla = (olusturma?: string | null): number | null => {
    if (!olusturma) return null;
    const t = new Date(olusturma).getTime();
    if (!Number.isFinite(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / 1000));
  };

  // ---- YALNIZ YAŞ kipi (havale / kapıda): sipariş NUMARASIYLA ara ----
  if (!/^\d{5,20}$/.test(draft)) {
    try {
      const u =
        `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/orders.json` +
        `?status=any&limit=1&fields=id,name,created_at&name=${encodeURIComponent(siparis)}`;
      const r = await fetch(u, { headers: { 'X-Shopify-Access-Token': token } });
      if (!r.ok) return NextResponse.json({ ok: true }, { status: 200, headers });
      const j = (await r.json()) as { orders?: Array<{ created_at?: string }> };
      const olusturma = j.orders?.[0]?.created_at ?? null;
      // Yalnız yaş — kişisel veri, tutar, kalem ve durum linki DÖNMEZ.
      return NextResponse.json(
        { ok: true, olusturma, yas_sn: yasHesapla(olusturma) },
        { status: 200, headers },
      );
    } catch {
      return NextResponse.json({ ok: true }, { status: 200, headers });
    }
  }

  try {
    const dRes = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${draft}.json?fields=id,status,order_id`,
      { headers: { 'X-Shopify-Access-Token': token } },
    );
    if (!dRes.ok) return NextResponse.json({ ok: true, completed: false }, { status: 200, headers });
    const dj = (await dRes.json()) as { draft_order?: { order_id?: number | null } };
    const orderId = dj.draft_order?.order_id;
    if (!orderId) return NextResponse.json({ ok: true, completed: false }, { status: 200, headers });

    const oRes = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/orders/${orderId}.json?fields=name,financial_status,order_status_url,total_price,line_items,created_at`,
      { headers: { 'X-Shopify-Access-Token': token } },
    );
    if (!oRes.ok) return NextResponse.json({ ok: true, completed: false }, { status: 200, headers });
    const oj = (await oRes.json()) as {
      order?: {
        name?: string;
        order_status_url?: string;
        total_price?: string;
        created_at?: string;
        line_items?: Array<{ title?: string; quantity?: number; price?: string }>;
      };
    };
    const o = oj.order;
    if (!o?.name) return NextResponse.json({ ok: true, completed: false }, { status: 200, headers });
    return NextResponse.json(
      {
        ok: true,
        completed: true,
        name: o.name,
        // Üyeliksiz sipariş takibi: Shopify'ın token'lı public durum sayfası
        status_url: o.order_status_url ?? null,
        total: o.total_price ?? null,
        // #996130-SAAT: «1 saat kuralı» için SUNUCUDA hesaplanmış yaş (saniye).
        olusturma: o.created_at ?? null,
        yas_sn: yasHesapla(o.created_at),
        items: (o.line_items ?? []).slice(0, 20).map((li) => ({
          title: li.title ?? '',
          qty: li.quantity ?? 1,
          price: li.price ?? '',
        })),
      },
      { status: 200, headers },
    );
  } catch {
    return NextResponse.json({ ok: true, completed: false }, { status: 200, headers });
  }
}
