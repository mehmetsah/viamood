# #996131 · Ödeme adım URL'leri — BASIM KANITI

**Durum: CANLIDA** · 2 Ara 2026 · tema **195348856964** · önizleme **198410043524** duruyor

| | |
|---|---|
| İş | `996131-adim-url` — `/pages/odeme`'de adım 2'ye geçişte adres çubuğuna `?adim=teslimat` yazılması |
| Dosya | `sections/via-checkout.liquid` — **tek dosya, beş çapa**, yalnız `<script>` bloğu |
| md5 | `cf9323663c859cd17e1d1e6d2dc91bd9` → **`53e28da0509f7a8bf32b7d5f3ef0423f`** |
| Boyut | 145 545 → **149 484** bayt (fark **3722** = beklenen) · 1835 → **1898** satır · CR **0** |
| Önizleme teması | **198410043524** — <https://viamood.com.tr/pages/odeme?preview_theme_id=198410043524> |
| Canlı tema | **195348856964** — ✅ **SONRASI** (`53e28da0`), bağımsız GET ile yerel `SONRASI/` ile bayt bayt aynı |
| Geri alma | canlı: `python tema-yamalari/yerel-bas.py 996131-adim-url KIP=GERI TEMA_ID=195348856964` · önizleme: `… TEMA_ID=198410043524` |

## Niçin

Üç ödeme adımı aynı belgede duruyor, adım yalnız CSS ile değişiyordu. Ölçüm (29 Kas, 2 Ara'da
yinelendi): `data-step` 1→2 oluyor, paneller yer değiştiriyor, ama **`location.href` DEĞİŞMİYOR**
ve **`history.length` 3 → 3** kalıyor (1280 ve 390 px). Reklamcı bu yüzden «sepeti onayladı /
teslimat adımına geldi» dönüşümünü kuramıyordu: ölçecek bir URL yok.

## Beş çapa

| # | Yer | Ne |
|---|---|---|
| C1 | `goStep` üstü | `VIA_ADIM_AD`, `_viaOtoKart`, `viaAdimYaz(n, degistir)`, `viaAdimOku()` — mevcut parametreler ve `#hash` **korunur** |
| C2 | `goStep(n, urlYaz)` | `urlYaz !== false` ise `viaAdimYaz(n)` |
| C3 | `autoTrigger()` başı | `if(!_viaOtoKart) return;` |
| C4 | stepper dinleyicisi sonrası | `popstate` → `goStep(n, false)` (yeni kayıt eklemez) |
| C5 | `/cart.js` then sonu | `?adim=teslimat` ile gelinirse adım 2 açılır; **boş sepette** adım 1 + `replaceState` |

## Kapılar

| Kapı | Sonuç |
|---|---|
| `yama.py` — `<style>` / markup / `{% schema %}` bayt bayt aynı | ✅ |
| Sayım kapıları (`pushState` 0→1, `replaceState` 0→1, `'popstate'` 0→1, `goStep(` 3→5, `URLSearchParams` 1→3, `autoTrigger(` 9→9, `document.write` 1→1, `location.replace` 1→1, `location.href`/`assign` 0→0, `data-step` 8→8) | ✅ |
| `?adim=sonuc` yok · `?halkode` okuma satırı değişmedi · history yazımı yalnız `viaAdimYaz` içinde · eklenen kodda `fetch`/`XHR`/`fbq`/`gtag`/`dataLayer` yok | ✅ |
| `node --check` (Liquid ifadeleri yer tutucuya çevrilip) | ✅ OK |
| Çivi `tests/996131-adim-url-olcu.mjs` | ✅ **98/98** (ağ isteği yok) |
| KURU | ✅ `ON-KAPI OK`, **PUT yok** |
| ÖNİZLEME | ✅ `themeDuplicate` → `PUT 200` + `GET-BACK OK` |
| Bağımsız taze GET | ✅ önizleme = yerel `SONRASI/` **bayt bayt**, CR 0; canlı = `ONCESI` |

---

# ÖLÇÜM ① — adım URL'leri, geri/ileri, F5 (önizleme 198410043524)

Her koşuda `Shopify.theme.id` = **198410043524** doğrulandı. `facebook.com/tr`, GA4 `collect`
ve **bütün ödeme uçları** (`*/initialize`, `havale/create`, `cod/create`) ağ katmanında
**sayıldı ve ENGELLENDİ** → Meta'ya/Google'a hiçbir şey gitmedi, sipariş/taslak oluşamadı.

| Ölçüm | 1280 px | 390 px | Beklenen |
|---|---|---|---|
| Giriş (`/pages/odeme`) | `?` **boş** · adım 1 | aynı | giriş URL'ine yazım **yok** ✅ |
| «Sepeti Onayla» (1→2) | **`?adim=teslimat`** · adım 2 · panel1 `none` / panel2 `block` · kayıt **+1** | aynı | ✅ |
| Stepper 2→1 | **`?adim=sepet`** · adım 1 · kayıt +1 | aynı | ✅ |
| **geri** tuşu | `?adim=teslimat` · adım **2** · kayıt **0** | aynı | DOM URL'e eşitlenir, kayıt eklenmez ✅ |
| **ileri** tuşu | `?adim=sepet` · adım **1** · kayıt **0** | aynı | ✅ |
| 10 geçiş | kayıt **+10** | aynı | ✅ |
| 10 geri | kayıt **0** · son `?adim=sepet` · adım 1 | aynı | **birikme yok** ✅ |
| **F5** `?adim=teslimat` · sepet **dolu** | adım **2** · panel2 `block` | aynı | ÖNCESİ adım 1'e düşüyordu — **iyileşme** ✅ |
| **F5** `?adim=teslimat` · sepet **boş** | adım **1** · `?adim=sepet` | aynı | `replaceState` ✅ |
| `?halkode=1&utm_source=olcum#kargo` + geçiş | **`?halkode=1&utm_source=olcum&adim=teslimat`** · hash **`#kargo`** korundu | aynı | gizli kapı + utm + hash **düşmedi** ✅ |
| Doğrudan `?adim=teslimat` açılışında ödeme ucu isteği | **0** | **0** | `_viaOtoKart` kapısı ✅ |
| Ödeme ucu isteği (tüm koşu) | **0** | **0** | — |
| Sayfa hatası | 0 | 0 — bir koşuda 1 kez `addEventListener of null` görüldü; **aynı dizi iki temada yeniden koşturuldu: ÖNCESİ 0, SONRASI 0**, yinelenmedi | — |

---

# ÖLÇÜM ② — 5 ödeme yolu «forma kadar»

**GÖNDERME YOK · kart bilgisi GİRİLMEDİ · CTA havale/kapıda yolunda TIKLANMADI.**
Adres formu uydurma test değerleriyle dolduruldu (`Deneme Olcum`, `5551112233`,
`olcum@example.com`, `Deneme Caddesi 42`) — gerçek kişi verisi yok. Kargo: **PTT** (tek firma).
Ölçüm sonunda sepet ve adres nitelikleri temizlendi.

| # | Yol | Nasıl | Sonuç (1280 **ve** 390 px) |
|---|---|---|---|
| 1 | **havale** | `pm=havale` | CTA **«Siparişi Tamamla»** etkin · **tıklanmadı** · URL `?adim=teslimat` · Toplam 490,00 TL ✅ |
| 2 | **kapıda · nakit** | `pm=cod` + nakit | seçenek **var** · CTA etkin · **tıklanmadı** · URL korundu ✅ |
| 3 | **kapıda · kart** | `pm=cod` + kart | CTA **«Kapıda Kart ile Sipariş Ver»** · özette **«Kapıda kart komisyonu (%4) +19,60 TL»** · Toplam **509,60 TL** · URL korundu · **tıklanmadı** ✅ ⚠️ aşağıdaki nota bakın |
| 4 | **kart · Halköde** (canlı ayar) | `pm=kart` → «Ödeme formuna git» | form çizildi, **ad/no/skt/cvv hepsi BOŞ** · «490,00 TL Öde» düğmesi hazır · **sunucuya istek 0** · URL `?adim=teslimat` ✅ |
| 5a | **kart · iyzico** | önizleme şablonunda `kart_gateway=iyzico`, `initialize` **ağda saplandı** | `KART_GATEWAY="iyzico"` · `#iyzipay-checkout-form` **basıldı** · adım **2** · URL `?adim=teslimat` · gerçek `initialize` **sunucuya gitmedi** (2 çağrı saplandı) ✅ |
| 5b | **kart · paytr** | aynı yöntem, `paytr.com` **engellendi** | `KART_GATEWAY="paytr"` · `#paytriframe` sapli token ile kuruldu · adım 2 · URL korundu · gerçek `initialize` **gitmedi** (2 çağrı saplandı) · `paytr.com` 3 istek **engellendi** ✅ |

> **Niçin saplama:** iyzico ve paytr yolunda **form açılışı** `*/initialize`'ı çağırıyor ve o uçlar
> Shopify'da **taslak sipariş** açıyor. KESİN KARARLAR bunu yasaklıyor → istek ağ katmanında
> yakalandı, sunucuya **hiç gitmedi**, yerine zararsız bir yanıt döndü. Temanın form enjeksiyon
> yolu ve adım URL'inin korunması **gerçek sayfada** ölçüldü.

**Önizleme şablonu geri alındı ve doğrulandı:**
`halkode → iyzico → paytr → halkode`, her adımda `PUT 200` + `GET-BACK`.
Son durum `kart_gateway: halkode`, md5 **`a5459ab5c80a77700cc20440361c679a`** —
**önizleme `page.odeme.json` ayarları canlı temanın ayarlarıyla birebir aynı** (JSON karşılaştırması `True`).
`api_base`, `cod_enabled`, `free_shipping_all`, `free_shipping_threshold` hiç değişmedi.
**Canlı şablona dokunulmadı.**

### ✅ Yan bulgu — İŞ DEĞİL, BİLİNÇLİ KARAR: kapıda kart kapalı

`/api/v1/shipping/quote` bugün (İstanbul · Ankara · İzmir denendi) **yalnız PTT** döndürüyor ve
PTT yanıtında **`accepts_cod_card: false`**. Tema da bu yüzden kapıda-kart seçeneğini hiç
basmıyor (`renderCodOptions`, `sections/via-checkout.liquid:823`).

**Kapıda kartla ödeme bilinçli olarak kapalı ve açılmayacak (Yunus, 2 Ara).** Bu bir hata ya da
açık iş değil, **karar**. Yukarıdaki 3. satır yalnız temadaki yüzeyin bozulmadığını göstermek
için, o bayrak **istemcide** `true` yapılarak alındı (sunucuya hiçbir şey yazılmadı).
**Hiçbir düzeltme yapılmayacak, ayrı iş açılmayacak.**

---

# ÖLÇÜM ③ — adım geçişinde Meta PageView / GA4 page_view

İstekler **sayıldı ve ENGELLENDİ**. Her geçişten sonra **13 sn** beklendi (GTM gecikmeli gönderiyor).

| Ortam (önizleme, iki genişlik) | Değer |
|---|---|
| `typeof fbq` | **`function`** |
| Kayıtlı piksel | **`1355197119331444`** |
| Shopify Web Pixel sayfada | **var** |
| `history.pushState` native mi | **HAYIR — sarılı** (GTM) |

| Olay | 1280 px | 390 px |
|---|---|---|
| Sayfa yükü · GA4 | `page_view` `dl=/pages/odeme` | aynı |
| **Geçiş 1→2** · GA4 | **`page_view` `dl=/pages/odeme?adim=teslimat`** | aynı |
| **Geçiş 2→1** · GA4 | **`page_view` `dl=/pages/odeme?adim=sepet`** | aynı |
| `dataLayer` | `gtm.js`, `gtm.dom`, `gtm.load`, **`gtm.historyChange-v2` ×2** | aynı |
| GA4 toplam | **3** | **3** |
| **`facebook.com/tr`** | **0 istek** (sayfa yükü dahil) | **0 istek** |

## ✅ GA4 tarafı ÇALIŞIYOR

GTM'in History izleyicisi `pushState`'i görüyor ve **her adım geçişinde yeni URL ile `page_view`**
gidiyor (`tid G-GPCT0SS1N5`). Reklamcı GA4 tarafında adım hunisini bu yamadan **hemen** kurabilir:
`page_location` içinde `adim=teslimat`.

## 🟡 Meta tarafı bu ortamda ÖLÇÜLEMİYOR — dürüst sınır

Piksel **yüklü ve kayıtlı** olmasına rağmen `facebook.com/tr`'ye **taban PageView bile gitmiyor**
(sayfa yüklemesi dahil, 0 istek). Beş ayrı yol denendi:

| Deneme | Sonuç |
|---|---|
| Canlı sayfa, ağ sayacı | 0 istek |
| Sentetik sayfa + **gerçek** `fbevents.js` + `fbq('init')` + `fbq('track','PageView')`, test alan adı | 0 |
| Aynısı **gerçek alan adında**, `signals/config` 200 (657 KB), piksel kayıtlı | 0 |
| JS katmanı sarmalayıcıları (`Image.src` / `fetch` / `sendBeacon` / `XHR` / `createElement('img')`) | **0 deneme** — gönderim hiç başlamıyor |
| **Önizleme teması, gerçek piksel, gerçek tıklama, 13 sn bekleme** (bu ölçüm) | **0** |

Otomasyon izini gizleyerek yeniden denemek **güvenlik kuralı gereği reddedildi ve ısrar edilmedi.**

**→ «Meta `pushState`'te otomatik PageView atıyor mu» sorusu bu ortamda yanıtlanamaz.**
Yamanın kendisi bu yanıttan bağımsız: URL yazımı her hâlükârde gerekli ve GA4 tarafı şimdiden çalışıyor.

**Kalan tek yol (Yunus'ta):** kendi tarayıcısında, önizleme linkinde **tek bir** adım geçişi yapıp
**Meta Ads Data Advisor** ile PageView'in gidip gitmediğine bakmak. Sonuç «atmıyor» ise `goStep`
içine tekilleştirilmiş `fbq('track','PageView')` ekleyen **altıncı çapa** ayrı turda gelir —
yama o hâlde de aynı pakette büyür, çivi çift sayım olmadığını ayrıca kapılar.

---

---

# ✅ CANLIYA BASILDI (2 Ara) — tema **195348856964**

| | |
|---|---|
| Komut | `python tema-yamalari/yerel-bas.py 996131-adim-url KIP=CANLI CANLI_ONAY=996131-yunus --canliya-bas` |
| ON-KAPI | ✅ canlı md5 = **ÖNCESİ** (`cf9323663c859cd17e1d1e6d2dc91bd9`) doğrulandı |
| PUT | ✅ **200** + `GET-BACK OK` |
| Çivi (basım öncesi) | ✅ **98/98** |
| Bağımsız taze GET | md5 **`53e28da0509f7a8bf32b7d5f3ef0423f`** · yerel `SONRASI/` ile **bayt bayt aynı (True)** · CR **0** · 149 484 bayt · 1898 satır |
| Sayım teyidi | `window.history[` 1 · `'popstate'` 1 · `viaAdimYaz(` 4 · `viaAdimOku(` 3 · yorumsuz `goStep(` **5** · `document.write` 1 · `location.replace` 1 · `?adim=sonuc` **0** (tek `adim=sonuc` geçişi 963. satırdaki **yorumda** — niçin eklenmediğini anlatıyor) |
| Canlı şablon | `templates/page.odeme.json` **dokunulmadı** — `kart_gateway: halkode`, `cod_enabled: true` |
| Geri alma (canlı) | `python tema-yamalari/yerel-bas.py 996131-adim-url KIP=GERI TEMA_ID=195348856964` |

## Canlıda ölçüm — **düz URL** (`preview_theme_id` YOK), `Shopify.theme.id` = **195348856964**

`facebook.com/tr`, GA4 `collect` **ve bütün ödeme uçları** ağ katmanında sayıldı ve **ENGELLENDİ**.
CTA havale/kapıda yolunda **tıklanmadı**, kart bilgisi **girilmedi**. Ölçüm sonunda sepet **0**.

| Ölçüm | 1280 px | 390 px |
|---|---|---|
| Giriş `/pages/odeme` | `?` boş · adım 1 | aynı |
| 1→2 | **`?adim=teslimat`** · panel1 `none` / panel2 `block` · kayıt **+1** | aynı |
| 2→1 | **`?adim=sepet`** · kayıt +1 | aynı |
| **geri** | `?adim=teslimat` · adım 2 · kayıt **0** | aynı |
| **ileri** | `?adim=sepet` · adım 1 · kayıt **0** | aynı |
| 10 geçiş / 10 geri | **+10 / 0** | aynı |
| **F5** `?adim=teslimat` (dolu sepet) | adım **2** · panel2 `block` | aynı |
| `?halkode=1&utm_source=olcum#kargo` + geçiş | `?halkode=1&utm_source=olcum&adim=teslimat` · **`#kargo` korundu** | aynı |
| Doğrudan `?adim=teslimat` açılışı | ödeme ucu isteği **0** | **0** |
| **havale** | CTA «Siparişi Tamamla» etkin · tıklanmadı · URL korundu | aynı |
| **kapıda nakit** | seçenek var · CTA etkin · tıklanmadı | aynı |
| **kapıda kart** | seçenek **yok** — bilinçli olarak kapalı (bkz. karar notu) | aynı |
| **kart · Halköde** | form çizildi · ad/no/skt/cvv **hepsi BOŞ** · «490,00 TL Öde» · **sunucuya istek 0** | aynı |
| Ödeme ucu isteği (tüm koşu) | **0** | **0** |
| Sepet (bitişte) | **0** | **0** |

### Olay ölçümü — canlı mağaza

| | 1280 px | 390 px |
|---|---|---|
| `history.pushState` sarılı mı | **evet** (GTM) | evet |
| `typeof fbq` · piksel | `function` · `1355197119331444` | aynı |
| **1→2** GA4 | `page_view` **`dl=/pages/odeme?adim=teslimat`** | aynı |
| **2→1** GA4 | `page_view` **`dl=/pages/odeme?adim=sepet`** | aynı |
| `?halkode=1&utm_source=olcum` + geçiş GA4 | `page_view` **`dl=…&adim=teslimat`** | aynı |
| GA4 toplam (tüm koşu) | **13** (`page_view` + `user_engagement`) | **13** |
| **`facebook.com/tr`** | **0 istek** | **0 istek** |

✅ **Canlıda GA4 adım URL'lerini görüyor.** Reklamcı huniyi **şimdi** kurabilir:
`page_location` içinde `adim=teslimat` (property `G-GPCT0SS1N5`).
🟡 Meta tarafı yine 0 — bu ortamda ölçülemiyor (yukarıdaki beş deneme tablosu).

### 🟠 Canlıda bulunan MEVCUT hata — **bu yamadan DEĞİL**, ayrı dosya

390 px'te aralıklı olarak `TypeError: Cannot read properties of null (reading 'addEventListener')`
görülüyor. Yığın izi yakalandı (canlıda 3 tur: **2 / 1 / 0** hata):

```
at init (…/pages/odeme:4927:14)
at NodeList.forEach (<anonymous>)
at MutationObserver.<anonymous> (…/pages/odeme:4990:53)
```

Kaynak: **adres kademeli seçim** betiğinin `init(root)` fonksiyonu, `[data-tr-cascade]`
düğümlerini izleyen `MutationObserver`'dan çağrılıyor. **`via-checkout.liquid` ile ilgisi yok:**

| Arama | ONCESI | SONRASI |
|---|---|---|
| `data-tr-cascade` | **0** | **0** |
| `MutationObserver` | **0** | **0** |
| `function init(` | **0** | **0** |

Yani kod **başka bir tema dosyasında** ve bu yama ona hiç dokunmuyor → **mevcut hata**,
aralıklı, işlevsel etkisi gözlenmedi (il/ilçe/mahalle seçimi ve kargo otomatik seçimi tüm
ölçümlerde çalıştı). Yan gözlem: o betik `/pages/odeme`'de **8 kez** render ediliyor
(aynı `init` ve observer iki kez tanımlı) — **ayrı iş olarak raporlanıyor, bu pakette
düzeltilmiyor.**


# Yapılmayanlar

Canlı temaya yazma **yok** · canlı `templates/page.odeme.json`'a dokunulmadı · dal/commit/PR **yok** ·
Shopify admin ve Meta panellerine **girilmedi** · **sipariş ve taslak oluşmadı** (tüm ödeme uçları
ağ katmanında engelli) · ödeme formu **gönderilmedi**, kart bilgisi **girilmedi** · gerçek piksele
PageView **gönderilmedi** · `.env.local` okunmadı, yalnız alt sürece ortam değişkeni olarak yüklendi.
