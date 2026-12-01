# 996130 · Purchase değeri, kalemleri ve «1 saat kuralı» — BASIM KANITI

> **DURUM: CANLIDA** (1 Ara). Madde 2'nin **C + D + SAAT** kısmı. **A** kısmı repo
> tarafındaydı ve **PR #53** ile merge edildi (`d750397`), deploy ✓ — tema basımından
> **önce**. Önizleme teması 198386778244 ayrıca duruyor.

| | |
|---|---|
| **İş** | Madde 2 — C (yedek tetikleyici DOM'dan kurtarıldı) · D (contents/content_ids, VARYANT id) · SAAT (1 saat kuralı) |
| **Paket** | `tema-yamalari/996130-purchase-deger/` — tek dosya, **on çapa** |
| **Dosya** | `sections/via-order-success.liquid` — yalnız `<script>` bloğu; `<style>`, markup ve `{% schema %}` **bayt bayt korundu** |
| **Boyut** | 15 778 → **21 248** bayt |
| **md5** | `24d6b8d9dc7164968422660f9c9e4352` → **`c98936824eb775eba73f6f8183feeafa`** |
| **Çivi** | `tests/996130-purchase-deger-olcu.mjs` — **107/107 yeşil** |
| **Sunucu testleri** | `tests/996130-purchase-total-url.test.ts` 18/18 · `tests/996130-siparis-yasi.test.ts` 17/17 (PR #53) |
| **KURU** | `ON-KAPI OK`, PUT yok |
| **Canlı** | ✅ tema **195348856964** · ON-KAPI ÖNCESİ'yi doğruladı · `PUT 200` + `GET-BACK OK` · bağımsız taze GET: `c9893682` = **SONRASI**, yerel `SONRASI/` ile **bayt bayt aynı**, CR 0 |
| **Geri alma (canlı)** | `python tema-yamalari/yerel-bas.py 996130-purchase-deger KIP=GERI TEMA_ID=195348856964` |

---

## 1. Ölçülen üç sorun

**C — ciro sinyali DOM'a bağlıydı.** Kart yolunda tutar URL'de gelmediği için yedek
tetikleyici (`__viaMetaPurBekle`) beş iç içe koşulun en derinindeydi:
`order 8+ hane → poll → d.completed && d.name → d.items.length → box(DOM) → d.total`.
`[data-order-items]` yuvası yoksa ya da kalem listesi boşsa **Purchase hiç gitmiyordu**.

**D — katalog eşleşmesi yoktu.** Purchase yalnız `value`+`currency`+`order_id` taşıyordu;
`contents`/`content_ids` yok → Advantage+ katalog eşleşmesi kurulamıyor.

**SAAT — eski sayfa açılışı ciroyu tekrar sayıyordu.** Müşteri sonuç sayfasını günler
sonra yeniden açtığında (ya da linki paylaştığında) Purchase/GA4 yeniden gidiyordu.

## 2. Ne yapıldı

| # | Değişiklik |
|---|---|
| **C** | Yedek tetikleyici `if (d.items.length)` + `if (box)` dışına, `d.completed && d.name` dalının başına taşındı → DOM'dan ve kalem listesinden **bağımsız** |
| **D** | Purchase gövdesine `content_type:'product'` + `content_ids` + `contents` + `num_items`. **Kaynak: sepet anlık görüntüsü** (`/cart.js`) — sipariş özeti ucu varyant id vermiyor; `/cart.js` veriyor ve kart yolunda sepet bu sayfaya kadar temizlenmiyor. GET, sayfanın kendi `/cart/clear.js` çağrısından **önce** gider |
| **SAAT** | Purchase **ve** GA4 purchase tek kapıdan: `yas === null \|\| yas <= 3600`. Yaş **yalnız sunucudan** (`order-name` → `yas_sn`); kart `?draft=`, havale/kapıda **yeni `?siparis=`** kipi. Yaş alınamazsa (3 sn zaman aşımı / hata / alan yok) **BİLİNMİYOR** → olay bugünkü gibi gider |
| Yan düzeltme | API tabanı tek yere alındı (`_viaApi`); ham URL kopyası kalmadı |

**Dokunulmayanlar:** tek `fbq('track','Purchase')`, tek `gtag('event','purchase')`,
tekilleştirme damgaları (`via_fb_pur_<no>` localStorage · `vm_ga4_purchase_<no>`
sessionStorage), `eventID: 'via-pur-'+no` biçimi (CAPI ileride açılırsa eşleşir),
`/cart/clear.js`, sipariş no / durum linki / özet akışı.

## 3. Yama kapıları (`yama.py`)

On çapa, her biri **tek kez** · `<style>` ve `{% schema %}` dilimleri **bayt bayt aynı** ·
`<script>` öncesi ve `</script>` sonrası **aynı** · tek `fbq`/tek GA4 purchase ·
damga imzaları sabit · **kodda `product_group` YOK** · `content_type` tam 3 kez ·
`if (box)` içinde artık `__viaMetaPurBekle` yok · tek `/cart.js` GET ve `/cart/clear.js`'ten
**önce** · `_viaYas(`/`_viaTazeMi(` üçer kez · eşik tek sabitte (`_VIA_SAAT_SN = 3600`) ·
`order-name?` 2 çağrı, `siparis=` 1, `yas_sn` 1 · ham API URL'i 1 kez ·
**yaş bloğunda `Date.now`/`new Date`/`getTime` YOK** (istemci saati kullanılmıyor) ·
uzunluk farkı beklenen değere eşit · CR yok.

## 4. Çivi — **107/107 yeşil**

| Senaryo | ÖNCESİ | SONRASI |
|---|---|---|
| S1 havale (tutar URL'de) | Purchase 1, **kalem alanları YOK** | Purchase 1 + `content_type product`, `content_ids` varyant id, `contents` item_price, `num_items` |
| S2 kart + A biçimi | 1, kalemsiz | 1, kalemli · IBAN/havale içeriği basılmadı |
| **S3 tutar URL'de yok + `[data-order-items]` yuvası yok** | **0 — ölçülen hata** | **1** (değer özet ucundan) |
| **S4 API kalem listesi boş** | **0** | **1** |
| S5 ikinci açılış | — | 0 (localStorage damgası) |
| S6 `total=0 / abc / -5` | — | 0 |
| S7 `/cart.js` hata | — | 1, kalemsiz (olay kaybolmuyor) |
| S8 sepet boş | — | 1, kalemsiz |
| S9 `fbq` 1,2 sn geç | — | 1 (250 ms yeniden deneme) |
| S10 `__viaMetaPur` teşhis alanı | — | dolu |
| **S11 · «1 saat» (havale ve kart ayrı)** | — | 5 dk **1** · 59 dk **1** · 61 dk **0** · 2 gün **0** · yaş alınamadı **1** · yaş alanı yok **1** (GA4 de aynı; sayfa her durumda aynen) |
| S12 2 günlük sipariş | **1 (kural yok)** | 0 |
| S13 taze + ikinci açılış | — | 1 / 0 · GA4 damgası sekme kapsamlı → ÖNCESİ ile **birebir aynı** (gerileme yok) |
| S14 eski sipariş damgayı tüketmiyor | — | eski 0 → taze dönünce **1** |

## 5. Bağımsız teyit (taze GET)

| Tema | md5 | Durum |
|---|---|---|
| **CANLI** 195348856964 | `c9893682` | **SONRASI** · yerel `SONRASI/` ile bayt bayt aynı · CR 0 · tek Purchase · `content_type product` ✓ · kodda `product_group` yok |
| **ÖNİZLEME** 198386778244 | `c9893682` | aynı |

## 6. Sunucu tarafı canlı doğrulaması (PR #53 sonrası, salt okuma)

`order-name` ucu gerçek eski siparişlerle sorgulandı:

| İstek | Yanıt |
|---|---|
| `?draft=1318136643716` | `completed:true`, **eski alanların hepsi** (`name`, `items`, `status_url`, `total`) **+ `olusturma 2026-10-28T11:40:57+03:00`, `yas_sn 2 980 770` (34,5 gün)** |
| `?siparis=1275` | **yalnız** `ok`, `olusturma`, `yas_sn` (34,5 gün) — kalem/tutar/durum linki/PII yok |
| `?siparis=1298` | `yas_sn 2 294 444` (26,6 gün) |
| `?siparis=999999` (olmayan) | `ok:true`, `yas_sn: null` → tema **BİLİNMİYOR** sayar, olay gider |
| `?draft=` (boş) | **422** (eski davranış korundu) |

## 7. Canlıda ölçüm (düz URL, tema 195348856964 doğrulandı)

**GERÇEK sunucu yaşıyla — enjeksiyon YOK:**

| Senaryo | gerçek `yas_sn` | Purchase | GA4 | Sayfa |
|---|---|---|---|---|
| havale #1298 · **1280** | 2 294 522 (26,6 gün) | **0** | **0** | «Siparişiniz Alındı!» · sipariş no `#1298` |
| havale #1298 · **390** | 2 294 558 | **0** | **0** | aynen |
| kart taslak · 1280 | 2 980 921 (34,5 gün) | **0** | **0** | sipariş no `#1275` |

**Taze yaş taklidi (`yas_sn=300`) — aynı sayfa:**

| Senaryo | Purchase | değer | kalem | GA4 |
|---|---|---|---|---|
| havale · **1280** | **1** | 1750 TRY | `['51835342291076']` | 1 |
| havale · **390** | **1** | 1750 TRY | `['51835342291076']` | 1 |

`eventID: via-pur-1298` · hiçbir ölçümde IBAN/havale içeriği basılmadı ·
`facebook.com/tr` ve GA4 `collect` istekleri **engellendi**, `fbq`/`gtag` taklit edildi
→ **Meta'ya/Google'a hiçbir şey gitmedi**. Sepet eklemeleri geçici bağlamlarda kaldı ve
`/cart/clear.js` ile boşaltıldı.

> **Ölçülemeyen:** canlıda «59 dk / 61 dk sınırı» ve «kart + taze yaş» koşulları, mağaza
> bu oturumdaki otomatik sayfa yüklemelerini reddetmeye başladığı için (üç koşuda
> `Shopify.theme` okunamadı) tamamlanamadı. Aynı koşullar **önizlemede 8/8** ve
> **çivide (S11, havale + kart)** ölçülü; canlıda da gerçek yaşla 0 olay doğrulandı.

## 8. Yapılmayanlar

Shopify admin ve Meta panellerine **girilmedi** · Event Setup Tool'da olay **kurulmadı** ·
Admin API'de tema varlığı PUT'u dışında **hiçbir yazma** · sipariş/taslak oluşturma,
ödeme formu gönderme, kart bilgisi girme **yok** · gerçek piksele Purchase/AddToCart
**gönderilmedi** · çerez/onay bandı **tıklanmadı** · `.env.local` okunmadı, yalnız alt
sürece ortam değişkeni olarak yüklendi.
