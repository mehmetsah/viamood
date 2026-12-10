-- #996135 · 9.4 (9B) — ÖDEME GİRİŞİMİ KAYDI.
--
-- 🔴 ÖLÇÜLMÜŞ ARIZA (29 Kas 2026, `vm0tmx21t1ud`): Halköde'den 490,00 TL tahsil
-- edildi, sipariş oluşmadı ve MÜŞTERİNİN ADI/TELEFONU/E-POSTASI HİÇBİR YERDE
-- DURMUYORDU — sipariş elle bile kurtarılamadı. Kanıt yalnız `console.error`'daydı
-- (`halkode/callback:256`, `paytr/callback:125`). Bu tablo o izi kalıcı yapar.
--
-- ⚠ İDEMPOTENT OLMAK ZORUNDA: `scripts/deploy.sh:96-112` `ls drizzle/*.sql`'i
-- dolaşıp HEPSİNİ her deploy'da `psql -v ON_ERROR_STOP=1` ile yeniden koşturuyor
-- (CI de aynısını yapıyor). `CREATE TYPE` BİLEREK YOK: `0007_shipping_rates`
-- guard'sız `CREATE TYPE` yüzünden otomatikten çıkarılmak zorunda kaldı
-- (`deploy.sh:82-88`) — ikinci koşuda deploy'u topyekûn kilitliyordu.
-- Bu yüzden `durum` düz `text`, sözlüğü koddadır (src/lib/odeme/girisim.ts).
--
-- 🔒 ASLA KOLON OLMAYACAKLAR (yoklukları kasıtlı, çivi bunu ölçüyor):
--   kart no · BIN · son kullanma · CVV · kart sahibi · 3D şifresi ·
--   hash_key · app_secret · merchant_key · ham sağlayıcı JSON'u ·
--   TC/vergi no · TESLİMAT ADRESİ.
-- Adres kararı (Yunus, 10 Ara 2026): elle sipariş açmanın anahtarı TASLAĞIN
-- KENDİSİ (`draft_id` → Shopify yönetici bağlantısı); adres orada tam hâliyle
-- duruyor. Aynı kişisel veriyi ikinci bir tabloya kopyalamak riski iki katına
-- çıkarır, kazancı sıfırdır. Uyarı e-postasındaki taslak bağlantısı + ad +
-- telefon elle açmaya yetiyor.
--
-- GERİ ALMA (DOWN) — `0029_user_yetkileri.sql:21` ve `0032_webhook_olu_mektup.sql:5`
-- deseni: AYRI bir .sql dosyası YAZILMAZ, çünkü `drizzle/` altındaki her .sql
-- her deploy'da koşar; `DROP TABLE` oraya konsa tabloyu her deploy düşürürdü.
-- Geri almak için AŞAĞIDAKİ TEK SATIR elle koşturulur:
--   DROP TABLE IF EXISTS "odeme_girisimleri";
-- Başka tabloya bağlı değildir, foreign key taşımaz, hiçbir mevcut tabloya
-- DOKUNMAZ (bu dosyada ALTER/DROP/UPDATE yok — yalnız CREATE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS "odeme_girisimleri" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,

  -- ── DAYANAK (D kümesi) — saklama süresi sonunda da KALIR, denetim kaydıdır ──
  -- halkode | paytr | iyzico
  "saglayici" text NOT NULL,
  -- Sağlayıcıdaki referans: halkode invoice_id · paytr merchant_oid · iyzico conversationId.
  -- Takma adlı (`vm<draftId>t<base36>`) → kişisel veri değil, kalır.
  "referans" text NOT NULL,
  -- Shopify draft_order id (ya da yerli depo bekleyen sipariş id'si). Elle
  -- kurtarmanın anahtarı: /admin/draft_orders/<draft_id>
  "draft_id" text,
  -- shopify | native — initialize'da yazılır; SONRADAN TAHMİN EDİLEMEZ.
  "store_backend" text,
  -- Para TAM SAYI KURUŞ (`payment_refunds.amount_cents` deseni) — float yok.
  "tutar_kurus" bigint NOT NULL,
  -- Sağlayıcının GERÇEKTEN tahsil ettiği tutar. `tutar_kurus`'tan AYRI tutuluyor:
  -- uyuşmazlık kendisi bir uyarı sebebidir (`tutar-uyusmaz`), eşitlik VARSAYILMAZ.
  "tahsil_kurus" bigint,
  "taksit" integer,
  -- Durum sözlüğü koddadır (girisim.ts · DURUM). Saklama SQL'i bu metni ASLA
  -- ayrıştırmaz — yarın yeni durum eklenirse saklama kuralının anlamı sessizce
  -- değişirdi. Sonluluk tek kolondan okunur: `kapandi_at IS NOT NULL`.
  "durum" text NOT NULL DEFAULT 'baslatildi',
  "kapanma_sebebi" text,

  -- ── KİŞİSEL (K kümesi) — saklama süresi sonunda NULL'lanır ──
  "musteri_ad" text,
  "musteri_telefon" text,
  "musteri_eposta" text,
  -- Sepet satırlarının kısa metni ("2× Çorap · 1× Atkı") — kart verisi taşımaz.
  "sepet_ozeti" text,
  -- Sağlayıcı oturum jetonu (yalnız iyzico). Kişisel veri değil ama K'da temizlenir:
  -- kapanmış bir ödeme oturumunun okuma anahtarını saklamanın faydası yok.
  "saglayici_token" text,
  "son_hata" text,

  -- ── ZAMANLAR ──
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "tahsil_at" timestamp with time zone,
  "siparis_olustu_at" timestamp with time zone,
  -- Mutabakatın KAPANDIĞI an (sonlu durum). Saklama kuralının (b) maddesi buna bakar.
  "kapandi_at" timestamp with time zone,
  "son_yoklama_at" timestamp with time zone,
  -- Tekrar-uyarı freni: YALNIZ ilk başarılı gönderimde damgalanır, bir daha ezilmez.
  "uyari_gonderildi_at" timestamp with time zone,
  "uyari_sayisi" integer DEFAULT 0 NOT NULL,
  -- Anonimleştirme kanıtı — satır SİLİNMEZ, K kümesi NULL'lanır (bkz. 9B.4).
  "kisisel_veri_silindi_at" timestamp with time zone
);
--> statement-breakpoint
-- Tekillik: aynı sağlayıcıda aynı referans iki satır açmasın. İyzico'nun
-- conversationId'si (`vm-${Date.now()}-${Math.floor(itemsTotal)}`) çakışmaya
-- kapalı DEĞİL → yazıcı `ON CONFLICT DO NOTHING` kullanır, throw etmez.
CREATE UNIQUE INDEX IF NOT EXISTS "odeme_girisimleri_saglayici_referans_uniq"
  ON "odeme_girisimleri" ("saglayici", "referans");
--> statement-breakpoint
-- İyzico callback'i conversationId'yi GERİ GETİRMİYOR (tek taşıyıcı `?draft=`),
-- bu yüzden satır eşlemesi jeton tutmazsa buradan yapılır.
CREATE INDEX IF NOT EXISTS "odeme_girisimleri_saglayici_draft_idx"
  ON "odeme_girisimleri" ("saglayici", "draft_id");
--> statement-breakpoint
-- Mutabakatın açık satır taraması (her yaştan takip + kapanış tespiti).
CREATE INDEX IF NOT EXISTS "odeme_girisimleri_acik_idx"
  ON "odeme_girisimleri" ("durum", "created_at") WHERE "kapandi_at" IS NULL;
--> statement-breakpoint
-- Saklama (temizlik) taraması — henüz anonimleştirilmemiş satırlar.
CREATE INDEX IF NOT EXISTS "odeme_girisimleri_temizlik_idx"
  ON "odeme_girisimleri" ("created_at") WHERE "kisisel_veri_silindi_at" IS NULL;
