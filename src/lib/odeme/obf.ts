/**
 * #996137 · ÖN BİLGİLENDİRME FORMU ONAYI — TEK KAPI.
 *
 * Mesafeli Sözleşmeler Yönetmeliği: tüketici, ödeme yükümlülüğü altına girmeden ÖNCE
 * ön bilgilendirme formu ve mesafeli satış sözleşmesi hakkında bilgilendirilmiş olmalı
 * ve bunu teyit etmelidir. 13 Ara 2026'ya kadar bu teyit HİÇ ALINMIYORDU: ödeme
 * sayfasında tek bir onay kutusu yoktu (canlı tema ölçüldü).
 *
 * Bu dosya iki iş yapar:
 *   1) KAPI — onay kutusu işaretlenmeden gelen isteği reddeder. Tema kapısı
 *      (via-checkout.liquid) tek başına delil sayılmaz: tarayıcı kapısı atlanabilir,
 *      sayfa uzun süre açık kalmış olabilir, doğrudan POST atılabilir.
 *   2) KANIT — onayın zamanını ve form sürümünü siparişe yazılacak `note_attributes`
 *      satırlarına çevirir. Taslak `complete` edilince bu satırlar siparişe AYNEN
 *      geçer (emsal: lib/kaynak/kaynak-izi.ts, #994887).
 *
 * ⛔ YENİ KOLON / YENİ TABLO / GÖÇ YOK. `odeme_girisimleri` tablosuna dokunulmaz (9B);
 *    kanıt siparişin kendi alanlarında durur.
 * ⛔ KART VERİSİ bu dosyaya hiç uğramaz; kişisel veri de yazılmaz (yalnız zaman + sürüm).
 *
 * BAYRAK — `ODEME_OBF_ZORUNLU` (varsayılan KAPALI):
 *   Dağıtım sırası şudur: önce sunucu (bayrak kapalı) → sonra tema canlıya basılır →
 *   sonra bayrak açılır. Bayrak bu geçiş penceresi için vardır: tema HENÜZ basılmadan
 *   sunucu dağıtılırsa, eski tema `obf_onay` alanını HİÇ göndermez ve sıkı bir kapı
 *   bütün ödemeleri kırardı.
 *   ⚠ Alan GELİP de "onaylanmadı" diyorsa istek BAYRAKTAN BAĞIMSIZ reddedilir:
 *   müşteri o kutuyu açıkça işaretlememiştir, bayrak bunu geçerli kılamaz.
 *
 * Bayrak okuma biçimi 9B ile aynı (cron/odeme-mutabakat/route.ts): `process.env` +
 * dışarı açık, parametreli yardımcı — çiviler ortam değişkenini kurcalamadan ölçebilsin.
 */
import { env } from '@/lib/env';

/** Formun sürümü. ⚠ snippets/via-obf-metin.liquid metni değişirse BU DA DEĞİŞMELİ. */
export const OBF_SURUM = 'OBF-20261213';

/** Formun kalıcı kopyasının adresi (müşteriye e-postada da bu bağlantı verilir). */
export function obfBaglanti(): string {
  return `${env.STOREFRONT_URL.replace(/\/+$/, '')}/pages/on-bilgilendirme-formu`;
}

/** Onay zorunlu mu? Varsayılan KAPALI — tema canlıya basılmadan ödeme kırılmasın. */
export function obfZorunluMu(deger = process.env.ODEME_OBF_ZORUNLU): boolean {
  const v = (deger ?? '').trim();
  return v === '1' || v === 'true';
}

/** Temadan gelen üç alan. Hepsi GÜVENİLMEZ girdidir; burada süzülür. */
export interface ObfGovde {
  obf_onay?: unknown;
  obf_surum?: unknown;
  obf_zaman?: unknown;
}

export interface ObfOnay {
  /** Müşterinin onayladığı form sürümü (süzülmüş). */
  surum: string;
  /** ISO 8601 — denetim izi. */
  zaman: string;
  /** Aynı an, Europe/Istanbul, `gg.aa.yyyy ss:dd` — müşteriye gösterilen biçim. */
  zamanTr: string;
}

/** Yalnız açık "evet" sayılır: '1' · 1 · true · 'true'. Başka her şey HAYIR. */
function evetMi(v: unknown): boolean {
  return v === '1' || v === 1 || v === true || v === 'true';
}

/** Alan hiç gönderilmemiş mi? (undefined / null / boş dize) */
function alanYok(v: unknown): boolean {
  return v === undefined || v === null || v === '';
}

/**
 * Sürüm etiketi süzgeci. Müşterinin ONAYLADIĞI metnin sürümü istemciden gelir (eski
 * sekmede eski metin açık olabilir), bu yüzden değeri olduğu gibi değil SÜZEREK
 * saklarız. Tanınmayan/boş değerde sunucunun sürümüne düşeriz.
 */
function surumSuz(v: unknown): string {
  if (typeof v !== 'string') return OBF_SURUM;
  const s = v.trim();
  return /^[A-Za-z0-9._-]{1,32}$/.test(s) ? s : OBF_SURUM;
}

/**
 * Zaman süzgeci. İstemci saati güvenilmez (yanlış kurulmuş cihaz, kasıtlı değer):
 * sunucu saatinin ±24 saatinden sapan damga SESSİZCE KABUL EDİLMEZ, sunucu saati yazılır.
 * 24 saat bilerek geniş: saat dilimi/yaz saati karışıklığı yüzünden doğru bir damgayı
 * atmaktansa birkaç saatlik sapmayı kabul etmek yeğdir.
 */
export const ZAMAN_TOLERANS_MS = 24 * 60 * 60 * 1000;

function zamanSuz(v: unknown, simdi: Date): Date {
  if (typeof v === 'string') {
    const t = Date.parse(v.trim());
    if (Number.isFinite(t) && Math.abs(t - simdi.getTime()) <= ZAMAN_TOLERANS_MS) {
      return new Date(t);
    }
  }
  return simdi;
}

/**
 * Europe/Istanbul, `gg.aa.yyyy ss:dd`.
 *
 * NİÇİN SUNUCUDA ÜRETİLİYOR: müşteriye giden onay satırı Shopify'ın kendi "Sipariş
 * onayı" bildirim şablonundan basılıyor ve Liquid'in `date` süzgeci SERBEST bir ISO
 * dizesinde saat dilimini güvenilir çevirmiyor (mağaza saat dilimi yalnız Shopify'ın
 * kendi ürettiği damgalara uygulanır). Okunur tarihi hazır yazıyoruz; ISO damga da
 * denetim izi olarak ayrıca duruyor ama müşteriye gösterilmiyor.
 *
 * `formatToParts` + elle birleştirme bilerek: ICU sürümleri arasında ayraç/sıra
 * değişebiliyor, biçim sabit kalmalı. `hourCycle: 'h23'` → gece yarısı 00, 24 değil.
 */
export function zamanTr(d: Date): string {
  const p = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const g = (tur: string) => p.find((x) => x.type === tur)?.value ?? '';
  return `${g('day')}.${g('month')}.${g('year')} ${g('hour')}:${g('minute')}`;
}

/** Onaysız isteğe dönen TEK gövde — beş ödeme yolunda da aynı metin. */
export const OBF_ONAY_YOK = {
  error: 'obf_onay_yok' as const,
  message:
    'Ödemeye geçmeden önce Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi onay ' +
    'kutusunu işaretleyin. Sayfanız uzun süredir açıksa yenileyip tekrar deneyin.',
};

export type ObfSonuc =
  | { ok: true; onay: ObfOnay | null }
  | { ok: false; sebep: 'onaylanmadi' | 'alan-yok' };

/**
 * ÜÇ HÂL:
 *   · alan VAR ve "evet"  → GEÇER, kanıt üretilir.
 *   · alan VAR ve "hayır" → REDDEDİLİR (bayraktan bağımsız).
 *   · alan YOK            → bayrak açıksa REDDEDİLİR, kapalıysa GEÇER ama kanıt YOK
 *                           (`onay: null`) — olmayan bir onayı varmış gibi yazmayız.
 */
export function obfDenetle(
  b: ObfGovde,
  simdi: Date = new Date(),
  zorunlu: boolean = obfZorunluMu(),
): ObfSonuc {
  if (alanYok(b.obf_onay)) {
    return zorunlu ? { ok: false, sebep: 'alan-yok' } : { ok: true, onay: null };
  }
  if (!evetMi(b.obf_onay)) return { ok: false, sebep: 'onaylanmadi' };
  const d = zamanSuz(b.obf_zaman, simdi);
  return {
    ok: true,
    onay: { surum: surumSuz(b.obf_surum), zaman: d.toISOString(), zamanTr: zamanTr(d) },
  };
}

/**
 * Shopify `note_attributes` satırları — sipariş ekranında "Ek ayrıntılar" altında okunur
 * ve taslak `complete` edilince siparişe aynen geçer. Onay yoksa HİÇBİR satır eklenmez.
 */
export function obfNitelikleri(onay: ObfOnay | null): Array<{ name: string; value: string }> {
  if (!onay) return [];
  return [
    { name: '_obf_onay', value: '1' },
    { name: '_obf_surum', value: onay.surum },
    { name: '_obf_zaman', value: onay.zaman },
    { name: '_obf_zaman_tr', value: onay.zamanTr },
    { name: '_obf_baglanti', value: obfBaglanti() },
  ];
}

/**
 * Rota kapıyı ZATEN geçirdi; sipariş yazıcıları yalnız KANIT üretir. Bu yüzden burada
 * `zorunlu=false` ile süzülür: ikinci bir kapı kurmak, aynı isteği iki farklı yerde
 * reddetme riski doğururdu (biri geçer, öbürü geçmez → yarım sipariş).
 */
export function obfNitelikleriGovdeden(b: ObfGovde): Array<{ name: string; value: string }> {
  const s = obfDenetle(b, new Date(), false);
  return s.ok ? obfNitelikleri(s.onay) : [];
}

/** `obfNotSatiri`nin gövdeden çalışan hâli (yerli depo yolu). */
export function obfNotSatiriGovdeden(b: ObfGovde): string {
  const s = obfDenetle(b, new Date(), false);
  return s.ok ? obfNotSatiri(s.onay) : '';
}

/**
 * `taslakKaynakAlanlari`nın çıktısına ÖBF kanıt satırlarını EKLER.
 *
 * ⚠ NİÇİN AYRI FONKSİYON: iki kaynak da `note_attributes` yazıyor. Taslak gövdesine
 * ikinci bir `...obfNitelikleri(...)` yayılımı konsaydı, nesne yayılımı aynı anahtarı
 * EZECEK ve #994887'nin trafik kaynağı satırları SESSİZCE düşecekti. Birleştirme tek
 * yerde yapılır ki o hata hiç doğmasın.
 */
export function taslakOnayAlanlari(
  kaynakAlan: { tags: string; note_attributes?: Array<{ name: string; value: string }> },
  b: ObfGovde,
): { tags: string; note_attributes?: Array<{ name: string; value: string }> } {
  const nit = [...(kaynakAlan.note_attributes ?? []), ...obfNitelikleriGovdeden(b)];
  return { tags: kaynakAlan.tags, ...(nit.length ? { note_attributes: nit } : {}) };
}

/**
 * Yerli depo (`STORE_BACKEND=native`) yolunda `note_attributes` yoktur; aynı kanıt
 * siparişin notuna TEK SATIR olarak eklenir. Onay yoksa boş dize döner (not değişmez).
 */
export function obfNotSatiri(onay: ObfOnay | null): string {
  if (!onay) return '';
  return `\n📄 Ön Bilgilendirme Formu + Mesafeli Satış Sözleşmesi onayı: ${onay.zamanTr} (${onay.surum})`;
}
