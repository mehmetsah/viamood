/**
 * #996135 · 9B.4 — SAKLAMA SÜRESİ: kişisel veriyi YERİNDE anonimleştirir.
 *
 * Yunus'un şartı (9 Ara): «kişisel veri alanları sipariş başarıyla oluştuktan 30 gün
 * sonra, sipariş hiç oluşmadıysa mutabakat kapandıktan 90 gün sonra silinsin ya da
 * anonimleştirilsin.»
 *
 * ⚠️ SATIR SİLİNMEZ, K KÜMESİ `NULL`'LANIR. Dört gerekçe:
 *   1) Satırı silmek bu deponun tekrar tekrar ödediği arızayı geri getirir: «para
 *      gitti, iz yok» (`0025_payment_refunds.sql`'in başındaki 17 Eyl dersi).
 *   2) TEKRAR-UYARI FRENİ SATIRIN VARLIĞINA BAĞLI. Satır silinirse geç gelen bir
 *      bildirim (PayTR tekrarı, yeniden oynatılan callback) YENİ satır açar ve iş
 *      aynı vakayı aylar sonra yine uyarır. Anonim satır o mezar taşını tutar.
 *   3) Olay sonrası toplamlar (sağlayıcı × ay) sonsuza hesaplanabilir kalır, PII
 *      maliyeti sıfır.
 *   4) Ucuz ve KANITLANABİLİR: küme bazlı tek `UPDATE` + `kisisel_veri_silindi_at`
 *      kanıt kolonu.
 *
 * `NULL`, `'silindi'`/`'anonim'` DEĞİL: sentinel uydurma veridir, sonraki sorgular
 * onu DEĞER sayar. `NULL` = «artık bilmiyoruz», ki doğrusu bu.
 *
 * 🔎 DÜRÜST ÖDÜN: satır `draft_id` üzerinden Shopify'a hâlâ bağlanabilir. Bu bizim
 * tablomuzda sızıntı değil, KAYIT SİSTEMİNİN KENDİSİNE İŞARET; onun kendi saklama
 * süresi var. `draft_id`'yi atmak denetim kaydını işe yaramaz yapar ve bağlanabilirliği
 * ZATEN kesmez (`referans` draft id'yi yapısı gereği içeriyor: `vm<draftId>t…`).
 */
import { and, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { KISISEL_ALANLAR, odemeGirisimleri } from '@/db/schema/odeme-girisimleri';

export const GUN_MS = 86_400_000;
/** Sipariş başarıyla oluştuysa. */
export const SIPARISLI_GUN = 30;
/** Sipariş hiç oluşmadı ama mutabakat kapandı. */
export const MUTABAKATLI_GUN = 90;
/** 🆕 EMNİYET — ne sipariş ne kapanma (bkz. aşağıdaki gerekçe). */
export const EMNIYET_GUN = 90;
/** Madde başına tek koşuda en çok bu kadar satır — kilit süresini sınırlar. */
export const AZAMI_SATIR = 500;

/**
 * ⚠️ ÜÇÜNCÜ MADDE (emniyet) BİR İYİLEŞTİRME DEĞİL, KURALIN UYGULANABİLİR OLMASININ
 * ŞARTI (9B.9/1). İstenen iki madde de OLMAYABİLECEK OLAYLARA bağlı: (a) sipariş
 * gerektiriyor, (b) `kapandi_at` gerektiriyor. Bankada terk edilmiş, sağlayıcısı
 * kalıcı okunamaz bir satır (İyzico jeton süresi, API'si olmayan PayTR, silinmiş
 * taslak) İKİSİNİ DE HİÇ damgalamaz ve müşterinin adını/telefonunu/e-postasını/
 * sepetini SÜRESİZ tutar. Madde (c) o kapıyı kapatır.
 */
export const MADDELER = ['siparisli', 'mutabakatli', 'emniyet'] as const;
export type Madde = (typeof MADDELER)[number];

export const MADDE_GUN: Record<Madde, number> = {
  siparisli: SIPARISLI_GUN,
  mutabakatli: MUTABAKATLI_GUN,
  emniyet: EMNIYET_GUN,
};

/**
 * TEK KOŞUL KAYNAĞI. Hem gerçek `UPDATE` hem `?prova=1`'in `SELECT count(*)`'ı
 * BURADAN türer → kuru koşu ile gerçek koşu arasında kayma YAPISAL OLARAK
 * imkânsız. (O kayma e-posta akışında ölçülmüş bir arızaydı:
 * `cron/eposta-akis/route.ts:60-65`.)
 *
 * ⚠️ `durum` METNİ HİÇ AYRIŞTIRILMAZ. Sonluluk tek kolondan okunur:
 * `kapandi_at IS NOT NULL`. Yarın yeni bir durum eklenirse saklama kuralının
 * anlamı sessizce değişmez.
 */
export function kosul(madde: Madde, simdi: Date) {
  const t = odemeGirisimleri;
  const esik = new Date(simdi.getTime() - MADDE_GUN[madde] * GUN_MS);
  const temizlenmemis = isNull(t.kisiselVeriSilindiAt);
  switch (madde) {
    // (a) sipariş başarıyla oluştu + 30 gün
    case 'siparisli':
      return and(temizlenmemis, isNotNull(t.siparisOlustuAt), lte(t.siparisOlustuAt, esik));
    // (b) sipariş HİÇ oluşmadı + mutabakat kapandı + 90 gün
    case 'mutabakatli':
      return and(
        temizlenmemis,
        isNull(t.siparisOlustuAt),
        isNotNull(t.kapandiAt),
        lte(t.kapandiAt, esik),
      );
    // (c) EMNİYET: ne sipariş ne kapanma, `created_at` + 90 gün
    default:
      return and(
        temizlenmemis,
        isNull(t.siparisOlustuAt),
        isNull(t.kapandiAt),
        lte(t.createdAt, esik),
      );
  }
}

/**
 * SAF YÜKLEM — `kosul()`'un TS ikizi. Çivi sınır tablosunu bununla ölçer
 * (30 g − 1 ms → null, tam 30 g → 'siparisli', 29 g → null, …) ve ayrıca iki
 * tarafın aynı sabitleri/aynı maddeleri kullandığını doğrular.
 *
 * ⚠ Karşılaştırma İKİ TARAFTA DA `<=`: SQL'de `<` kullanılsaydı «tam 30 gün»
 * noktasında yüklem `true`, SQL `false` derdi — 1 ms'lik sessiz kayma.
 */
export function temizlenecekMi(
  satir: {
    siparisOlustuAt: Date | null;
    kapandiAt: Date | null;
    createdAt: Date;
    kisiselVeriSilindiAt: Date | null;
  },
  simdi: Date,
): Madde | null {
  // İDEMPOTANS: bir kez anonimleştirilen satır bir daha işlenmez.
  if (satir.kisiselVeriSilindiAt != null) return null;
  const gecti = (d: Date, gun: number) => d.getTime() <= simdi.getTime() - gun * GUN_MS;

  if (satir.siparisOlustuAt != null) {
    return gecti(satir.siparisOlustuAt, SIPARISLI_GUN) ? 'siparisli' : null;
  }
  if (satir.kapandiAt != null) {
    return gecti(satir.kapandiAt, MUTABAKATLI_GUN) ? 'mutabakatli' : null;
  }
  return gecti(satir.createdAt, EMNIYET_GUN) ? 'emniyet' : null;
}

/**
 * K kümesini `NULL`'layan `SET` — kolon kümesi `KISISEL_ALANLAR` ile BİREBİR AYNI.
 *
 * ⚠️ YAPISAL KAPI: `Record<(typeof KISISEL_ALANLAR)[number], …>` olduğu için şemaya
 * yeni bir kişisel kolon eklenip `KISISEL_ALANLAR`'a yazıldığında BU EŞLEME DERLENMEZ
 * — yani temizliğe yazılmayı unutmak bir TİP HATASI olur, sessiz bir KVKK boşluğu
 * değil. Çivi ayrıca iki kümenin eşitliğini çalışma zamanında da ölçüyor.
 */
export const KISISEL_ESLEME: Record<(typeof KISISEL_ALANLAR)[number], string> = {
  musteri_ad: 'musteriAd',
  musteri_telefon: 'musteriTelefon',
  musteri_eposta: 'musteriEposta',
  sepet_ozeti: 'sepetOzeti',
  saglayici_token: 'saglayiciToken',
  son_hata: 'sonHata',
};

export function temizlikSeti(simdi: Date): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  for (const alan of KISISEL_ALANLAR) set[KISISEL_ESLEME[alan]] = null;
  set.kisiselVeriSilindiAt = simdi;
  set.updatedAt = simdi;
  return set;
}

export interface TemizlikOzet {
  siparisli: number;
  mutabakatli: number;
  emniyet: number;
  prova?: true;
}

export type DbGibi = {
  select: (...a: any[]) => any;
  update: (...a: any[]) => any;
};

/**
 * Günlük cron rotasının 2. EVRESİ (ayrı rota/pg_cron/BullMQ reddedildi — 9B.4).
 *
 * ⚠️ KÜME BAZLI `UPDATE`, satır satır değil. İki sebep:
 *   1) Kişisel kolonlar NODE'A HİÇ ÇEKİLMEZ → hiçbir temizlik kod yolu onları
 *      loglayamaz (yapısal güvence, dikkat meselesi değil).
 *   2) 500 satır tavanı kilit süresini sınırlar.
 */
export async function temizlikTuru(
  db: DbGibi,
  secenek: { simdi?: Date; prova?: boolean; limit?: number } = {},
): Promise<TemizlikOzet> {
  const simdi = secenek.simdi ?? new Date();
  const prova = secenek.prova === true;
  const limit = Math.min(Math.max(secenek.limit ?? AZAMI_SATIR, 1), AZAMI_SATIR);
  const t = odemeGirisimleri;
  const ozet: TemizlikOzet = { siparisli: 0, mutabakatli: 0, emniyet: 0, ...(prova ? { prova: true as const } : {}) };

  for (const madde of MADDELER) {
    const k = kosul(madde, simdi);

    if (prova) {
      // KURU KOŞU: yalnız SAYAR. Aynı `kosul()`'u kullanır — kayma imkânsız.
      const r = await db.select({ n: sql<number>`count(*)::int` }).from(t).where(k);
      ozet[madde] = Array.isArray(r) && r[0] ? Number(r[0].n ?? 0) : 0;
      continue;
    }

    // Hedef id'ler ayrı seçilir (yalnız `id` — kişisel kolon okunmaz), sonra
    // tek `UPDATE`. `LIMIT`'i doğrudan UPDATE'e vermek Postgres'te mümkün değil.
    const hedefler: Array<{ id: string }> = await db.select({ id: t.id }).from(t).where(k).limit(limit);
    const idler = (hedefler ?? []).map((x) => x.id);
    if (idler.length === 0) {
      ozet[madde] = 0;
      continue;
    }
    await db.update(t).set(temizlikSeti(simdi)).where(and(inArray(t.id, idler), k));
    ozet[madde] = idler.length;
  }

  return ozet;
}

/** Uyum kanıtı sorgusu — «sonsuza kadar 0» olmalı (9B.8 adım 6). */
export async function uyumAcigi(db: DbGibi, simdi = new Date()): Promise<number> {
  const esik = new Date(simdi.getTime() - (EMNIYET_GUN + 1) * GUN_MS);
  const r = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(odemeGirisimleri)
    .where(and(isNull(odemeGirisimleri.kisiselVeriSilindiAt), lte(odemeGirisimleri.createdAt, esik)));
  return Array.isArray(r) && r[0] ? Number(r[0].n ?? 0) : 0;
}

