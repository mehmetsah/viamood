/**
 * Storefront custom checkout → Shopify "pending" (ödenmemiş) gerçek sipariş oluşturur.
 *
 * Havale ve Kapıda Ödeme için ortak. İyzico'dan farkı: peşin ödeme yok, sipariş
 * `financial_status: pending` olarak açılır ve:
 *   - Müşterinin hesabında hemen görünür
 *   - orders/create webhook'u ile AWS vendor paneline düşer (per-vendor onay akışı)
 *   - Havale onaylanınca / kapıda tahsil edilince admin/tedarikçi "paid" işaretler
 *
 * Gerçek sipariş = Orders API (draft değil) ki webhook + müşteri hesabı + routing çalışsın.
 */
import { shopifyAdresiKur } from './adres';
import { ilKoduUyusmazsaEtiketle } from './adres-uyusmaz';
import { env } from '../env';
import { upsertCustomerAddress } from './customer-address';
import { ensureTrCustomer } from './customer-locale';
import { resolveVendorIbans } from './vendor-ibans';
import { normalizeTrPhone, shopifyErrorToTr } from './tr-format';
import { orderConfirmationEmail } from '../email/templates';
import { sendEmail } from '../email/sender';
import { kaynakEtiketi, kaynakNitelikleri, kaynakSuz } from '../kaynak/kaynak-izi';
import { obfNitelikleriGovdeden, type ObfGovde } from '../odeme/obf';

export type StorefrontPaymentMethod = 'havale' | 'cod';

export interface StorefrontOrderBody extends ObfGovde {
  line_items: Array<{ variant_id: number; quantity: number; sku?: string; price?: number; title?: string; product_type?: string }>;
  shipping_cost?: number; // TL
  shipping_courier?: string;
  /** '1' → müşteri KAYITLI adres seçti; adres defterine TEKRAR kaydetme */
  saved_address?: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address1: string;
  address2?: string; // mahalle
  city: string; // ilçe
  province: string; // il
  zip?: string;
  customer_id?: number;
  customer_email?: string;
  invoice_type?: string; // bireysel | kurumsal
  tc_no?: string;
  firma_adi?: string;
  vergi_no?: string;
  vergi_dairesi?: string;
  billing_diff?: string; // '1' | '0'
  billing_address1?: string;
  billing_il?: string;
  billing_ilce?: string;
  cod_method?: 'nakit' | 'kart' | ''; // kapıda ödeme alt-tipi (kargo firmasına göre)
  cod_surcharge?: number; // TL — kapıda KART komisyonu (toplamın %4'ü)
  discount_code?: string; // uygulanan indirim kuponu
  discount_amount?: number; // TL — frontend'in hesapladığı indirim tutarı
  /** #994887 trafik kaynağı {ilk, son} — temadan gelir, GÜVENİLMEZ; kaynakSuz'dan geçer */
  kaynak?: unknown;
}

export interface CreatedOrder {
  ok: true;
  orderId: number | string; // Shopify: numeric id · native: RDS order UUID
  orderName: string; // #1006 (Shopify) · VM-100001 (native)
  total: number; // TL
}
export interface OrderErr {
  ok: false;
  error: string;
}

const TAGS: Record<StorefrontPaymentMethod, string> = {
  havale: 'via-mood-storefront,havale-pending,odeme-bekliyor',
  cod: 'via-mood-storefront,kapida-odeme,tahsilatli-kargo',
};
const GATEWAY: Record<StorefrontPaymentMethod, string> = {
  havale: 'Havale / EFT',
  cod: 'Kapıda Ödeme',
};

function invoiceNote(b: StorefrontOrderBody): string {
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
    const loc = [b.billing_il, b.billing_ilce].filter(Boolean).join(' / ');
    lines.push(`   ${b.billing_address1}${loc ? ' — ' + loc : ''}`);
  }
  return lines.join('\n');
}

export async function createStorefrontOrder(
  b: StorefrontOrderBody,
  method: StorefrontPaymentMethod,
): Promise<CreatedOrder | OrderErr> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return { ok: false, error: 'SHOPIFY_ADMIN_ACCESS_TOKEN yok' };

  // SON SAVUNMA (11 Ağu 2026): indirim sepeti sıfırlıyorsa SİPARİŞ AÇMA.
  // Kart yollarında (iyzico/paytr initialize) aynı kontrol var; havale/kapıda ödeme bu
  // yolun DIŞINDA kalmıştı — frontend'ten gelen discount_amount hatalı ya da kötüye
  // kullanılmışsa burada 0 TL'lik sipariş açılır, ürün fiilen bedavaya giderdi.
  // Sessizce düzeltme yok: net hata dön ki müşteri de biz de görelim.
  // Not: native sepet yolu (cartToStorefrontBody) satırlara `price` KOYMAZ — fiyatı
  // bilmediğimiz sepette guard'ı çalıştırmak indirimli her siparişi haksız yere reddederdi.
  // O yüzden fiyat bilinmiyorsa kontrol atlanır (uyarı loglanır), uydurma tutarla karar verilmez.
  const discountTl = Math.max(0, b.discount_amount ?? 0);
  const pricesKnown = b.line_items.every((li) => (li.price ?? 0) > 0);
  if (discountTl > 0 && !pricesKnown) {
    console.warn('[storefront-order] satır fiyatları yok — 0 TL guard atlandı', {
      discountTl, code: b.discount_code, method,
    });
  }
  if (discountTl > 0 && pricesKnown) {
    const itemsTl = b.line_items.reduce((s, li) => s + ((li.price ?? 0) / 100) * li.quantity, 0);
    const codTl = method === 'cod' ? (b.cod_surcharge ?? 0) : 0;
    const netTl = itemsTl + (b.shipping_cost ?? 0) + codTl - discountTl;
    if (netTl <= 0) {
      console.error('[storefront-order] indirim sepeti sıfırladı — sipariş açılmadı', {
        itemsTl, shipping: b.shipping_cost ?? 0, discountTl, code: b.discount_code, method,
      });
      return {
        ok: false,
        error: 'İndirim tutarı sepet toplamını karşılıyor. Lütfen kuponu kaldırıp tekrar deneyin.',
      };
    }
  }

  // Onay maili Türkçe gitsin: müşteri siparişten ÖNCE tr locale'iyle var edilir
  await ensureTrCustomer(b.customer_email || b.email);

  // Shopify phone E.164 ister — normalize edilemiyorsa alanı HİÇ gönderme (422 'is invalid' önlenir;
  // telefon zaten note + Mikro EvrakDokum'da taşınıyor, sipariş telefonsuz da oluşabilmeli)
  const phone = normalizeTrPhone(b.phone);
  // Adres TEK yerden kurulur (adres.ts): il adı/kodu normalleşir, posta kodu seçilen
  // ile uymuyorsa BOŞ gider — Shopify ili posta kodundan yeniden yazıyordu (#1164/#1169).
  const { adres: addr, il, ilKodu: pcode, zip } = shopifyAdresiKur(b, phone);

  const shippingTl = b.shipping_cost || 0;

  // Kapıda KART ödemesi → %4 komisyon ayrı özel satır olarak eklenir (Shopify toplam + KargoLab tahsilat tutarına yansır)
  const codCard = method === 'cod' && b.cod_method === 'kart' && (b.cod_surcharge || 0) > 0;
  const lineItems: Array<Record<string, unknown>> = b.line_items.map((li) => ({
    variant_id: li.variant_id,
    quantity: li.quantity,
  }));
  if (codCard) {
    lineItems.push({
      title: 'Kapıda Kart Komisyonu (%4)',
      price: (b.cod_surcharge as number).toFixed(2),
      quantity: 1,
      requires_shipping: false,
      taxable: false,
    });
  }
  const codTipi = method === 'cod' ? (b.cod_method === 'kart' ? 'Kart' : 'Nakit') : '';
  // #994887: siparişin trafik kaynağı — Shopify'ın "Kanal" alanı yalnız uygulama adını gösterir.
  const kaynak = kaynakSuz(b.kaynak);
  const kaynakEtk = kaynakEtiketi(kaynak);

  const order: Record<string, unknown> = {
    line_items: lineItems,
    email: b.customer_email || b.email,
    ...(phone ? { phone } : {}),
    shipping_address: addr,
    billing_address: addr,
    financial_status: 'pending', // ödenmemiş — havale onayı / kapıda tahsilat bekliyor
    gateway: GATEWAY[method],
    tags: TAGS[method] + (codCard ? ',kapida-kart' : '') + (kaynakEtk ? ',' + kaynakEtk : ''),
    note: `📍 ${b.first_name} ${b.last_name} · ${b.province}/${b.city}\n💳 ${GATEWAY[method]}${codTipi ? ' (' + codTipi + ')' : ''}\n${invoiceNote(b)}`,
    note_attributes: [
      { name: '_odeme_yontemi', value: method },
      ...(method === 'cod'
        ? [
            { name: '_kapida_odeme', value: '1' },
            { name: '_kapida_odeme_tipi', value: b.cod_method || 'nakit' },
          ]
        : []),
      ...kaynakNitelikleri(kaynak),
      // #996137: Ön Bilgilendirme Formu onayının kanıtı (zaman + sürüm + bağlantı).
      // Onay yoksa HİÇ satır eklenmez — olmayan bir onay varmış gibi yazılmaz.
      ...obfNitelikleriGovdeden(b),
    ],
    // Shopify makbuzu AÇIK: bildirim şablonlarının ANA içeriği Türkçeleştirildi (panelden) —
    // locale'den bağımsız herkese Türkçe gider. (Resend'e gerek kalmadı; anahtar yoksa
    // aşağıdaki bizim mail zaten stub'a düşüyor, çift mail riski yok.)
    send_receipt: true,
    send_fulfillment_receipt: false,
    inventory_behaviour: 'decrement_obeying_policy',
    ...(b.customer_id ? { customer: { id: b.customer_id } } : {}),
    // Seçilen kargo firması HER ZAMAN yazılır (ücretsiz kargoda price 0.00 ile de). Aksi halde
    // sepet ≥1500 → shippingTl=0 → shipping_lines eklenmiyor → auto-fulfill courier'ı okuyamayıp
    // PTT'ye düşüyordu (#1048: müşteri SÜRAT seçti, PTT ile gitti).
    ...(b.shipping_courier || shippingTl > 0
      ? { shipping_lines: [{ title: b.shipping_courier || 'Kargo (KargoLab)', price: shippingTl.toFixed(2), code: 'kargolab' }] }
      : {}),
    // İndirim: TUTAR varsa HER ZAMAN yazılır — kod adı boş olabilir.
    // (11 Ağu 2026) Eskiden `b.discount_code && amount>0` şartı vardı. Shopify'ın kampanya
    // linkiyle (/discount/KOD) gelen kuponlar SATIR bazında uygulanır; sepette
    // cart_level_discount_applications BOŞ kalır → tema kod adını gönderemiyordu → şart
    // düşüyor ve sipariş İNDİRİMSİZ açılıyordu (müşteriye 150 TL gösterilip 350 TL'lik
    // sipariş kaydı). Kod adı yoksa jenerik etiketle yaz.
    ...((b.discount_amount || 0) > 0
      ? {
          discount_codes: [
            {
              code: b.discount_code || 'INDIRIM',
              amount: (b.discount_amount as number).toFixed(2),
              type: 'fixed_amount',
            },
          ],
        }
      : {}),
  };

  try {
    const resp = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/orders.json`,
      {
        method: 'POST',
        headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ order }),
      },
    );
    if (!resp.ok) {
      const bodyText = (await resp.text()).slice(0, 500);
      console.error('[storefront-order] Shopify hata:', resp.status, bodyText); // ham hata LOG'a — müşteriye Türkçe
      return { ok: false, error: shopifyErrorToTr(resp.status, bodyText) };
    }
    const j = (await resp.json()) as {
      order?: {
        id: number;
        name: string;
        total_price?: string;
        shipping_address?: { province?: string | null; province_code?: string | null } | null;
      };
    };
    if (!j.order?.id) return { ok: false, error: 'order response boş' };
    // Shopify ili değiştirdiyse (posta kodundan yeniden yazım) logla + 'adres-uyusmaz' etiketi.
    // Beklenmez; hata fırlatmaz, sipariş akışını durdurmaz.
    void ilKoduUyusmazsaEtiketle({
      siparisId: j.order.id,
      siparisAdi: j.order.name,
      gonderilenIlKodu: pcode,
      donenIlKodu: j.order.shipping_address?.province_code ?? null,
      donenIl: j.order.shipping_address?.province ?? null,
      kaynak: method,
    });
    // Adresi müşterinin defterine YAPILANDIRILMIŞ (il/ilçe/mahalle) kaydet — best-effort, dedup'lu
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
        zip, // süzülmüş posta kodu — bozuk kod adres defterinde de ili yeniden yazdırıyordu
      });
    }
    // TÜRKÇE onay e-postası (Shopify send_receipt yerine — havale'de IBAN talimatı da içerir)
    try {
      const vendors = await resolveVendorIbans(b.line_items, b.shipping_cost ?? 0);
      const tpl = orderConfirmationEmail({
        orderNumber: j.order.name,
        customerName: `${b.first_name} ${b.last_name}`.trim(),
        total: parseFloat(j.order.total_price || '0'),
        method,
        codMethod: b.cod_method,
        vendors,
      });
      const to = b.customer_email || b.email;
      if (to) await sendEmail({ to, subject: tpl.subject, html: tpl.html, text: tpl.text });
    } catch (e) {
      console.error('[storefront-order] onay maili hatası:', e);
    }
    return {
      ok: true,
      orderId: j.order.id,
      orderName: j.order.name,
      total: parseFloat(j.order.total_price || '0'),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
