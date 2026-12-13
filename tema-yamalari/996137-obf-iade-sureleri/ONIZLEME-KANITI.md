# #996137 — ÖBF + iade süreleri · ÖNİZLEME BASIM KANITI (13 Ara 2026)

⚠ **CANLIYA BASILMADI.** Basım, canlının `themeDuplicate` ile alınan kopyasına yapıldı.
Canlı tema (195348856964) basım sonrası SALT OKUMA ile yeniden ölçüldü, **değişmemiş**.

Önizleme teması: **198846840964** — «996137 obf iade sureleri ONIZLEME (Yunus)», rol `UNPUBLISHED`.

| dosya | ÖNCE (canlı = taban) | SONRA (GET-back) |
|---|---|---|
| sections/via-legal-page.liquid | 24492 B `2b6cbd5352c8f5085faa97e5fd3a6ea0` | 25284 B `8f97d54773edcff0fdcd68a883ec3d76` |
| sections/via-checkout.liquid | 147446 B `53e28da0509f7a8bf32b7d5f3ef0423f` | 158145 B `0a51aa77c9da85b666b4a7030ba051b3` |
| snippets/via-iade-kurallari.liquid | **YOK (404)** | 2848 B `fb159785bdc67100684f9c22fda4a866` |
| snippets/via-obf-metin.liquid | **YOK (404)** | 6992 B `1220d18f4c07e143bec75341b2a90ed2` |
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

## Geri alma

`python tema-yamalari/yerel-bas.py 996137-obf-iade-sureleri KIP=GERI TEMA_ID=198846840964`
→ iki bölüm ONCESI'ne döner, üç YENİ dosya **silinir**. Önizleme teması tümden silinebilir de
(silmeyi Yunus yapar).
