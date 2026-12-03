/**
 * #996130-A (madde 2) — KART yolunda başarı sayfasına `yontem=kart` ve `total`
 * (GERÇEKTEN ÇEKİLEN tutar) eklenir.
 *
 * ÖLÇÜLMÜŞ ARIZA: `sections/via-order-success.liquid` Meta Purchase ve GA4 purchase
 * DEĞERİNİ URL'deki `total`/`amount` parametresinden okuyor. Kart yolunda (halkode /
 * iyzico / paytr) bu parametre HİÇ gelmiyordu; tema tutarı sipariş özeti ucundan
 * beklemek zorunda kalıyor ve beş iç içe koşulun (`order 8+ hane → poll →
 * d.completed && d.name → d.items.length → box(DOM) → d.total`) herhangi biri
 * koptuğunda ciro sinyali HİÇ gitmiyordu. Meta'nın «value alanları tespit edilemiyor»
 * uyarısının ölçülen sebebi bu.
 *
 * NİÇİN KAYNAK OKUNUYOR: üç uç da ağ/SDK/hash bağımlılığı taşıyor (Halköde token +
 * checkstatus, İyzico SDK, PayTR hash). Sunucuyu ayağa kaldırmak yerine depodaki
 * house pattern uygulanır (bkz. tests/halkode-callback-saglayici-hata.test.ts):
 * URL'i kuran ifade kaynaktan SÖKÜLÜR ve gerçek değerlerle ÇALIŞTIRILIR.
 *
 * PayTR niçin initialize'da: PayTR callback'i sunucu-sunucu bildirimdir ve tarayıcıyı
 * yönlendirmez; başarı URL'i `merchant_ok_url` olarak initialize'da kurulur.
 *
 * 🔄 #996135 (3 Ara 2026) — SÖZLEŞME GENİŞLEDİ, DARALMADI: Halköde ve İyzico'nun
 * başarı URL'ine `siparisHazir` koşulu eklendi (sipariş gerçekten oluştuysa `order`,
 * aksi hâlde `durum=siparis-bekliyor`). Bu dosyanın ÖLÇTÜĞÜ ŞEY DEĞİŞMEDİ: sipariş
 * oluştuğunda `ref/order/yontem/total` bugünküyle BİREBİR aynı kalmalı. Kum havuzuna
 * yalnız yeni girdi eklendi; varsayılanı `true`, yani «başarı yolu».
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const oku = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const HALKODE = oku('src/app/api/v1/payment/halkode/callback/route.ts');
const IYZICO = oku('src/app/api/v1/payment/iyzico/callback/route.ts');
const PAYTR = oku('src/app/api/v1/payment/paytr/initialize/route.ts');

/* ───────────────── HALKÖDE ───────────────── */
/** Kaynaktaki `q` kurulumunu gerçek değerlerle çalıştırıp sorgu dizesini döner. */
function halkodeSorgu(
  invoiceId: string,
  draftId: string | null,
  apiKurus: number,
  hashKurus: number,
  siparisHazir = true,
) {
  const m = HALKODE.match(
    /const q = new URLSearchParams\(\{ ref: invoiceId \}\);[\s\S]*?return redirect\(/,
  );
  expect(m, 'halköde başarı yönlendirmesi bulunamadı').toBeTruthy();
  const govde = m![0]
    .replace(/return redirect\($/, '')
    .concat('return q.toString();');
  return new Function('invoiceId', 'draftId', 'apiKurus', 'hashKurus', 'siparisHazir', govde)(
    invoiceId, draftId, apiKurus, hashKurus, siparisHazir,
  ) as string;
}

describe('#996130-A · halköde callback başarı URL\'i', () => {
  it('yontem=kart ve total (checkstatus tutarı) ekleniyor', () => {
    const q = new URLSearchParams(halkodeSorgu('vm1318136643716tmvrv6scb', '1318136643716', 95000, 95000));
    expect(q.get('ref')).toBe('vm1318136643716tmvrv6scb');
    expect(q.get('order')).toBe('1318136643716');
    expect(q.get('yontem')).toBe('kart');
    expect(q.get('total')).toBe('950.00');
  });

  it('total DAİMA checkstatus tutarından gelir; hash tutarı yalnız yedek', () => {
    // 29 Kas vakası: 490,00 TL çekildi (checkstatus transaction_amount)
    expect(new URLSearchParams(halkodeSorgu('vm0tmx21t1ud', null, 49000, 49000)).get('total'))
      .toBe('490.00');
    // checkstatus tutarı gelmediyse (0) hash'teki tutara düşülür
    expect(new URLSearchParams(halkodeSorgu('vm1t1', '1', 0, 31500)).get('total')).toBe('315.00');
    // ikisi de yoksa parametre HİÇ eklenmez — tema geçersiz değerle Purchase atmaz
    expect(new URLSearchParams(halkodeSorgu('vm1t1', '1', 0, 0)).has('total')).toBe(false);
    expect(new URLSearchParams(halkodeSorgu('vm1t1', '1', 0, NaN)).has('total')).toBe(false);
  });

  it('kuruş → TL dönüşümü iki haneli ve yuvarlamasız', () => {
    expect(new URLSearchParams(halkodeSorgu('x', '1', 29750, 29750)).get('total')).toBe('297.50');
    expect(new URLSearchParams(halkodeSorgu('x', '1', 1, 1)).get('total')).toBe('0.01');
  });

  it('sipariş oluşmadıysa order YOK + durum=siparis-bekliyor; yontem/total yine var', () => {
    // 29 Kas vakası (`vm0tmx21t1ud`). #996135'ten SONRA bu dala GERÇEK ödeme düşemez
    // (taslak yoksa 3D hiç başlamıyor), ama savunma kapısı ölçülmeye devam ediyor:
    // `order` yoksa tema Meta Purchase'ı da GA4 purchase'ı da ATMAZ.
    const q = new URLSearchParams(halkodeSorgu('vm0tmx21t1ud', null, 49000, 49000, false));
    expect(q.has('order')).toBe(false);
    expect(q.get('durum')).toBe('siparis-bekliyor');
    expect(q.get('yontem')).toBe('kart');
    expect(q.get('total')).toBe('490.00');
  });

  it('#996135 · taslak VAR ama complete BAŞARISIZ → yine order yok, durum=bekliyor', () => {
    const q = new URLSearchParams(halkodeSorgu('vm1318136643716tabc', '1318136643716', 49000, 49000, false));
    expect(q.has('order'), 'sipariş yokken order gönderilirse sahte Purchase atılır').toBe(false);
    expect(q.get('durum')).toBe('siparis-bekliyor');
  });

  it('#996135 · BAŞARI yolunda durum parametresi HİÇ eklenmez (bugünküyle birebir)', () => {
    const q = new URLSearchParams(halkodeSorgu('vm1318136643716tmvrv6scb', '1318136643716', 95000, 95000));
    expect(q.has('durum')).toBe(false);
    expect([...q.keys()].sort()).toEqual(['order', 'ref', 'total', 'yontem']);
  });

  it('HATA yolları DEĞİŞMEDİ — failPage yalnız reason/ref taşır', () => {
    const fail = HALKODE.match(/function failPage\([\s\S]*?\n\}/)![0];
    expect(fail).toContain('odeme-hata');
    expect(fail).not.toContain('yontem');
    expect(fail).not.toContain('total');
  });

  it('başarı sayfasına tek yönlendirme var (ikinci bir çıkış açılmadı)', () => {
    expect(HALKODE.split('pages/siparis-alindi').length - 1).toBe(1);
  });
});

/* ───────────────── İYZİCO ───────────────── */
function iyzicoUrl(paymentId: string, draftId: string, paidPrice?: string, siparisHazir = true) {
  const m = IYZICO.match(/const cekilen = Number[\s\S]*?return redirectHtml\(okUrl\);/);
  expect(m, 'iyzico başarı URL kurulumu bulunamadı').toBeTruthy();
  const govde = m![0].replace('return redirectHtml(okUrl);', 'return okUrl;');
  return new Function('STOREFRONT', 'result', 'draftId', 'siparisHazir', govde)(
    'https://viamood.com.tr', { paymentId, paidPrice }, draftId, siparisHazir,
  ) as string;
}

describe('#996130-A · iyzico callback başarı URL\'i', () => {
  it('paidPrice (tahsil edilen, kargo dahil) total olarak gidiyor', () => {
    const q = new URL(iyzicoUrl('P123', '1318136643716', '950.00')).searchParams;
    expect(q.get('pid')).toBe('P123');
    expect(q.get('order')).toBe('1318136643716');
    expect(q.get('yontem')).toBe('kart');
    expect(q.get('total')).toBe('950.00');
  });

  it('paidPrice yoksa/0 ise total eklenmez, yontem yine eklenir', () => {
    for (const p of [undefined, '0', '-1', 'abc']) {
      const q = new URL(iyzicoUrl('P1', '1', p)).searchParams;
      expect(q.has('total'), `paidPrice=${String(p)}`).toBe(false);
      expect(q.get('yontem')).toBe('kart');
    }
  });

  it('ondalık iki haneye normalize edilir', () => {
    expect(new URL(iyzicoUrl('P1', '1', '297.5')).searchParams.get('total')).toBe('297.50');
    expect(new URL(iyzicoUrl('P1', '1', '1000')).searchParams.get('total')).toBe('1000.00');
  });

  it('#996135 · sipariş oluşmadıysa order YOK + durum=siparis-bekliyor', () => {
    const q = new URL(iyzicoUrl('P123', '1318136643716', '950.00', false)).searchParams;
    expect(q.has('order'), 'sipariş yokken order gönderilirse sahte Purchase atılır').toBe(false);
    expect(q.get('durum')).toBe('siparis-bekliyor');
    expect(q.get('total')).toBe('950.00');
  });

  it('#996135 · BAŞARI yolunda durum parametresi HİÇ eklenmez (bugünküyle birebir)', () => {
    const q = new URL(iyzicoUrl('P123', '1318136643716', '950.00')).searchParams;
    expect(q.has('durum')).toBe(false);
    expect([...q.keys()].sort()).toEqual(['order', 'pid', 'total', 'yontem']);
  });

  it('BAŞARISIZ yol dokunulmadı — odeme-hata URL\'inde yontem/total yok', () => {
    const hata = IYZICO.match(/reason=payment_failed[^`]*/)![0];
    expect(hata).not.toContain('yontem');
    expect(hata).not.toContain('total');
  });
});

/* ───────────────── PAYTR ───────────────── */
function paytrOkUrl(merchantOid: string, draftId: string | null, paymentAmountKurus: number) {
  // NOT: `src/**` çalışma kopyası CRLF (core.autocrlf=true, .gitattributes yalnız
  // tema-yamalari/ ve tests/ için LF sabitler). Desende satır sonu YAZILMAZ — ilk
  // koşuda `\n` yüzünden eşleşme kaçtı ve bu üç sınama kırmızı yandı.
  const m = PAYTR.match(/okUrl:[\s\S]*?,\s*failUrl:/);
  expect(m, 'paytr okUrl kurulumu bulunamadı').toBeTruthy();
  const ifade = m![0].replace(/^okUrl:\s*/, '').replace(/,\s*failUrl:$/, '');
  return new Function('STOREFRONT', 'merchantOid', 'draftId', 'paymentAmountKurus',
                      `return ${ifade};`)(
    'https://viamood.com.tr', merchantOid, draftId, paymentAmountKurus,
  ) as string;
}

describe('#996130-A · paytr merchant_ok_url', () => {
  it('yontem=kart ve total (çekilecek tutar) ekleniyor', () => {
    const q = new URL(paytrOkUrl('vm1318136643716tmvrv6scb', '1318136643716', 95000)).searchParams;
    expect(q.get('ref')).toBe('vm1318136643716tmvrv6scb');
    expect(q.get('order')).toBe('1318136643716');
    expect(q.get('yontem')).toBe('kart');
    expect(q.get('total')).toBe('950.00');
  });

  it('tutar 0/negatifse total eklenmez (paymentAmountKurus<=0 koruması ayrıca var)', () => {
    expect(new URL(paytrOkUrl('x', '1', 0)).searchParams.has('total')).toBe(false);
    expect(new URL(paytrOkUrl('x', '1', -5)).searchParams.has('total')).toBe(false);
  });

  it('taslak yoksa order yok, yontem/total var', () => {
    const q = new URL(paytrOkUrl('x', null, 49000)).searchParams;
    expect(q.has('order')).toBe(false);
    expect(q.get('total')).toBe('490.00');
  });

  it('failUrl DEĞİŞMEDİ', () => {
    expect(PAYTR).toContain("failUrl: `${STOREFRONT}/pages/odeme-hata?reason=paytr`");
  });

  it('paytr callback\'i hâlâ yönlendirme YAPMIYOR (sunucu-sunucu bildirim)', () => {
    const cb = oku('src/app/api/v1/payment/paytr/callback/route.ts');
    expect(cb).not.toContain('pages/siparis-alindi');
    expect(cb).toContain('okText()');
  });
});

/* ───────────────── ÜÇ YOL ORTAK ───────────────── */
describe('#996130-A · üç ödeme yolu simetrik', () => {
  it('üçünde de yontem=kart var', () => {
    expect(HALKODE).toContain("q.set('yontem', 'kart')");
    expect(IYZICO).toContain('&yontem=kart');
    expect(PAYTR).toContain("'&yontem=kart'");
  });

  it('hiçbiri tutarı tema/istemciden almıyor — hepsi SUNUCU tarafı kaynaktan', () => {
    // halköde: checkstatus (apiKurus) · iyzico: paidPrice · paytr: paymentAmountKurus
    expect(HALKODE).toContain('const cekilenKurus = apiKurus > 0 ? apiKurus : hashKurus;');
    expect(IYZICO).toContain('Number(result.paidPrice ?? NaN)');
    expect(PAYTR).toContain('paymentAmountKurus > 0');
  });

  it('havale/kapıda yolları DEĞİŞMEDİ (tutarı zaten URL\'de gönderiyorlar)', () => {
    for (const p of ['src/app/api/v1/payment/havale/create/route.ts',
                     'src/app/api/v1/payment/cod/create/route.ts']) {
      expect(oku(p)).not.toContain('#996130');
    }
  });
});
