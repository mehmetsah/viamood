# #996132 · Ürün detayda alt nav gizlenir + çerez bandı çakışması — BASIM KANITI

**Durum: ✅ CANLIDA** (Yunus «canlıya bas» dedi, 2 Ara).

| | |
|---|---|
| **Canlı tema** | ✅ **195348856964** · `ON-KAPI OK` (canlı = ÖNCESİ doğrulandı) · `PUT 200` + `GET-BACK OK` |
| **PR** | **#56** — <https://github.com/mehmetsah/viamood/pull/56> · CI `verify` **yeşil** · merge commit **`f594823`** · dal **silinmedi** |
| **Deploy** | ✅ `af6b942 → f594823` · 29 göç · `tsc` temiz · build OK · **«deploy BİTTİ (başarılı)» 19:25:53** · pm2 `viamood-web` **online**, restart 10, **unstable 0** · `hesap.viamood.com.tr` **200** · `viamood.com.tr/` **200** · `/pages/odeme` **200** |
| Önizleme teması | **198424494212** — `996132 mobil serit ONIZLEME (Yunus)` (duruyor) |
| Önizleme (ürün, mobil) | <https://viamood.com.tr/products/etiketli-18li-antrasit-ekonomik-kirilmaz-saklama-kabi-seti-x6-175-12-05-lt?preview_theme_id=198424494212> |
| Önizleme (koleksiyon) | <https://viamood.com.tr/collections/cok-satanlar-1?preview_theme_id=198424494212> |
| Önizleme (anasayfa) | <https://viamood.com.tr/?preview_theme_id=198424494212> |
| Eski önizleme 198414991492 | ✅ **ÖNCESİ'ne döndürüldü** — bayat sürüm kalmadı |
| Çivi | `tests/996132-mobil-serit-olcu.mjs` — **264/264 yeşil**, hiç ağ isteği yok |
| Ekran görüntüleri | `C:/Projeler/viamood-notlar/996132-ekran-ONIZLEME/` |
| **Geri alma (CANLI)** | `python tema-yamalari/yerel-bas.py 996132-mobil-serit KIP=GERI TEMA_ID=195348856964` |

## Kapsam (Yunus, 2 Ara — iki düzeltmeden sonraki hâli)

> *«Asıl istek yalnız şu: ürün detay sayfasında alttaki menü barı gizlensin.
> **Başka tasarım değişikliği YOK.** Şerit davranışı da canlıdaki gibi olsun.»*

| | |
|---|---|
| ✅ Yapılan | Ürün detayda `.vm-bottom-nav` gizlenir (şerit olsun olmasın) · **şerit yokken** altta boşluk kalmaz (`padding-bottom: 0`) · **şerit çıkınca** alt boşluk ölçülen şerit bandına eşitlenir (içerik şeridin altında kalmaz) ve şerit ekranın en altına iner · çerez bandı ve `#wa-fab` **yalnız şerit varken** şeridin üstüne alınır |
| ❌ **Kaldırılan kararlar** | ① Şeride WhatsApp düğmesi (`.via-wa-serit`, `grid-template-areas`) · ② `#wa-fab { display:none }` · ③ **«şerit mobilde her zaman görünür»** — şerit bugünkü gibi `data-stuck` ile çıkıp giriyor |
| 🔒 Dokunulmayan | Şeridin tasarımı · şeridin **görünürlük geçişi** (`opacity`/`transform`/`transition`) · `#wa-fab`'ın biçimi · çerez bandının görünümü · 996126 (≥750px) bloğu · `theme.liquid` |

## Niçin — ölçülen iki hata

**① Çerez bandı sabit «Sepete ekle»yi kapatıyor.** Taze (çerezi onaylamamış) oturumda — yani
**ilk kez gelen her ziyaretçide** — şerit çıktığı an düğmenin merkezindeki vuruş hedefi bandın «Kabul Et»i.

**② Alt nav şeridi 64 px yukarı itiyor** ve ürün detayda altta iki ayrı sabit katman üst üste duruyor.

## 🔴 Plandaki iki iddia ölçümle DÜZELTİLDİ

| Plandaki iddia | Ölçüm | Pakette ne yapıldı |
|---|---|---|
| «**1280 px'te sorun yok**» | ❌ **Yanlış.** 1280 px'te şerit çıkınca **«Hemen al»ın merkezi `button#vmCcAccept`** | Bant düzeltmesi **masaüstüne de uzatıldı** — yalnız şerit yapışıkken |
| Şerit kuralında «`transform: none`» | ❌ **Yanlış.** Şerit `left:50%` ile ortalanıyor | Konusuz kaldı: paket şeridin `transform`una **hiç dokunmuyor** (makine kapısı) |

**Ek sağlamlık (planda yoktu):** `data-stuck` kapılı üç kural **stok koşulunu da** taşıyor.
Tükenmiş varyantta şerit `display:none` olduğu için ölçülen bant **0** döner ve alt boşluk 0'a
düşerdi — nav duruyorken içeriğin altını kapatırdı. **Çivi bunu ölçerek yakaladı.**

## WhatsApp numarası

Şeride WhatsApp eklenmediği için pakette numara **hiç geçmiyor** (`wa.me` dahil).
Makineyle sınanan kapı: eklenen metinde **7+ haneli yeni rakam dizisi 0**, `wa.me` **0**.
Temanın kendi WhatsApp balonu numarasını bugünkü kaynağından alıyor
(`sections/footer-group.json:67` → `sections/whatsapp-sticky.liquid:8,13`) ve **dokunulmadı**.

## Paket — iki dosya, tek blok + tek çapa

| Dosya | md5 ÖNCESİ → SONRASI | Bayt | Satır |
|---|---|---|---|
| `assets/via-product-overrides.css` | `ecd8e2b0daff6e8e90939163c6c529a1` → **`33111f826a8dee983aa3ff1b439f1d7f`** | 55 205 → **59 739** | 650 → 707 |
| `sections/product-information.liquid` | `b6bb7d59d6c8f30eb8eacb89ac6a1f62` → **`15a3b485a96d4e1429baa0cbaacec1e3`** | 14 348 → **17 361** | 529 → 597 |

**CSS — dosyanın SONUNA tek blok** (kapı: `SONRASI == ONCESI + BLOK`, bayt bayt).
Kısaltılmış kurallar (`Ü` = `main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]`):

| # | Koşul | Kural | Ezdiği mevcut değer |
|---|---|---|---|
| 1 | `body:has(Ü)` | `nav.vm-bottom-nav { display: none }` | — |
| 2 | `body:has(Ü)` | `.vm-search { bottom: 0 }` | via-mobile-bottom-nav.liquid:85 (64px) |
| 3 | `body:has(Ü)` | `body { padding-bottom: 0 }` | via-mobile-app.css:32 (70px) |
| 4 | `body:has(Ü)` | `.sticky-add-to-cart__bar { bottom: env(safe-area) }` | :1092 (`calc(64px + safe-area)`) |
| 5 | `body:has(Ü .bar[data-stuck="true"])` | `body { padding-bottom: var(--vm-serit-ust) }` | 3. kuralı ezer (daha özgül + sonra) |
| 6 | `body:has(Ü .bar[data-stuck="true"])` | `#vm-cookie { bottom: calc(--vm-serit-ust + 12px) }` | via-cookie-consent.liquid:3,10 |
| 7 | `body:has(Ü .bar[data-stuck="true"])` | `#wa-fab { bottom: calc(max(--vm-serit-ust, --vm-bant-ust) + 12px) }` | :1118 (sabit 200px, aynı koşul) |
| 8 | ≥750px, aynı koşul | `#vm-cookie` şeridin üstüne | — |

**Şerit yokken yalnız 1-4 çalışır** → nav gizli, altta boşluk 0, bant ve balon **bugünkü yerlerinde**.

**Liquid — tek çapa:** `</sticky-add-to-cart>` sonrasına **ölçüm betiği**. Değer uydurmaz:
bir öğenin ekranın altında kapladığı bant = `offsetHeight + hesaplanan bottom`.
`getBoundingClientRect()` **bilerek kullanılmadı** — şerit gizliyken tema onu ekranın altına
çeviriyor (`translateY(calc(100% + 40px))`), rect ölçümü 0 döner ve şerit çıktığı anda değer
0,3 sn boyunca yanlış kalırdı. Güncelleme: `ResizeObserver` + `MutationObserver`
(şeritte `data-stuck`, bantta `class/style/hidden`) + `transitionend` + `resize`/`orientationchange`
+ `DOMContentLoaded`/`load` (bant belgenin **sonunda** render ediliyor).

## Kapılar

`yama.py`: dilim bayt bayt eşlikleri · **şeridin markup'ı BAYT BAYT aynı** · eklenen bloğun
**bütün CSS bildirimleri ayrıştırılıyor**, yalnız `{bottom, display, padding-bottom}` kümesine
izin var (kutu ölçüsü/yazı tipi/renk/ızgara girerse **DUR**) · bloğun içinde `opacity`,
`transform`, `pointer-events`, `visibility`, `animation`, `transition` geçmesi **YASAK**
(şeridin görünürlük davranışı değişmesin) · kapsam kapıları (`.via-wa-serit`,
`grid-template-areas`, `wa.me`, `#wa-fab{display:none}`) · yorumsuz seçici sayımları ·
betikte 16 yasaklı çağrının hiçbiri yok, tam **2** `setProperty`, `getBoundingClientRect` **0** ·
numara kapısı · CR 0 · yama **ikinci kez uygulanamıyor**.

## KURU

```
TEMA 195348856964 assets/via-product-overrides.css ecd8e2b0daff6e8e90939163c6c529a1
TEMA 195348856964 sections/product-information.liquid b6bb7d59d6c8f30eb8eacb89ac6a1f62
ON-KAPI OK (iki dosya) · KURU: PUT YOK
```

## Bağımsız taze GET (betiğin kendi GET-back'inden ayrı)

**Basımdan SONRA, canlı tema:**

| Dosya | md5 | Beklenen | CR | Bayt | Satır | Yerel `SONRASI/` ile bayt bayt |
|---|---|---|---|---|---|---|
| `via-product-overrides.css` | **`33111f826a8dee983aa3ff1b439f1d7f`** | SONRASI ✅ | 0 | 59 739 | 706 | **True** |
| `product-information.liquid` | **`15a3b485a96d4e1429baa0cbaacec1e3`** | SONRASI ✅ | 0 | 17 361 | 596 | **True** |

Sayım teyidi (yorumsuz): `--vm-serit-ust` CSS'te **4** / Liquid'de **1** · `--vm-bant-ust` **1/1** ·
`nav.vm-bottom-nav` **1** · `wa.me` **0/0**.

**Basımdan önce:** ÖNİZLEME 198424494212 = SONRASI · CANLI = ÖNCESİ (`ecd8e2b0`/`b6bb7d59`) ·
eski önizleme 198414991492 = ÖNCESİ.

## 390 px · iki durum · CANLI ↔ ÖNİZLEME (çerez bandı açık, banda tıklanmadı)

| Ölçüm | **SAYFA BAŞI** CANLI → ÖNİZ | **KAYDIRILMIŞ** CANLI → ÖNİZ |
|---|---|---|
| `data-stuck` | `false` → **`false`** | `true` → **`true`** |
| şerit opaklığı | 0 → **0** (görünmüyor) | 1 → **1** (görünüyor) |
| alt nav | açık → **gizli** | açık → **gizli** |
| `body` alt boşluk | 70px → **0px** | 70px → **114px** (= ölçülen bant) |
| şerit `bottom` | 64px → 0px | 64px → **0px** |
| çerez bandı | 72px → **72px** (aynı) | 72px → **126px** (114+12) |
| `#wa-fab` | 215px → **215px** (aynı) | 200px → **267px** (bant üstü+12) |
| `--vm-serit-ust` / `--vm-bant-ust` | — / — | **114px** / **255px** |

**Şeridin görünürlük davranışı değişmedi:** iki temada da sayfa başında opaklık 0, aşağı
kaydırınca 1 — aynı anda, aynı geçişle.

## Vuruş kanıtı — çerez bandı AÇIKKEN

| px | Durum | CANLI «Sepete ekle» | CANLI «Hemen al» | ÖNİZLEME sepet / hemen / «Kabul Et» / `#wa-fab` |
|---|---|---|---|---|
| 320–1280 | sayfa başı | şerit yok (ekran dışı) | şerit yok | — / — / ✅ / ✅ |
| 320 | kaydırılmış | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 390 | kaydırılmış | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 749 | kaydırılmış | açık | 🔴 `div` (bandın içi) | ✅ ✅ ✅ ✅ |
| **1280** | kaydırılmış | açık | 🔴 **`button#vmCcAccept`** | ✅ ✅ ✅ ✅ |

(360 ve 430 px, 320/390 ile birebir aynı.) Altı genişlikte de `#wa-fab`–şerit ve `#wa-fab`–bant
**kesişme alanı 0**, şeritte WhatsApp **yok**, fiyat kırpılması **0**, yatay taşma **0**.

## Şeridin tasarımı DEĞİŞMEDİ — kutu ölçüleri CANLI ↔ ÖNİZLEME (kaydırılmış)

| px | şerit | görsel | ad | fiyat | Hemen al | sepet | kargo satırı |
|---|---|---|---|---|---|---|---|
| 320 | 320×114 | — (tema ≤359 kuralı) | 136×20 | 136×21 | 92×52 | 52×52 | 296×18 |
| 360 | 360×114 | 52×52 | 104×20 | 104×21 | 92×52 | 52×52 | 336×18 |
| 390 | 390×114 | 52×52 | 134×20 | 134×21 | 92×52 | 52×52 | 366×18 |
| 430 | 430×114 | 52×52 | 174×20 | 174×21 | 92×52 | 52×52 | 406×18 |
| 749 | 749×114 | 52×52 | 493×20 | 493×21 | 92×52 | 52×52 | 725×18 |
| 1280 | 1088×131 | 65×65 | 559×20 | 559×21 | 176×52 | 176×52 | 1024×18 |

**Her hücre iki tarafta birebir aynı.** `#wa-fab` biçimi de aynı: mobil 52×52,
masaüstü 60×60, `border-radius 50%`, `#25D366`.

## Ürün dışı sayfalar — 390 px'te CANLI ile BİREBİR

| Sayfa | nav | `#wa-fab` | `body` alt boşluk | çerez bandı |
|---|---|---|---|---|
| koleksiyon | açık = açık | 215px = 215px | 70px = 70px | 72px = 72px |
| anasayfa | açık = açık | 215px = 215px | 70px = 70px | 72px = 72px |

## Çivi — `tests/996132-mobil-serit-olcu.mjs` · **264/264 yeşil**, hiç ağ isteği yok

- **A + A2 — paket bütünlüğü:** md5'ler, bayt/satır farkları, CR 0, dilim eşlikleri,
  **şerit markup'ı bayt bayt**, 996126 bloğu, renk kümesi, **bildirim kümesi kapısı**,
  **görünürlük özellikleri yasağı**, `data-stuck` kapılı kuralların hepsinin stok koşulu
  taşıdığı, kapsam kapıları, yasaklı çağrılar, `getBoundingClientRect` kullanılmadığı,
  belge sonu beklemesi.
- **B — gerçek kaskad, sentetik sayfa (route-fulfill, ağ yok):** CSS sırası değişkenler →
  bölümün `{% stylesheet %}`'i → `REFERANS/kaskad-alinti.css` (canlı alıntılar) → paket CSS'i.
  Betik SONRASI liquid'den **sökülür**.
  - **B1** şerit görünürken altı genişlikte ÖNCESİ negatif + SONRASI pozitif vuruş kanıtı,
    `#wa-fab` kesişme alanı 0, **şerit kutuları ÖNCESİ ile aynı ölçüde**,
  - **B2** nav / `#wa-fab` / `.vm-search` / `body` / bant + koleksiyon ve **tükenmiş varyant**
    (şerit yapışık olsa bile alt boşluk 70px) negatif kanıtları,
  - **B2b** **sayfa başı (`data-stuck="false"`)**: şerit opaklığı 0 ve gizleme çevrimi ÖNCESİ
    ile aynı, nav gizli, alt boşluk **0**, bant ve `#wa-fab` **ÖNCESİ ile birebir**,
  - **B3** `#wa-fab` konumu: bant açıkken bandın üstü, bant yokken şeridin üstü, şerit
    yokken temanın kendi yerinde,
  - **B4** 1280'de yedi kutu birebir aynı; şerit yapışıkken tek fark bandın yeri, şerit
    yokken **hiçbir fark yok**.

## Ekran görüntüleri — `C:/Projeler/viamood-notlar/996132-ekran-ONIZLEME/`

- **`YANYANA-0390px-urun-bas.png`** — sayfa başı, CANLI | ÖNİZLEME
- **`YANYANA-0390px-urun-kaydir.png`** — aşağı kaydırılmış, CANLI | ÖNİZLEME
- **`YANYANA-0390px-koleksiyon.png`** · **`YANYANA-0390px-anasayfa.png`**
- `CANLI-<320|360|390|430|749|1280>px-urun-bas.png` / `-kaydir.png` ve `ONIZLEME-…` eşleri.

## Not — 1280 px'te `#wa-fab`

Şerit yapışıkken balon 151 → 298 px'e çıkıyor. Bu paketin **masaüstü `#wa-fab` kuralı yok**;
temanın **kendi JS'i** (`sections/whatsapp-sticky.liquid:273-290`) balonu çerez bandının
üstünde tutuyor ve bandı ölçerek konumluyor — bant yukarı alınınca balon da onu izledi.
Bant kapanınca tema o satır içi değeri **kendisi siliyor**. Şerit yokken 1280'de **hiçbir
fark yok** (ölçüldü).

## ✅ CANLIDA ÖLÇÜM — düz URL, `Shopify.theme.id` = **195348856964** (14 ölçüm)

Her ölçüm taze bağlamda, **çerez bandı açıkken**; banda **tıklanmadı**, onay çerezi
**yazılmadı**, sepete **eklenmedi**.

**390 px, iki durum — basımdan önce → sonra:**

| Ölçüm | Sayfa başı | Aşağı kaydırılmış |
|---|---|---|
| `data-stuck` / şerit opaklığı | `false` / **0** | `true` / **1** |
| alt nav | açık → **gizli** | açık → **gizli** |
| `body` alt boşluk | 70px → **0px** | 70px → **114px** |
| şerit `bottom` | 64px → 0px | 64px → **0px** |
| çerez bandı | 72px → **72px** | 72px → **126px** |
| `#wa-fab` | 215px → **215px** | 200px → **267px** |
| **Önizlemede ölçülenle aynı mı** | ✅ **evet** | ✅ **evet** |

**Vuruş kanıtı (kaydırılmış, bant açık) — altı genişlikte:**

| px | ÖNCE «Sepete ekle» | ÖNCE «Hemen al» | ŞİMDİ sepet / hemen / «Kabul Et» / `#wa-fab` |
|---|---|---|---|
| 320 | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 360 | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 390 | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 430 | 🔴 `button#vmCcAccept` | 🔴 `div.vm-cc-row` | ✅ ✅ ✅ ✅ |
| 749 | açık | 🔴 `div` (bandın içi) | ✅ ✅ ✅ ✅ |
| **1280** | açık | 🔴 **`button#vmCcAccept`** | ✅ ✅ ✅ ✅ |

Altı genişlikte de `#wa-fab`–şerit ve `#wa-fab`–bant **kesişme alanı 0**, şeritte WhatsApp
**yok**, fiyat kırpılması **0**, yatay taşma **0**.

**Sayfa başı — bant ve balon bugünkü yerinde (dört genişlik):**

| px | çerez bandı | `#wa-fab` | `body` alt boşluk | alt nav |
|---|---|---|---|---|
| 320 | 72px → **72px** | 235px → **235px** | 70px → **0px** | açık → **gizli** |
| 390 | 72px → **72px** | 215px → **215px** | 70px → **0px** | açık → **gizli** |
| 749 | 16px → **16px** | 159px → **159px** | 70px → **0px** | açık → **gizli** |
| 1280 | 16px → **16px** | 151px → **151px** | 0px → 0px | — |

**Şeridin tasarımı — basımdan önce ↔ sonra, altı genişlikte yedi kutu da BİREBİR AYNI.**

**Ürün dışı sayfalar 390 px — basımdan önceyle BİREBİR:** koleksiyon ve anasayfa,
nav açık · `#wa-fab` 215px · `body` 70px · bant 72px.

Ekranlar: `C:/Projeler/viamood-notlar/996132-ekran-CANLI/` (14 PNG).

## Yapılmayanlar

Çerez bandına **tıklanmadı**, onay çerezi
**yazılmadı** · sepete **eklenmedi**, hiçbir bağlantı **açılmadı** · Shopify admin ve Meta
panellerine **girilmedi** · Admin API'de tema varlığı dışında **hiçbir yazma** · `.env.local`
**okunmadı**, yalnız alt sürece ortam değişkeni olarak yüklendi.

**Geri alma (CANLI):**
`python tema-yamalari/yerel-bas.py 996132-mobil-serit KIP=GERI TEMA_ID=195348856964`
— iki dosyayı da `ONCESI`'ne döndürür. Önizleme teması 198424494212 ayrıca duruyor.
