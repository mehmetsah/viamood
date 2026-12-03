# 996135 — sipariş bekliyor sonuç sayfası · BASIM KANITI

**Durum: 🟡 ÖNİZLEMEDE — canlıya BASILMADI.** Yunus'un ayrı «canlıya bas» onayı gerekir.

| | |
|---|---|
| İş | MADDE 9 · 9.5'in tema kısmı (#996135) |
| Dosya | `sections/via-order-success.liquid` — **tek dosya** |
| ÖNCESİ | `c98936824eb775eba73f6f8183feeafa` · 21 248 B · CR 0 (= 996130 SONRASI, bugünkü canlı) |
| SONRASI | `487af937c36869efadc144be3992f8c1` · 25 513 B · CR 0 |
| KURU | ✅ `ON-KAPI OK` · canlı tema 195348856964 = ÖNCESİ · **PUT yok** |
| ÖNİZLEME | ✅ **198470271108** · `PUT 200` · `GET-BACK OK` |
| Ölçüm | **108/108** (390 + 1280 px × başarılı/bekleyen × önizleme/canlı) |
| Kareler | `C:/Projeler/viamood-notlar/996135-ekran-ONIZLEME/` + ham `olcum.json` |

## Niçin

29 Kas 2026'da `vm0tmx21t1ud` referanslı ödemede **490,00 TL tahsil edildi, sipariş
oluşmadı** ve müşteri yine **«Siparişiniz Alındı!»** gördü: kargo sözü, «onay e-postanız
gönderildi» satırı, «Siparişini Takip Et» bağlantısı ve **Meta/GA4 Purchase**. Yani müşteri
yanlış bilgilendirildi, panoya **gerçek olmayan ciro** düştü ve elinde bize
başvurabileceği **tek bir numara bile** kalmadı.

Sunucu tarafı (9.1) artık taslak açılamazsa ödemeyi hiç başlatmıyor; **complete**
aşamasında kalan dar açık için callback'ler `order` yerine `durum=siparis-bekliyor`
gönderiyor. Bu paket o parametreyi **sayfada karşılıyor**.

## Değişiklik — 5 çapa

| # | Çapa | Ne yapıldı |
|---|---|---|
| ① | Başlık bloğu | Boyamadan önce koşan satır içi betik `document.documentElement`e `data-vm-odeme-durum="bekliyor"` yazar (FOUC yok). İkon, `h1` ve açıklama **iki hâlde ayrı**; `data-vm-basarili` / `data-vm-bekliyor` ile seçilir |
| ② | «Sipariş onayı e-postanıza gönderildi» satırı | Yalnız **başarı** hâlinde |
| ③ | Ödeme referansı satırı + WhatsApp bağlantısı | Yalnız **bekleyen** hâlde — elle kurtarmanın tek anahtarı müşterinin elinde kalır |
| ④ | «Siparişini Takip Et» | Yalnız **başarı** hâlinde (olmayan siparişin takibi gösterilmez) |
| ⑤ | CSS | İki hâlin görünürlüğü; `!important` **yok**, ölçü/ızgara/yazı tipi **değişmedi** |

**Ölçüm/Purchase `<script>` bloğuna DOKUNULMADI** — `yama.py` o bloğun **bayt bayt aynı**
kaldığını ayrı kapıyla sınar. Purchase zaten yalnız `order` varken atılıyor; bekleyen hâlde
`order` URL'de hiç olmadığı için olay **hiç çağrılmıyor**. Yani ciro sinyali, betiğe
dokunmadan, **girdisi kesilerek** durduruldu.

## yama.py kapıları

İdempotans · `#996130` yerinde · her çapa **tek** · **çapalar dışında hiçbir şey
değişmedi** · ölçüm/Purchase bloğu **bayt bayt aynı** · yeni parçalarda yasaklı simge yok
(`fbq(`, `gtag(`, `viaPurchaseGonder`, `localStorage`, `sessionStorage`, `cart/clear`,
`!important`) · erken betik **tek** `setAttribute` yapar, başka hiçbir şey · imleç sayıları
tam (`data-vm-basarili` 6, `data-vm-bekliyor` 8, `data-vm-ikon-basarili` 2,
`data-vm-ikon-bekliyor` 3) · **ölü seçici yok** (her yeni seçicinin markup karşılığı var) ·
başarı yolunun metinleri **hepsi** duruyor · `schema` değişmedi.

## Önizlemede ölçüm — 108/108

Her satır **390 ve 1280 px**'te, **önizleme ve canlı** temada ayrı ölçüldü
(`Shopify.theme.id` her karede doğrulandı; çerez bandına tıklanmadı, onay çerezi yazılmadı).

### Başarı yolu — **değişmedi**

| Kapı | Sonuç |
|---|---|
| `data-vm-odeme-durum` | **yazılmıyor** (iki temada da) |
| Görünen `h1` | `Siparişiniz Alındı!` — canlıyla **aynı** |
| Kargo sözü · e-posta sözü · «Siparişini Takip Et» | **duruyor**, canlıyla aynı |
| Bekleyen ikon/başlık/açıklama/WhatsApp | **gizli** (`display:none`) |
| Purchase girdileri `order` + `total` | **duruyor** (`1318136643716`, `950.00`) |
| Meta/GA4 damgaları ve ağ istekleri | **canlıyla birebir aynı** |

> ⚠️ **Dürüst sınır:** bu makinede Meta pikseli otomatik tarayıcıda hiç kurulmuyor
> (`fbq` tanımsız) — plandaki **açık bulgu 4**'ün aynısı. «Purchase atıldı» bu ortamda
> **pozitif** gözlemlenemez, o yüzden öyle bir kapı kurulup yeşil gösterilmedi. Yerine
> **fark yok** kapısı kuruldu: önizleme ile canlı aynı davranıyor.

### Bekleyen hâl — yeni

| Kapı | Sonuç |
|---|---|
| `data-vm-odeme-durum` | **`bekliyor`** |
| «Siparişiniz Alındı» ifadesi | sayfada **hiç yok** |
| Görünen tek `h1` | `Ödemeniz alındı — sipariş kaydınız tamamlanamadı` |
| Açıklama | «…tamamlanamadı. Lütfen aşağıdaki ödeme referansıyla WhatsApp'tan bize yazın, siparişinizi hemen oluşturalım. **Tekrar ödeme yapmayın.**» |
| Yanlış kargo sözü · e-posta sözü · takip bağlantısı | **yok / gizli** |
| Ödeme referansı (`vm…`) | **görünür** + «bu numarayı iletin» uyarısı + WhatsApp |
| İkon | saat ikonu; kutunun zemini başarı hâlinden **farklı** (tek bakışta «tamam» ile karışmaz) |
| `order` parametresi | URL'de **hiç yok** → Purchase'ın girdisi kesik |
| Meta/GA4 damgası · purchase ağ isteği | **yok** (üç bağımsız kanıt) |
| Yatay taşma · onay çerezi | 0 · yazılmadı |
| **Canlıda (yamasız) aynı URL** | hâlâ **«Siparişiniz Alındı!»** ⟵ negatif kanıt |

## Bağımsız incelemenin bu pakette bulduğu iki kusur — DÜZELTİLDİ

| # | Kusur | Düzeltme |
|---|---|---|
| **3** | `[data-vm-bekliyor]{display:none}` markup'tan **~70 satır SONRA** geliyordu. Ayrıştırıcı oraya varmadan, ödemesi **BAŞARILI** bir müşteri «tamamlanamadı / **Tekrar ödeme yapmayın**» metnini bir kare görebilirdi — yani «başarı yolu bayt bayt aynı» kuralı delinmişti | Gizleme kuralı, markup'tan **ÖNCE**, erken betiğin hemen yanına ayrı bir `<style>` olarak kondu. `yama.py` artık `<style>`'ın `<h1 data-vm-bekliyor>`'dan önce geldiğini ve o blokta **hiçbir görünüm kuralı olmadığını** kapıyla sınıyor |
| **11** | Bekleyen başlık «siparişiniz **hazırlanıyor**» diyordu — iki satır altındaki gövde «sipariş kaydınız **tamamlanamadı**» derken. 29 Kas şikâyeti tam olarak «siparişim var sanmıştım»dı | Başlık **«Ödemeniz alındı — sipariş kaydınız tamamlanamadı»** oldu. `yama.py` başlıkta «hazırlanıyor» geçmesini **yasaklıyor** |

## Metin düzeltmesi — 4 Ara (Yunus)

Önceki metin «**ekibimiz bilgilendirildi** ve siparişinizi elle oluşturacak» diyordu.
Uyarı e-postası (`info@viamood.com`) **9B'de** gelecek; bugün ekibe giden hiçbir bildirim
**yok** — yani cümle **yanlış bilgiydi**. Yerine müşteriye ne yapacağı söyleniyor:

> Lütfen aşağıdaki ödeme referansıyla WhatsApp'tan bize yazın, siparişinizi hemen
> oluşturalım. **Tekrar ödeme yapmayın.**

Sayfada zaten **WhatsApp bağlantısı** (`wa.me`, tema ayarından) ve **ödeme referansı**
satırı vardı — metin artık ikisini de işaret ediyor. Yeni kapılar: `yama.py` bekleyen
metinde `bilgilendirild` / `ekibimiz` / `elle oluştur` geçmesini **yasaklıyor**, `WhatsApp`
+ `ödeme referans` + `Tekrar ödeme yapmayın` geçmesini **şart koşuyor**; aynı kapı
`tests/996135-odeme-taslaksiz.test.ts`'te ve ölçüm betiğinde de var.

**9B'de** e-posta canlıya çıkınca cümle geri eklenecek (plana not düşüldü).

| | |
|---|---|
| `SONRASI` md5 | `487af937…` → **`bd0112e72965cd2d761051ac91d9797e`** (25 555 B, CR 0) |
| Önizleme | **198470271108** — `SIFIRLA=1` ile önce canlı tabanına (`c9893682…`) eşitlendi, sonra yeni yama basıldı |
| Ölçüm | **112/112** (önceki 108 + 4 yeni kapı) |
| Çivi | **104/104** (üç test dosyası) |

## Önizleme adresleri

- Bekleyen: `https://viamood.com.tr/pages/siparis-alindi?ref=vm1318136643716tabc&durum=siparis-bekliyor&yontem=kart&total=950.00&preview_theme_id=198470271108`
- Başarılı: `https://viamood.com.tr/pages/siparis-alindi?ref=vm1318136643716tmvrv6scb&order=1318136643716&yontem=kart&total=950.00&preview_theme_id=198470271108`

## ⚠️ Önizleme teması niçin TAZE DEĞİL

`themeDuplicate` **`newTheme: null`** döndü, `userErrors` boş. Sebep: mağazada
**20/20 tema** var, Shopify sınırı dolu. Tema **silmek Yunus'un kararı**, bu yüzden
silinmedi; onun yerine **996134'ün önizlemesi (198470271108)** kullanıldı — 996134 canlıya
çıktığı için o önizleme tüketilmişti. **Ön kapı**, hedef dosyanın (`via-order-success.liquid`)
o temada canlıyla **bayt bayt aynı** (`c98936…`) olduğunu basımdan önce doğruladı; ölçüm
ayrıca canlı temayla karşılaştırmalı yapıldı. `bas.py`'ye bu durumu **ham `TypeError`
yerine anlaşılır mesajla** durduran dal eklendi.

## Geri alma

```
python tema-yamalari/yerel-bas.py 996135-siparis-bekliyor KIP=GERI ONIZLEME_ID=198470271108
```

Canlıya basıldıktan sonra: `… KIP=GERI TEMA_ID=195348856964`
