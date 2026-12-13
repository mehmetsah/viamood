/**
 * POST /api/v1/payment/iyzico/initialize
 *
 * Storefront → sepet adresi + line items gönderir.
 * Biz İyzico CheckoutForm token + iframe HTML döneriz.
 * Müşteri İyzico iframe'inde kart girer (PCI yükü İyzico'da).
 *
 * Ödeme sonrası İyzico → /api/v1/payment/iyzico/callback POST'lar.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getAllowedOrigins } from '@/lib/cors';
import { initializeCheckoutForm } from '@/lib/iyzico/client';
import { shopifyAdresiKur } from '@/lib/shopify/adres';
import { normalizeTrPhone } from '@/lib/shopify/tr-format';
import { env } from '@/lib/env';
import { upsertCustomerAddress } from '@/lib/shopify/customer-address';
import { ensureTrCustomer } from '@/lib/shopify/customer-locale';
import { getStore, type StorefrontOrderBody } from '@/lib/store';
import { createNativeCardPendingOrder } from '@/lib/store/native-create-order';
import { trustedDiscountDetailed } from '@/lib/shopify/discount-resolve';
import { taslakKaynakAlanlari, metinSuz } from '@/lib/kaynak/kaynak-izi';
import { obfDenetle, taslakOnayAlanlari, OBF_ONAY_YOK, type ObfGovde } from '@/lib/odeme/obf';
import { shopifyTaslakAc, TASLAK_ACILAMADI } from '@/lib/odeme/taslak-ac';
import { girisimYaz, girisimFormAcildi, girisimYutuldu, sepetOzetiKur, tlKurus } from '@/lib/odeme/girisim';

/**
 * İyzico ödemesi öncesi Shopify'da "open" draft order yaratır.
 * Ödeme başarılı olunca callback bu draft'ı complete eder (sipariş = ödendi).
 *
 * ⚠️ ESKİ SÖZLEŞME DEĞİŞTİ (#996135): «null döner — ödeme yine de devam eder (draft
 * sonradan manuel açılabilir)» gerçekte olanı anlatmıyordu. Taslak açılmayınca
 * callback URL'ine `?draft=` HİÇ eklenmiyor, `iyzico/callback:92` `if (draftId)`
 * yüzünden complete denenmiyor ve müşteri yine başarı sayfasını görüyordu
 * (29 Kas 2026 vakasının Halköde'deki kardeşi). Artık `null` → ÖDEME BAŞLAMAZ (9.1).
 *
 * 🔴 İKİNCİ DÜZELTME — `_lastDraftError` MODÜL KAPSAMINDAYDI: Node tek süreçte
 * eşzamanlı istekleri işlediği için A müşterisinin Shopify hata metni B müşterisinin
 * yanıtındaki `draft_error` alanına düşebiliyordu (kişisel veri sızıntısı + yanlış
 * teşhis). Hata artık İSTEK-YEREL olarak döndürülür.
 */
async function createDraftOrder(body: InitBody): Promise<{ id: number | null; hata: string }> {
  let hata = '';
  try {
    const phone = normalizeTrPhone(body.phone) ?? '';
    // Adres TEK yerden kurulur (lib/shopify/adres.ts): il adı/kodu normalleşir, posta kodu
    // seçilen ile uymuyorsa BOŞ gider — Shopify ili posta kodundan yeniden yazıyordu (#1164/#1169).
    const { adres: addr, il, zip } = shopifyAdresiKur(body, phone);

    // Kargo ücretini ayrı line item olarak ekle (sipariş toplamına dahil)
    const shippingTl = body.shipping_cost || 0;

    const payload: Record<string, unknown> = {
      draft_order: {
        line_items: body.line_items.map((li) => ({ variant_id: li.variant_id, quantity: li.quantity })),
        shipping_address: addr,
        billing_address: addr,
        // Giriş yapmış müşteri varsa siparişi onun hesabına bağla (login email'iyle).
        // Yoksa form email'iyle misafir sipariş.
        ...(body.customer_id
          ? { customer: { id: body.customer_id } }
          : { email: body.email }),
        email: body.customer_email || body.email,
        // #994887 trafik kaynağı + #996137 ÖBF onay kanıtı (tek yerde birleşir).
        ...taslakOnayAlanlari(taslakKaynakAlanlari(body.kaynak, 'via-mood-storefront,iyzico-pending'), body),
        note: `📍 ${body.first_name} ${body.last_name} · ${body.province}/${body.city}\n${buildInvoiceNote(body)}`,
        use_customer_default_address: false,
        // Kargo — Shopify draft order shipping_line.
        // Seçilen kargo firması HER ZAMAN yazılır (ücretsiz kargoda price 0.00 ile de). Aksi halde
        // sepet ≥1500 → shippingTl=0 → shipping_line eklenmiyor → draft complete olunca siparişte
        // shipping_lines boş kalıyor → auto-fulfill kuryeyi okuyamayıp PTT'ye düşüyordu
        // (#1077: müşteri SÜRAT seçti, PTT etiketi kesildi). Havale/COD yolunda aynı hata #1048'de
        // create-storefront-order.ts'de düzeltilmişti; kart yolları o fix'in dışında kalmıştı.
        ...(body.shipping_courier || shippingTl > 0
          ? {
              shipping_line: {
                title: body.shipping_courier || 'Standart Kargo (KargoLab)',
                price: shippingTl.toFixed(2),
              },
            }
          : {}),
        ...((body.discount_amount ?? 0) > 0
          ? {
              applied_discount: {
                description: body.discount_code || 'İndirim',
                value_type: 'fixed_amount',
                value: (body.discount_amount as number).toFixed(2),
                amount: (body.discount_amount as number).toFixed(2),
              },
            }
          : {}),
      },
    };
    // İstek ORTAK kapıdan geçer (`lib/odeme/taslak-ac.ts`): sınıflandırılmış hata,
    // SINIRLI tekrar, kişisel verisiz log. Jeton kapısı da orada.
    const sonuc = await shopifyTaslakAc('iyzico', payload);
    const _did = sonuc.draftId;
    if (_did == null) {
      // Yalnız SINIF adı taşınır (ör. 'sunucu', 'zaman-asimi') — Shopify gövdesi DEĞİL.
      // Gövde yalnız sunucu günlüğünde, `metinSuz`den geçmiş hâlde durur; istemciye
      // hiç gitmez (eski `draft_error` alanı yanıttan tamamen kaldırıldı).
      hata = sonuc.sinif;
      return { id: null, hata };
    }
    if (_did && body.customer_id) {
      if (body.saved_address !== '1') { // kayıtlı adres seçildiyse tekrar kaydetme (duplicate önlemi)
        await upsertCustomerAddress({
          customerId: body.customer_id,
          first_name: body.first_name,
          last_name: body.last_name,
          phone: body.phone,
          address1: body.address1,
          address2: body.address2,
          city: body.city,
          province: il,
          zip, // süzülmüş posta kodu
        });
      }
    }
    return { id: _did, hata };
  } catch (e) {
    // Son savunma. Buraya yalnız adres defteri yazımı patlarsa düşülebilirdi ama
    // `upsertCustomerAddress` gövdesinin tamamını kendi `try/catch`'ine alıp
    // `void` döndüğü için (`lib/shopify/customer-address.ts:33-134`) PRATİKTE
    // ULAŞILMAZ — eski yorumun «'adres-yazimi' olarak işaretlenir» cümlesi de
    // doğru değildi, o ad hiç kullanılmıyordu. Yine de kaldırılmıyor: bir gün
    // yukarıdaki çağrılardan biri fırlatırsa sessizce ödeme başlatmayalım.
    // ⛔ Metin LOGA gidiyor (`:328` `sinif:`), bu yüzden `metinSuz`den geçer.
    hata = metinSuz(e instanceof Error ? e.message : String(e), 120);
    return { id: null, hata };
  }
}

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

interface InitBody extends ObfGovde {
  /** #994887 trafik kaynağı {ilk, son} — temadan gelir, GÜVENİLMEZ; taslakKaynakAlanlari süzer */
  kaynak?: unknown;
  line_items: Array<{ variant_id: number; quantity: number; title?: string; price?: number; product_type?: string }>;
  shipping_cost?: number; // kuruş veya TL? — TL kabul ediyoruz (number)
  shipping_courier?: string; // müşterinin checkout'ta seçtiği kurye (otomatik etiket bunu kullanır)
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address1: string;
  address2?: string;
  city: string; // İlçe
  province: string; // İl
  saved_address?: string; // '1' → kayıtlı adres seçildi, tekrar kaydetme
  zip?: string;
  identity_number?: string;
  draft_order_id?: number; // Shopify draft order id (callback'te complete için)
  discount_code?: string; // indirim kuponu
  discount_amount?: number; // TL — frontend'in hesapladığı indirim tutarı
  customer_id?: number; // Giriş yapmış müşterinin Shopify id'si (sipariş bu hesaba bağlanır)
  customer_email?: string;
  // Fatura bilgileri
  invoice_type?: string; // bireysel | kurumsal
  tc_no?: string;
  firma_adi?: string;
  vergi_no?: string;
  vergi_dairesi?: string;
  billing_diff?: string; // '1' | '0'
  billing_address1?: string;
  billing_il?: string;
  billing_ilce?: string;
  billing_mahalle?: string;
  billing_postal_code?: string;
}

function buildInvoiceNote(b: InitBody): string {
  const lines: string[] = [];
  if (b.invoice_type === 'kurumsal') {
    lines.push('🏢 KURUMSAL FATURA');
    if (b.firma_adi) lines.push(`   Firma: ${b.firma_adi}`);
    if (b.vergi_no) lines.push(`   Vergi No: ${b.vergi_no} · Dairesi: ${b.vergi_dairesi || '-'}`);
  } else {
    lines.push('👤 BİREYSEL FATURA');
    if (b.tc_no) lines.push(`   TC: ${b.tc_no}`);
  }
  if (b.billing_diff === '1' && b.billing_address1) {
    lines.push('📋 FARKLI FATURA ADRESİ:');
    const billLoc = [b.billing_il, b.billing_ilce, b.billing_mahalle].filter(Boolean).join(' / ');
    lines.push(`   ${b.billing_address1}${b.billing_postal_code ? ' (PK: ' + b.billing_postal_code + ')' : ''}`);
    if (billLoc) lines.push(`   ${billLoc}`);
  }
  return lines.join('\n');
}

function toMoney(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

export async function POST(req: NextRequest) {
  const headers = { 'Content-Type': 'application/json', ...corsHeaders(req.headers.get('origin')) };

  let body: InitBody;
  try {
    body = (await req.json()) as InitBody;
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

  // ⛔ #996137 — ÖBF onayı olmadan ödeme başlamaz. Bu yolda form AÇILIŞI bile Shopify'da
  // taslak sipariş yaratıyor; kapı o yüzden taslaktan ÖNCE duruyor.
  {
    const obf = obfDenetle(body);
    if (!obf.ok) {
      console.warn('[iyzico/initialize] ÖBF onayı yok — ödeme başlatılmadı', { sebep: obf.sebep });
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

  // Fiyat hesabı (TL)
  let itemsTotal = 0;
  const basketItems = body.line_items.map((li, i) => {
    const unit = (li.price ?? 0) / 100; // Shopify price kuruş cinsinden gelir
    const lineTotal = unit * li.quantity;
    itemsTotal += lineTotal;
    return {
      id: String(li.variant_id || `item-${i}`),
      name: (li.title || 'Ürün').slice(0, 200),
      category: li.product_type || 'Genel',
      price: toMoney(lineTotal),
    };
  });

  const shipping = body.shipping_cost ?? 0;
  const discount = Math.max(0, body.discount_amount ?? 0); // TL — indirim kuponu
  const paidTotal = Math.max(0, itemsTotal + shipping - discount); // İyzico'nun tahsil edeceği tutar (indirim düşülmüş)
  // SON SAVUNMA (11 Ağu 2026): indirim sepeti sıfırlıyorsa ödeme BAŞLATMA. Frontend'in
  // gönderdiği discount_amount'a körü körüne güvenilmez — hatalı/kötüye kullanılan bir
  // kupon burada 0 TL tahsilata dönüşürdü (ürün bedavaya giderdi). Sessizce düzeltme yok:
  // net hata dön ki müşteri de biz de görelim.
  if (paidTotal <= 0) {
    console.error('[iyzico/initialize] indirim sepeti sıfırladı — ödeme başlatılmadı', {
      itemsTotal, shipping, discount, code: body.discount_code,
    });
    return NextResponse.json(
      { ok: false, error: 'İndirim tutarı sepet toplamını karşılıyor. Lütfen kuponu kaldırıp tekrar deneyin.' },
      { status: 422, headers },
    );
  }

  // Kargo'yu basket'e ayrı item olarak ekle ki price === sum(basketItems)
  if (shipping > 0) {
    basketItems.push({
      id: 'shipping',
      name: 'Kargo',
      category: 'Kargo',
      price: toMoney(shipping),
    });
  }

  const phone = normalizeTrPhone(body.phone) ?? '';
  const gsm = phone.startsWith('+') ? phone : `+90${phone.replace(/^0/, '')}`;
  const fullAddr = `${body.address1}${body.address2 ? ', ' + body.address2 : ''}, ${body.city}/${body.province}`;
  const conversationId = `vm-${Date.now()}-${Math.floor(itemsTotal)}`;

  // Onay maili Türkçe gitsin: müşteri siparişten ÖNCE tr locale'iyle var edilir
  await ensureTrCustomer(body.customer_email || body.email);

  // Ödeme öncesi pending order yarat. Ödeme başarılı → callback complete eder → sipariş.
  // STORE_BACKEND='native' → RDS pending native order; aksi halde Shopify draft (değişmez).
  // body.draft_order_id varsa onu kullan (idempotent), yoksa yeni yarat.
  const yerliDepo = (await getStore()).backend === 'native';
  let taslakHatasi = '';
  // ⛔ BAĞIMSIZ İNCELEME DÜZELTMESİ (3 Ara 2026) — KAPI ATLATILABİLİYORDU.
  // `body.draft_order_id` İSTEMCİDEN gelir ve eskiden doğrulanmadan kabul
  // ediliyordu. `draft_order_id: 0` gönderen biri `0 == null` yanlış olduğu için
  // 422 kapısından GEÇİYOR, `?draft=0` ile İyzico formu açılıyor ve KART
  // ÇEKİLİYORDU; callback'te `'0'` doğru-değerli bir METİN olduğu için complete
  // 404 veriyor ve müşteri `durum=siparis-bekliyor` görüyordu — yani 9.1'in
  // imkânsız kılmakla yükümlü olduğu «para çekildi, sipariş yok» hâli.
  // Artık yalnız POZİTİF TAM SAYI kabul edilir; değilse alan YOK sayılır ve
  // taslak normal yoldan açılır (depoda bu alanı gönderen bir akış yok).
  const istemciTaslak = body.draft_order_id;
  let draftOrderId: number | null =
    typeof istemciTaslak === 'number' && Number.isInteger(istemciTaslak) && istemciTaslak > 0
      ? istemciTaslak
      : null;
  if (draftOrderId == null) {
    if (yerliDepo) {
      draftOrderId = await createNativeCardPendingOrder(body as unknown as StorefrontOrderBody);
    } else {
      const t = await createDraftOrder(body);
      draftOrderId = t.id;
      taslakHatasi = t.hata;
    }
  }

  // ⛔ 9.1 — TASLAK YOKSA ÖDEME BAŞLAMAZ (#996135).
  // Eskiden `callbackUrl`e `?draft=` eklenmiyor, İyzico formu yine açılıyor, para
  // çekiliyor ve `iyzico/callback:92` `if (draftId)` yüzünden complete HİÇ denenmeden
  // müşteri başarı sayfasına gidiyordu. Artık İyzico'ya checkout formu isteği
  // GİTMİYOR; form açılmıyor, PARA ÇEKİLMİYOR.
  //
  // Yerli depo yolunda TEKRAR YOK (bkz. lib/odeme/taslak-ac.ts başlığı).
  if (draftOrderId == null) {
    console.error('[iyzico/initialize] taslak açılamadı — ÖDEME BAŞLATILMADI, para çekilmedi', {
      depo: yerliDepo ? 'native' : 'shopify',
      kalemSayisi: body.line_items.length,
      sinif: taslakHatasi || '(bilinmiyor)',
    });
    return NextResponse.json({ ok: false, ...TASLAK_ACILAMADI }, { status: 422, headers });
  }

  // 📝 9.4 (9B) — ÖDEME ÖNCESİ KAYIT. İyzico'ya checkout formu isteği gitmeden önce.
  // ⚠ BU SAĞLAYICIDA İKİ YAZMA GEREKİYOR, TEK YAZMA SEÇENEĞİ YOK: oturum jetonu
  // çağrıdan SONRA doğuyor, satır ise çağrıdan ÖNCE var olmak zorunda (ödeme
  // başlarsa izi olsun). Jeton aşağıda, `initializeCheckoutForm` dönünce yazılır.
  // ⚠ TUTAR: İyzico TL float'la çalışıyor (`toMoney`), bu yüzden açık dönüşüm
  // (`tlKurus` → Math.round(tl*100)) ŞART; tabloda para tam sayı kuruş.
  // `paidTotal` tahsil edilecek tutardır (indirim düşülmüş) — `price` değil.
  // Kart bilgisi bu uca hiç uğramıyor; `body.identity_number` (TC) GEÇMİYOR.
  await girisimYaz({
    saglayici: 'iyzico',
    referans: conversationId,
    draftId: draftOrderId,
    storeBackend: yerliDepo ? 'native' : 'shopify',
    tutarKurus: tlKurus(paidTotal),
    taksit: null,
    ad: `${body.first_name} ${body.last_name}`,
    telefon: body.phone,
    eposta: body.customer_email || body.email,
    sepetOzeti: sepetOzetiKur(body.line_items),
  }).catch(girisimYutuldu);

  // Callback URL — draft_order_id'yi query'de taşı
  const callbackUrl =
    `${env.IYZICO_CALLBACK_BASE}/api/v1/payment/iyzico/callback` + `?draft=${draftOrderId}`;

  const addr = {
    contactName: `${body.first_name} ${body.last_name}`,
    city: body.province,
    country: 'Türkiye',
    address: fullAddr,
    zipCode: body.zip || '34000',
  };

  try {
    const result = await initializeCheckoutForm({
      conversationId,
      price: toMoney(itemsTotal + shipping), // basket toplamı (kargo dahil item olarak eklendi)
      paidPrice: toMoney(paidTotal),
      callbackUrl,
      buyer: {
        id: body.email,
        name: body.first_name,
        surname: body.last_name,
        gsmNumber: gsm,
        email: body.email,
        identityNumber: body.identity_number || '11111111111',
        registrationAddress: fullAddr,
        city: body.province,
        country: 'Türkiye',
        zipCode: body.zip || '34000',
      },
      shippingAddress: addr,
      billingAddress: addr,
      basketItems,
    });

    // 📝 9.4 (9B) — JETON YAZILIR + durum `form-acildi`.
    // ⚠ NİÇİN ZORUNLU: İyzico callback'i `conversationId`'yi GERİ GETİRMİYOR
    // (`iyzico/callback:68` yalnız `?draft=` ve form'dan `token` okuyor). Jeton,
    // callback'te satırı kesin eşlemenin tek yolu; ayrıca mutabakatın yetkili
    // kaynağı `retrieveCheckoutForm(jeton)` olduğu için onsuz o sağlayıcı
    // sorgulanamaz (`son_hata='token-yok'`).
    await girisimFormAcildi('iyzico', conversationId, { token: result.token }).catch(girisimYutuldu);

    return NextResponse.json(
      {
        ok: true,
        token: result.token,
        checkoutFormContent: result.checkoutFormContent,
        paymentPageUrl: result.paymentPageUrl,
        conversationId,
        draft_order_id: draftOrderId,
      },
      { status: 200, headers },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { ok: false, error: 'iyzico_init_error', detail: msg.slice(0, 500) },
      { status: 502, headers },
    );
  }
}
