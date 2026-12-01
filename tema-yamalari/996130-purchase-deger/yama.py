# #996130 — PURCHASE DEGERI, KALEMLERI VE «1 SAAT KURALI»
#          (madde 2 · C + D + SAAT; A ayri REPO dalinda)
#
# SORUN (olculdu, 29 Kas + 1 Ara):
#   Meta «value alanlari tespit edilemiyor» uyarisi. Purchase olayi
#   sections/via-order-success.liquid'de atiliyor ama:
#   C) Kart yolunda tutar URL'de GELMEDIGI icin yedek tetikleyici
#      (__viaMetaPurBekle) BES ic ice kosulun en derinindeydi:
#        order 8+ hane -> poll -> d.completed && d.name -> d.items.length -> box(DOM) -> d.total
#      `[data-order-items]` yuvasi yoksa ya da kalem listesi bossa ciro sinyali
#      HIC gitmiyordu. Yedek artik DOM'dan ve kalem listesinden BAGIMSIZ.
#   D) Purchase yalnizca value+currency+order_id tasiyordu; `contents`/`content_ids`
#      yoktu -> Advantage+ katalog eslesmesi yapilamiyordu.
#
# EK KURAL — «1 SAAT KURALI» (Yunus, 1 Ara):
#   Purchase (Meta) ve GA4 purchase olaylari YALNIZ siparis 1 SAATTEN YENIYSE gider.
#   Daha eskiyse sayfa AYNEN gorunur, yalniz iki OLAY gonderilmez (musteri sonuc
#   sayfasini gunler sonra yeniden actiginda ciro tekrar sayilmasin).
#   YAS MUSTERININ SAATINDEN HESAPLANMAZ — telefon saati yanlis olabilir. Tek
#   dogruluk kaynagi SUNUCU ucu: order-name artik `yas_sn` donuyor
#   (src/app/api/v1/payment/paytr/order-name/route.ts · #996130-SAAT).
#     · kart yolu     : ?draft=<taslak id>    (8+ haneli order)
#     · havale/kapida : ?siparis=<siparis no> (yeni kip, YALNIZ yas doner)
#   SUNUCUDAN YAS ALINAMAZSA (hata / zaman asimi / alan yok) yas BILINMIYOR kabul
#   edilir ve olay BUGUNKU GIBI gider: gercek satis kaybolmasin.
#   Tarayicidaki "bir kez" damgalari AYNEN korunur; olay GITMEZSE damga YAZILMAZ.
#
# KARAR (Yunus, 30 Kas): katalog VARYANT id ile eslesiyor ->
#   `content_ids` ve `contents[].id` VARYANT id tasir, `content_type: 'product'`
#   olur ('product_group' DEGIL).
#
# KALEM KAYNAGI = SEPET ANLIK GORUNTUSU (/cart.js), nicin:
#   · order-name ucu yalniz title/qty/price donduruyor, VARYANT ID YOK
#     (src/app/api/v1/payment/paytr/order-name/route.ts) -> katalog eslesmesi
#     icin kullanilamaz.
#   · /cart.js variant_id + quantity + price(kurus) veriyor.
#   · KART yolunda sepet bu sayfaya kadar TEMIZLENMIYOR (clearCartAfterOrder yalniz
#     havale/kapida render'inda cagriliyor: via-checkout.liquid:1450, :1484) -> kart
#     siparislerinde kalemler GELIR. Havale/kapida yolunda sepet /pages/odeme'de
#     zaten temizlendigi icin kalem GELMEZ; o yolda Purchase bugun oldugu gibi
#     value+currency ile gider. Bu BILINCLI sinir, raporda yazili.
#   · GET en BASTA, sayfanin kendi /cart/clear.js cagrisindan ONCE yollanir.
#     Kalem gelmezse olay kalemsiz ama DEGERLI gider — Purchase ASLA kaybolmaz.
#
# TEK dosya, ON capa. CSS (<style>), markup ve {%% schema %%} bayt bayt korunur;
# yalnizca <script> blogunun icindeki yerler degisir.
#
# LF: tum okuma/yazma IKILI kipte. Bkz. kok .gitattributes ve bas.py'nin CR kapisi.
import os, re

LIQ = 'sections/via-order-success.liquid'
SIRA = [LIQ]

# ---------- 1) KALEM ANLIK GORUNTUSU (D) + API TABANI / SAAT SABITI ----------
CAPA1 = "  var params = new URLSearchParams(window.location.search);\n"
YENI1 = CAPA1 + """  /* ============ #996130-D · PURCHASE KALEMLERI (contents / content_ids) ============
     Kaynak: SEPET ANLIK GORUNTUSU. Niçin sepet: sipariş özeti ucu (paytr/order-name)
     yalnız title/qty/price döndürüyor, VARYANT ID yok; katalog ise VARYANT id ile
     eşleşiyor (Yunus, 30 Kas). /cart.js variant_id + quantity + price(kuruş) veriyor
     ve kart yolunda sepet bu sayfaya kadar TEMİZLENMİYOR.
     GET en BAŞTA gider — bu sayfanın kendi /cart/clear.js çağrısından ÖNCE.
     Gelmezse Purchase kalemsiz ama DEĞERLİ gider; olay asla kaybolmaz.
     Havale/kapıda yolunda sepet /pages/odeme'de temizlendiği için kalem gelmez. */
  var _viaKalemSozu = null;
  try {
    _viaKalemSozu = fetch('/cart.js', { headers: { accept: 'application/json' } })
      .then(function(r){ return r.json(); })
      .then(function(c){
        return ((c && c.items) || []).slice(0, 50).map(function(x){
          return { id: String(x.variant_id), quantity: Number(x.quantity) || 1,
                   item_price: Math.round((Number(x.price) || 0)) / 100 };
        }).filter(function(k){ return k.id && k.id !== 'null' && k.id !== 'undefined'; });
      })
      .catch(function(){ return null; });
  } catch(e) { _viaKalemSozu = null; }
  /* #996130-SAAT: API tabanı TEK yerde tanımlanır (aşağıdaki `var API` da bunu okur)
     ve «1 saat» sınırı tek sabitte durur. */
  var _viaApi = 'https://mctpt0va3m.execute-api.eu-north-1.amazonaws.com/prod';
  var _VIA_SAAT_SN = 3600;
"""

# ---------- 1b) «1 SAAT KURALI»: yas SUNUCUDAN okunur ----------
# `order` bu satirda tanimlaniyor; yas sorgusu ondan ONCE kurulamaz.
CAPA_YAS = "  var order = params.get('order');\n"
YENI_YAS = CAPA_YAS + """  /* ============ #996130-SAAT · «1 SAAT KURALI» (Yunus, 1 Ara) ============
     Purchase (Meta) ve GA4 purchase YALNIZ sipariş 1 saatten yeniyse gider. Sayfa
     her zaman AYNEN görünür; yalnız iki OLAY kapılanır. Yaş MÜŞTERİNİN SAATİNDEN
     hesaplanmaz (telefon saati yanlış olabilir) — sunucu ucu `yas_sn` döndürüyor.
       kart yolu     : ?draft=<taslak id>     · havale/kapıda: ?siparis=<sipariş no>
     Yaş ALINAMAZSA (hata / zaman aşımı / alan yok) BİLİNMİYOR kabul edilir ve olay
     bugünkü gibi GİDER; gerçek satış kaybolmaz. «Bir kez» damgaları aynen korunur,
     olay gitmezse damga YAZILMAZ. */
  var _viaYasSozu = null;
  try {
    if (order) {
      _viaYasSozu = fetch(_viaApi + '/api/v1/payment/paytr/order-name?'
          + (/^\\d{8,}$/.test(order) ? 'draft=' : 'siparis=') + encodeURIComponent(order))
        .then(function(r){ return r.json(); })
        .then(function(d){
          var y = d && d.yas_sn;
          return (typeof y === 'number' && isFinite(y) && y >= 0) ? y : null;
        })
        .catch(function(){ return null; });
    }
  } catch(e) { _viaYasSozu = null; }
  function _viaYas(cb){                        /* cb(yas_sn | null) — null = BİLİNMİYOR */
    var bitti = false;
    var son = function(y){ if (bitti) return; bitti = true; cb(y); };
    var sayac = setTimeout(function(){ son(null); }, 3000);
    if (_viaYasSozu) {
      _viaYasSozu.then(function(y){ clearTimeout(sayac); son(y); })
                 .catch(function(){ clearTimeout(sayac); son(null); });
    } else { clearTimeout(sayac); son(null); }
  }
  function _viaTazeMi(yas){ return yas === null || yas <= _VIA_SAAT_SN; }
"""

# API tabani tek kaynaktan okunur (kopya URL kalmasin)
CAPA_API = "    var API = 'https://mctpt0va3m.execute-api.eu-north-1.amazonaws.com/prod';\n"
YENI_API = "    var API = _viaApi;   /* #996130-SAAT: taban yukarıda tek yerde tanımlı */\n"

# ---------- 1c) GA4 purchase da KAPILANIR ----------
CAPA_GA4 = """  // GA4 satın-alma (dönüşüm) olayı — gtag, Shopify GA4 entegrasyonuyla yüklenir
  try {
    if (order && typeof gtag === 'function') {
      var gaKey = 'vm_ga4_purchase_' + order;
      if (!sessionStorage.getItem(gaKey)) {
        sessionStorage.setItem(gaKey, '1');
        var amt = parseFloat(params.get('total') || params.get('amount') || '');
        var ev = { transaction_id: String(order), currency: 'TRY' };
        if (!isNaN(amt) && amt > 0) { ev.value = amt; }
        gtag('event', 'purchase', ev);
      }
    }
  } catch (e) {}
"""
YENI_GA4 = """  // GA4 satın-alma (dönüşüm) olayı — gtag, Shopify GA4 entegrasyonuyla yüklenir
  /* #996130-SAAT: «1 saat kuralı» bu olayı da kapılar. Yaş sunucudan gelir; gelmezse
     olay bugünkü gibi gider. Damga (vm_ga4_purchase_<no>) yalnız olay GİDERSE
     yazılır — kapı yüzünden atlanan olay damgayı TÜKETMEZ. */
  _viaYas(function(yas){
    if (!_viaTazeMi(yas)) return;
    try {
      if (order && typeof gtag === 'function') {
        var gaKey = 'vm_ga4_purchase_' + order;
        if (!sessionStorage.getItem(gaKey)) {
          sessionStorage.setItem(gaKey, '1');
          var amt = parseFloat(params.get('total') || params.get('amount') || '');
          var ev = { transaction_id: String(order), currency: 'TRY' };
          if (!isNaN(amt) && amt > 0) { ev.value = amt; }
          gtag('event', 'purchase', ev);
        }
      }
    } catch (e) {}
  });
"""

# ---------- 2) YEDEK TETIKLEYICI DOM'DAN CIKARILIR (C) ----------
# Eski satir `if (box) { ... }` icinde: kalem listesi bos ya da yuva yoksa Purchase
# hic atilmiyordu. Satir SOKULUR ve `d.completed && d.name` dalinin BASINA tasinir.
CAPA2_SOK = ("                if (d.total && typeof window.__viaMetaPurBekle === 'function') "
             "{ window.__viaMetaPurBekle(d.total); window.__viaMetaPurBekle = null; }\n")

CAPA2_TAS = "            val.textContent = d.name;\n"
YENI2_TAS = CAPA2_TAS + """            /* #996130-C: Purchase yedegi DOM'dan ve kalem listesinden BAGIMSIZ.
               Eskiden `if (d.items.length)` + `if (box)` icindeydi; [data-order-items]
               yuvasi yoksa ya da kalem listesi bos gelirse ciro sinyali HIC gitmiyordu. */
            if (d.total && typeof window.__viaMetaPurBekle === 'function') {
              window.__viaMetaPurBekle(d.total); window.__viaMetaPurBekle = null;
            }
"""

# ---------- 3) OLAY GOVDESI (D) ----------
CAPA3A = "  function viaMetaPurchase(no, deger, kalan){\n"
YENI3A = "  function viaMetaPurchase(no, deger, kalan, kalemler){\n"

CAPA3B = "        if(kalan > 0) setTimeout(function(){ viaMetaPurchase(no, deger, kalan - 1); }, 250);\n"
YENI3B = "        if(kalan > 0) setTimeout(function(){ viaMetaPurchase(no, deger, kalan - 1, kalemler); }, 250);\n"

CAPA3C = ("      window.fbq('track', 'Purchase', { value: v, currency: 'TRY', order_id: String(no) },\n"
          "                 { eventID: 'via-pur-' + String(no) });\n")
YENI3C = """      var gov = { value: v, currency: 'TRY', order_id: String(no) };
      /* #996130-D: katalog eslesmesi VARYANT id (Yunus, 30 Kas) -> content_type 'product'
         ('product_group' DEGIL). Kalem yoksa alanlar HIC eklenmez. */
      if (kalemler && kalemler.length) {
        gov.content_type = 'product';
        gov.content_ids = kalemler.map(function(k){ return k.id; });
        gov.contents = kalemler;
        gov.num_items = kalemler.reduce(function(a, k){ return a + (Number(k.quantity) || 0); }, 0);
      }
      window.fbq('track', 'Purchase', gov, { eventID: 'via-pur-' + String(no) });
"""

CAPA3D = ("      window.__viaMetaPur = { value: v, currency: 'TRY', order_id: String(no), "
          "eventID: 'via-pur-' + String(no) };\n")
YENI3D = ("      window.__viaMetaPur = { value: v, currency: 'TRY', order_id: String(no), "
          "eventID: 'via-pur-' + String(no),\n"
          "                              content_type: gov.content_type || null, "
          "content_ids: gov.content_ids || null, num_items: gov.num_items || null };\n")

# ---------- 4) KALEMLERI VE YASI BEKLEYEN TEK CIKIS KAPISI (D + SAAT) ----------
CAPA4 = """  var _metaTutar = params.get('total') || params.get('amount') || '';
  if (order && _metaTutar) viaMetaPurchase(order, _metaTutar);
  else if (order) {
    // Kart (iyzico/PayTR) yolunda tutar URL'de gelmeyebilir: özet API'si gelince at.
    window.__viaMetaPurBekle = function(toplam){ viaMetaPurchase(order, toplam); };
  }
"""
YENI4 = """  /* #996130-D + SAAT: Purchase TEK kapidan cikar. Once YAS kapisi (1 saatten eski
     siparis icin olay HIC gitmez, damga da yazilmaz), sonra kalemler KISA SURE
     beklenir. Kalem sozu 2,5 sn icinde gelmezse olay kalemsiz ama DEGERLI gider —
     bekleme yuzunden olay kaybedilmez. Iki kez atilmasini viaMetaPurchase'in kendi
     damgalari (window.__viaMetaPur + localStorage 'via_fb_pur_<no>') engeller. */
  function viaPurchaseGonder(no, deger){
    var atildi = false;
    var at = function(kalemler){
      if (atildi) return; atildi = true;
      viaMetaPurchase(no, deger, undefined, (kalemler && kalemler.length) ? kalemler : null);
    };
    _viaYas(function(yas){
      if (!_viaTazeMi(yas)) { atildi = true; return; }
      var sayac = setTimeout(function(){ at(null); }, 2500);
      if (_viaKalemSozu) {
        _viaKalemSozu.then(function(k){ clearTimeout(sayac); at(k); })
                     .catch(function(){ clearTimeout(sayac); at(null); });
      } else { clearTimeout(sayac); at(null); }
    });
  }
  var _metaTutar = params.get('total') || params.get('amount') || '';
  if (order && _metaTutar) viaPurchaseGonder(order, _metaTutar);
  else if (order) {
    // Kart (iyzico/PayTR) yolunda tutar URL'de gelmeyebilir: özet API'si gelince at.
    window.__viaMetaPurBekle = function(toplam){ viaPurchaseGonder(order, toplam); };
  }
"""

DEGISIM = [('kalem anlik goruntusu + API tabani (D)', CAPA1, YENI1),
           ('yas sozu ve 1 saat kapisi (SAAT)', CAPA_YAS, YENI_YAS),
           ('API tabani tek kaynak (SAAT)', CAPA_API, YENI_API),
           ('GA4 purchase kapilandi (SAAT)', CAPA_GA4, YENI_GA4),
           ('yedek tetikleyici tasindi (C)', CAPA2_TAS, YENI2_TAS),
           ('viaMetaPurchase imzasi (D)', CAPA3A, YENI3A),
           ('fbq bekleme ozyinelemesi (D)', CAPA3B, YENI3B),
           ('olay govdesi contents/content_ids (D)', CAPA3C, YENI3C),
           ('__viaMetaPur teshis alani (D)', CAPA3D, YENI3D),
           ('tek cikis kapisi viaPurchaseGonder (D + SAAT)', CAPA4, YENI4)]


# ---------- LF guvenceli dosya katmani ----------
def oku(y):
    """IKILI kipte okur, her zaman LF dondurur."""
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    """IKILI kipte yazar. CR iceren icerik ASLA yazilmaz."""
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))


def _yorumsuz(s):
    """CSS/JS blok yorumlari sokulmus hali. SAYIM kapilari bunu kullanir: eklenen
    aciklamalar `content_type`, `product_group`, `yas_sn` gibi sozcukleri METIN
    olarak iceriyor. Ayni ariza sinifi 996129'da olculmustu."""
    return re.sub(r'/\*[\s\S]*?\*/', '', s)


def _dilim(s, bas, son):
    i = s.find(bas)
    if i < 0:
        raise SystemExit('DUR: dilim bulunamadi: ' + bas)
    j = s.find(son, i)
    if j < 0:
        raise SystemExit('DUR: dilim kapanmadi: ' + bas)
    return s[i:j + len(son)]


def _say(s, x):
    return s.count(x)


def _liq(v):
    if '#996130' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % LIQ)
    if '\r' in v:
        raise SystemExit('DUR %s: canli icerikte CR var' % LIQ)
    if '<script>' not in v or '{% schema %}' not in v:
        raise SystemExit('DUR %s: beklenen bolumler yok' % LIQ)

    s = v
    # 4-a) C: eski satir SOKULUR (tasinacak)
    if _say(s, CAPA2_SOK) != 1:
        raise SystemExit('DUR %s: tasinacak yedek-tetikleyici satiri %d kez (1 beklenirdi)'
                         % (LIQ, _say(s, CAPA2_SOK)))
    s = s.replace(CAPA2_SOK, '')

    # 4-b) degisimler, her biri TEK kez
    for ad, capa, yeni in DEGISIM:
        n = _say(s, capa)
        if n != 1:
            raise SystemExit('DUR %s: capa "%s" %d kez (1 beklenirdi)' % (LIQ, ad, n))
        s = s.replace(capa, yeni)
        if _say(s, yeni) != 1:
            raise SystemExit('DUR %s: "%s" yazimdan sonra 1 kez olmadi' % (LIQ, ad))

    # ---------- KAPILAR ----------
    # 1) CSS, MARKUP ve SCHEMA bayt bayt AYNI — yalniz <script> blogu degisti
    for ad, bas, son in (('style', '<style>', '</style>'),
                         ('schema', '{% schema %}', '{% endschema %}')):
        if _dilim(v, bas, son) != _dilim(s, bas, son):
            raise SystemExit('DUR %s: %s blogu degisti' % (LIQ, ad))
    if v[:v.index('<script>')] != s[:s.index('<script>')]:
        raise SystemExit('DUR %s: <script> oncesi (markup) degisti' % LIQ)
    if v[v.index('</script>'):] != s[s.index('</script>'):]:
        raise SystemExit('DUR %s: </script> sonrasi degisti' % LIQ)

    vy, sy = _yorumsuz(v), _yorumsuz(s)

    # 2) TEK Purchase olayi, TEK fbq cagrisi, TEK GA4 purchase — cift sayim kapisi
    for imza, bek in (("fbq('track', 'Purchase'", 1), ('window.fbq(', 1),
                      ("gtag('event', 'purchase'", 1), ("sessionStorage.setItem(gaKey", 1)):
        if _say(sy, imza) != bek:
            raise SystemExit('DUR %s: %s sayisi %d (beklenen %d)' % (LIQ, imza, _say(sy, imza), bek))
        if _say(vy, imza) != bek:
            raise SystemExit('DUR %s: ONCESI %s sayisi %d (beklenen %d)' % (LIQ, imza, _say(vy, imza), bek))

    # 3) Tekillestirme (dedupe) altyapisi AYNEN duruyor
    for imza in ("'via_fb_pur_'", "eventID: 'via-pur-'", 'window.__viaMetaPur &&',
                 "localStorage.setItem(anahtar", "'vm_ga4_purchase_'"):
        if _say(sy, imza) != _say(vy, imza):
            raise SystemExit('DUR %s: tekillestirme imzasi degisti: %s (%d -> %d)'
                             % (LIQ, imza, _say(vy, imza), _say(sy, imza)))

    # 4) Katalog karari: VARYANT id -> content_type 'product'; 'product_group' YASAK
    # Sayim YORUMSUZ metinde: aciklama satiri "('product_group' DEGIL)" diyor.
    if 'product_group' in sy:
        raise SystemExit('DUR %s: product_group KODDA yazilmis (varyant id karari ihlali)' % LIQ)
    if _say(sy, 'content_type') != 3:   # gov atamasi (1) + __viaMetaPur teshis alani (2)
        raise SystemExit('DUR %s: content_type sayisi %d (3 beklenirdi)' % (LIQ, _say(sy, 'content_type')))
    if "gov.content_type = 'product';" not in s:
        raise SystemExit('DUR %s: content_type degeri product degil' % LIQ)
    for imza in ('gov.content_ids', 'gov.contents', 'gov.num_items'):
        if _say(sy, imza) < 1:
            raise SystemExit('DUR %s: %s yok' % (LIQ, imza))

    # 5) C gercekten tasindi: `if (box)` blogunda artik Bekle cagrisi YOK
    box = _dilim(s, 'var box = document.querySelector(', 'box.style.display = \'block\';')
    if '__viaMetaPurBekle' in box:
        raise SystemExit('DUR %s: yedek tetikleyici hala if(box) icinde' % LIQ)
    if _say(sy, '__viaMetaPurBekle') != _say(vy, '__viaMetaPurBekle'):
        raise SystemExit('DUR %s: __viaMetaPurBekle sayisi degisti (%d -> %d)'
                         % (LIQ, _say(vy, '__viaMetaPurBekle'), _say(sy, '__viaMetaPurBekle')))

    # 6) Sepet anlik goruntusu: TEK /cart.js GET; sayfanin /cart/clear.js cagrisi AYNEN
    if _say(sy, "fetch('/cart.js'") != 1:
        raise SystemExit('DUR %s: /cart.js GET sayisi %d (1 beklenirdi)' % (LIQ, _say(sy, "fetch('/cart.js'")))
    if _say(sy, "/cart/clear.js") != _say(vy, "/cart/clear.js"):
        raise SystemExit('DUR %s: /cart/clear.js sayisi degisti' % LIQ)
    if sy.index("fetch('/cart.js'") > sy.index('/cart/clear.js'):
        raise SystemExit('DUR %s: /cart.js GET, /cart/clear.js cagrisindan SONRA' % LIQ)

    # 7) «1 SAAT KURALI» kapilari
    if _say(sy, '_viaYas(') != 3:        # tanim + GA4 + Purchase
        raise SystemExit('DUR %s: _viaYas( sayisi %d (3 beklenirdi: tanim + 2 kapi)'
                         % (LIQ, _say(sy, '_viaYas(')))
    if _say(sy, '_viaTazeMi(') != 3:     # tanim + GA4 + Purchase
        raise SystemExit('DUR %s: _viaTazeMi( sayisi %d (3 beklenirdi)' % (LIQ, _say(sy, '_viaTazeMi(')))
    if _say(sy, '_VIA_SAAT_SN') != 2 or 'var _VIA_SAAT_SN = 3600;' not in s:
        raise SystemExit('DUR %s: 1 saat siniri tek sabitte degil' % LIQ)
    if 'yas === null || yas <= _VIA_SAAT_SN' not in s:
        raise SystemExit('DUR %s: yas BILINMIYOR ise olay gonderilmiyor (kural ihlali)' % LIQ)
    if _say(sy, 'order-name?') != 2:     # mevcut poll + yeni yas sorgusu
        raise SystemExit('DUR %s: order-name cagri sayisi %d (2 beklenirdi)' % (LIQ, _say(sy, 'order-name?')))
    if _say(sy, "siparis=") != 1 or _say(sy, 'yas_sn') != 1:
        raise SystemExit('DUR %s: havale/kapida yas kipi (siparis=) ya da yas_sn okumasi yok' % LIQ)
    # API tabani KOPYALANMADI: ham URL tek yerde
    ham = 'https://mctpt0va3m.execute-api.eu-north-1.amazonaws.com/prod'
    if _say(sy, ham) != 1:
        raise SystemExit('DUR %s: API tabani %d kez (1 beklenirdi)' % (LIQ, _say(sy, ham)))
    # Musterinin saati KULLANILMAZ: yas hesabinda Date.now()/new Date yok
    yasBlok = _dilim(s, 'var _viaYasSozu = null;', 'function _viaTazeMi')
    for yasak in ('Date.now', 'new Date', 'getTime'):
        if yasak in _yorumsuz(yasBlok):
            raise SystemExit('DUR %s: yas istemci saatinden hesaplaniyor (%s)' % (LIQ, yasak))

    # 8) Uzunluk: tam olarak beklenen fark
    bek = sum(len(y) - len(c) for _, c, y in DEGISIM) - len(CAPA2_SOK)
    if len(s) - len(v) != bek:
        raise SystemExit('DUR %s: uzunluk farki %d, beklenen %d' % (LIQ, len(s) - len(v), bek))

    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % LIQ)
    return s


def uygula(k, v):
    if k == LIQ:
        return _liq(v)
    raise SystemExit('yama bu dosyaya degil: ' + k)


if __name__ == '__main__':
    import hashlib, json
    B = os.path.dirname(os.path.abspath(__file__))
    md5 = lambda s: hashlib.md5(s.encode('utf-8')).hexdigest()
    md = {}
    for k in SIRA:
        f = k.replace('/', '__')
        o = oku(os.path.join(B, 'ONCESI', f))
        s = uygula(k, o)
        os.makedirs(os.path.join(B, 'SONRASI'), exist_ok=True)
        yaz(os.path.join(B, 'SONRASI', f), s)
        md[k] = {'once': md5(o), 'sonra': md5(s)}
        print('%-40s %s -> %s  (%d -> %d bayt)'
              % (k, md5(o), md5(s), len(o.encode('utf-8')), len(s.encode('utf-8'))))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
