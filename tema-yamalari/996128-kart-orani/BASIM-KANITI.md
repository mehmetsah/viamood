# #996128 — anasayfa kart görsel oranı 3/4 → 2/3

**Durum: CANLIDA** (1 Ara, Yunus'un «canlıya bas» onayıyla) — tema **195348856964**.
`PUT 200` + `GET-BACK OK`; ON-KAPI yazımdan önce canlının **= ÖNCESİ** (`124ef526`) olduğunu doğruladı.

Önizleme teması: **198344016004** — `996128 kart orani ONIZLEME (Yunus)`, rol `UNPUBLISHED` (duruyor)
Önizleme linki: <https://viamood.com.tr/?preview_theme_id=198344016004>

## Niçin

Yunus: anasayfadaki ürün kartlarında görsel kırpılıyor — kartın üstündeki yazılar kesiliyor.

Canlıda ölçüldü (29 Kas, 1920 px, anasayfadaki **94 kart**): kap her kartta **320×426 px**
(oran **0,75**) ve `.vmh2 img{object-fit:cover}`. Ürün görsellerinin **~%74'ü 1200×1800**,
yani **2:3 = 0,667** → fark üst+alttan kırpılıyor; **48 kartta %11 kırpma** ölçüldü.

Mağaza geneli oran dağılımı (Admin API, 1251 ürünün öne çıkan görseli):
**2:3 ~%74** · 1:1 ~%16 · 3:4 / 4:5 / diğer ~%10.

## Ne değişti — tek dosya, iki çapa, **4 bayt**

| Dosya | md5 önce → sonra | Değişen |
|---|---|---|
| `sections/via-mood-home-v2.liquid` | `124ef526` → `5e338ebb` | satır **886** ve **929** |

```diff
- .vmh2-product-image{aspect-ratio:3/4;border-radius:18px;overflow:hidden;background:#ece5dc;position:relative;display:block}
+ .vmh2-product-image{aspect-ratio:2/3;border-radius:18px;overflow:hidden;background:#ece5dc;position:relative;display:block}

- .vu-img{aspect-ratio:3/4;border-radius:12px;overflow:hidden;background:#ece5dc;display:block}
+ .vu-img{aspect-ratio:2/3;border-radius:12px;overflow:hidden;background:#ece5dc;display:block}
```

Kapsam — Yunus 30 Kas: *«Anasayfanın tamamında 2/3: Evin favorileri, Yeni Gelenler ve `.vu-img`»*:

| Seçici | Nerede görünür | Kart sayısı |
|---|---|---|
| `.vmh2-product-image` | «Evin favorileri.» (`urun1`) **ve** «Yeni Gelenler» (`yenigelenler`) | 8 |
| `.vu-img` | 4 `vitrin` bloğunun 3'erli mini ürün şeridi | 12 |

Satır içi kart kodu (`:244`) **tüm `urunler` bloklarınca paylaşılıyor**, bu yüzden tek satır
ikisini birden çevirir — ayırmak için ekstra sınıf gerekirdi, istenmedi.

**`@media` niçin yok:** oran, genişlikten bağımsız bir **kap oranı**; 1280 px'te de 390 px'te de
aynı. Dosyada bu iki seçiciyi ezen tek bir `@media` kuralı yok ve **başka hiçbir tema dosyası bu
seçicilere dokunmuyor** — `base.css`, `via-mobile-app.css`, `via-product-overrides.css`,
`empire-overrides.css` tarandı: **0 eşleşme**.

**Uzunluk DEĞİŞMEDİ:** 101 998 → 101 998 bayt (`3/4` ile `2/3` aynı uzunlukta). Değişen bayt: **4**.

## Dürüst ödünç (ölçüldü)

| Görsel oranı | Mağaza payı | ÖNCE kırpma | SONRA kırpma |
|---|---|---|---|
| **2:3** (1200×1800) | **~%74** | üst+alt **%11,1** | **%0** ✅ |
| 1:1 (1200×1200) | ~%16 | yandan %25,0 | yandan **%33,3** |
| 3:4 (1200×1600) | ~%10 | **%0** | yandan **%11,1** |

Yunus 30 Kas: *«Kare görsellerdeki ek kırpma kabul; 995332 yaklaşımı yok.»*
İki isteği (hiç kırpma + hiç boşluk) **tüm** ürünlerde aynı anda sağlamanın tek yolu ürün
görsellerini tek orana getirmektir.

Kartlar **%12,5 uzuyor** (kap 359,3 → 404,3 px @1280; 204 → 229,5 px @390). Izgara satır sayısı
sabit kaldığı için sayfa yalnız bu kadar uzar.

## Kapılar

`yama.py` yazımdan önce şunları doğrular (biri tutmazsa **DUR**, hiçbir şey yazılmaz):

1. Her iki çapa **tam bir kez** geçiyor.
2. Uzunluk ve satır sayısı **aynı**.
3. Değişen konum sayısı **tam 4** ve hepsi `3`→`2` / `4`→`3`.
4. Dört baytın hepsi **`{% style %}` bloğunun içinde**.
5. `{% style %}` **dışındaki her şey bayt bayt aynı** — markup, 7 script bloğu, `{% schema %}`.
6. Diğer `aspect-ratio` değerleri aynen: `16/10`, `1/1`, `auto`, `1600/707`, `1`.
7. **Renk kümesi** sabit listeye değil, yamadan **önceki haline** karşı ölçülür (CSS yorumları
   sökülür: `#996128` gibi kart numaraları hex renk sanılıyor — bu depoda ölçülmüş arıza sınıfı).
8. Seçici/blok sayıları değişmedi: `.vmh2-product-image`, `.vu-img`, `@media` (25), `<script` (7),
   `data-vmh2-random`, `vmh2-products--slider`.
9. `.vmh2 img{…object-fit:cover}` kuralı yerinde — kırpma hesabının anlamı buna bağlı.
10. Sonuçta **CR yok** (`bas.py`'nin PUT öncesi CR kapısı ayrıca duruyor).

## Çivi — `tests/996128-kart-orani-olcu.mjs` · **54/54 yeşil**

Playwright ile gerçek render. İçerik ONCESI/SONRASI'ndan **sökülür**, elle kopyalanmaz:
`{% style %}` bloğu, kart markup'ı (`<article class="vmh2-product-card">…`) ve vitrin mini ürün
markup'ı dosyadan **kesilir**; sarmalayıcı sınıf adlarının dosyada var olduğu ayrıca doğrulanır.

Çivi CSS metnine bakmaz: kabı **ölçer**, görselin doğal ölçüsünü **okur** ve kırpmayı
`object-fit: cover` kuralından **hesaplar**. Üç görsel oranı (2:3 · 1:1 · 3:4) ve
**altı genişlik** (1280 · 390 · 1101 · 1100 · 721 · 720) koşulur.

| Ölçüm | ÖNCE | SONRA |
|---|---|---|
| kart kabı oranı | 0,75 | **0,6667** |
| 2:3 görselde kırpma | üst+alt %11,1 | **%0** |
| 1:1 görselde kırpma | yandan %25,0 | yandan %33,3 |
| 3:4 görselde kırpma | %0 | yandan %11,1 |
| vitrin mini kabı | 0,75 | **0,6667** |
| kap yüksekliği @1280 | 359,3 px | **404,3 px** (+%12,5) |

**Kırılım sınaması:** 1101 px → 4 kolon, 1100 px → 2 kolon; **oran ikisinde de 0,6667** —
yani oran ızgaradan bağımsız, mobile sızma ya da masaüstünde kayma yok.

**Negatif kanıt:** aynı ölçümler ONCESI dosyasıyla da koşar ve **0,75** ölçer — 390 px'te de
(dosyada bu seçicileri ezen `@media` yok). Ölçmezse çivinin kendisi bozuk demektir.

### İki tuzak, ikisi de çivi tarafından yakalandı

1. **`hidden` özniteliği.** `{% if %}` etiketleri atılıp **içleri** kaldığı için, birbirini
   dışlayan dalların öznitelikleri aynı etikette buluşuyor; kartta bu `hidden`i doğurdu
   (canlıda yalnız `rastgele` havuzunun `adet`'ten sonraki kartlarına düşer) ve kap **0×0**
   ölçüldü. Çivi artık yalnız bu özniteliği söküyor.
2. **Yanlış kırpma ekseni.** 3:4 (0,75) görsel 2/3 (0,667) kapta **dikey** değil **yatay**
   kırpılır (1 − 0,667/0,75 = %11,1). İlk koşuda dikey beklendiği için kırmızı yandı.

## Önizleme — bağımsız teyit

`bas.py`'nin kendi GET-back'inden **ayrı**, taze Admin API GET:

| Tema | md5 | durum | CR | `2/3` | `3/4` |
|---|---|---|---|---|---|
| **canlı** 195348856964 | `124ef526…` | **= ÖNCESİ** (dokunulmadı) | 0 | 0 | 2 |
| **önizleme** 198344016004 | `5e338ebb…` | **= SONRASI** | 0 | 2 | 0 |

## Geri alma

```
python tema-yamalari/yerel-bas.py 996128-kart-orani KIP=GERI TEMA_ID=195348856964
```

(Önizleme teması için aynı komut `TEMA_ID=198344016004` ile.)

## Önizlemede ÖLÇÜM — gerçek anasayfa, 94 kart + 12 vitrin mini ürünü

Playwright ile; her turda `Shopify.theme.id` **doğrulandı** (önizleme 198344016004 / canlı
195348856964). İzleyici istekleri ağ düzeyinde engellendi (tur başına 5 istek), hoşgeldin
popup'ı ve kampanya duyurusu temanın kendi hafıza anahtarlarıyla bastırıldı. **Sepete ekleme,
sipariş, ödeme yok** — yalnız anasayfa okundu.

| Ölçüm | CANLI (önce) | ÖNİZLEME (sonra) |
|---|---|---|
| kart kabı oranı (94 kartın hepsi) | **0,75** | **0,6667** |
| vitrin mini kabı oranı (12 kap) | 0,75 | **0,6667** |
| kart kutusu @1280 | 269,5×359,3 | **269,5×404,3** (+%12,5) |
| kart kutusu @390 | 141×188 | **141×211,5** (+%12,5) |
| vitrin kutusu @1280 | 129,7×172,9 | **129,7×194,5** |
| yatay taşma | yok | **yok** |

### Kırpma dağılımı — «Evin favorileri» (4 kart)

| | CANLI | ÖNİZLEME |
|---|---|---|
| kırpma YOK | 1 | **3** |
| üst+alt %11 | 3 | **0** |
| yandan %11 | 0 | 1 |

Ekran görüntüsünde doğrudan görünüyor: canlıda «Ekonomik Saklama Kapları», «60 LT» ve
«4'LÜ SET KİLİT KAPAKLI SAKLAMA KABI» yazılarının üstü kesik; önizlemede üçü de tam.
Dördüncü kart 3:4 oranlı bir görsel taşıdığı için artık **yandan** %11 kırpılıyor —
beklenen ve kabul edilen ödünç.

### Kırpma dağılımı — «Yeni Gelenler» şeridi (90 kart)

| | CANLI | ÖNİZLEME |
|---|---|---|
| kırpma YOK | 0 | **45** |
| üst+alt %11 | 45 | **0** |
| yandan %25 → %33 | 30 | 30 |
| diğer (üst+alt %24/%38, yandan %2/%12) | 15 | 15 (yeni değerlerle) |

### Vitrin mini ürünleri (3 kap ölçüldü)

| | CANLI | ÖNİZLEME |
|---|---|---|
| üst+alt %11 | 3 | **0** |
| kırpma YOK | 0 | **3** |

**Toplam:** anasayfadaki 94 karttan **48'inde kırpma %11 → %0**; 12 vitrin mini kabının
ölçülen 3'ünde de kırpma sıfırlandı.

### Ekran görüntüleri — `C:\Projeler\viamood-notlar\996128-ekran-ONIZLEME\`

```
onizleme-1280-evin-favorileri.png   canli-1280-evin-favorileri.png
onizleme-1280-yeni-gelenler.png     canli-1280-yeni-gelenler.png
onizleme-1280-vitrin.png            canli-1280-vitrin.png
onizleme-390-evin-favorileri.png    canli-390-evin-favorileri.png
onizleme-390-yeni-gelenler.png      canli-390-yeni-gelenler.png
onizleme-390-vitrin.png             canli-390-vitrin.png
olcum.json                          (ham ölçüm)
```

## CANLIDA — basım ve ölçüm (1 Ara)

```
TEMA 195348856964 sections/via-mood-home-v2.liquid 124ef5266031902fef777bbc0a818370
ON-KAPI OK sections/via-mood-home-v2.liquid
PUT sections/via-mood-home-v2.liquid 200 GET-BACK OK
BASIM TAMAM tema 195348856964
```

**Bağımsız teyit** (betiğin kendi GET-back'inden ayrı, taze Admin API GET):

| Tema | md5 | durum | CR | `2/3` | `3/4` |
|---|---|---|---|---|---|
| **canlı** 195348856964 | `5e338ebb…` | **= SONRASI** | 0 | 2 | 0 |
| önizleme 198344016004 | `5e338ebb…` | = SONRASI | 0 | 2 | 0 |

### Canlıda ölçüm — düz URL (`preview_theme_id` YOK), `Shopify.theme.id` = 195348856964

| Ölçüm | 1280 px | 390 px |
|---|---|---|
| kart kabı oranı | **0,6667** | **0,6667** |
| **94 kart + 12 vitrin kabının HEPSİ 2/3** | ✅ | ✅ |
| kart kutusu | 269,5×404,3 | 141×211,5 |
| vitrin kutusu | 129,7×194,5 | 75,3×113 |
| «Evin favorileri» (4 kart) | kırpma YOK 3 · yandan %11 1 | kırpma YOK 3 · yandan %11 1 |
| «Yeni Gelenler» (90 kart) | kırpma YOK **45** · yandan %33 30 · diğer 15 | aynı |
| vitrin mini (3 kap) | kırpma YOK 3 | kırpma YOK 3 |
| yatay taşma | yok | yok |

**Dört ölçüm de önizlemedekiyle birebir aynı.** Canlı öncesi değerlerle karşılaştırma:
kart kabı 0,75 → 0,6667 · «Evin favorileri»nde üst+alt %11 kırpılan 3 kart → **0** ·
«Yeni Gelenler»de 45 kart → **0** · vitrin 3/3 → **0**. Toplam **48 kartta kırpma %11 → %0**.

Ekran görüntüleri: `C:/Projeler/viamood-notlar/996128-ekran-CANLI/` (6 PNG + `olcum.json`).
Önizleme/canlı-öncesi karşılaştırma seti: `C:/Projeler/viamood-notlar/996128-ekran-ONIZLEME/`.

> **Veri koruma:** izleyici istekleri (facebook, google-analytics, googletagmanager, doubleclick,
> tiktok, hotjar, clarity) **ağ düzeyinde engellendi** (tur başına 5 istek). Yalnız anasayfa
> okundu — sepete ekleme, sipariş, ödeme yok.
