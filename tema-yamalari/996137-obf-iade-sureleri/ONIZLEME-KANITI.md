# #996137 — ÖBF + iade süreleri · ÖNİZLEME BASIM KANITI (13 Ara 2026)

⚠ **CANLIYA BASILMADI.** Basım, canlının `themeDuplicate` ile alınan kopyasına yapıldı.
Canlı tema (195348856964) basım sonrası SALT OKUMA ile yeniden ölçüldü, **değişmemiş**.

Önizleme teması: **198846840964** — «996137 obf iade sureleri ONIZLEME (Yunus)», rol `UNPUBLISHED`.

| dosya | ÖNCE (canlı = taban) | SONRA (GET-back) |
|---|---|---|
| sections/via-legal-page.liquid | 24492 B `2b6cbd5352c8f5085faa97e5fd3a6ea0` | 25284 B `8f97d54773edcff0fdcd68a883ec3d76` |
| sections/via-checkout.liquid | 147446 B `53e28da0509f7a8bf32b7d5f3ef0423f` | 160398 B `38ac9cbf5ceae8b6dbecb85b86eaa717` (üçüncü tur) |
| snippets/via-iade-kurallari.liquid | **YOK (404)** | 2848 B `fb159785bdc67100684f9c22fda4a866` |
| snippets/via-obf-metin.liquid | **YOK (404)** | 7658 B `fe3eb52142c3691aff2c313bf0f4c107` (ikinci tur) |
| templates/page.on-bilgilendirme-formu.json | **YOK (404)** | 165 B `1c39af28b349a9254231eeabb00ae920` |

Beş dosyanın beşinde de PUT 200 + GET-back **OK**. Sıra: önce snippet'ler ve şablon, sonra
onları render eden bölümler — tersi olsaydı bölüm bir süre var olmayan snippet'i render eder,
sayfa boş çizilirdi.

## Canlı tema basımdan SONRA (salt okuma)

| dosya | md5 | durum |
|---|---|---|
| sections/via-legal-page.liquid | `2b6cbd5352c8f5085faa97e5fd3a6ea0` | değişmemiş |
| sections/via-checkout.liquid | `53e28da0509f7a8bf32b7d5f3ef0423f` | değişmemiş |
| sections/via-order-success.liquid | `bd0112e72965cd2d761051ac91d9797e` | değişmemiş = **996136 ONCESI** (o paket hâlâ basılmamış) |
| snippets/via-iade-kurallari.liquid · via-obf-metin.liquid · templates/page.on-bilgilendirme-formu.json | **404** | canlıya hiç yazılmadı |

## Önizlemede ölçülenler

- `/pages/iade-ve-teslimat`: «10 gün içinde malı» **yok**, 14 gün var; üç başlangıç hâli
  görünüyor; «Cayma bildirimi için: e-posta» ve «İletişim: telefon» ayrı satırlarda.
- `/pages/mesafeli-satis-sozlesmesi`: Madde 5.1-5.4; «Beyoğlu» **0**, «Vergi Dairesi: Beylikdüzü».
- **Çelişki yok:** iki sayfadan DOM üzerinden çıkarılan üç ortak cümle (geri gönderme ·
  geri ödeme + üç başlangıç · PTT/ücretsiz/iade kodu) **birebir aynı dize**.
- `/pages/odeme`: onay satırı yöntem seçicinin hemen altında, yöntem gövdesinden ÖNCE.
  Kutu boşken ana düğme pasif ve «Ön Bilgilendirme Formu'nu onaylayın» yazıyor.
  Kart «Öde»ye basılınca kırmızı uyarı çıkıyor, sayfa onay satırına kaydırıp vurguluyor.
  **Ağ kaydı: `/api/v1/payment/*` isteği 0** (aynı sürede 8 başka istek kaydedildi → izleyici çalışıyor).
  Kutu işaretlenince düğme «Siparişi Tamamla» olup etkinleşiyor.
- ÖBF penceresi sepetten doluyor: ürün satırı, Ara toplam 490,00 TL, Kargo **Ücretsiz**,
  Ödenecek toplam **490,00 TL** — Sipariş Özeti ile birebir aynı. Sürüm `OBF-20261213`.
  Kapıda ödeme gövdesinde yalnız **Nakit** var (kapıda kart kapalı).
- `/pages/on-bilgilendirme-formu` → **404**: şablon basıldı ama SAYFA KAYDI admin'den
  açılmalı (Yunus). Açılana dek bu adres 404 verir.

## İkinci tur — 13 Ara, ÖBF §4 unvanı + 390 px

ÖBF 4. bölümü Yunus'un teyidiyle güncellendi: «kart ödemeleri **HalkÖde (Halk Elektronik
Para ve Ödeme Hizmetleri A.Ş.) altyapısı ve 3D Secure doğrulaması** ile alınır». Unvan
uydurulmadı — `sections/via-checkout.liquid` dipnotunda ve `via-legal-page` içinde **zaten
geçen** dizenin birebir aynısı.

Önizleme teması `SIFIRLA=1` ile önce canlı tabanına eşitlendi (üç yeni dosya silindi, iki
bölüm ONCESI'ne döndü), sonra yama yeniden basıldı: **beş dosyada PUT 200 + GET-back OK**.
`snippets/via-obf-metin.liquid` yeni md5 `fe3eb52142c3691aff2c313bf0f4c107` (7658 B).
KURU koşu canlı üzerinde yeniden ölçüldü: beş ON-KAPI OK, **PUT YOK**.
Basımdan sonra canlı tema yine salt okuma ile ölçüldü: **değişmedi** (üç bölüm md5 aynı,
üç yeni dosya 404).

### 390 px ekran görüntüleri — nasıl alındı

Chrome penceresi yeniden boyutlandırılamıyor (`resize_window` 390/700/1000 denendi,
`innerWidth` hep **1920**; pencere Chrome tarafında «maximized» durumda kalıyor, yeni
pencere açmak da değiştirmedi). Bunun yerine sayfanın **kendi kökeninde** 390 px genişliğinde
bir `srcdoc` iframe kuruldu: belge ebeveynin kökeninde çizildiği için çerçeveleme engeline
takılmıyor, medya sorguları iframe'in kendi genişliğine bakıyor. Ölçüldü:
`iframe.contentWindow.innerWidth === 390` ve `matchMedia('(max-width:480px)').matches === true`
→ **gerçek mobil düzen**. Sepet ve oturum aynı köken olduğu için ödeme sayfası canlı sepetle
(490,00 TL) çalıştı; `data-go="2"` ile 2. adıma geçildi.

| görüntü | ne gösteriyor |
|---|---|
| `screenshot-1797183014362-7.png` | iade sayfası §3 (üç başlangıç hâli) + §4 (14 gün, PTT, ücretsiz) |
| `screenshot-1797183036828-8.png` | mesafeli Madde 5.1-5.3 (yeni 5.1 cümlesi dâhil) |
| `screenshot-1797183150788-9.png` | ödeme: Kargo PTT **Ücretsiz**, yöntem seçici, hemen altında ÖBF onay satırı, sonra kart gövdesi |
| `screenshot-1797183158900-10.png` | ÖBF penceresi §1-§3 (satıcı, canlı sepet 490,00 TL, Kargo Ücretsiz) |
| `screenshot-1797183167386-11.png` | ÖBF §4 — **yeni unvan** + §5 + §6 |
| `screenshot-1797183196154-13.png` | Sipariş Özeti: Toplam 490,00 TL, CTA **pasif**: «Ön Bilgilendirme Formu'nu onaylayın» |

390 px ölçümünde hiçbir ödeme düğmesine basılmadı; CTA zaten pasifti.

## PR

**#64** — https://github.com/mehmetsah/viamood/pull/64 (GitHub API ile açıldı, `gh` yok).
Taban `main`, dal `kod/996137-obf-iade-sureleri`, `mergeable_state: clean`.
CI kontrolü **`verify` → success**. Tek anotasyon bu işle ilgisiz: GitHub'ın
«Node.js 20 is deprecated» uyarısı (`actions/checkout@v4`, `actions/setup-node@v4`).

## Üçüncü tur — «Seçilen ödeme şekli» satırındaki yazım

ÖBF penceresindeki `data-obf-odeme` kutusu bölümün kendi JS'inden gelen bir etiket basıyordu:
«Kredi / banka kartı (**Halköde** altyapısı, 3D Secure)». Aynı pencerede §4 «HalkÖde» diyordu.
Etiket **«HalkÖde»** olarak düzeltildi (`yama.py` çapası + `SONRASI`). Değişen **tek satır**:
`sections/via-checkout.liquid:1224`. Yeni md5 `38ac9cbf5ceae8b6dbecb85b86eaa717` (160398 B).
Kaynak kodun yorum satırlarındaki «Halköde» yazımlarına dokunulmadı (müşteri metni değil,
üstelik çoğu ONCESI'nden geliyor).

KURU yeniden koştu (5 ON-KAPI OK, PUT YOK), önizleme `SIFIRLA=1` ile tabana eşitlenip yeniden
basıldı (5/5 PUT 200 + GET-back OK), çivi **62/62**, canlı tema basımdan sonra yine salt okuma
ile ölçüldü: **değişmedi**.

## Geri alma

`python tema-yamalari/yerel-bas.py 996137-obf-iade-sureleri KIP=GERI TEMA_ID=198846840964`
→ iki bölüm ONCESI'ne döner, üç YENİ dosya **silinir**. Önizleme teması tümden silinebilir de
(silmeyi Yunus yapar).
