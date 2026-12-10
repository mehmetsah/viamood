/**
 * #996135 · 9.6 (9B) — GÜNLÜK ÖDEME MUTABAKATI.
 *
 * SORU: «Tahsil edilmiş ama Shopify siparişi olmayan kayıt var mı?»
 * KAYNAK: `odeme_girisimleri` (9.4). HEDEF: fark varsa tek iç uyarı e-postası.
 *
 * ⚠️ NİÇİN BU DOSYA VAR — ölçülmüş iki boşluk:
 *   1) 29 Kas 2026, 490,00 TL: para çekildi, sipariş yok, kanıt yalnız
 *      `console.error`'daydı. Kimse log okumadığı için vaka 3 gün sonra fark edildi.
 *   2) PayTR boşluğu: `paytr/callback` sunucu-sunucudur, tarayıcıyı YÖNLENDİREMEZ
 *      (`paytr/callback:79-87`), yani «sipariş bekliyor» sayfasının karşılığı YOK.
 *      `complete` düşerse müşteri yine «Siparişiniz Alındı» görür. Bunu YALNIZ
 *      mutabakat yakalayabilir.
 *
 * 🔒 YAPISAL OLARAK SALT OKUMA (Shopify/sağlayıcı tarafında):
 * Bu dosya Shopify'a YAZMAZ, sipariş/taslak AÇMAZ, `complete` ÇAĞIRMAZ, iade
 * GÖNDERMEZ, müşteriye e-posta ATMAZ. Yazdığı tek yer kendi tablomuzdur.
 * `tests/996136-odeme-mutabakat.test.ts` bunu bu dosyanın KAYNAK METNİNDEN ölçüyor.
 *
 * ⚠️ «YARGIÇ VAR, ÇAĞIRAN YOK» (bu deponun en sık arızası — `cron/eposta-akis/route.ts:1-6`:
 * karar katmanı 3 Eki'de, koşucu 10 Eki'de yazılmış, ikisini çağıran hiçbir şey yokmuş,
 * sistem kurulu görünüp tek mail göndermemiş). Bu yüzden çağırıcı zinciri işin kendisi
 * kadar zorunlu: `api/cron/odeme-mutabakat` + `odeme-mutabakat-yokla.sh` + crontab'ı
 * kuran `odeme-mutabakat-kur.sh`.
 */
import { and, desc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { odemeGirisimleri } from '@/db/schema/odeme-girisimleri';
import { paymentRefunds } from '@/db/schema/payment-refunds';
import { mailLog } from '@/db/schema/mail-log';
import { DURUM, KAPANMA, type Durum } from '@/lib/odeme/girisim';
import { shopifyTaslakDurumu, type Saglayici, type TaslakDurumu } from '@/lib/odeme/taslak-ac';
import { mutabakatUyariMaili, UYARI_SABLON } from '@/lib/email/odeme-mutabakat-eposta';
import { metinSuz } from '@/lib/kaynak/kaynak-izi';

/** Enjekte edilebilir db — çivi gerçek veritabanına DOKUNMAZ (eposta-akis deseni). */
export type DbGibi = {
  select: (...a: any[]) => any;
  update: (...a: any[]) => any;
};

export type Gonderici = (p: {
  // ⚠ DİZİ, dize DEĞİL (bulgu 6, 10 Ara). Eskiden `alicilar.join(', ')` ile tek
  // dize geçiyordu; `sender.ts:63` Resend dalında onu `["a@x, b@y"]` yapıyor ve
  // Resend virgüllü dizeyi geçerli adres saymıyor → 422 → uyarı HİÇ gitmiyor.
  // Yani «ikinci kişiyi de uyarılara ekleyelim» denildiği gün kanal sessizce
  // ölürdü. `uyariAlicilari()` bilerek 5 adrese kadar destekliyor.
  to: string[];
  subject: string;
  html: string;
  text?: string;
  tip?: 'islemsel' | 'pazarlama' | 'duyuru';
  sablon?: string;
}) => Promise<{ ok: boolean; error?: string }>;

/** Sağlayıcıdan ödeme durumu — `bilinmiyor` AYRI bir cevap, hata değil. */
export type SaglayiciSonucu = {
  tahsil: 'var' | 'yok' | 'bilinmiyor';
  tahsilKurus?: bigint | null;
  hata?: string;
};
export type SaglayiciSorgu = (satir: MutabakatSatiri) => Promise<SaglayiciSonucu>;
export type TaslakSorgu = (saglayici: Saglayici, draftId: string) => Promise<TaslakDurumu>;

export const AZAMI_SATIR = 200;
export const VARSAYILAN_SATIR = 100;
/** Rota için duvar saati bütçesi — dolarsa `{kesildi:true}` dönüp yarın devam. */
export const BUTCE_MS = 90_000;
/** Bir uyarı e-postasında en çok kaç YENİ satır basılır (gerisi «ve N satır daha»). */
export const AZAMI_YENI = 50;
/** Süren (özet) bloğunda en çok kaç satır. */
export const AZAMI_SUREN = 200;
/** Bu sayıdan sonra satır özetten çıkar, tek sayaca katlanır — dırdır tavanı. */
export const DIRDIR_TAVANI = 30;
/** Yalnız-özet maili bu süre içinde bir kez gider (saat dilimine bağışık). */
export const OZET_FRENI_SAAT = 20;
/** «Taze yargı» penceresi. */
export const PENCERE_SAAT = 48;
/**
 * `mutabakat-okunamadi` satırları için YAŞ TAVANI (gün) — bulgu 7, 10 Ara.
 *
 * ⚠ NİÇİN ZORUNLU: PayTR'da yetkili kaynak kendi kaydımız; `tahsil_at` boşsa
 * sonuç `bilinmiyor` → `okunamadi` → `kapanir:false`. Bu durum takip sorgusunda
 * yaş sınırı olmadan duruyordu, yani müşterinin iframe'i açıp VAZGEÇTİĞİ her
 * PayTR oturumu KALICI açık satır üretiyordu — normal bir mağazada hacmin büyük
 * kısmı. Sonuçları ölçülebilir ve hepsi uyarı sistemini köreltir:
 *   · `limit` (tavan 200) ve 90 sn bütçe haftalar içinde bu çöple dolar,
 *   · sıralama `desc(created_at)` olduğu için kırpılanlar EN ESKİ açık satırlar,
 *     yani tam da gerçek «para kayıp» takip satırları — `suren` listesinden
 *     sessizce düşerlerdi,
 *   · her gün boşuna sağlayıcı sorgusu atılırdı.
 * 30 gün sonra satır `okunamadi-zaman-asimi` ile kapanır: UYARI ÜRETMEZ (hâlâ
 * bilmiyoruz) ama takip kuyruğunu tıkamaz. Kapanma sebebi kayıtta durduğu için
 * elle inceleme yolu açık kalır.
 */
export const OKUNAMADI_TAVAN_GUN = 30;

export interface MutabakatSatiri {
  id: string;
  saglayici: Saglayici;
  referans: string;
  draftId: string | null;
  storeBackend: string | null;
  tutarKurus: bigint;
  tahsilKurus: bigint | null;
  taksit: number | null;
  durum: string;
  musteriAd: string | null;
  musteriTelefon: string | null;
  musteriEposta: string | null;
  sepetOzeti: string | null;
  saglayiciToken: string | null;
  createdAt: Date;
  tahsilAt: Date | null;
  uyariGonderildiAt: Date | null;
  uyariSayisi: number;
  /** Anonimleştirilmişse dolu — `son_hata` bu satıra bir daha YAZILMAZ (bulgu 12). */
  kisiselVeriSilindiAt?: Date | null;
}

export interface Karar {
  durum: Durum;
  kapanir: boolean;
  kapanmaSebebi?: string;
  /** Satır bazında uyarı listesine girer mi? */
  uyari: boolean;
  sebep?: string;
  /** Satır bazında yargılanamadı — özetin «incelenmeli» sayacına girer. */
  incelenmeli?: boolean;
}

/* ────────────────────────────────────────────────────────────────────────────
   SAF KARAR — DB yok, ağ yok. Çivinin asıl hedefi bu fonksiyon.
   ──────────────────────────────────────────────────────────────────────────── */

/**
 * Tek satırın kaderi. Girdilerin HEPSİ dışarıdan verilir → tablo testiyle
 * sınanabilir, hiçbir dal taklit edilmiş ağ istemeden ölçülür.
 *
 * ⚠ TASARIM KARARI — «bilinmiyor» asla uyarıya dönmez. `saglayiciTahsil` ya da
 * `taslak` okunamadıysa satır `mutabakat-okunamadi` olur, KAPANMAZ ve uyarı
 * ÜRETMEZ; yarın tekrar denenir. Alternatif (kuşkuluda uyar) her sağlayıcı/Shopify
 * kesintisini «para kayıp» e-postasına çevirirdi; yanlış alarm uyarı kanalını öldürür.
 */
export function karar(g: {
  storeBackend: string | null;
  draftId: string | null;
  /** Satırın yaşı (gün). Yalnız `okunamadi` yaş tavanında kullanılır (bulgu 7). */
  yasGun?: number | null;
  tutarKurus: bigint;
  saglayiciTahsil: 'var' | 'yok' | 'bilinmiyor';
  saglayiciTahsilKurus: bigint | null;
  iade: boolean;
  taslak: TaslakDurumu | 'sorulmadi';
}): Karar {
  // (0) YERLİ DEPO — Shopify okumasıyla yargılanamaz. v1'de satır bazında uyarı
  // ÜRETMEZ, özette sayılır. Canlıda STORE_BACKEND='shopify' (src/lib/env.ts:88),
  // yani bu dal bugün boş; yarın açılırsa sessizce yanlış uyarmasın diye var.
  if (g.storeBackend === 'native') {
    return {
      durum: DURUM.MUTABAKAT_OKUNAMADI,
      kapanir: false,
      uyari: false,
      sebep: 'yerli-depo-desteklenmiyor',
      incelenmeli: true,
    };
  }

  // (1) SAĞLAYICI OKUNAMADI → karar yok.
  if (g.saglayiciTahsil === 'bilinmiyor') {
    // YAŞ TAVANI (bulgu 7): 30 günden eski ve hâlâ okunamayan satır takip
    // kuyruğundan düşürülür. UYARI YİNE ÜRETMEZ — bilmediğimiz değişmedi;
    // değişen tek şey, bu satırın her gün kotayı yiyip gerçek «para kayıp»
    // satırlarını `limit` kırpmasının dışına itmesinin önlenmesi.
    if (g.yasGun != null && g.yasGun > OKUNAMADI_TAVAN_GUN) {
      return {
        durum: DURUM.MUTABAKAT_OKUNAMADI,
        kapanir: true,
        kapanmaSebebi: KAPANMA.OKUNAMADI_ZAMAN_ASIMI,
        uyari: false,
        sebep: 'okunamadi-zaman-asimi',
        incelenmeli: true,
      };
    }
    return { durum: DURUM.MUTABAKAT_OKUNAMADI, kapanir: false, uyari: false, incelenmeli: true };
  }

  // (2) TAHSİL HİÇ OLMAMIŞ → kapanır, uyarı yok. Terk edilmiş ödeme girişimi.
  if (g.saglayiciTahsil === 'yok') {
    return {
      durum: DURUM.MUTABAKAT_TAHSIL_YOK,
      kapanir: true,
      kapanmaSebebi: KAPANMA.TAHSIL_YOK,
      uyari: false,
    };
  }

  // (3) İADE EDİLMİŞ → kapanır, uyarı yok. Bu kapı olmasa iade edilmiş her vaka
  // her gün dırdır ederdi (ölçülmüş: 11 Kas 450 TL vakası iade edilmişti).
  if (g.iade) {
    return { durum: DURUM.MUTABAKAT_IADE, kapanir: true, kapanmaSebebi: KAPANMA.IADE, uyari: false };
  }

  // Buradan sonra: PARA ÇEKİLMİŞ ve iade edilmemiş.
  const uyusmaz =
    g.saglayiciTahsilKurus != null && g.saglayiciTahsilKurus > 0n && g.saglayiciTahsilKurus !== g.tutarKurus;

  // (4) TASLAK HİÇ YOK (draft_id boş) — para çekilmiş, bağlanacak sipariş yok.
  // 9.1 sonrası doğması çok zor; yine de en ağır sınıf, mutlaka uyarır.
  if (!g.draftId) {
    return {
      durum: DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK,
      kapanir: false,
      uyari: true,
      sebep: uyusmaz ? 'taslak-yok · tutar-uyusmaz' : 'taslak-yok',
    };
  }

  switch (g.taslak) {
    // (5) SİPARİŞ ARTIK VAR → kapanır. Elle düzeltilen satır kendiliğinden düşer.
    case 'tamam':
      return {
        durum: DURUM.MUTABAKAT_SIPARIS_VAR,
        kapanir: true,
        kapanmaSebebi: KAPANMA.SIPARIS_ACILDI,
        // Sipariş var ama tahsil edilen tutar bizim tutarımızdan farklıysa bu
        // KENDİSİ bir uyarı sebebidir: eşitlik hiçbir yerde varsayılmıyor.
        uyari: uyusmaz,
        sebep: uyusmaz ? 'tutar-uyusmaz' : undefined,
      };
    // (6) TASLAK AÇIK, SİPARİŞ YOK → ARADIĞIMIZ HÂL.
    case 'acik':
      return {
        durum: DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK,
        kapanir: false,
        uyari: true,
        sebep: uyusmaz ? 'siparis-yok · tutar-uyusmaz' : 'siparis-yok',
      };
    // (7) TASLAK SİLİNMİŞ (404) ve para çekilmiş → uyarıya DEĞER, sessizce kapanmaz.
    case 'yok':
      return {
        durum: DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK,
        kapanir: false,
        uyari: true,
        sebep: uyusmaz ? 'taslak-silinmis · tutar-uyusmaz' : 'taslak-silinmis',
      };
    // (8) Shopify okunamadı → karar yok, uyarı yok. `shopifyTaslakTamamMi`'nin
    // «okunamazsa false» yanlılığı tam burada yanlış olurdu.
    default:
      return { durum: DURUM.MUTABAKAT_OKUNAMADI, kapanir: false, uyari: false, incelenmeli: true };
  }
}

/* ────────────────────────────────────────────────────────────────────────────
   SAĞLAYICI SORGULARI — hepsi salt okuma, hepsi «bilinmiyor» döndürebilir
   ──────────────────────────────────────────────────────────────────────────── */

/**
 * Varsayılan sağlayıcı sorgusu.
 *
 * ⚠ Halköde jetonu KOŞU BAŞINA BİR KEZ alınır (`jetonOnbellek`): satır başına
 * `getToken` çağırmak hem gereksiz hem oran sınırına davetiye.
 *
 * PayTR: **kendi kaydımız yetkili** (Yunus'un kararı, 9 Ara) — yeni sağlayıcı API'si
 * YAZILMAZ. Hash'i doğrulanmış `status=success` bildiriminin yazdığı `tahsil_at`
 * bizim elimizde. Kör nokta: callback HİÇ gelmediyse (uygulama tüm tekrarlar
 * boyunca kapalıysa, ya da kalıcı `bad hash`) yerelde iz yoktur → `bilinmiyor`,
 * satır bazında uyarı YOK, 48 saatten eski `form-acildi` satırları özette SAYILIR.
 */
export function varsayilanSaglayiciSorgu(): SaglayiciSorgu {
  let jetonOnbellek: { token: string } | null = null;
  let jetonDenendi = false;

  return async (s) => {
    try {
      if (s.saglayici === 'halkode') {
        const { getToken, checkStatus, HALKODE_STATUS } = await import('@/lib/halkode/client');
        const { odemeOrtami } = await import('@/lib/halkode/client');
        const ortam = await odemeOrtami();
        if (!jetonOnbellek && !jetonDenendi) {
          jetonDenendi = true;
          const t = await getToken(ortam);
          if (t.ok) jetonOnbellek = { token: t.token };
        }
        if (!jetonOnbellek) return { tahsil: 'bilinmiyor', hata: 'halkode-token-yok' };
        const st = await checkStatus(s.referans, jetonOnbellek.token, ortam);
        // `checkStatus` `ok` alanını `status_code===100 && transaction_status==='completed'`
        // olarak hesaplıyor (client.ts:683). `statusCode` -1 ya da ağ hatası →
        // bilinmiyor; «ödeme yok» ile «sorulamadı» BİRBİRİNE KARIŞTIRILMAZ.
        if (!Number.isFinite(st.statusCode) || st.statusCode < 0) {
          return { tahsil: 'bilinmiyor', hata: `halkode-status-${st.statusCode}` };
        }
        if (st.ok) {
          const ham = st.data as Record<string, unknown>;
          const tl = Number(ham.transaction_amount ?? ham.product_price ?? NaN);
          return {
            tahsil: 'var',
            tahsilKurus: Number.isFinite(tl) ? BigInt(Math.round(tl * 100)) : null,
          };
        }
        // ⚠ 10 Ara, BAĞIMSIZ İNCELEME BULGUSU 2 — buradan KOŞULSUZ `yok` dönüyordu.
        // Oysa `st.ok` YALNIZ `status_code===100 && transaction_status==='completed'`
        // iken true (client.ts:683); false olmasının BİRÇOK sebebi var ve çoğu
        // «ödeme olmadı» DEMEK DEĞİL:
        //   30 INVALID_CREDENTIALS · 31 TRANSACTION_NOT_FOUND · 32 INVALID_INVOICE
        //   68 HASH_MISMATCH  (hepsi POZİTİF kod, eski `statusCode < 0` koruması
        //   bunları yakalamıyordu)  ·  ya da 100 + `transaction_status='pending'`.
        // Eski hâlde bunların hepsi `tahsil:'yok'` → karar dalı (2) → `kapanir:true`.
        // KAPANAN SATIR sorgunun `isNull(kapandiAt)` kapısı yüzünden BİR DAHA HİÇ
        // okunmaz. Yani yönetici ayarındaki tek bir yanlış `merchant_key`, gece
        // 03:10'daki tek koşuda açık arşivin TAMAMINI — içindeki gerçek «para
        // çekildi, sipariş yok» satırları dahil — sessizce ve GERİ DÖNÜLMEZ biçimde
        // gömerdi. Hiç uyarı da gitmezdi, çünkü dal (2) `uyari:false`.
        // Artık «ödeme yok» YALNIZ bilinen bir reddetme kanıtından türetiliyor.
        const islemDurumu = String((st.data as Record<string, unknown>)?.transaction_status ?? '')
          .toLowerCase();
        const bilinenRet =
          st.statusCode === HALKODE_STATUS.ORDER_OR_PAYMENT_FAILED ||
          ['failed', 'declined', 'cancelled', 'canceled', 'error', 'refused'].includes(islemDurumu);
        if (!bilinenRet) {
          return { tahsil: 'bilinmiyor', hata: `halkode-belirsiz-${st.statusCode}-${islemDurumu || 'bos'}` };
        }
        return { tahsil: 'yok', hata: st.description ? String(st.description).slice(0, 200) : undefined };
      }

      if (s.saglayici === 'paytr') {
        // KENDİ KAYDIMIZ YETKİLİ. `tahsil_at` dolu = hash'i doğrulanmış success
        // bildirimi geldi. Dolu değilse: callback gelmedi ya da başarısız geldi.
        if (s.tahsilAt) return { tahsil: 'var', tahsilKurus: s.tahsilKurus ?? null };
        // Callback başarısız geldiyse satır çoktan kapanmıştır (durum `basarisiz`),
        // buraya düşmez. Buraya düşen satır = callback HİÇ gelmedi → bilinmiyor (b1).
        return { tahsil: 'bilinmiyor', hata: 'paytr-bildirim-yok' };
      }

      // iyzico — yetkili kaynak `retrieveCheckoutForm(jeton)`.
      // ⚠ AÇIK BİLİNMEYEN (9B.9/4): `initializeCheckoutForm` ~30 dk'lık
      // `tokenExpireTime` döndürüyor ve bu depoda süresi geçmiş jetonla
      // `retrieve`'in cevap verip vermediği ÖLÇÜLMEDİ. Vermiyorsa İyzico
      // satırları sabah `okunamadi`ya düşer. 1. gün ölçümü bunu söyleyecek;
      // o yüzden İyzico «güvenilir» ilan EDİLMİYOR.
      if (!s.saglayiciToken) return { tahsil: 'bilinmiyor', hata: 'token-yok' };
      const { retrieveCheckoutForm } = await import('@/lib/iyzico/client');
      const r = await retrieveCheckoutForm(s.saglayiciToken);
      if (r.paymentStatus === 'SUCCESS') {
        const tl = Number(r.paidPrice ?? NaN);
        return { tahsil: 'var', tahsilKurus: Number.isFinite(tl) ? BigInt(Math.round(tl * 100)) : null };
      }
      return { tahsil: 'yok', hata: `iyzico:${r.paymentStatus}` };
    } catch (e) {
      // Sağlayıcı çağrısı throw etti → KARAR YOK. Bu dalın «yok» sayılması
      // mutabakatı bir alarm makinesine çevirirdi.
      return { tahsil: 'bilinmiyor', hata: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
    }
  };
}

/* ────────────────────────────────────────────────────────────────────────────
   TUR — IO burada, karar yukarıda
   ──────────────────────────────────────────────────────────────────────────── */

export interface MutabakatOzet {
  tarandi: number;
  sonuc: Record<string, number>;
  uyariYeni: number;
  uyariSuren: number;
  /** Satır bazında yargılanamayanlar: okunamadı · yerli depo · 48 sa+ `form-acildi`. */
  incelenmeli: number;
  eskiFormAcildi: number;
  eposta: 'gonderildi' | 'gerek-yok' | 'alici-yok' | 'bastirildi' | 'hata' | 'prova';
  epostaHata?: string;
  prova?: true;
  kesildi?: true;
}

function say(o: Record<string, number>, k: string) {
  o[k] = (o[k] ?? 0) + 1;
}

/** Alıcı listesi — ortam değişkeninden, koda varsayılan YAZILMAZ. En çok 5. */
export function uyariAlicilari(deger = process.env.ODEME_MUTABAKAT_UYARI_EPOSTA): string[] {
  return (deger ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.includes('@'))
    .slice(0, 5);
}

/**
 * BİR TUR. `db` ve `gonder` ENJEKTE edilir → çivi ne gerçek veritabanına ne gerçek
 * maile dokunur (`eposta-akis-gonderim.ts:79` deseni).
 *
 * ⚠ `prova` HER KATMANA GEÇER (bu deponun ölçülmüş arızası: `eposta-akis` 16 Eki'ye
 * kadar provada yalnız maili susturuyor, satırları GERÇEKTEN yazıyordu):
 *   · sağlayıcı + Shopify okumaları YAPILIR (salt okuma, kuru koşunun amacı bu)
 *   · SIFIR DB yazımı — durum, `kapandi_at`, uyarı damgası: hiçbiri
 *   · e-posta YOK (gönderici `async () => ({ok:true})` ile değiştirilir; yazma
 *     kapalı olduğu için bu sahte `ok` hiçbir şeyi damgalayamaz)
 */
export async function mutabakatTuru(
  db: DbGibi,
  secenek: {
    simdi?: Date;
    limit?: number;
    prova?: boolean;
    gonder?: Gonderici;
    saglayiciSorgu?: SaglayiciSorgu;
    taslakSorgu?: TaslakSorgu;
    alicilar?: string[];
    butceMs?: number;
  } = {},
): Promise<MutabakatOzet> {
  const simdi = secenek.simdi ?? new Date();
  const prova = secenek.prova === true;
  const limit = Math.min(Math.max(secenek.limit ?? VARSAYILAN_SATIR, 1), AZAMI_SATIR);
  const butce = secenek.butceMs ?? BUTCE_MS;
  const basladi = Date.now();
  const sor = secenek.saglayiciSorgu ?? varsayilanSaglayiciSorgu();
  const taslakSor = secenek.taslakSorgu ?? shopifyTaslakDurumu;
  const t = odemeGirisimleri;

  const ozet: MutabakatOzet = {
    tarandi: 0,
    sonuc: {},
    uyariYeni: 0,
    uyariSuren: 0,
    incelenmeli: 0,
    eskiFormAcildi: 0,
    eposta: 'gerek-yok',
    ...(prova ? { prova: true as const } : {}),
  };

  const pencere = new Date(simdi.getTime() - PENCERE_SAAT * 3600_000);

  // İKİ KAYNAK, TEK SORGU — 9B.9/2'nin düzeltmesi: «son 48 saat» TEK BAŞINA
  // «kapanana kadar özet»i sağlayamaz. 1. günde uyarılan satır 3. günde pencerenin
  // dışında kalır; o zaman ne devam özeti üretilebilir ne satırın düzeltilip
  // düzeltilmediği görülebilir. Bu yüzden: (a) 48 saatlik taze pencere +
  // (b) HER YAŞTAN açık takip satırı.
  const satirlar: MutabakatSatiri[] = await db
    .select({
      id: t.id, saglayici: t.saglayici, referans: t.referans, draftId: t.draftId,
      storeBackend: t.storeBackend, tutarKurus: t.tutarKurus, tahsilKurus: t.tahsilKurus,
      taksit: t.taksit, durum: t.durum, musteriAd: t.musteriAd, musteriTelefon: t.musteriTelefon,
      musteriEposta: t.musteriEposta, sepetOzeti: t.sepetOzeti, saglayiciToken: t.saglayiciToken,
      createdAt: t.createdAt, tahsilAt: t.tahsilAt,
      uyariGonderildiAt: t.uyariGonderildiAt, uyariSayisi: t.uyariSayisi,
      kisiselVeriSilindiAt: t.kisiselVeriSilindiAt,
    })
    .from(t)
    .where(
      and(
        isNull(t.kapandiAt),
        or(
          gt(t.createdAt, pencere),
          inArray(t.durum, [
            DURUM.TAHSIL_SIPARIS_YOK,
            DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK,
            DURUM.MUTABAKAT_OKUNAMADI,
            // ⚠ 10 Ara, BAĞIMSIZ İNCELEME BULGUSU 1 — bu iki durum listede YOKTU.
            // Sonucu: 48 saatten eski bir `form-acildi` satırı sorgudan HİÇ dönmüyor,
            // dolayısıyla aşağıdaki `eskiFormAcildi` dalı ULAŞILAMAZ ölü koddu ve
            // «sağlayıcı kesintisi sessizlik değil kümelenme olur» mekanizması —
            // PayTR kör noktası b1'in TEK savunması — hiç çalışmıyordu.
            // En ağır senaryo: bayrak varsayılan 0 olduğu için iş günlerce koşmaz;
            // bayrak açıldığında o güne kadar birikmiş bütün `form-acildi` arşivi
            // 48 saatten eskidir ve KALICI OLARAK görünmez olurdu. Tam olarak
            // 29 Kas vakasının sessiz kalma yolu.
            DURUM.BASLATILDI,
            DURUM.FORM_ACILDI,
          ]),
        ),
      ),
    )
    .orderBy(desc(t.createdAt))
    .limit(limit);

  const yeni: Array<{ satir: MutabakatSatiri; sebep?: string }> = [];
  const suren: Array<{ satir: MutabakatSatiri; sebep?: string }> = [];
  // Uyarı ÜRETEN ama aynı zamanda kapanması gereken satırlar (bulgu 5): kapatma
  // e-posta GİDENE KADAR ertelenir, yoksa uyarı kimseye ulaşmadan kaybolur.
  const kapatilacak: Array<{ id: string; sebep: string | null }> = [];

  for (const s of satirlar) {
    if (Date.now() - basladi > butce) {
      ozet.kesildi = true;
      break;
    }
    ozet.tarandi += 1;

    // 48 saatten ESKİ `form-acildi` / `baslatildi`: callback hiç gelmemiş olabilir
    // (PayTR b1). Satır bazında YARGILANMAZ ve UYARMAZ — bilmiyoruz. Tek özet
    // sayısında görünür, böylece sağlayıcı kesintisi sessizlik değil KÜMELENME olur.
    // ⚠ `baslatildi` de buraya dahil: sağlayıcı formu hiç açmamış gibi görünen ama
    // `girisimFormAcildi` yazması düşmüş satırlar da bu sınıfta (bkz. bulgu 4).
    if ((s.durum === DURUM.FORM_ACILDI || s.durum === DURUM.BASLATILDI) && s.createdAt <= pencere) {
      ozet.eskiFormAcildi += 1;
      ozet.incelenmeli += 1;
      say(ozet.sonuc, 'eski-form-acildi');
      continue;
    }

    // ⚠ SATIR BAŞINA YALITIM (çivi 10 Ara'da yakaladı): tek bir satırın sağlayıcı
    // sorgusu, iade sorgusu ya da Shopify okuması THROW ederse eskiden BÜTÜN
    // günlük iş 500 ile düşüyordu — yani o gün hiçbir satır yargılanmıyor, hiç
    // uyarı gitmiyor ve kalan satırlar SESSİZCE atlanıyordu. Tam olarak
    // «uyarı sistemi kurulu görünüp hiç uyarmıyor» arızası.
    // Artık bir satırın hatası o satırı `okunamadi` yapar, tur devam eder.
    try {
    const saglayiciSonuc = await sor(s);

    // İade kontrolü YALNIZ tahsil varsa yapılır — gereksiz sorgu atmayalım.
    let iade = false;
    if (saglayiciSonuc.tahsil === 'var') {
      const iadeler = await db
        .select({ id: paymentRefunds.id })
        .from(paymentRefunds)
        .where(and(eq(paymentRefunds.invoiceId, s.referans), eq(paymentRefunds.status, 'success')))
        .limit(1);
      iade = Array.isArray(iadeler) && iadeler.length > 0;
    }

    // Taslak YALNIZ tahsil varsa ve iade yoksa sorulur: tahsil yoksa cevabın
    // kararı değiştirmesi mümkün değil, boşuna Shopify çağrısı atılmaz.
    let taslak: TaslakDurumu | 'sorulmadi' = 'sorulmadi';
    if (saglayiciSonuc.tahsil === 'var' && !iade && s.draftId) {
      taslak = await taslakSor(s.saglayici, s.draftId);
    }

    const k = karar({
      storeBackend: s.storeBackend,
      draftId: s.draftId,
      tutarKurus: s.tutarKurus,
      yasGun: (simdi.getTime() - s.createdAt.getTime()) / 86_400_000,
      saglayiciTahsil: saglayiciSonuc.tahsil,
      saglayiciTahsilKurus: saglayiciSonuc.tahsilKurus ?? null,
      iade,
      taslak,
    });

    say(ozet.sonuc, k.durum);
    if (k.incelenmeli) ozet.incelenmeli += 1;

    // ⚠ 10 Ara, BULGU 5 — KAPATMA, UYARAN SATIRLARDA ERTELENİR.
    // Eskiden satır burada kapanıyordu; `karar()` dalı (5) tutar uyuşmazlığında
    // hem `kapanir:true` hem `uyari:true` dönebiliyor. E-posta gönderimi
    // başarısız olursa damga atılmıyor ama satır ZATEN kapanmış oluyordu →
    // ertesi gün `isNull(kapandiAt)` kapısından geçmez → «tahsil edilen tutar
    // bizim tutarımızdan farklı» uyarısı KİMSEYE ULAŞMADAN kaybolurdu.
    // Artık uyaran satırın kapanması gönderim başarılı olana kadar bekler;
    // aşağıdaki damga bloğunda `kapatilacak` ile birlikte yazılır.
    const simdiKapat = k.kapanir && !k.uyari;
    if (k.kapanir && k.uyari) kapatilacak.push({ id: s.id, sebep: k.kapanmaSebebi ?? null });

    if (!prova) {
      await db
        .update(t)
        .set({
          durum: k.durum,
          sonYoklamaAt: simdi,
          updatedAt: simdi,
          ...(saglayiciSonuc.tahsil === 'var' ? { tahsilAt: s.tahsilAt ?? simdi } : {}),
          ...(saglayiciSonuc.tahsilKurus != null ? { tahsilKurus: saglayiciSonuc.tahsilKurus } : {}),
          ...(k.durum === DURUM.MUTABAKAT_SIPARIS_VAR ? { siparisOlustuAt: s.tahsilAt ?? simdi } : {}),
          ...(simdiKapat ? { kapandiAt: simdi, kapanmaSebebi: k.kapanmaSebebi ?? null } : {}),
          // ⚠ BULGU 12 — iki ayrı kapı:
          // (a) `son_hata` KİŞİSEL kümededir ve sağlayıcı/exception metni taşıyabilir
          //     → `girisim.ts`'in yaptığı gibi `metinSuz`'den geçirilir.
          // (b) Satır bir kez anonimleştirildiyse (`kisisel_veri_silindi_at` dolu)
          //     bu alana BİR DAHA YAZILMAZ: temizliğin idempotans kapısı o satırı
          //     bir daha işlemez, yani yazılan yeni değer KALICI olurdu.
          ...((k.sebep || saglayiciSonuc.hata) && s.kisiselVeriSilindiAt == null
            ? { sonHata: metinSuz(k.sebep ?? saglayiciSonuc.hata ?? '').slice(0, 500) }
            : {}),
        })
        .where(eq(t.id, s.id));
    }

    if (k.uyari) {
      // Dırdır tavanı: çok uyarılmış satır özetten çıkar, tek sayaca katlanır.
      if (s.uyariGonderildiAt == null) yeni.push({ satir: s, sebep: k.sebep });
      else if (s.uyariSayisi <= DIRDIR_TAVANI) suren.push({ satir: s, sebep: k.sebep });
      else say(ozet.sonuc, 'dirdir-tavani-asti');
    }
    } catch (e) {
      // Satır düştü → `okunamadi` sayılır, UYARI ÜRETMEZ (bilmiyoruz) ve tur
      // SONRAKİ SATIRA geçer. Kişisel veri loglanmaz: yalnız takma adlı referans.
      ozet.incelenmeli += 1;
      say(ozet.sonuc, 'satir-hatasi');
      console.error('[odeme/mutabakat] satır işlenemedi — tur devam ediyor', {
        saglayici: s.saglayici,
        referans: s.referans,
        hata: (e instanceof Error ? e.message : String(e)).slice(0, 200),
      });
    }
  }

  ozet.uyariYeni = yeni.length;
  ozet.uyariSuren = suren.length;

  // ── E-POSTA — FARK YOKSA GİTMEZ (Yunus'un şartı) ──────────────────────────
  if (yeni.length === 0 && suren.length === 0 && ozet.eskiFormAcildi === 0) {
    ozet.eposta = 'gerek-yok';
    return ozet;
  }
  if (prova) {
    ozet.eposta = 'prova';
    return ozet;
  }

  const alicilar = secenek.alicilar ?? uyariAlicilari();
  if (alicilar.length === 0) {
    // Adres koda YAZILMAZ: tanımsızsa iş geri kalan her şeyi yapmış olur.
    console.error('[odeme/mutabakat] ODEME_MUTABAKAT_UYARI_EPOSTA tanımsız — uyarı gönderilemedi', {
      yeni: yeni.length,
      suren: suren.length,
    });
    ozet.eposta = 'alici-yok';
    return ozet;
  }

  // ÖZET-YALNIZ FRENİ: yeni satır yoksa, aynı özet 20 saat içinde ikinci kez
  // gitmez. 20 saat (ve `date_trunc('day')` DEĞİL) → sunucu saat dilimine bağışık
  // ve iş günde iki kez koşsa bile çift mail atmaz.
  // ⚠ YENİ SATIR VARSA KOŞULSUZ GİDER: yeni kayıp para yarını beklemez.
  if (yeni.length === 0) {
    const esik = new Date(simdi.getTime() - OZET_FRENI_SAAT * 3600_000);
    const sonGonderim = await db
      .select({ id: mailLog.id })
      .from(mailLog)
      .where(and(eq(mailLog.sablon, UYARI_SABLON), eq(mailLog.basarili, true), gt(mailLog.createdAt, esik)))
      .limit(1);
    if (Array.isArray(sonGonderim) && sonGonderim.length > 0) {
      ozet.eposta = 'bastirildi';
      return ozet;
    }
  }

  const mail = mutabakatUyariMaili({ yeni, suren, ozet, simdi });
  const gonder: Gonderici =
    secenek.gonder ?? (async (p) => (await import('@/lib/email/sender')).sendEmail(p as any));
  const res = await gonder({
    to: alicilar,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    // ⚠ ZORUNLU: abonelikten çıkış kaydı bir «para kayıp» uyarısını ASLA
    // bastırmamalı. `sender.ts:199` izin kapısı yalnız pazarlama/duyuruya bakıyor.
    tip: 'islemsel',
    sablon: UYARI_SABLON,
  });

  if (!res.ok) {
    // DAMGA YOK → satır yarın yine «YENİ». Doğru: kimseye haber verilmedi.
    // Hata zaten `mail_log`'da duruyor.
    // ⚠ `kapatilacak` da UYGULANMAZ: uyaran satır açık kalır ve yarın yeniden
    // yargılanır. Bulgu 5'in kapatılma yolu tam olarak burası.
    ozet.eposta = 'hata';
    ozet.epostaHata = (res.error ?? 'bilinmiyor').slice(0, 200);
    return ozet;
  }

  // Damga YALNIZ başarılı gönderimde. `COALESCE` ile ilk tarih bir daha EZİLMEZ.
  const basilanIdler = [...yeni, ...suren].map((x) => x.satir.id);
  if (basilanIdler.length > 0) {
    await db
      .update(t)
      .set({
        uyariGonderildiAt: sql`coalesce(${t.uyariGonderildiAt}, now())`,
        uyariSayisi: sql`${t.uyariSayisi} + 1`,
        updatedAt: simdi,
      })
      .where(inArray(t.id, basilanIdler));
  }

  // ERTELENMİŞ KAPATMA — yalnız e-posta GİTTİKTEN sonra (bulgu 5).
  for (const kap of kapatilacak) {
    await db
      .update(t)
      .set({ kapandiAt: simdi, kapanmaSebebi: kap.sebep, updatedAt: simdi })
      .where(eq(t.id, kap.id));
  }
  ozet.eposta = 'gonderildi';
  return ozet;
}

/** Açık satır sayısı — kuru koşunun «açılmaya hazır mı» cevabı için. */
export async function acikSatirSayisi(db: DbGibi): Promise<number> {
  const r = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(odemeGirisimleri)
    .where(and(isNull(odemeGirisimleri.kapandiAt), isNotNull(odemeGirisimleri.tahsilAt)));
  return Array.isArray(r) && r[0] ? Number(r[0].n ?? 0) : 0;
}

