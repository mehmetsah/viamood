# 996129 · «Sepete ekle» düğmesinin ortasındaki görünmez katman — BASIM KANITI

> **DURUM: CANLIDA** (1 Ara). Yunus «canlıya bas» dedi; canlı tema **195348856964** güncellendi.
> Önizleme teması 198384910468 ayrıca duruyor. Canlı ölçüm ve geri alma § 11'de.

| | |
|---|---|
| **İş** | Madde 3 — `.add-to-cart__added { pointer-events: none; }` |
| **Paket** | `tema-yamalari/996129-atc-katman/` |
| **Dosya** | `assets/via-product-overrides.css` — **tek dosya, tek çapa** (dosyanın SONUNA eklenir) |
| **Boyut** | 53 763 → **55 205** bayt (+1 442 bayt: 16 satır yorum + 1 kural) |
| **md5** | `b528f2bbc1a697289f96dbccbcd3cc97` → **`ecd8e2b0daff6e8e90939163c6c529a1`** |
| **Çivi** | `tests/996129-atc-katman-olcu.mjs` — **80/80 yeşil** |
| **KURU** | `ON-KAPI OK`, **PUT yok** |
| **Önizleme** | tema **198384910468** · rol UNPUBLISHED |
| **Canlı** | ✅ tema **195348856964** · ON-KAPI canlının ÖNCESİ olduğunu doğruladı · `PUT 200` + `GET-BACK OK` · bağımsız taze GET: `ecd8e2b0` = **SONRASI**, yerel `SONRASI/` ile bayt bayt aynı, CR 0 |
| **Geri alma (canlı)** | `python tema-yamalari/yerel-bas.py 996129-atc-katman KIP=GERI TEMA_ID=195348856964` |

**Önizleme bağlantıları**

- Ürün: <https://viamood.com.tr/products/etiketli-18li-antrasit-ekonomik-kirilmaz-saklama-kabi-seti-x6-175-12-05-lt?preview_theme_id=198384910468>
- Koleksiyon: <https://viamood.com.tr/collections/cok-satanlar-1?preview_theme_id=198384910468>

---

## 1. Kök sebep (canlı ölçüm)

`document.elementFromPoint(düğme merkezi)` düğmeyi değil **`span.add-to-cart__added`**'ı
döndürüyordu. Katman `assets/base.css:4085`'te tanımlı; `position:absolute`, `top/left:50%`,
`translate:-50% -50%`, **32×32**, `opacity:1`, `visibility:visible` — ve **`pointer-events`
ayarı YOK** (yani `auto`). İçindeki SVG `opacity:0`, yani katman **göze görünmez ama tıklama
alıyor** (ölçüldü: `svgOpaklik: 0`, `katmanOpaklik: 1`).

Gerçek kullanıcı tıklaması düğmeye baloncuklandığı için **site çalışıyor**. Bozuk olan akış
değil, **vuruş hedefi**: tıklanan öğeyi `elementFromPoint` ile bulup seçici üreten araçlar
(Meta Event Setup Tool, GTM tıklama tetikleyicileri, Hotjar, Clarity) ellerine metinsiz,
href'siz bir `<span>` geçtiği için «Sepete ekle»yi bağlayamıyor.

## 2. Basım öncesi iki kapı (yalnız GET)

| Kapı | Sonuç |
|---|---|
| **Canlı taban tazeliği** | canlı md5 = `b528f2bb…` = **ONCESI** · CR 0 · seçici 0 · `pointer-events` 3 · `!important` 371\* · `@media` 17 · `\n` ile bitiyor |
| **JS dinleyici kapısı** | Temadaki **500 varlığın 362'si** (tüm `.js`, `.liquid`, `.css`) tarandı, **0 okunamayan**, **0 `.min.js`**. `add-to-cart__added` yalnız **3 dosyada**: `assets/base.css` (CSS seçici ×3), `sections/product-information.liquid` (markup), `snippets/add-to-cart-button.liquid` (markup). **Hiçbir JS dosyasında geçmiyor** → katmana bağlı click/pointer dinleyicisi **yok**, `pointer-events:none` hiçbir davranışı kırmıyor. Markup'ta olay bağı **düğmede**: `on:click="/handleClick"` |

\* ham sayım; yorumlar söküldüğünde 359 (çivi ve teyit yorumsuz sayar).

## 3. Yama kapıları (`yama.py`)

`s == v + BLOK` bayt bayt · uzunluk ve satır farkı tam blok kadar · seçici **1 kez** ·
`pointer-events` **+1** · `{`/`}` **+1** · `@media` sabit · `!important` sabit ve kuralda yok ·
renk kümesi sabit · kural birebir · CR yok · yama ikinci kez uygulanamaz.

> **Düzeltme (1 Ara):** sayım kapıları ilk koşuda kırmızı yandı — eklenen bloğun **açıklama
> yorumu** seçici adını ve `pointer-events` sözcüğünü metin olarak içeriyor, sayım onları da
> saydı. Kapılar artık **CSS yorumları sökülerek** ölçüyor (`_yorumsuz()`), renk kapısındaki
> yerleşik kalıbın aynısı.

## 4. Çivi — `tests/996129-atc-katman-olcu.mjs` · **80/80 yeşil**

Gerçek tarayıcıda, gerçek `base.css` alıntısı ve gerçek düğme markup'ı ile
(`REFERANS/` klasöründen; elle kopyalanmadı), **3 düğme boyu × 2 görünüm genişliği**:

| Ölçüm | ÖNCESİ | SONRASI |
|---|---|---|
| vuruş hedefi | katman alt ağacı | **düğmenin kendisi** |
| katman `pointer-events` | `auto` | **`none`** |
| çocuk `.add-to-cart__added-icon` | `auto` | **`none`** (miras, kendi değeri yok) |
| katman kutusu | 32×32, sapma 0,0 | **aynı** |
| değişen hesaplanmış özellik | — | **yalnız `pointer-events`** (16 özellik karşılaştırıldı) |
| onay animasyonu (`atc-slide`) | çalışıyor | **çalışıyor** |

> **Düzeltme (1 Ara):** çivinin «sıra ters çevrilince kural kaybeder» bölümü de kırmızı yandı
> ve **iddia yanlış çıktı**: base.css bu seçiciye `pointer-events` **hiç atamıyor**, yani
> çakışacak bir rakip bildirim yok. Kural bu yüzden **sıradan bağımsız** uygulanıyor — çivi
> şimdi bunu ölçüyor. `!important`'ın gereksizliğinin asıl sebebi budur. (Canlı yükleme sırası
> ayrıca lehimize: `snippets/stylesheets.liquid:2` → `base.css`, `layout/theme.liquid:56` →
> `via-product-overrides.css`.)

## 5. Bağımsız teyit (taze GET, `bas.py`'nin GET-back'inden ayrı)

| Tema | md5 | Durum |
|---|---|---|
| **CANLI** 195348856964 | `b528f2bb…` | **ONCESI** · kural yok · yerel `ONCESI/` ile **bayt bayt aynı** |
| **ÖNİZLEME** 198384910468 | `ecd8e2b0…` | **SONRASI** · kural var · seçici 1 · `pointer-events` 4 · `!important` 359 → **359** · CR 0 · yerel `SONRASI/` ile **bayt bayt aynı** |

## 6. Gerçek sayfa ölçümü — vuruş hedefi

Playwright, Chrome, 1280 **ve** 390 px. İzleyici istekleri (`facebook.com/tr`,
GA4 `collect`) sayılıp **engellendi** → Meta'ya/Google'a veri gitmedi.

**ÖNCESİ (canlı tema 195348856964, salt okuma, tıklama yok)**

| Yer | 1280 | 390 |
|---|---|---|
| Ana «Sepete ekle» | 191×52 · vuruş **`span.add-to-cart__added`** · katman PE `auto` · sapma 0,0 | 149×52 · aynı |
| Sabit şerit düğmesi | 176×52 · vuruş `span.add-to-cart__added` | 52×52 · vuruş **`button.vm-cc-accept`** (çerez bandı kaplıyor — bkz. 9) |

**SONRASI (önizleme teması 198384910468)**

| Yer | 1280 | 390 |
|---|---|---|
| Ana «Sepete ekle» | 191×52 · vuruş **`span`** (etiket metni) · katman PE **`none`** · ikon PE `none` | 149×52 · aynı |
| Vuruş zinciri | `span < span < span.add-to-cart-text__content < span.add-to-cart-text < button.add-to-cart-button` | aynı |
| `closest('button')` = düğme | **✔** | **✔** |
| Katman alt ağacında mı | **hayır** | **hayır** |
| Katman kutusu / opaklık / görünürlük | 32×32 · 1 · visible (**değişmedi**) | aynı |
| Sabit şerit (çerez bandı ölçüm için gizliyken) | vuruş `span.add-to-cart-text` ✔ | vuruş `span.add-to-cart-text` ✔ |

→ **Araç artık düğmenin içindeki metin öğesini görüyor**; `closest('button')` düğmeyi veriyor.

## 7. Olay sayımı — AddToCart **tam 1 kez**

**Niçin canlı sayfada ve enjeksiyonla:** Shopify'ın Web Pixel'i tema **önizlemesinde
çalışmıyor** (önizlemede tıklama sepete ürün ekledi ama tek bir `fbq`/piksel olayı üretilmedi).
Bu yüzden ÖNCESİ/SONRASI karşılaştırması **canlı sayfada**, yama yalnız **tarayıcıya enjekte
edilerek** (`<style>.add-to-cart__added{pointer-events:none}</style>`) yapıldı — canlı temaya
hiçbir şey yazılmadan, aynı piksel ve aynı JS ile.

| Katman | ÖNCESİ | SONRASI |
|---|---|---|
| `/cart/add` isteği | **1 POST** | **1 POST** |
| Sepet | 0 → **1** (varyant 51835342291076, 490,00 TL) | 0 → **1** (aynı) |
| **`fbq` AddToCart çağrısı** | **1** | **1** |
| Çağrının yükü | `trackShopify 1355197119331444 AddToCart` · `value: 490` · `currency: TRY` · `eventID: sh-…` | **aynı** |
| `dataLayer` (GTM/GA4) `add_to_cart` | **0** (yalnız `gtm.js`/`gtm.dom`/`gtm.load`) | **0** |
| GA4 `collect` | 0 | 0 |

Her ikisi de 1280 **ve** 390 px'te ayrı ayrı ölçüldü — dördünde de **tam 1**.
**Sonuç: kural olay sayısını değiştirmiyor; çift sayım yok.**

> **Dürüstlük notu:** `facebook.com/tr` **ağ isteği** bu otomatik tarayıcıda hiç gözlenmedi —
> sayfa yüklemesinde PageView bile. Onay kapısı sebep **değil** (`Shopify.customerPrivacy`:
> `pazarlama: true`, `onayGerekli: false`) ve `fbq` tanımlı, `init 1355197119331444` koşuyor.
> Olay Shopify'ın **piksel kum havuzundan** (`shopifySandboxContext`, `runtimeContext: OPEN`)
> gönderiliyor ve bu bağlamda ağ katmanında görünmüyor. Bu yüzden sayım, 29 Kas'ta da
> kullanılan ölçümle yapıldı: **`fbq` çağrı sayısı ve yükü.** Ağ beacon'u sayılamadı, sayıldığı
> yerde ise (`/cart/add`) sonuç yine tam 1.

**Sepet temizliği:** her ölçüm kendi geçici (çerezsiz) tarayıcı bağlamında koştu, sonunda
`/cart/clear.js` çağrıldı. Sipariş oluşmadı, stok düşmedi, ödeme formu gönderilmedi.

## 8. Görsel etki — SIFIR

Aynı canlı sayfada, aynı bağlamda, yalnız enjeksiyon farkıyla düğme kırpması:

| Genişlik | Fark |
|---|---|
| **390 px** | **bayt bayt aynı PNG** (`md5 ae08bdbb…`), 0 / 31 588 piksel farklı |
| **1280 px** | 5 721 / 40 492 piksel (%14,1), en büyük kanal farkı 22, kutu x 323–382 |

**1280'deki fark yamadan değil:** kontrol ölçümü (**enjeksiyon yok**, 1,2 s arayla iki kare)
**aynı kutuda** (x 323–382) **5 701 piksel / %14,08** fark verdi. Yani fark zamana bağlı sayfa
gürültüsü (düğmede `transition … 0.125s`, `.add-to-cart-text`'te `clip-path, opacity, filter,
translate … 0.26s`). Katmanın kendisi iki durumda da 32×32 · `opacity:1` · `visible`.

Ekran görüntüleri: `C:/Projeler/viamood-notlar/996129-ekran-ONIZLEME/`
(`ONCESI-canli-*`, `SONRASI-onizleme-*`, `AB-*`, `KONTROL-*`, `AB-1280-FARK.png`).

## 9. Yan bulgular (bu yamadan BAĞIMSIZ — yalnız rapor)

1. **390 px'te çerez bandı, sabit şeritteki «Sepete ekle»nin tam ortasını kapatıyor.**
   `elementsFromPoint` yığını: `button.vm-cc-accept` > `div.vm-cc-row` > `div.is-on` >
   **`span.add-to-cart__added`**. Yani ziyaretçinin o düğmeye ilk dokunuşu **çerez bandının
   «kabul» düğmesine** gidiyor. Bu yamanın konusu değil (bant z-index 99990, şerit 7) ve
   yamadan **önce de sonra da** aynı. Madde 4'te (mobil alt şerit) ele alınacak risk listesinde
   zaten yazılı. — **Ölçümde çerez bandı yalnız yalıtım için CSS ile gizlendi; tıklanmadı,
   onay verilmedi, çerez yazılmadı.**
2. Sabit şerit düğmesinde **`name="add"` yok** (`.sticky-add-to-cart__button`); ana düğmede var.
3. Bir ölçümde 1280 px'te sabit şeridin merkezine geçici olarak bir **`iframe`** düştü; tekrar
   ölçümde yığın temizdi (sonradan yüklenen üçüncü taraf bileşeni). Aralıklı, bu işle ilgisiz.
4. `.svg-wrapper` zaten `pointer-events:none` taşıyor — bu yüzden canlıda vuruş hedefi ikon
   değil **ebeveyn katman**. Çivinin fikstüründe ikon hedefe düşüyordu; yani fikstür gerçeğe
   göre biraz daha zorlayıcı.
5. `data-add-to-cart-animation="true"` (ayar açık) ama ölçümlerde `data-added="true"` yakalanamadı
   (100 ms aralıkla 3 s boyunca). **Yamadan önce de sonra da aynı** → gerileme değil.

## 10. Yapılmayanlar

Canlı temaya yazma **yok** · dal/commit/PR **yok** · Shopify admin ve Meta panellerine
**girilmedi**, Event Setup Tool'da olay **kurulmadı** · Admin API'de tema varlığı PUT'u dışında
**hiçbir yazma** · sipariş/taslak oluşturma, ödeme formu gönderme, kart bilgisi girme **yok** ·
gerçek piksele AddToCart **gönderilmedi** · çerez/onay bandı **tıklanmadı** · `.env.local`
okunmadı, yalnız alt sürece ortam değişkeni olarak yüklendi.

---

## 11. CANLIYA BASIM (1 Ara)

| Adım | Sonuç |
|---|---|
| Basım öncesi bağımsız GET | canlı md5 `b528f2bb…` = **ONCESI**, kural yok |
| `KIP=CANLI CANLI_ONAY=996129-yunus --canliya-bas` | `ON-KAPI OK` → **`PUT 200`** → **`GET-BACK OK`** |
| Basım sonrası bağımsız taze GET | canlı md5 **`ecd8e2b0…` = SONRASI** · 55 205 bayt · CR 0 · seçici 1 · `pointer-events` 4 · `!important` **359** · yerel `SONRASI/` ile **bayt bayt aynı** |

### Canlıda ölçüm — düz URL (`preview_theme_id` YOK), tema doğrulandı: **195348856964**

| Yer | 1280 px | 390 px |
|---|---|---|
| Ana «Sepete ekle» | 191×52 · vuruş **`span`** (etiket metni) · katmanda **hayır** · `closest('button')` = düğme ✔ | 149×52 · aynı |
| Katman `pointer-events` / ikon | **`none` / `none`** | **`none` / `none`** |
| Katman kutusu / opaklık | 32×32 · sapma 0,0 · `opacity 1` · `visible` (**değişmedi**) | aynı |
| Sabit şerit düğmesi | 176×52 · vuruş **`span`** ✔ | 52×52 · çerez bandı gizliyken vuruş **`span.add-to-cart-text`** ✔ · bant açıkken `button.vm-cc-accept` (bkz. § 9.1) |

### Canlıda olay sayımı — dört koşu, hepsinde **tam 1**

| Ölçüm | 1280 px | 390 px |
|---|---|---|
| `/cart/add` | 1 POST | 1 POST |
| Sepet | 0 → 1 (varyant 51835342291076) | 0 → 1 |
| **`fbq` AddToCart çağrısı** | **1** · `value 490` · `TRY` | **1** · `value 490` · `TRY` |
| GTM `dataLayer` `add_to_cart` | 0 | 0 |

(İki ayrı tarayıcı bağlamı × iki genişlik = 4 koşu; `facebook.com/tr` ve GA4 `collect`
istekleri yine sayılıp **engellendi**, sepetler `/cart/clear.js` ile boşaltıldı.)

Ekran görüntüleri: `C:/Projeler/viamood-notlar/996129-ekran-CANLI/`
(önizleme ve A/B kareleri `…/996129-ekran-ONIZLEME/`).
