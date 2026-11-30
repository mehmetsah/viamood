# #996127 · sipariş alındı / ödeme hatası ikonu · BASIM KANITI — 30 Kas 2026 TSİ

> **Durum: CANLIDA.** Yunus 30 Kas: «canlıya bas». Canlı tema **195348856964** her iki
> dosyayı aldı; bağımsız GET ile md5'ler `SONRASI` ile birebir doğrulandı (CR=0).

- **Talep:** Yunus 29 Kas: «sipariş alındı sayfasındaki ikon çok büyük duruyor.»
  30 Kas: **52/25 px**, ve `/pages/odeme-hata`'daki ⚠ dairesi de aynı oranda.
  30 Kas (ikinci tur): **mobil için de çöz** — ≤749 px'te daire **44 px**, tik **21 px**,
  ⚠ dairesi de 44 px (font-size ve line-height buna göre).

- **Ölçülen sorun (canlı, 29 Kas):** daire 72×72, tik SVG 34×34 (oran 0,472), `h1` 35,2 px
  → **daire başlığın 2,05 katı**. Dosyada tek bir `@media` **yoktu**; `h1`
  `clamp(1.6rem,4vw,2.2rem)` ile küçülürken ikon sabit kaldığı için orantısızlık **mobilde
  daha beterdi: 390 px'te 2,81 kat**.

- **Niçin iki tur:** ilk tur yalnız masaüstünü küçülttü (72→52). Çivi 390 px'i ölçünce
  oranın orada **2,03'te kaldığı** görüldü — `h1` `clamp()` tabanına (25,6 px) iniyor, ikon
  sabit kalıyordu. İkinci tur `@media (max-width: 749px)` ekledi.

## Yama — iki dosya, dört çapa

| Dosya | md5 önce → sonra | Değişen |
|---|---|---|
| `sections/via-order-error.liquid` | `f231268b` → `d207d80a` | satır 13 + `@media` bloğu (206 bayt) |
| `sections/via-order-success.liquid` | `8a855c06` → `24d6b8d9` | satır 84, 91 + `@media` bloğu (232 bayt) |

```diff
  /* masaüstü */
- .via-err__icon { width: 72px; height: 72px; margin: 0 auto 24px; … font-size: 38px; line-height: 72px; … }
+ .via-err__icon { width: 52px; height: 52px; margin: 0 auto 20px; … font-size: 27px; line-height: 52px; … }
-   width: 72px; height: 72px; margin: 0 auto 24px; border-radius: 50%;
+   width: 52px; height: 52px; margin: 0 auto 20px; border-radius: 50%;
- .via-success__icon svg { width: 34px; height: 34px; display: block; }
+ .via-success__icon svg { width: 25px; height: 25px; display: block; }

  /* mobil — her iki dosyaya </style>'ın hemen önüne eklenen TEK blok */
+ @media (max-width: 749px) {
+   .via-err__icon { width: 44px; height: 44px; font-size: 23px; line-height: 44px; }
+ }
+ @media (max-width: 749px) {
+   .via-success__icon { width: 44px; height: 44px; }
+   .via-success__icon svg { width: 21px; height: 21px; }
+ }
```

**Sayılar tek kuraldan:** `38 × 52/72 = 27,4 → 27` · `34 × 52/72 = 24,6 → 25` ·
`38 × 44/72 = 23,2 → 23` · tik 21 (21/44 = **0,477**, masaüstü 0,481, öncesi 0,472).
`line-height` her iki ölçüde de daire yüksekliğine **eşit** — ⚠ bir METİN karakteri, dikey
ortalama bu yolla çalışıyor. Kırılım **749 px**: temanın her yerinde kullanılan mevcut eşik.

`margin-bottom` mobilde **20 px'te bırakıldı** — istenen yalnızca ikon boyutuydu, boşluk değil.

**Kenarlık bilerek değişmedi:** daire küçüldüğü için 2 px kenarlık orantılı olarak kalınlaşır.
1 px'e indirmek çizginin mevcut görünürlüğünü bozardı; istenen yalnızca BOYUTTU.

**Değişmeyenler** (yama kapıları bayt bayt doğruluyor): markup, `<script>` bloğu (GA4 purchase,
`viaMetaPurchase`, `via-pur-` damgası), `{% schema %}`, renk kümesi, `viaPop` animasyonu,
tik SVG yolu, `border: 2px solid #ffcdd2`. `@media` dışında **uzunluk hiç değişmedi**
(15 246 → 15 246 ve 1 841 → 1 841).

**Sıra:** hata sayfası **önce**. `via-order-success.liquid` GA4/Meta purchase kodunu taşıyor;
en riskli dosya en sona alındı, böylece bir hata durumunda geri alınacak yazım sayısı en az olur.

## Çivi — `tests/996127-ikon-olcu.mjs` · **47/47 yeşil**

Playwright ile gerçek render ölçümü. İçerik ONCESI/SONRASI'ndan **sökülür**, elle kopyalanmaz.

| Ölçüm | ÖNCE | 1280 px | 390 px |
|---|---|---|---|
| başarı dairesi | 72×72 | **52×52** | **44×44** |
| tik SVG | 34×34 | **25×25** | **21×21** |
| ikon/daire oranı | 0,472 | **0,481** | **0,477** |
| **daire/h1 oranı** | 2,05 · (390: 2,81) | **1,48 kat** | **1,72 kat** |
| hata dairesi | 72×72 | **52×52** | **44×44** |
| hata font / line-height | 38 / 72 px | **27 / 52 px** | **23 / 44 px** |
| hata punto/daire oranı | 0,528 | **0,519** | **0,523** |

Kırılım sınaması: **749 px → 44 px**, **750 px → 52 px** — mobil kural masaüstüne sızmıyor.

**Negatif kanıt:** aynı ölçümler ONCESI dosyalarıyla da koşar. ONCESI'de `@media` yok, bu yüzden
390 px'te de 72 px ölçülür — ve ölçülüyor. Çivi boş yere yeşil yanmıyor.

### İki tuzak — ikisi de kapılar tarafından yakalandı

1. **`viaPop` animasyonu.** `.via-success__icon` `scale(0) → scale(1)` yapıyor ve
   `getBoundingClientRect()` **transform'u sayar**. 150 ms'de daire 72 yerine **54,6 px**
   ölçülüyordu — sahte kırmızı. Çivi artık animasyonun bitmesini bekliyor (kapatmak yerine
   beklemek canlıdaki son durumu ölçmeyi sürdürür). Hata sayfasında animasyon olmadığı için
   orada 72 çıkması teşhisi doğruladı.
2. **`#996127` hex renk sanıldı.** Yorum satırındaki kart numarası renk kapısını kırmızı
   yaktı. `yama._renkler()` artık CSS yorumlarını **söküyor** — `tests/994753-m6-rozet-kapi.mjs`
   zaten aynı arızayı kaydetmişti (`'#994753' gibi kart numaraları hex sanılıyordu`).

## KURU (canlı okunarak)

```
TEMA 195348856964 sections/via-order-error.liquid   f231268b63ba38c94e79b6d59cbb4011
TEMA 195348856964 sections/via-order-success.liquid 8a855c06183c5017d81cc6af92a58f59
ON-KAPI OK sections/via-order-error.liquid
ON-KAPI OK sections/via-order-success.liquid
KURU: PUT YOK
```

## ÖNİZLEME — tema `198337757316` («996127 siparis ikon ONIZLEME (Yunus)», UNPUBLISHED)

İlk turun 52px sürümü üzerine yazılmadı: `SIFIRLA=1` ile önizleme **önce canlı tabanına
eşitlendi** (canlının md5'i ONCESI olmasaydı dururdu), sonra yeni yama basıldı.

```
SIFIRLA sections/via-order-error.liquid   200 True
SIFIRLA sections/via-order-success.liquid 200 True
PUT     sections/via-order-error.liquid   200 GET-BACK OK
PUT     sections/via-order-success.liquid 200 GET-BACK OK
```

- Sipariş alındı: https://viamood.com.tr/pages/siparis-alindi?order=1298&yontem=havale&total=1750&preview_theme_id=198337757316
- Ödeme hatası: https://viamood.com.tr/pages/odeme-hata?reason=payment_failed&preview_theme_id=198337757316

### Önizlemede canlı ölçüm (her dört sayfada tema id 198337757316 doğrulandı)

| Sayfa @ ekran | daire | iç öğe | h1 | oran |
|---|---|---|---|---|
| sipariş alındı @ 1280 | 52×52 | tik 25×25 | 35,2 px | **1,48 kat** |
| sipariş alındı @ 390 | 44×44 | tik 21×21 | 25,6 px | **1,72 kat** |
| ödeme hatası @ 1280 | 52×52 | font 27 / lh 52 | 32 px | **1,63 kat** |
| ödeme hatası @ 390 | 44×44 | font 23 / lh 44 | 24 px | **1,83 kat** |

Ekran görüntüleri: `C:\Projeler\viamood-notlar\996127-ekran\`
`siparis-alindi-1280px.png` · `siparis-alindi-390px.png` · `odeme-hata-1280px.png` · `odeme-hata-390px.png`

> **Veri koruma — iki katmanlı:** (1) izleyici istekleri (facebook, google-analytics,
> googletagmanager, doubleclick, tiktok, hotjar, clarity) ağ düzeyinde **engellendi**
> (sayfa başına 2–5 istek kesildi); (2) sayfa betikleri koşmadan **önce**
> `localStorage['via_fb_pur_1298']` ve `sessionStorage['vm_ga4_purchase_1298']` damgaları
> kuruldu. `/pages/siparis-alindi` sahte bir **Meta Purchase** ya da **GA4 purchase**
> olayı **atmadı**. Sipariş oluşturulmadı, hiçbir düğmeye basılmadı.

## CANLI BASIM — tema `195348856964`

```
TEMA 195348856964 sections/via-order-error.liquid   f231268b63ba38c94e79b6d59cbb4011
TEMA 195348856964 sections/via-order-success.liquid 8a855c06183c5017d81cc6af92a58f59
ON-KAPI OK sections/via-order-error.liquid
ON-KAPI OK sections/via-order-success.liquid
PUT sections/via-order-error.liquid   200 GET-BACK OK
PUT sections/via-order-success.liquid 200 GET-BACK OK
BASIM TAMAM tema 195348856964
```

**Bağımsız teyit** (betiğin kendi GET-back'inden ayrı, taze Admin API GET):

| Dosya | canlı md5 | durum | bayt | CR |
|---|---|---|---|---|
| `sections/via-order-error.liquid` | `d207d80a…` | **= SONRASI** | 2 079 | 0 |
| `sections/via-order-success.liquid` | `24d6b8d9…` | **= SONRASI** | 15 778 | 0 |

### Canlıda ölçüm (`preview_theme_id` YOK, düz canlı URL — tema id 195348856964 doğrulandı)

| Sayfa @ ekran | daire | iç öğe | h1 | oran |
|---|---|---|---|---|
| sipariş alındı @ 1280 | 52×52 | tik 25×25 | 35,2 px | **1,48 kat** |
| sipariş alındı @ 390 | 44×44 | tik 21×21 | 25,6 px | **1,72 kat** |
| ödeme hatası @ 1280 | 52×52 | font 27 / lh 52 | 32 px | **1,63 kat** |
| ödeme hatası @ 390 | 44×44 | font 23 / lh 44 | 24 px | **1,83 kat** |

**Dört ölçüm de önizlemedekiyle birebir aynı.** Ekran görüntüleri:
`C:\Projeleriamood-notlar\996127-ekran-CANLI\` (önizleme olanlar `996127-ekran\` altında durur).
Canlı ölçümde de izleyici istekleri engellendi ve Purchase damgaları önceden kuruldu.

## Tekrar basmak gerekirse

```
python tema-yamalari/yerel-bas.py 996127-siparis-ikon KIP=CANLI CANLI_ONAY=996127-yunus --canliya-bas
```

Geri alma:

```
python tema-yamalari/yerel-bas.py 996127-siparis-ikon KIP=GERI TEMA_ID=195348856964
```
