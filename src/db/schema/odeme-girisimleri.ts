/**
 * #996135 · 9.4 (9B) — ÖDEME GİRİŞİMİ KAYDI (`odeme_girisimleri`).
 *
 * 🔴 NİÇİN: 29 Kas 2026'da `vm0tmx21t1ud` referansıyla 490,00 TL tahsil edildi,
 * sipariş oluşmadı ve müşterinin adı/telefonu/e-postası HİÇBİR YERDE durmuyordu —
 * sipariş elle bile kurtarılamadı. Kanıt yalnız `console.error`'daydı. 9A ödeme
 * BAŞLATMA ucunu kapattı (taslak yoksa para çekilmez); bu tablo kalan iki açığı
 * kapatır: (1) kalıcı iz, (2) günlük mutabakatın okuyacağı kaynak (9.6).
 *
 * 🔒 BURADA OLMAYAN KOLONLAR — yoklukları kasıtlı, `tests/996136-odeme-girisim.test.ts`
 * bunu kaynak metninden ölçüyor:
 *   kart no · BIN · son kullanma · CVV · kart sahibi · 3D şifresi · hash_key ·
 *   app_secret · merchant_key · ham sağlayıcı JSON'u · TC/vergi no · TESLİMAT ADRESİ.
 * Adres kararı (Yunus, 10 Ara 2026): elle sipariş açmanın anahtarı taslağın kendisi
 * (`draftId` → Shopify yönetici bağlantısı), adres orada tam hâliyle duruyor. Aynı
 * kişisel veriyi ikinci bir tabloya kopyalamak riski iki katına çıkarır.
 *
 * NOT: `schema/index.ts` barrel'ına BİLEREK eklenmedi — `mail-log.ts:15`,
 * `veri-silme.ts:6`, `urun-sss.ts:17` ile aynı desen; paralel dallarda barrel
 * çakışması bu deponun ölçülmüş sınıfı. Tüketiciler doğrudan
 * '@/db/schema/odeme-girisimleri' import eder.
 */
import { bigint, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const odemeGirisimleri = pgTable(
  'odeme_girisimleri',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),

    /* ── DAYANAK (D kümesi) — saklama süresi sonunda da KALIR ───────────── */
    /** halkode | paytr | iyzico */
    saglayici: text('saglayici').notNull(),
    /** halkode invoice_id · paytr merchant_oid · iyzico conversationId. Takma adlı. */
    referans: text('referans').notNull(),
    /** Shopify draft_order id — elle kurtarmanın anahtarı. */
    draftId: text('draft_id'),
    /** shopify | native — initialize'da yazılır, sonradan tahmin EDİLEMEZ. */
    storeBackend: text('store_backend'),
    /** Kuruş (tam sayı) — `payment_refunds.amountCents` deseni, float yok. */
    tutarKurus: bigint('tutar_kurus', { mode: 'bigint' }).notNull(),
    /** Sağlayıcının GERÇEKTEN tahsil ettiği tutar; eşitlik varsayılmaz. */
    tahsilKurus: bigint('tahsil_kurus', { mode: 'bigint' }),
    taksit: integer('taksit'),
    /** Sözlük: `DURUM` (src/lib/odeme/girisim.ts). Saklama SQL'i bunu AYRIŞTIRMAZ. */
    durum: text('durum').notNull().default('baslatildi'),
    kapanmaSebebi: text('kapanma_sebebi'),

    /* ── KİŞİSEL (K kümesi) — süre sonunda NULL'lanır (9B.4) ────────────── */
    musteriAd: text('musteri_ad'),
    musteriTelefon: text('musteri_telefon'),
    musteriEposta: text('musteri_eposta'),
    /** "2× Çorap · 1× Atkı" — kart verisi taşımaz. */
    sepetOzeti: text('sepet_ozeti'),
    /** Yalnız iyzico oturum jetonu. Kişisel veri değil ama K'da temizlenir. */
    saglayiciToken: text('saglayici_token'),
    sonHata: text('son_hata'),

    /* ── ZAMANLAR ───────────────────────────────────────────────────────── */
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    tahsilAt: timestamp('tahsil_at', { withTimezone: true }),
    siparisOlustuAt: timestamp('siparis_olustu_at', { withTimezone: true }),
    /** Mutabakatın kapandığı an — «kapandı» SORUSUNUN TEK CEVABI. */
    kapandiAt: timestamp('kapandi_at', { withTimezone: true }),
    sonYoklamaAt: timestamp('son_yoklama_at', { withTimezone: true }),
    /** YALNIZ ilk başarılı gönderimde damgalanır, bir daha ezilmez. */
    uyariGonderildiAt: timestamp('uyari_gonderildi_at', { withTimezone: true }),
    uyariSayisi: integer('uyari_sayisi').notNull().default(0),
    /** Anonimleştirme kanıtı — satır silinmez, K kümesi NULL'lanır. */
    kisiselVeriSilindiAt: timestamp('kisisel_veri_silindi_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('odeme_girisimleri_saglayici_referans_uniq').on(t.saglayici, t.referans),
    index('odeme_girisimleri_saglayici_draft_idx').on(t.saglayici, t.draftId),
    // ⚠ KISMİ İNDEKSLER (bulgu 11, 10 Ara): `.where()` olmadan şema, göçün
    // ürettiği gerçek indekslerden SAPIYORDU; `drizzle-kit generate` koşan biri
    // sahte bir drop/create farkı görür ve kısmi indeksi tam indekse çevirebilirdi.
    // Koşullar `drizzle/0036_odeme_girisimleri.sql:97-102` ile BİREBİR aynı.
    index('odeme_girisimleri_acik_idx').on(t.durum, t.createdAt).where(sql`kapandi_at IS NULL`),
    index('odeme_girisimleri_temizlik_idx').on(t.createdAt).where(sql`kisisel_veri_silindi_at IS NULL`),
  ],
);

/**
 * KİŞİSEL ALAN KÜMESİ — saklama (anonimleştirme) `SET`'i ile BİREBİR AYNI olmak
 * ZORUNDA. Tek kaynak burası; `mutabakat-temizlik.ts` bu listeyi okur ve
 * `tests/996136-odeme-veri-temizlik.test.ts` iki kümenin eşitliğini ölçer.
 * ⚠ Yarın yeni bir kişisel kolon eklenip buraya yazılmazsa çivi KIRILIR — bu
 * tablonun KVKK yükümlülüğünün sessizce dar kalmasını engelleyen kapı budur.
 */
export const KISISEL_ALANLAR = [
  'musteri_ad',
  'musteri_telefon',
  'musteri_eposta',
  'sepet_ozeti',
  'saglayici_token',
  'son_hata',
] as const;

export type OdemeGirisimi = typeof odemeGirisimleri.$inferSelect;
export type YeniOdemeGirisimi = typeof odemeGirisimleri.$inferInsert;
