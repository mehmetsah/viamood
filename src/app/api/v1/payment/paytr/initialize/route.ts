/**
 * POST /api/v1/payment/paytr/initialize
 *
 * Storefront → sepet + adres gönderir. Biz:
 *   1) Shopify'da "open" draft order yaratırız (ödeme öncesi; callback complete eder).
 *   2) PayTR get-token ile iframe token alırız.
 *   3) { ok, token, iframe_url } döneriz → frontend iframe'i gömer.
 *
 * Ödeme sonucu PayTR'ın BİLDİRİM URL'ine (panelde sabit: .../paytr/callback) server-to-server POST'lanır.
 * merchant_oid'e draft order id gömülür ki callback doğru draft'ı complete etsin.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getAllowedOrigins } from '@/lib/cors';
import { env } from '@/lib/env';
import { shopifyAdresiKur } from '@/lib/shopify/adres';
import { normalizeTrPhone } from '@/lib/shopify/tr-format';
import { upsertCustomerAddress } from '@/lib/shopify/customer-address';
import { ensureTrCustomer } from '@/lib/shopify/customer-locale';
import { getPaytrToken, buildMerchantOid, paytrConfigured, type PaytrBasketItem } from '@/lib/paytr/client';
import { getStore, type StorefrontOrderBody } from '@/lib/store';
import { createNativeCardPendingOrder } from '@/lib/store/native-create-order';
import { trustedDiscountDetailed } from '@/lib/shopify/discount-resolve';
import { taslakKaynakAlanlari } from '@/lib/kaynak/kaynak-izi';
import { obfDenetle, taslakOnayAlanlari, OBF_ONAY_YOK, type ObfGovde } from '@/lib/odeme/obf';
import { shopifyTaslakAc, TASLAK_ACILAMADI } from '@/lib/odeme/taslak-ac';
import { girisimYaz, girisimFormAcildi, girisimYutuldu, sepetOzetiKur, kurus } from '@/lib/odeme/girisim';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STOREFRONT = env.STOREFRONT_URL;

const DEFAULT_ORIGIN = env.STOREFRONT_URL;
const ALLOWED = getAllowedOrigins();
function cors(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED.includes(origin) ? origin : DEFAULT_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}
export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req.headers.get('origin')) });
}

interface PaytrInitBody extends ObfGovde {
  /** #994887 trafik kaynağı {ilk, son} — temadan gelir, GÜVENİLMEZ; taslakKaynakAlanlari süzer */
  kaynak?: unknown;
  line_items: Array<{ variant_id: number; quantity: number; title?: string; price?: number }>;
  shipping_cost?: number; // TL
  shipping_courier?: string; // müşterinin checkout'ta seçtiği kurye (otomatik etiket bunu kullanır)
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address1: string;
  address2?: string;
  city: string; // ilçe
  province: string; // il
  saved_address?: string; // '1' → kayıtlı adres seçildi, tekrar kaydetme
  zip?: string;
  customer_id?: number;
  customer_email?: string;
  discount_code?: string;
  discount_amount?: number; // TL
  invoice_type?: string;
  tc_no?: string;
  firma_adi?: string;
  vergi_no?: string;
  vergi_dairesi?: string;
}

function invoiceNote(b: PaytrInitBody): string {
  const lines: string[] = [];
  if (b.invoice_type === 'kurumsal') {
    lines.push('🏢 KURUMSAL FATURA');
    if (b.firma_adi) lines.push(`   Firma: ${b.firma_adi}`);
    if (b.vergi_no) lines.push(`   Vergi No: ${b.vergi_no} · Dairesi: ${b.vergi_dairesi || '-'}`);
  } else {
    lines.push('👤 BİREYSEL FATURA');
    if (b.tc_no) lines.push(`   TC: ${b.tc_no}`);
  }
  return lines.join('\n');
}

/**
 * Shopify "open" draft order (PayTR ödemesi öncesi).
 *
 * ⚠️ ESKİ SÖZLEŞME DEĞİŞTİ (#996135): «Hata → null (ödeme yine devam, manuel açılabilir)»
 * yorumu gerçekte olanı anlatmıyordu — taslak açılmadığında `merchant_oid` `vm0t…` oluyor,
 * ödeme ALINIYOR ve callback siparişi bulamıyor; «manuel açılabilir» bir şey kalmıyordu
 * (29 Kas 2026, 490,00 TL). Artık `null` → ÇAĞIRAN ÖDEMEYİ BAŞLATMAZ (9.1).
 *
 * İstek ORTAK kapıdan geçer (`lib/odeme/taslak-ac.ts`): sınıflandırılmış hata, SINIRLI
 * tekrar, kişisel verisiz log. GÖVDE ve BAŞARI YOLU DEĞİŞMEDİ.
 */
async function createDraftOrder(b: PaytrInitBody): Promise<number | null> {
  // Jeton kapısı ORTAK kapıda (orada sınıflandırılır ve loglanır).
  const phone = normalizeTrPhone(b.phone) ?? '';
  // Adres TEK yerden kurulur (lib/shopify/adres.ts): il adı/kodu normalleşir, posta kodu
  // seçilen ile uymuyorsa BOŞ gider — Shopify ili posta kodundan yeniden yazıyordu (#1164/#1169).
  const { adres: addr, il, zip } = shopifyAdresiKur(b, phone);
  const shippingTl = b.shipping_cost || 0;
  const payload = {
    draft_order: {
      line_items: b.line_items.map((li) => ({ variant_id: li.variant_id, quantity: li.quantity })),
      shipping_address: addr,
      billing_address: addr,
      ...(b.customer_id ? { customer: { id: b.customer_id } } : { email: b.email }),
      email: b.customer_email || b.email,
      // #994887 trafik kaynağı + #996137 ÖBF onay kanıtı (tek yerde birleşir).
      ...taslakOnayAlanlari(taslakKaynakAlanlari(b.kaynak, 'via-mood-storefront,paytr-pending'), b),
      note: `📍 ${b.first_name} ${b.last_name} · ${b.province}/${b.city}\n💳 PayTR\n${invoiceNote(b)}`,
      use_customer_default_address: false,
      // Seçilen kargo firması HER ZAMAN yazılır (ücretsiz kargoda price 0.00 ile de). Aksi halde
      // sepet ≥1500 → shippingTl=0 → shipping_line eklenmiyor → draft complete olunca siparişte
      // shipping_lines boş kalıyor → auto-fulfill kuryeyi okuyamayıp PTT'ye düşüyordu
      // (#1077: müşteri SÜRAT seçti, PTT etiketi kesildi). Havale/COD yolunda aynı hata #1048'de
      // create-storefront-order.ts'de düzeltilmişti; kart yolları o fix'in dışında kalmıştı.
      ...(b.shipping_courier || shippingTl > 0
        ? { shipping_line: { title: b.shipping_courier || 'Standart Kargo (KargoLab)', price: shippingTl.toFixed(2) } }
        : {}),
      ...((b.discount_amount ?? 0) > 0
        ? {
            applied_discount: {
              description: b.discount_code || 'İndirim',
              value_type: 'fixed_amount',
              value: (b.discount_amount as number).toFixed(2),
              amount: (b.discount_amount as number).toFixed(2),
            },
          }
        : {}),
    },
  };
  try {
    const _did = (await shopifyTaslakAc('paytr', payload)).draftId;
    if (_did && b.customer_id) {
      if (b.saved_address !== '1') { // kayıtlı adres seçildiyse tekrar kaydetme (duplicate önlemi)
        await upsertCustomerAddress({
          customerId: b.customer_id,
          first_name: b.first_name,
          last_name: b.last_name,
          phone: b.phone,
          address1: b.address1,
          address2: b.address2,
          city: b.city,
          province: il,
          zip, // süzülmüş posta kodu
        });
      }
    }
    return _did;
  } catch {
    return null;
  }
}

function clientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for') || '';
  const ip = (xff.split(',')[0] || '').trim() || req.headers.get('x-real-ip') || '85.34.78.112';
  return ip.slice(0, 39);
}

export async function POST(req: NextRequest) {
  const headers = { 'Content-Type': 'application/json', ...cors(req.headers.get('origin')) };

  if (!(await paytrConfigured())) {
    return NextResponse.json({ ok: false, error: 'PayTR henüz yapılandırılmadı (env eksik).' }, { status: 503, headers });
  }

  let body: PaytrInitBody;
  try {
    body = (await req.json()) as PaytrInitBody;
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

  // ⛔ #996137 — ÖBF onayı olmadan ödeme başlamaz (form açılışı taslak yaratıyor).
  {
    const obf = obfDenetle(body);
    if (!obf.ok) {
      console.warn('[paytr/initialize] ÖBF onayı yok — ödeme başlatılmadı', { sebep: obf.sebep });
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

  // Tutar (kuruş): ürünler + kargo − indirim
  const itemsKurus = body.line_items.reduce((s, li) => s + Math.round(li.price ?? 0) * li.quantity, 0);
  const shipKurus = Math.round((body.shipping_cost || 0) * 100);
  const discKurus = Math.round((body.discount_amount || 0) * 100);
  const paymentAmountKurus = itemsKurus + shipKurus - discKurus;
  // SON SAVUNMA (11 Ağu 2026): eskiden Math.max(1, ...) vardı — indirim sepeti aşınca
  // sessizce 1 KURUŞ tahsil edip ürünü fiilen bedavaya veriyordu. Artık ödeme başlatılmaz.
  if (paymentAmountKurus <= 0) {
    console.error('[paytr/initialize] indirim sepeti sıfırladı — ödeme başlatılmadı', {
      itemsKurus, shipKurus, discKurus, code: body.discount_code,
    });
    return NextResponse.json(
      { ok: false, error: 'İndirim tutarı sepet toplamını karşılıyor. Lütfen kuponu kaldırıp tekrar deneyin.' },
      { status: 422, headers },
    );
  }

  const basket: PaytrBasketItem[] = body.line_items.map((li) => ({
    name: li.title || `Ürün ${li.variant_id}`,
    priceTl: (li.price ?? 0) / 100,
    quantity: li.quantity,
  }));
  if (shipKurus > 0) basket.push({ name: 'Kargo', priceTl: shipKurus / 100, quantity: 1 });
  if (discKurus > 0) basket.push({ name: 'İndirim', priceTl: -discKurus / 100, quantity: 1 });

  // Onay maili Türkçe gitsin: müşteri siparişten ÖNCE tr locale'iyle var edilir
  await ensureTrCustomer(body.customer_email || body.email);

  // STORE_BACKEND='native' → RDS pending native order (numerik ref); aksi → Shopify draft (değişmez)
  const yerliDepo = (await getStore()).backend === 'native';
  const draftId = yerliDepo
    ? await createNativeCardPendingOrder(body as unknown as StorefrontOrderBody)
    : await createDraftOrder(body);

  // ⛔ 9.1 — TASLAK YOKSA ÖDEME BAŞLAMAZ (#996135).
  // Eskiden `buildMerchantOid(null, …)` → `vm0t…` ve PayTR jetonu yine alınıyordu:
  // müşteri iframe'de kartını giriyor, para çekiliyor, callback `parseDraftIdFromOid`
  // ile `'0'`ı null sayıp tek satır log bırakıyor (`paytr/callback:94`) ve
  // `merchant_ok_url` yüzünden müşteri «Siparişiniz Alındı» görüyordu.
  // Artık PayTR'a jeton isteği HİÇ gitmiyor; iframe açılmıyor, PARA ÇEKİLMİYOR.
  //
  // Yerli depo yolunda TEKRAR YOK (bkz. lib/odeme/taslak-ac.ts başlığı).
  if (draftId == null) {
    console.error('[paytr/initialize] taslak açılamadı — ÖDEME BAŞLATILMADI, para çekilmedi', {
      depo: yerliDepo ? 'native' : 'shopify',
      kalemSayisi: body.line_items.length,
      paymentAmountKurus,
    });
    return NextResponse.json({ ok: false, ...TASLAK_ACILAMADI }, { status: 422, headers });
  }

  const merchantOid = buildMerchantOid(draftId, Date.now().toString(36));

  // 📝 9.4 (9B) — ÖDEME ÖNCESİ KAYIT. PayTR'a jeton isteği gitmeden önce yazılır.
  // ⚠ BU SAĞLAYICIDA KAYIT EN KRİTİK: PayTR callback'i sunucu-sunucudur ve
  // tarayıcıyı yönlendiremez (`paytr/callback:79-87`), yani Halköde/İyzico'daki
  // `durum=siparis-bekliyor` kapısının karşılığı YOK. «complete düştü, müşteri yine
  // başarı gördü» hâlini YALNIZ bu satır + günlük mutabakat yakalayabilir.
  // Kart bilgisi bu uca HİÇ uğramıyor (PayTR iframe'i alır); `body.tc_no` geçmiyor.
  // Taksit YAZILMIYOR: PayTR'da taksit iframe içinde seçilir, initialize bilmiyor —
  // uydurmak yerine `null` bırakılır.
  await girisimYaz({
    saglayici: 'paytr',
    referans: merchantOid,
    draftId,
    storeBackend: yerliDepo ? 'native' : 'shopify',
    tutarKurus: kurus(paymentAmountKurus),
    taksit: null,
    ad: `${body.first_name} ${body.last_name}`,
    telefon: body.phone,
    eposta: body.customer_email || body.email,
    sepetOzeti: sepetOzetiKur(body.line_items),
  }).catch(girisimYutuldu);

  const result = await getPaytrToken({
    merchantOid,
    email: body.email.trim(),
    paymentAmountKurus,
    basket,
    userIp: clientIp(req),
    userName: `${body.first_name} ${body.last_name}`.trim(),
    userAddress: `${body.address1}${body.address2 ? ', ' + body.address2 : ''}, ${body.city}/${body.province}`,
    userPhone: body.phone.replace(/\s/g, ''),
    // ref = merchant_oid → başarı sayfasında "Ödeme Referansı" olarak gösterilir (PayTR panelinde aranabilir)
    // #996130-A (madde 2): `yontem=kart&total=…` BURADA eklenir, callback'te DEĞİL —
    // PayTR callback'i sunucu-sunucu bildirimdir, tarayıcıyı yönlendirmez; başarı URL'i
    // merchant_ok_url olarak initialize'da kurulur (bkz. paytr/callback/route.ts:10).
    // `total` = çekilecek tutar (paymentAmountKurus); callback'in `total_amount` alanı
    // bunu hash doğrulamasıyla sunucu tarafında teyit eder.
    okUrl:
      `${STOREFRONT}/pages/siparis-alindi?ref=${merchantOid}` +
      (draftId ? '&order=' + draftId : '') +
      '&yontem=kart' +
      (paymentAmountKurus > 0 ? '&total=' + (paymentAmountKurus / 100).toFixed(2) : ''),
    failUrl: `${STOREFRONT}/pages/odeme-hata?reason=paytr`,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: 'paytr_token_failed', detail: result.error }, { status: 502, headers });
  }

  // 📝 9.4 (9B) — PayTR jetonu verdi: iframe açılabilir, para buradan sonra hareket
  // edebilir. 48 saatten eski `form-acildi` satırları mutabakat özetinde sayılır →
  // callback'in hiç gelmediği kör nokta (b1) sessizlik değil kümelenme olur.
  await girisimFormAcildi('paytr', merchantOid).catch(girisimYutuldu);

  return NextResponse.json(
    { ok: true, token: result.token, iframe_url: `https://www.paytr.com/odeme/guvenli/${result.token}` },
    { status: 200, headers },
  );
}
