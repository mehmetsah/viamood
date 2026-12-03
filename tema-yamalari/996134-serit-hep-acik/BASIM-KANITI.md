# #996134 · Mobilde sabit şerit sayfa başından itibaren açık — BASIM KANITI

> **Durum: 🟢 CANLIDA** (Yunus, 3 Ara: «canlıya bas»).

| | |
|---|---|
| **Canlı tema** | ✅ **195348856964** · `ON-KAPI OK` → **PUT 200** + GET-BACK OK |
| **Bağımsız taze GET** | basımdan **sonra ayrı** bir GET: canlı md5 **`949774ee38c76b4f3bed70ccffc0d386`** = `SONRASI` (`ZATEN-BASILI`) |
| **Çivi** | `tests/996134-serit-hep-acik-olcu.mjs` — **276/276 yeşil** (basımdan hemen önce yeniden koştu), hiç ağ isteği yok |
| **Önizlemede ölçüm** | **107/107 yeşil** — önizleme **198470271108** (duruyor, silinmedi) |
| **Canlıda ölçüm** | **135/135 yeşil** — **düz canlı URL**, `preview_theme_id` **yok**, `#PBar` **yok**, 390 **ve** 1280 px |
| **Ekranlar + ham ölçüm** | canlı: `viamood-notlar/996134-ekran-CANLI/` (`olcum-CANLI.json` + 4 üçlü yan yana kare) · önizleme: `…/996134-ekran-ONIZLEME/` |
| **Geri alma (canlı)** | `python tema-yamalari/yerel-bas.py 996134-serit-hep-acik KIP=GERI TEMA_ID=195348856964` |

## İstek (Yunus, 3 Ara)

Ürün detayda, mobilde (≤749 px), alttaki sabit şerit **sayfa açıldığı andan itibaren** altta
görünsün; kaydırmayı beklemesin. Şeridin tasarımı değişmesin · alt nav gizli kalsın · `body`
alt boşluğu şerit yüksekliğine eşit olsun · çerez bandı ve `#wa-fab` her durumda şeridin
üstünde dursun · tükenmiş varyantta mevcut davranış korunsun · masaüstü (1280) değişmesin.
**Ek karar:** açılış **animasyonsuz** — şerit ilk karede yerinde.

## Paket

| Dosya | ÖNCESİ | SONRASI |
|---|---|---|
| `assets/via-product-overrides.css` | `33111f826a8dee983aa3ff1b439f1d7f` · 59 739 B | **`949774ee38c76b4f3bed70ccffc0d386`** · 60 912 B |

**Tek dosya.** ÖNCESİ = **996132'nin SONRASI'sı**, yani bugünkü canlı dosya (md5 eşitliği
çiviyle sınanıyor). `sections/product-information.liquid`'e **dokunulmuyor** — ölçüm betiği ve
bölümün kendi `{% stylesheet %}`'i olduğu gibi kalıyor.

Beş çapa + dosya sonuna tek blok:

| # | Yer | Ne |
|---|---|---|
| 0 | 996132 başlık yorumu | «şeridin görünürlük davranışı değişmedi» cümlesi **artık yanlış** → düzeltildi |
| 1 | 996132 kural 2 | `body { padding-bottom: 0 }` **SİLİNDİ** — 3. kuralın kapısı kalkınca seçicisi birebir aynı olurdu, çelişen ölü kural bırakılmadı |
| 2–4 | 996132 kural 3, 4, 5 | `body` alt boşluğu · `#vm-cookie` · `#wa-fab` — üçünün de `[data-stuck="true"]` kapısı kalktı, **stok koşulu kaldı** |
| — | dosya sonu | şeridi ≤749 px'te görünür kılan **üç bildirim** |

```css
@media (max-width: 749px) {
  main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]
  .sticky-add-to-cart__bar {
    transform: translateX(-50%) translateY(0%);
    opacity: 1;
    transition-property: none;
  }
}
```

## Ölçülen mekanizma — niçin böyle

- **`data-stuck`'ı yazan kod depoda YOK.** Markup'ta sabit `data-stuck="false"`; değeri
  çeviren, temanın `<sticky-add-to-cart>` custom element'i. JS ile zorla `true` yazmak iki
  yazıcıyı çarpıştırırdı → **çözüm saf CSS**, temanın JS'ine hiç dokunulmuyor.
- **Değerler uydurulmadı:** `transform` ve `opacity`, temanın kendi görünür hâlinden
  (`product-information.liquid:322-325`) **birebir** alındı; çivi ikisini karşılaştırıyor.
  `translateX(-50%)` ortalamayı koruyor.
- **`display`'e dokunulmuyor** → tükenmiş varyantın `display:none` kapısı (`:327-331`) olduğu
  gibi çalışıyor, şerit orada yine çizilmiyor.
- **`transition-property: none`** → açılışta kayma/solma yok, `@starting-style` etkisizleşiyor.

### `!important` YOK — ölçülmüş gerekçe

Ezilen kuralların özgüllüğü: `.sticky-add-to-cart__bar[data-stuck='true']` **(0,2,0)** ·
taban **(0,1,0)** · geçiş **(0,1,0)**. Bizimki **(0,3,2)** — hepsinden yüksek. Şeridin
`opacity`/`transform`'una dokunan, yarışan **hiçbir `!important` yok** (`via-product-overrides.css`'in
şerit kuralları `:558-612` ızgara/ölçü; `via-mobile-app.css` yalnız `:1090-1094` `bottom` ve
`:1117-1121` `#wa-fab`). Özgüllük eşit olmadığında yükleme sırasının hükmü yoktur.
**Taslaktaki «yükleme sırası garanti değil, `!important` şart» gerekçesi yanlıştı** ve
önizlemedeki gerçek ölçüm `!important`'sız hâlin çalıştığını doğruladı.
Dosyada `!important` sayısı **bir AZALDI** (silinen satır), artmadı.

### `:has()` YOK

Şerit zaten `<sticky-add-to-cart>`'ın içinde (temanın kendi `:327` seçicisi bunu kanıtlıyor)
→ düz soy seçici yetiyor. Stok kapısı seçicinin **kendisinde**; `:has()` desteklemeyen
tarayıcıda da şerit açılıyor.

### Tek başına «şeridi göster» niçin yetmezdi

3., 4., 5. kurallar `data-stuck` arıyordu. Şerit görünür olup kapı beklenseydi alt boşluk
**0** kalır, çerez bandı şeridin **altında** kalırdı — 996132'nin düzelttiği çakışma geri
gelirdi. Bu yüzden görünürlük **ve** kapı kaldırma **aynı pakette**.

## Çivi — 276 kapı

- **A · paket bütünlüğü (71):** md5'ler · CR 0 · tek dosya · ÖNCESİ = 996132'nin SONRASI'sı ·
  996132 paketinin kendi dosyaları değişmedi · **996132 bloğundan önceki her bayt aynı** ·
  dokunulmayan 4 kural (nav, `.vm-search`, şerit `bottom`, **masaüstü `:705`**) birebir ·
  kapısı kalkan 3 kural ÖNCESİ'nde **yok**, SONRASI'nda tek; kapılı hâlleri SONRASI'nda yok ·
  silinen satır ÖNCESİ'nde **vardı** (negatif kanıt) · sayımlar (`data-stuck` −3 ve geriye
  **tek** kaldı, o da masaüstünde; `padding-bottom` −1; `!important` −1; `@media` +1) ·
  renk kümesi değişmedi · blok bildirimleri **tam olarak** `{transform, opacity,
  transition-property}` · blokta `!important`/`display`/`bottom`/`grid`/`font`/`:has(` **yok** ·
  `transform` değeri temanın `:323`'üyle birebir · yama ikinci kez uygulanamaz.
- **B · gerçek kaskad (205):** Playwright, **sentetik sayfa, ağ yok** —
  320/360/390/430/749/**1280** px × **sayfa başı · kaydırılmış · tükenmiş varyant · bant
  kapalı** × ÖNCESİ/SONRASI. Sayfa başında ÖNCESİ'nin şeridi görünmüyor (negatif kanıt),
  SONRASI'nda görünüyor, alt boşluk şerit bandına eşit, son içerik şeridin altında kalmıyor,
  bant ve `#wa-fab` kesişmesi **0**, vuruş hedefleri düğmelerin içinde, bandın «Kabul Et»i
  hâlâ tıklanabilir; tükenmişte ve 1280'de ÖNCESİ ile **birebir aynı**.

## Önizlemede ölçüm — **107/107 yeşil**

Gerçek ürün sayfası, `Shopify.theme.id` her ölçümde doğrulandı. **Çerez bandına tıklanmadı,
onay çerezi yazılmadı** (taze oturumda bant zaten açık — «bant açıkken vuruş kanıtı» isteği
bunu gerektiriyor). Shopify'ın **önizleme çubuğu** (`#PBar…`) iki tarafta da gizlendi: canlıda
yok, önizlemede ekranın altını kaplıyor; eşit koşul için.

| 390 px | CANLI (bugün) | ÖNİZLEME (996134) |
|---|---|---|
| **Sayfa başı** — şerit `y` / yükseklik | **884** / 114 → ekranın **altında** (görünür alan 844) | **730** / 114 → **ekranın içinde** |
| Sayfa başı — `opacity` | **0** | **1** |
| Sayfa başı — `body` alt boşluğu | **0 px** | **114 px** (= `--vm-serit-ust`) |
| Sayfa başı — çerez bandı `y` | 643 | **589** (şeridin üstüne çıktı) |
| Sayfa başı — `#wa-fab` `y` | 577 | **525** |
| Sayfa başı — şerit↔bant / şerit↔fab kesişmesi | — | **0 / 0** |
| Sayfa başı — vuruş: «Sepete ekle» · «Hemen al» · «Kabul Et» | — | üçü de **kendi düğmesinin içinde** |
| `transition-property` | `transform, opacity, display` | **`none`** (animasyonsuz açılış) |
| **Kaydırılmış** — şerit, kargo satırı, görsel, bilgi, fiyat, «Hemen al», sepet, bant, `#wa-fab`, alt boşluk | — | **hepsi CANLI ile BİREBİR** |
| Alt nav | gizli | **gizli** (değişmedi) |
| `#wa-fab` görünür | evet | **evet** (gizlenmedi) |
| Yatay taşma | yok | **yok** |

| 1280 px (masaüstü) | Sonuç |
|---|---|
| Sayfa başı **ve** kaydırılmış: şerit, bant, `#wa-fab`, kargo satırı, görsel, bilgi, fiyat, «Hemen al», sepet kutuları | **CANLI ile birebir aynı** |
| `opacity` · `transform` · `transition-property` · `body` alt boşluğu · nav | **CANLI ile birebir aynı** |

Kareler: `YANYANA-390-sayfabasi.png`, `YANYANA-390-kaydirilmis.png` (CANLI ÷ ÖNİZLEME yan yana)
ve tekil kareler `{390,1280}-{sayfabasi,kaydirilmis}-{CANLI,ONIZLEME}.png`.

## ✅ CANLIDA ÖLÇÜM (basımdan sonra) — **135/135 yeşil**

**Düz canlı URL**, `preview_theme_id` **YOK**, Shopify önizleme çubuğu (`#PBar…`) sayfada
**hiç yok** (gerçekten canlı). `Shopify.theme.id` = **195348856964** her ölçümde doğrulandı.
Çerez bandına **tıklanmadı**, onay çerezi **yazılmadı** — bant açık hâlde ölçüldü.

Karşılaştırma **iki yönlü**:

| Kapı | Sonuç |
|---|---|
| **(a)** 390 ve 1280 px × sayfa başı ve kaydırılmış: şerit, bant, `#wa-fab`, kargo satırı, görsel, bilgi, fiyat, «Hemen al», sepet kutuları + `opacity` + `transform` + `transition-property` + alt boşluk + nav | **ÖNİZLEMEDE ölçülenle BİREBİR aynı** ✅ |
| **(b)** 390 px sayfa başı, basımdan **önceki** canlı ile | `opacity` **0 → 1** · şerit **ekran dışı → ekranın içinde** · alt boşluk **0 px → 114 px** · geçiş **`transform, opacity, display` → `none`** ✅ |
| 390 px sayfa başı: şerit kutusu | basımdan önceki **kaydırılmış** canlı şeritle **birebir aynı** → tasarım değişmedi ✅ |
| 390 px sayfa başı: şerit↔bant · şerit↔`#wa-fab` kesişmesi | **0 · 0** · bant ve fab şeridin **üstünde** ✅ |
| 390 px sayfa başı: vuruş (bant açıkken) | «Sepete ekle» · «Hemen al» · «Kabul Et» → **üçü de kendi düğmesinin içinde** ✅ |
| 390 px **kaydırılmış** | dokuz kutunun tamamı + alt boşluk, basımdan **önceki canlı** ile **birebir** ✅ |
| **1280 px** (sayfa başı ve kaydırılmış) | dokuz kutu + `opacity` + `transition-property` + alt boşluk, basımdan **önceki canlı** ile **birebir** — masaüstü değişmedi ✅ |
| Alt nav gizli · `#wa-fab` görünür · yatay taşma yok | ✅ |

Ölçülen canlı değerler (390 px): şerit `y=730 h=114`, alt boşluk `114px` (= `--vm-serit-ust`),
çerez bandı `y=589`, `#wa-fab` `y=525` — sayfa başında **ve** kaydırılmışta **aynı**.
1280 px: sayfa başı `opacity 0` / `y=864`, kaydırılmış `opacity 1` / `y=693`, alt boşluk `0px`
— hepsi basımdan önceki canlıyla aynı.

Kareler → `C:/Projeler/viamood-notlar/996134-ekran-CANLI/`:
`YANYANA-{390,1280}-{sayfabasi,kaydirilmis}.png` — her biri **1) CANLI ÖNCESİ ·
2) ÖNİZLEME · 3) CANLI SONRASI** yan yana; artı ham `olcum-CANLI.json`.

## Geri alma

```
python tema-yamalari/yerel-bas.py 996134-serit-hep-acik KIP=GERI TEMA_ID=195348856964
```
Dosyayı ÖNCESİ'ne (`33111f82`, yani 996132'nin SONRASI'sı) döndürür — şerit yine yalnız
kaydırınca çıkar. Önizleme için `TEMA_ID=198470271108`.

## Yapılmayanlar

Shopify admin ve Meta paneline **girilmedi** ·
Admin API'de tema varlığı PUT'u dışında **hiçbir yazma** · çerez bandına **tıklanmadı**, onay
çerezi **yazılmadı** · sipariş/taslak, ödeme formu, kart bilgisi **yok** · `.env.local`
**okunmadı** (yalnız `yerel-bas.py` ortam değişkeni olarak yükledi) · 996132 paketine
**dokunulmadı** · önizleme 198435668100 (996133) **silinmedi**.
