# #996133 · Footer ödeme logoları — BASIM KANITI

> **Durum: 🟢 CANLIDA — varyant B** (Yunus, 3 Ara: «B. canlıya bas»).

| | |
|---|---|
| **Canlı tema** | ✅ **195348856964** · `ON-KAPI OK` + `ON-KAPI OK (yeni varlık)` → **PUT (ikili) 200** + GET-BACK OK, **PUT 200** + GET-BACK OK |
| **Yazım sırası** | **önce PNG, sonra Liquid** (ters sıra kırık görsel verirdi) |
| **Bağımsız taze GET** | Liquid md5 **`85f7a9c550c5bce91975016540568095`** · 23 698 B · CR **0** · yerel `SONRASI/` ile **bayt bayt aynı** · PNG md5 **`5f5702f636821c756bd2105173f6b409`** · 15 167 B · `PNG` imzası ✓ · «Halkbank» geçişi **0** |
| **Çivi** | `tests/996133-footer-logo-olcu.mjs` — **268/268 yeşil** (basımdan hemen önce yeniden koştu) |
| **Canlıda ölçüm** | **58/58 yeşil** — düz canlı URL, `preview_theme_id` YOK, 390 **ve** 1280 px |
| **Önizleme** | **198435668100** duruyor (silinmedi) |
| **Ekranlar + ham ölçüm** | canlı: `C:/Projeler/viamood-notlar/996133-ekran-CANLI/` (`olcum-CANLI.json` + 4 yan yana kare) · önizleme: `…/996133-ekran-v2/` |
| **Geri alma (canlı)** | `python tema-yamalari/yerel-bas.py 996133-footer-logo KIP=GERI TEMA_ID=195348856964` |

## Paket

| Dosya | ÖNCESİ | SONRASI |
|---|---|---|
| `sections/via-footer.liquid` | `7130bfe361f0f1317d8892b3499c30f0` · 17 997 B · 482 satır | **`85f7a9c550c5bce91975016540568095`** · 23 698 B · 579 satır |
| `assets/via-pay-halkode.png` | **yok** | **`5f5702f636821c756bd2105173f6b409`** · 15 167 B · 332×72 **RGBA, saydam** |

Dört çapa: **A** `<style>` içine marka çipi kuralları · **B** dört marka çipinin markup'ı ·
**C** ölü `.vf-pay__chip--halk { --c: … }` satırı **silindi** · **D** `.vf-pay`'e varsayılan
varyant sınıfı (`vf-pay--mono`).

**Bağımsız taze GET (betiğin kendi GET-back'inden ayrı):** canlı = **SONRASI**, yerel
`SONRASI/` ile **bayt bayt aynı**, CR **0**; PNG canlıda **var** ve md5 tutuyor.
Basımdan önce aynı GET canlıyı **ÖNCESİ** (`7130bfe3`) ve PNG'yi **404** gösteriyordu.

## Yunus'un 3 Ara düzeltmesi — madde madde

| İstek | Yapıldı mı | Kanıt |
|---|---|---|
| Marka çiplerindeki **beyaz zeminler kalksın** | ✅ | Çipe `background` **hiç verilmiyor**; zemin/kenarlık/köşe mevcut `.vf-pay__chip` kuralından aynen geliyor. Çivi: yeni blokta `background` **0**, beyaz zeminli çip **0** (4 genişlik × 2 varyant) |
| **6 çip aynı yükseklik**, ölçü Kapıda/Havale çipi | ✅ | `height: 38px` + `box-sizing: border-box`. Ölçülen: 360/390/600/1280 px'te **altı çipin de 38 px**, A'da ve B'de ve yerleşik ikon yokken de |
| **Aynı stil** | ✅ | Marka çiplerinin kenarlık kalınlığı ve köşe yarıçapı hizmet çipiyle **birebir** (1 px / 6 px, ölçüldü) |
| **Kapıda Ödeme / Havale-EFT'ye DOKUNMA** | ✅ | Markup **bayt bayt aynı**; tarayıcıda ölçülen tüm kutu değerleri (genişlik, yükseklik, zemin, kenarlık, köşe, metin, ikon) ÖNCESİ ile **birebir aynı JSON** |
| Yerleşik SVG'lerin **beyaz arka planı ve kenarlığı** kalksın | ✅ | Ölçülen yedi dolgu değeriyle gizleniyor. Tarayıcıda: visa 3 öğe gizli/1 görünür, mc 3/3, troy 2/3 |
| Halköde PNG'sinin **beyaz zemini şeffaf** olsun, orijinale dokunma | ✅ | Çıktı **RGBA**; dört köşe alfa **0**; beyaz-opak piksel **%0,00**. Kaynak `viamood-notlar\kaynak\halkode.png` yalnız **okundu** |
| **Logolar çip içinde aynı görsel yükseklikte** | ✅ | Her ikonun viewBox'ı **ölçülen mürekkep kutusuna kırpıldı** → tek `height: 16px` dördünü de 16 px mürekkebe getiriyor. Ölçülen: visa 52×16, mc 25×16, troy 35×16, Halköde 74×16 |
| **İki varyant, yan yana** | ✅ | Tek sınıf (`vf-pay--mono`), saf CSS. A/B çip kutuları **birebir aynı**; fark yalnız renk |
| **Kontrast ölç (özellikle Halköde ve Troy)** | ✅ | Aşağıdaki tablo |
| Ölü `.vf-pay__chip--halk { --c: … }` satırını **sil** | ✅ | Satır **silindi**; `#2563eb` jetonu `--halkode`'a **taşındı**, dosyadaki toplam sayısı **değişmedi** |
| Çiviyi buna göre güncelle | ✅ | 154 → **268** kapı |

## Halköde logosu — kaynak ve kırpma

`C:\Users\Y\Downloads\halkode.png`'nin **kopyası** `C:\Projeler\viamood-notlar\kaynak\halkode.png`
(md5 `ad9afda62cd67ba4cd2a5c97726b1f93`, 53 584 B, baytı baytına aynı). **Bundan sonra yalnız bu
kopya kullanılıyor**; `kirp-halkode.py` Downloads'a hiç bakmıyor ve kopyayı da yalnız **okuyor**.

Ölçüldü: kaynağın içeriği **zaten saydam** (dört köşe alfa 0, alfa dağılımının ~%96'sı 0).
Önceki sürümdeki beyaz zemin tamamen **kendi betiğimin** bastığı bir tuvaldi; o adım kaldırıldı.

İçerik kutusu piksel piksel ölçüldü: `551,979 → 2956,1500` = **2406×522** (tuvalin **%14,4'ü**),
**pay 0** ile kırpıldı, LANCZOS ile **332×72**'ye indirildi. Pay 0 bilinçli: mürekkep kutunun
kenarına kadar geliyor, çip içindeki 16 px'lik görsel yükseklik hesabı buna dayanıyor
(16 × 4,611 = **74 px** genişlik — markup'taki `width` niteliğiyle birebir).

## Ölçülen iki engel ve çözümleri

**① Yerleşik ikonların mürekkebi kutunun farklı bir kısmını dolduruyor.** Kart gövdesi
gizlenince dikey doluluk visa **%35**, mastercard **%64**, troy **%63**. Tek `height` vermek
üç farklı görsel yükseklik üretirdi. 20× ölçekte piksel piksel ölçülen mürekkep kutuları:

| | kırpılmış viewBox | oran | 16 px'te |
|---|---|---|---|
| visa | `5 8 27.65 8.45` | 3,272 | 52 px |
| master | `7 4 24 15.3` | 1,569 | 25 px |
| troy | `3.05 5.4 32.6 15.05` | 2,166 | 35 px |
| Halköde (PNG) | — | 4,611 | 74 px |

Markup'ta tek bir `replace` ile `viewBox="0 0 38 24" width="38" height="24"` yerine kırpılmış
değer yazılıyor (`width`/`height` de değişmeli, yoksa tarayıcı eski en-boy oranıyla
mektuplama yapıp mürekkebi küçültüyordu).

**② Mastercard tek renk olunca iki halka birleşip tek beyaz lekeye iniyor** — marka tanınmaz
hâle geliyordu (ilk önizleme karesinde görüldü). Markanın tek renk resmî kullanımı halkaların
**kesişimini boş bırakır**; bir filtre bunu yapamaz. Çözüm: yalnız bu çipte filtre kapatılıp
dolgular doğrudan veriliyor — iki halka beyaz, kesişim **çipin kendi zemini**
(`color-mix(…14%…)`, yukarıdaki `.vf-pay__chip` kuralının birebir aynısı, **yeni renk yok**).

> ⚠️ **Pakette `!important` alan tek yer bu iki dolgudur.** Sebebi ölçüldü: Shopify'ın yerleşik
> ikonlarında **her yol satır içi stil taşıyor** —
> `style="fill:#EB001B;fill:color(display-p3 0.9216 0 0.1059);fill-opacity:1;"`. Satır içi
> bildirim, özgüllüğü ne olursa olsun bir sınıf kuralını yener; author `!important` tek çaredir.
> Kart gövdelerini **gizleyen** kurallar `display` kullandığı için `!important` almıyor.
> Bu iki bildirim **hiçbir tema kuralını ezmez**, yalnız Shopify'ın kendi satır içi dolgusunu ezer.
> Çivi bunu hem metinde (`!important` tam +2, yalnız bu iki satırda) hem **gerçek tarayıcıda**
> (hesaplanmış `fill` değerleri) kapılıyor.

## Önizlemede ölçüm — CANLI / A / B yan yana

Ürün sayfası, `deviceScaleFactor 3`. Her ölçümde `Shopify.theme.id` doğrulandı.
Çerez bandı ve `#wa-fab` **yalnız kare için yerel CSS ile gizlendi** —
**banda tıklanmadı, onay çerezi yazılmadı.**

| | CANLI | A varyantı | B varyantı (varsayılan) |
|---|---|---|---|
| **390 px şerit** | **3 satır, 130 px** | **2 satır, 84 px** | **2 satır, 84 px** |
| **1280 px şerit** | 1 satır, 38 px | 1 satır, 38 px | 1 satır, 38 px |
| Çip yüksekliği | 6 × 38 px | 6 × 38 px | 6 × 38 px |
| Marka çipi | koyu çip + jenerik 14×14 ikon + metin | koyu çip + **gerçek logo**, kendi renkleri | koyu çip + **gerçek logo**, tek renk beyaz |
| Kapıda Ödeme · Havale/EFT | 147×38 · 126×38 | **birebir aynı** | **birebir aynı** |
| Yatay taşma | yok | yok | yok |

Kareler: `YANYANA-390-cipler.png`, `YANYANA-1280-cipler.png`,
`YANYANA-390-footer.png`, `YANYANA-1280-footer.png` (üçü alt alta, etiketli).

## ✅ CANLIDA ÖLÇÜM (basımdan sonra) — **58/58 yeşil**

**Düz canlı URL**, `preview_theme_id` **YOK**, 390 **ve** 1280 px, `deviceScaleFactor 3`.
Her ölçümde `Shopify.theme.id` = **195348856964** doğrulandı. Çerez bandı ve `#wa-fab`
**yalnız kare için yerel CSS ile gizlendi** — **banda tıklanmadı, onay çerezi yazılmadı.**

| Kapı | Sonuç |
|---|---|
| `Shopify.theme.id` · URL'de `preview_theme_id` | **195348856964** · **yok** ✅ |
| B varyantı etkin (`vf-pay--mono`) | ✅ |
| Altı çipin hepsi **38 px** | ✅ (iki genişlikte de) |
| Dört logo da **16 px** · Halköde **74×16**, PNG doğal **332×72** | ✅ |
| **Beyaz zemin** | **0 çip** ✅ |
| «Halkbank» metni | **0** ✅ (ÖNCESİ'nde 1) |
| **Kapıda Ödeme + Havale/EFT** | basımdan **ÖNCEKİ canlı** ile **birebir aynı JSON** ✅ |
| **Altı çipin tamamı** (genişlik, yükseklik, köşe, kenarlık, logo ölçüsü) | **önizlemedeki B ile birebir aynı** ✅ |
| Şerit | **390 px: 3 satır/130 px → 2 satır/84 px** · 1280 px: 1 satır/38 px (değişmedi) ✅ |
| Yatay taşma | yok ✅ |
| **Kontrast** (4 logo × 2 genişlik) | **önizlemedeki B ile birebir aynı** (ortanca, alt %5 dilim, en yüksek, 3:1 altı payı) ✅ |

Ölçülen canlı çipler (iki genişlikte de aynı): `visa 78×38 · logo 52×16` ·
`mc 51×38 · 25×16` · `troy 61×38 · 35×16` · `halkode 100×38 · 74×16` ·
`kapida 147×38` · `havale 126×38`.

Kareler → `C:/Projeler/viamood-notlar/996133-ekran-CANLI/`:
`YANYANA-{390,1280}-{cipler,footer}.png` — her biri **1) CANLI ÖNCESİ · 2) ÖNİZLEME B ·
3) CANLI SONRASI** yan yana; artı ham `olcum-CANLI.json`.

## 🎯 KONTRAST (WCAG 2.1, çipin kendi zeminine karşı; 390 ve 1280 px'te **aynı**)

Her marka çipi 3× ölçekte yakalandı, zeminden ayrışan **her mürekkep pikseli** tek tek ölçüldü.
Grafik öğeler için WCAG eşiği **3:1**.

| Logo | **B — tek renk beyaz** | **A — kendi renkleri** |
|---|---|---|
| **Visa** | **15,08:1** · 3:1 altı %3 ✅ | **15,08:1** · %3 ✅ *(zaten beyaz wordmark)* |
| **Mastercard** | **14,36:1** · %1,9 ✅ | **4,34:1** · %3,9 ✅ |
| **Troy** | **13,60:1** · %5,4 ✅ | **1,81:1** · 3:1 altı **%78** ❌ |
| **Halköde** | **10,39:1** · %19,6 ✅ | **1,18:1** · 3:1 altı **%79,4** ❌ |

(Ortanca kontrast · kenar yumuşatma pikselleri dahil "3:1 altı" payı. B'deki %19,6 Halköde'nin
ince serif tırnaklarının kenar pikselleri; gövde mürekkebi 14,87:1'e kadar çıkıyor.)

**Okuma:** A varyantında **Troy gri `#4c565c` ve Halköde lacivert `#042F6E`** koyu şeridin
üzerinde fiilen okunmuyor — Yunus'un şüphesi ölçümle doğrulandı. **B varyantı dördünde de
rahatça eşiği geçiyor.** Varsayılan **B**.

## Çivi — 268 kapı

- **A · paket bütünlüğü (90):** md5'ler · CR 0 · `<style>` öncesi ve `{% schema %}` sonrası
  **bayt bayt aynı** · Kapıda/Havale markup'ı **bayt bayt aynı** · 13 mevcut CSS imzası
  değişmedi · ölü `--halk` satırı silindi + ÖNCESİ'nde vardı (negatif kanıt) · jeton taşındı,
  `#2563eb` sayısı aynı · sayımlar · yedi kart-gizleme seçicisinin **gerçek REFERANS SVG'lerinde
  karşılığı var** · üç kırpılmış viewBox · yeni renkler yalnız **seçici** olarak geçiyor ve
  **hepsi gerçek yerleşik SVG'de var** · izinli bildirim kümesi · `!important` yalnız iki
  mastercard dolgusunda · dış URL yok · Halkbank metni gitti.
- **G · Halköde PNG'si (23):** PNG in-process çözülüyor (zlib + unfilter) — 332×72, **RGBA**,
  dört köşe **saydam**, beyaz-opak piksel **%0,00**, dört kenarda **0 px** boş pay,
  lacivert 4 265 px + turuncu 1 441 px, oran 4,61, 16 px'te 74 px.
- **B · gerçek kaskad (155):** Playwright, sentetik footer, **ağ isteği yok**; yerleşik ikonlar
  `REFERANS/yerlesik-*.svg` (3 Ara'da canlı çıktıdan alındı). 4 genişlik × 4 durum
  (ÖNCESİ, B, A, **yerleşik ikon YOK**). Ölçülenler: altı çip 38 px · beyaz zemin yok ·
  kenarlık/köşe hizmet çipiyle aynı · dört logo 16 px · kart gövdeleri gizli ·
  B'de mastercard halkaları **beyaz** ve kesişim **çipin kendi zemini** (birleşmiyor) ·
  A'da mastercard **kendi renklerinde** · A/B kutuları birebir · yerleşik yokken
  **metin yedeği** (Visa|Mastercard|Troy) ve Halköde yine logo · taşma yok.

## Geri alma

```
python tema-yamalari/yerel-bas.py 996133-footer-logo KIP=GERI TEMA_ID=195348856964
```
(Liquid ÖNCESİ'ne — `7130bfe3` — döner; PNG silinmez: referanssız kalır, zararsızdır,
silme curl'ü ekranda yazdırılır. Önizleme için `TEMA_ID=198435668100`.)

## Not — eski önizleme 198430130308

İlk (beyaz çipli) tasarımın önizlemesiydi. Liquid'i **ÖNCESİ'ne döndürüldü**; üzerindeki
**eski** PNG (`efc95a6a`, beyaz zeminli) duruyor ve artık **hiçbir yerden referans verilmiyor**.
Paketin kapısı yeni PNG'yi eskisinin üzerine yazmayı doğru biçimde **reddetti**.
