# REFERANS — niçin burada

`templates__page.odeme.json`: canlı temadan (195348856964) 2 Ara'da **salt okuma** GET ile
alındı. İki şeyi kanıtlıyor:

1. `sections/via-checkout.liquid` yalnız bu şablon tarafından kullanılıyor → yama başka
   hiçbir sayfayı etkilemez.
2. `"kart_gateway": "halkode"` → **canlı kart yolu Halköde**. Halköde'de ödeme formu
   YERELDE çizilir (`renderHalkodeForm`, via-checkout.liquid:1316) ve sunucuya istek
   gitmez; `halkode/initialize` ancak kart bilgisi girilip "Öde" basılınca çağrılır.
   iyzico/paytr yolları ise `initialize`'ı form açılışında çağırır ve o uçlar Shopify'da
   **taslak sipariş** açar — ölçümde o iki yüzey bu yüzden ağ katmanında saplanır.

`bas.py` bu klasörü **hiç okumaz** (SIRA dışında). Dosya yalnız kanıt olarak duruyor.
