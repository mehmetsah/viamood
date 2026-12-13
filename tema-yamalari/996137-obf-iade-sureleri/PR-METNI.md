# #996137 — ÖBF onay kapısı + 14 günlük iade süreleri (sunucu; tema yalnız önizlemede)

> Başlık (PR formuna): `#996137 — ÖBF onay kapısı + 14 günlük iade süreleri (sunucu; tema yalnız önizlemede)`
> Dal: `kod/996137-obf-iade-sureleri` → `main`

## Niçin

Mesafeli Sözleşmeler Yönetmeliği uyumu. Canlıda ölçülen üç eksik:

1. `/pages/iade-ve-teslimat` «**10 gün** içinde malı geri gönderir» diyordu → yönetmelik **14 gün**.
2. Para iadesi süresinin **başlangıcı** iki sayfada da yanlış/eksikti **ve iki sayfa birbiriyle çelişiyordu** (iade sayfası «cayma bildiriminin ulaştığı tarih», mesafeli «malın iadesinin ardından»).
3. **Ön Bilgilendirme Formu hiç yoktu** — ne sayfa, ne onay kutusu. Ödeme, hiçbir teyit alınmadan başlıyordu (canlı `via-checkout.liquid` tarandı: tek bir sözleşme onay kutusu yok).

## Bu PR'da ne var

| Dosya | Ne |
|---|---|
| `src/lib/odeme/obf.ts` | **YENİ** — tek kapı (`obfDenetle`) + kanıt üreteci (`obfNitelikleri`, `obfNotSatiri`, `taslakOnayAlanlari`) |
| `payment/{halkode,iyzico,paytr}/initialize` | kapı + taslak `note_attributes` |
| `payment/{havale,cod}/create` | kapı |
| `create-storefront-order.ts` · `native-create-order.ts` | kanıt satırları |
| `tema-yamalari/996137-obf-iade-sureleri/` | tema paketi — **canlıya basılmadı**; yalnız `198846840964` numaralı önizleme temasına basıldı (KURU koşu + md5 kapıları geçti) |

**Kapının yeri:** `req.json()` + eksik-alan denetiminden **hemen sonra**, `kartDenetle` /
`trustedDiscountDetailed` / taslak açılışından **önce**. Onaysız istek Shopify'da taslak
bırakmaz, sağlayıcıya tek bayt gitmez, kart hiçbir yere iletilmez, 9B'nin `girisimYaz`
satırına hiç gelinmez. Yanıt **422 + CORS başlıkları** (başlıksız 422 tarayıcıda okunamıyor;
müşteri açık metin yerine «Bağlantı hatası» görürdü).

**Kanıt** siparişin kendi alanlarında — yeni kolon / tablo / göç **yok**:
`_obf_onay` · `_obf_surum` · `_obf_zaman` (ISO) · `_obf_zaman_tr` (Europe/Istanbul,
`13.12.2026 22:04`) · `_obf_baglanti`. Yerli depoda `note_attributes` olmadığı için notun
sonuna tek satır.

**`ODEME_OBF_ZORUNLU` (varsayılan KAPALI)** yalnız dağıtım penceresi için: tema canlıya
basılmadan sunucu dağıtılırsa eski tema alanı hiç göndermez ve sıkı kapı bütün ödemeleri
kırardı. ⚠ Alan **gelip** «onaylanmadı» diyorsa istek **bayraktan bağımsız** reddedilir.

## 9B (#996136) bozulmadı

`git diff origin/main..HEAD --stat` → `lib/halkode/*`, `odeme/taslak-ac.ts`,
`odeme/girisim.ts`, `odeme/mutabakat*.ts`, `drizzle/`, `sections/via-order-success.liquid`:
**0 satır**. Dal `origin/main` (547cba8, PR #63 merge) üzerine kuruldu.

## Ölçüm

- `npx vitest run tests/996137-obf.test.ts` → **62/62**. Beş rotanın POST'u **gerçekten**
  koşuyor; onaysız istekte sağlayıcı/Shopify/kupon uçlarının **çağrılmadığı** ölçülüyor
  (yalnız 422 ölçmek yetmez: 29 Kas 2026'da para tam da akış durmadığı için çekildi).
  Altı hâl (bayrak × alan), ±24 saat damga kelepçesi, `zamanTr` saat dilimi ve gece yarısı,
  metin kapıları (çelişki yok, «10 gün» yok, «Beyoğlu» yok, uydurma e-posta yok).
- `npx tsc --noEmit` → `src/` ve `tsconfig.deploy.json`: **0 hata**.
- `tests/kaynak-izi.test.ts` nöbeti yeni şekle göre güncellendi: kaynak alanları artık
  ÖBF satırlarıyla **birlikte** yayılıyor. Ayrı yayılımlar birbirinin `note_attributes`'ını
  **ezerdi** — nöbetin koruduğu şey tam da bu; `taslakOnayAlanlari` birleştirmeyi tek yerde
  yapıyor ve yeni çivi satırların taslak yüküne gerçekten ulaştığını da ölçüyor.

## Merge ÖNCESİ / SONRASI sıra

1. Bu PR merge (**Yunus'un sözüyle**) → sunucu dağıtımı, `ODEME_OBF_ZORUNLU` **yok/0**.
2. Tema önizlemede ölçülür → «canlıya bas».
3. Canlı temada onay kutusu çalışıyor → `ODEME_OBF_ZORUNLU=1` + pm2 restart.
4. Geri dönüş tek değişkenle: `0`.

## Tema paketinde 13 Ara ikinci tur

ÖBF 4. bölümündeki ödeme altyapısı cümlesi, ödeme sayfasının kendi dipnotundaki unvanla
eşitlendi (Yunus teyidi): «kart ödemeleri **HalkÖde (Halk Elektronik Para ve Ödeme
Hizmetleri A.Ş.) altyapısı ve 3D Secure doğrulaması** ile alınır». Unvan uydurulmadı;
`sections/via-checkout.liquid` ve `sections/via-legal-page.liquid` içinde **zaten geçen**
dizenin birebir aynısı. `md5.json` güncellendi, önizleme teması `SIFIRLA=1` ile canlı
tabanına eşitlenip yama yeniden basıldı. **Canlıya yazma yok.**

🤖 Generated with [Claude Code](https://claude.com/claude-code)
