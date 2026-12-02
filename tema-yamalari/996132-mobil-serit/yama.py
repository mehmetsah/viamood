# #996132 — MOBIL URUN DETAYDA ALT NAV GIZLENIR + CEREZ BANDI CAKISMASI
#
# KAPSAM (Yunus, 2 Ara — DUZELTME): «asil istek yalniz su: urun detay sayfasinda
# alttaki menu bari (.vm-bottom-nav) gizlensin. Baska tasarim degisikligi YOK.»
#   - WhatsApp seride GIRMEZ (ayse:730 karari AYNEN gecerli, via-product-overrides.css:588).
#   - #wa-fab (yuvarlak yuzen balon) urun sayfasinda da ESKISI GIBI gorunur; yalniz
#     KONUMU seridin ve cerez bandinin ustune alinir (ikisini ortmesin).
#   - Seridin tasarimi (izgara, kutular, renkler, yazi tipleri) DEGISMEZ — yalniz
#     nav gizlenince serit ekranin en altina iner (safe-area dahil), arada bosluk kalmaz.
#   - Cerez bandi duzeltmesi KALIR: yalniz KONUM, gorunum degismez.
#
# >>> ONCEKI SURUMDE OLAN VE BU SURUMDE KALDIRILAN: seride WhatsApp dugmesi eklenmesi
#     (`.via-wa-serit` + Liquid capasi + izgara/grid-template-areas degisikligi +
#     `.vks-satir` sag bosluk degisikligi + `#wa-fab { display:none }`). Hicbiri yok.
#
# TAZE TABAN OLCUMU (2 Ara, canli tema 195348856964, Admin API GET + Playwright,
# 320/360/390/430/749/1280 px, taze oturum -> cerez bandi GORUNUR, banda TIKLANMADI):
#
#   elementsFromPoint(sabit seritteki «Sepete ekle» MERKEZI):
#     320 / 360 / 390 / 430 px -> [0] button#vmCcAccept.vm-cc-accept   <-- HATA
#     749 px                   -> [0] span.add-to-cart-text            (bant yan tarafta)
#     1280 px                  -> [0] span                            (dugmenin icinde)
#   elementsFromPoint(«Hemen al» MERKEZI):
#     320 / 360 / 390 / 430 px -> [0] div.vm-cc-row                    <-- HATA
#     749 px                   -> [0] div                              <-- HATA
#     1280 px                  -> [0] button#vmCcAccept.vm-cc-accept   <-- HATA
#
# >>> PLANDAKI «1280 px'te sorun yok» IDDIASI YANLISTI. Masaustunde «Sepete ekle»nin
#     merkezi temiz ama «Hemen al»in merkezi bandin KABUL dugmesinin altinda kaliyor
#     (bant max 560 px genisligiyle ortalanmis: 1280'de x 360..920; «Hemen al» x 784..960,
#     merkez 872 -> bandin ICINDE). Bu yuzden bant duzeltmesi YALNIZ mobile degil
#     TUM GENISLIKLERE uygulandi; masaustunde kural seridin YAPISIK oldugu ana baglandi
#     (data-stuck="true" — via-mobile-app.css:1118'de olculmus mevcut kalip).
#
# IKI dosya, TEK capa + TEK blok:
#   1) assets/via-product-overrides.css      — dosyanin SONUNA tek blok (kapi: s == v + BLOK)
#   2) sections/product-information.liquid   — </sticky-add-to-cart> sonrasina olcum betigi
#
# SIRA: CSS ONCE. Yarim basimda da sayfa CALISIR: CSS once giderse `--vm-serit-ust`
# henuz yazilmadigi icin yedek degerler devreye girer; Liquid once giderse betik
# yalnizca iki CSS degiskeni yazar, onlari okuyan kural olmadigi icin hicbir sey
# degismez. GERI ters sirayla isler.
#
# LF: tum okuma/yazma IKILI kipte. bas.py'nin PUT oncesi CR kapisi yerinde.
import os, re

CSS = 'assets/via-product-overrides.css'
LIQ = 'sections/product-information.liquid'
SIRA = [CSS, LIQ]


def oku(y):
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))


# ============================ 1) CSS BLOGU ============================
# Hepsi `body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"])`
# kosuluna bagli: yani YALNIZ urun detay sayfasinda VE serit gercekten varken. Ikinci kosul
# bilincli — tukenmis varyantta tema seridi `display:none` yapiyor; o sayfada alt nav
# gizlenirse altta HIC gezinme kalmazdi.
#
# theme.liquid'e DOKUNULMADI: via-mobile-bottom-nav.liquid ayni snippette .vm-search tam
# ekran arama overlay'ini ve betigini de basiyor (:49-77, :127-183); render edilmezse urun
# sayfasinda arama tamamen bozulur. Nav bu yuzden CSS ile gizleniyor.
#
# SERIT DAVRANISI CANLIDAKI GIBI KALIR (Yunus, 2 Ara — ikinci duzeltme):
# «her zaman gorunur» karari IPTAL. Serit bugunku gibi sayfa ici dugmeler ekrandan
# cikinca gorunur; temanin kendi gecisi (bolum stylesheet'i: data-stuck="false" iken
# `opacity:0` + `translateY(calc(100% + 40px))`, yani serit EKRAN DISINDA) DEGISMEZ.
# Bu yuzden ALT BOSLUK, CEREZ BANDI ve #wa-fab kurallari `[data-stuck="true"]`
# kapisina baglandi: serit yokken alt bosluk 0 (nav gizli oldugu icin 70px'e de
# gerek yok), bant ve balon BUGUNKU yerlerinde; serit cikinca ucu birden yukari alinir.
#
# `--vm-serit-ust`: seridin ekranin altinda kapladigi bandin yuksekligi — betik calisma
# aninda `offsetHeight + hesaplanan bottom` olarak OLCER. `getBoundingClientRect()`
# BILEREK kullanilmadi: serit gizliyken ekran disina ceviriliyor, rect olcumu 0 doner
# ve deger 0,3 sn'lik gecis bitene kadar yanlis kalirdi. `--vm-bant-ust`: cerez bandi
# GORUNURKEN ayni olcu, gizliyken 0. Sabit px UYDURULMADI; depodaki «kayma miktari
# olculur ya da calisma aninda hesaplanir» kuraliyla (whatsapp-sticky.liquid:261) ayni.
# Yedek degerler 2 Ara olcumunden: mobil 114px, masaustu 151px (131 + 20px alt bosluk).
BLOK = """
/* ==================================================================
   #996132 · URUN DETAYDA ALT NAV GIZLENIR + CEREZ BANDI CAKISMASI
   Kapsam (Yunus, 2 Ara): yalniz alt nav gizlenir ve serit ekranin altina iner.
   Seridin TASARIMI DEGISMEZ; WhatsApp seride GIRMEZ (ayse:730 kararı, :588);
   #wa-fab yerinde kalir, yalniz seridin/bandin USTUNE alinir.
   Olculdu 2 Ara (canli tema; 320/360/390/430/749/1280 px; taze oturum,
   banda tiklanmadi, onay cerezi yazilmadi):
     ONCESI  elementsFromPoint(serit «Sepete ekle» merkezi) = button#vmCcAccept  (320-430)
             elementsFromPoint(serit «Hemen al» merkezi)    = div.vm-cc-row      (320-430)
                                                            = div               (749)
                                                            = button#vmCcAccept (1280)
     SONRASI alti genislikte de vurus hedefi dugmenin ICINDE, bandin «Kabul Et»i
             hala kendi dugmesi (ikisi birbirini kapatmiyor).
   996126 (>=750px) blogu ve seridin masaustu gorunumu DEGISMEDI (olculdu: 1280'de
   tum kutular birebir ayni). SERIDIN GORUNURLUK DAVRANISI DA DEGISMEDI: bugunku
   gibi sayfa ici dugmeler ekrandan cikinca cikiyor (data-stuck="true").
   ================================================================== */
@media (max-width: 749px) {
  /* 1 — genel alt nav YALNIZ urun detayda gizlenir (theme.liquid'e dokunulmadi).
         Serit olsun olmasin gizli kalir — istek bu. */
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) nav.vm-bottom-nav { display: none !important; }
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .vm-search { bottom: 0 !important; }

  /* 2 — SERIT YOKKEN: nav gittigi icin via-mobile-app.css:32'nin 70px'lik alt boslugu
         OLU BOSLUK olurdu -> 0. Serit zaten ekran disinda (bolum stylesheet'i:
         translateY(calc(100% + 40px))), bant ve #wa-fab BUGUNKU yerlerinde kalir. */
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) { padding-bottom: 0 !important; }
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .sticky-add-to-cart__bar { bottom: env(safe-area-inset-bottom, 0px) !important; }

  /* 3 — SERIT VARKEN (data-stuck="true"): alt bosluk seridin olculen bandi kadar olur,
         boylece sayfanin son icerigi seridin ALTINDA KALMAZ. Ozgulluk 2. kuraldan
         yuksek (ayni kosul + 1 sinif + 1 oznitelik daha). TUKENMIS varyant kapisi burada
         da var: serit display:none oldugunda olculen bant 0 doner, alt bosluk 0'a duser
         ve nav duruyorken icerigin altini kapatirdi. */
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) { padding-bottom: var(--vm-serit-ust, 114px) !important; }

  /* 4 — CEREZ BANDI, YALNIZ serit varken seridin USTUNE alinir (zorunlu alt is,
         Yunus 1 Ara). Serit yokken bant via-cookie-consent.liquid:10'daki 72px'inde
         kalir. YALNIZ KONUM: bandin gorunumu (genislik, zemin, yaricap, golge,
         dugmeler) hicbir durumda degismiyor. */
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #vm-cookie { bottom: calc(var(--vm-serit-ust, 114px) + 12px) !important; }

  /* 5 — #wa-fab GORUNUR KALIR (bicimi, boyutu, rengi temanin kendi kurallarinda:
         whatsapp-sticky.liquid:71,100 — dokunulmadi). YALNIZ serit varken seridin VE
         cerez bandinin ustune alinir; serit yokken temanin kendi 80px'i gecerli.
         Ezilen kural via-mobile-app.css:1118-1120'nin sabit 200px'i (ayni kosul). */
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #wa-fab { bottom: calc(max(var(--vm-serit-ust, 114px), var(--vm-bant-ust, 0px)) + 12px) !important; }
}

/* >=750px: TEK masaustu degisikligi cerez bandinin yeri — yukaridaki olcumde 1280 px'te
   bandin «Kabul Et»i «Hemen al»in tam merkezini kapatiyordu. Kural seridin YAPISIK
   oldugu ana bagli; serit asagidayken bant bugunku 16px'inde kalir. #wa-fab ve seridin
   masaustu gorunumu DEGISMEDI. */
@media (min-width: 750px) {
  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #vm-cookie { bottom: calc(var(--vm-serit-ust, 151px) + 12px) !important; }
}
"""


# ====================== 2) LIQUID CAPASI ======================
# TEK capa — </sticky-add-to-cart> ile {% endif %} arasina olcum betigi.
# Betik DEGER UYDURMAZ, yalniz OLCER:
#   --vm-serit-ust = innerHeight - seridin ust kenari (yukseklik + alt bosluk + safe-area)
#   --vm-bant-ust  = cerez bandi gorunurken ayni olcu, gizliyken 0
# Cerez bandi, body padding'i ve #wa-fab bu iki degeri okur.
# Guncelleme: ResizeObserver (yukseklik), MutationObserver(data-stuck / bandin class'i),
# transitionend (masaustunde 0,3 sn yapisma gecisi), resize/orientationchange,
# DOMContentLoaded + load (bant belgenin SONUNDA render ediliyor).
# Tek atislik bayrak (window.__viaSeritMobil) ciftlemeyi engeller.
B_CAPA = """  </sticky-add-to-cart>
{% endif %}
"""

B_YENI = """  </sticky-add-to-cart>

  {%- comment -%} #996132 — şerit ve çerez bandının ekran altında kapladığı bant ÖLÇÜLÜR {%- endcomment -%}
  <script>
    (function () {
      if (window.__viaSeritMobil) return;
      window.__viaSeritMobil = true;
      var bar = document.querySelector('sticky-add-to-cart .sticky-add-to-cart__bar');
      if (!bar) return;

      /* Bir öğenin ekranın altında kapladığı bant: yükseklik + alt boşluk (safe-area dahil).
         `getBoundingClientRect()` KULLANILMAZ: şerit gizliyken tema onu ekranın altına
         çeviriyor (translateY(calc(100% + 40px))) ve rect ölçümü 0 dönerdi; oysa şerit
         çıktığı anda doğru değer gerekiyor. */
      function bant(el) {
        if (!el) return 0;
        var c = window.getComputedStyle(el);
        if (c.display === 'none' || c.visibility === 'hidden') return 0;
        var y = el.offsetHeight;
        if (!y) return 0;
        var alt = parseFloat(c.bottom);
        return Math.max(0, Math.round(y + (isFinite(alt) ? alt : 0)));
      }

      function bandi() {
        var k = document.getElementById('vm-cookie');
        if (!k) return 0;
        if (parseFloat(window.getComputedStyle(k).opacity) === 0) return 0;
        return bant(k);
      }

      function yaz() {
        var k = document.documentElement.style;
        k.setProperty('--vm-serit-ust', bant(bar) + 'px');
        /* Bant ÖLÇÜMDEN ÖNCE şerit değeri yazılır: bandın kendi `bottom`u bu değişkeni
           okuyor, eski değerle okunsa bir tur geride kalırdı. */
        k.setProperty('--vm-bant-ust', bandi() + 'px');
      }

      /* Çerez bandı belgenin SONUNDA render ediliyor; göründüğünde/kapandığında
         yeniden ölçülmesi için bulunur bulunmaz izlenir. */
      function bantIzle() {
        var k = document.getElementById('vm-cookie');
        if (!k || k.getAttribute('data-via-serit-izleniyor')) return;
        k.setAttribute('data-via-serit-izleniyor', '1');
        if (window.ResizeObserver) { new ResizeObserver(yaz).observe(k); }
        if (window.MutationObserver) {
          new MutationObserver(yaz).observe(k, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }
        k.addEventListener('transitionend', yaz);
        yaz();
      }

      yaz();
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { yaz(); bantIzle(); }, { once: true });
      } else {
        bantIzle();
      }
      window.addEventListener('load', function () { yaz(); bantIzle(); }, { once: true });
      if (window.ResizeObserver) { new ResizeObserver(yaz).observe(bar); }
      if (window.MutationObserver) {
        new MutationObserver(yaz).observe(bar, { attributes: true, attributeFilter: ['data-stuck'] });
      }
      bar.addEventListener('transitionend', yaz);
      window.addEventListener('resize', yaz, { passive: true });
      window.addEventListener('orientationchange', yaz);
    })();
  </script>
{% endif %}
"""


# ====================== 3) KAPILAR ======================
# Yamadan sonra BAYT BAYT ayni kalmasi gereken bolumler (LIQ)
SEMA = ('{% schema %}', '{% endschema %}')
STIL = ('{% stylesheet %}', '{% endstylesheet %}')
LDJSON = ('<script type="application/ld+json">', '</script>')


def _dilim(s, bas, son):
    i = s.index(bas)
    return s[i:s.index(son, i) + len(son)]


def _renksiz(s):
    """CSS yorumlari sokulmus hali. '#996132' gibi is numaralari hex renk sanilmasin
    (bu depoda olculmus ariza sinifi — bkz. 996127/yama.py:100-105)."""
    return re.sub(r'/\*[\s\S]*?\*/', '', s)


def _renkler(s):
    return set(x.lower() for x in re.findall(r'#[0-9a-fA-F]{3,6}\b', _renksiz(s)))


def _numara_kapisi(v, s, dosya):
    """«WhatsApp numarasi YENI YAZILMAZ» (Yunus, 2 Ara) — makineyle siniyor.
    Numarayi burada ANMADAN: (a) yamanin ekledigi metinde 7+ haneli kesintisiz
    rakam dizisi OLMAYACAK, (b) `wa.me/` hic gecmeyecek."""
    if 'wa.me' in s and 'wa.me' not in v:
        raise SystemExit('DUR %s: yamada wa.me gecisi var' % dosya)
    eski = set(re.findall(r'(?<!\d)\d{7,}(?!\d)', v))
    yeni = set(re.findall(r'(?<!\d)\d{7,}(?!\d)', s))
    if yeni - eski:
        raise SystemExit('DUR %s: yamada yeni uzun rakam dizisi var: %s'
                         % (dosya, sorted(yeni - eski)))


# ---------- assets/via-product-overrides.css ----------
def _css(v):
    if '#996132' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % CSS)
    if not v.endswith('.add-to-cart__added { pointer-events: none; }\n'):
        raise SystemExit('DUR %s: dosya beklenen satirla bitmiyor (996129 blogu)' % CSS)
    s = v + BLOK
    if len(s) != len(v) + len(BLOK):
        raise SystemExit('DUR %s: uzunluk farki %d != %d' % (CSS, len(s) - len(v), len(BLOK)))
    if s[:len(v)] != v:
        raise SystemExit('DUR %s: mevcut icerik degismis' % CSS)
    if s.count('\n') != v.count('\n') + BLOK.count('\n'):
        raise SystemExit('DUR %s: satir sayisi beklenenden farkli' % CSS)
    if s.count('@media') != v.count('@media') + 2:
        raise SystemExit('DUR %s: @media sayisi 2 artmaliydi (%d -> %d)'
                         % (CSS, v.count('@media'), s.count('@media')))
    if s.count('!important') != v.count('!important') + BLOK.count('!important'):
        raise SystemExit('DUR %s: !important sayisi beklenenden farkli' % CSS)
    if _renkler(s) != _renkler(v):
        raise SystemExit('DUR %s: renk kumesi degisti: %s -> %s'
                         % (CSS, sorted(_renkler(v)), sorted(_renkler(s))))
    # KAPSAM KAPISI — bu surumde seride WhatsApp EKLENMEZ, #wa-fab GIZLENMEZ.
    for yasak in ('.via-wa-serit', 'grid-template-areas', '#wa-fab { display: none',
                  '#wa-fab{display:none', 'wa.me'):
        if yasak in BLOK:
            raise SystemExit('DUR %s: kapsam disi kural: %s' % (CSS, yasak))
    # Secici sayimlari YORUMLAR SOKULEREK olculur (blok uzun aciklamalar iceriyor);
    # amac eklemenin butunlugu degil (onu `s == v + BLOK` veriyor) NIYETI sabitlemek:
    # ornegin alt nav'i gizleyen kural TEK olmali.
    cv, cs = _renksiz(v), _renksiz(s)
    for ad, say in (('#vm-cookie', 2), ('nav.vm-bottom-nav', 1), ('#wa-fab', 1),
                    ('.vm-search', 1), ('--vm-serit-ust', 4), ('--vm-bant-ust', 1),
                    ('data-stuck', 4), ('display: none !important', 1),
                    ('body:has(', 8), ('.sticky-add-to-cart__bar', 5),
                    ('padding-bottom', 2)):
        if cs.count(ad) != cv.count(ad) + say:
            raise SystemExit('DUR %s: %s sayisi (yorumsuz) %d artmaliydi, %d artti'
                             % (CSS, ad, say, cs.count(ad) - cv.count(ad)))
    # SERIDIN GORUNURLUK DAVRANISI DEGISMEZ (Yunus, 2 Ara — «her zaman gorunur» IPTAL):
    # serit bugunku gibi data-stuck ile cikip giriyor. Bu yuzden blok seridin gorunurluk
    # ucusuna ait HICBIR ozellige dokunamaz.
    for yasak in ('opacity', 'transform', 'pointer-events', 'visibility', 'animation', 'transition'):
        if yasak in _renksiz(BLOK):
            raise SystemExit('DUR %s: serit gorunurluk davranisina dokunuluyor: %s' % (CSS, yasak))
    # SERIDIN TASARIMINA DOKUNULMADI — makineyle: eklenen blogun BUTUN bildirimleri
    # ayristirilir ve yalniz konum ozelliklerine izin verilir. Kutu olcusu, yazi tipi,
    # renk, kenarlik, izgara vb. bir ozellik girerse DUR.
    IZIN = {'display', 'padding-bottom', 'bottom'}
    gorulen = set()
    for govde in re.findall(r'\{([^{}]*)\}', _renksiz(BLOK)):
        for bildirim in govde.split(';'):
            ad = bildirim.split(':')[0].strip()
            if ad:
                gorulen.add(ad)
    if not gorulen <= IZIN:
        raise SystemExit('DUR %s: serit tasarimina dokunan ozellik(ler): %s'
                         % (CSS, sorted(gorulen - IZIN)))
    if gorulen != IZIN:
        raise SystemExit('DUR %s: beklenen ozellik kumesi eksik: %s' % (CSS, sorted(IZIN - gorulen)))
    _numara_kapisi(v, s, CSS)
    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % CSS)
    return s


# ---------- sections/product-information.liquid ----------
def _liq(v):
    if '#996132' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % LIQ)
    n = v.count(B_CAPA)
    if n != 1:
        raise SystemExit('DUR %s: serit kapanis capasi %d kez (1 beklenirdi)' % (LIQ, n))
    s = v.replace(B_CAPA, B_YENI)
    bek = len(B_YENI) - len(B_CAPA)
    if len(s) != len(v) + bek:
        raise SystemExit('DUR %s: uzunluk farki %d != %d' % (LIQ, len(s) - len(v), bek))
    # BAYT BAYT korunan bolumler
    for ad, (bas, son) in (('schema', SEMA), ('stylesheet', STIL), ('ld+json', LDJSON)):
        if _dilim(v, bas, son) != _dilim(s, bas, son):
            raise SystemExit('DUR %s: %s bolumu degisti' % (LIQ, ad))
    # Serit iskeleti, markup'i ve sepete-ekle davranisi DOKUNULMADI
    for imza in ('<sticky-add-to-cart', '</sticky-add-to-cart>', 'data-variant-available',
                 'ref="stickyBar"', 'data-stuck="false"', 'ref="addToCartButton"',
                 'on:click="/handleAddToCartClick"', 'data-via-hemen-al',
                 "{% render 'via-kargo-sayaci', kip: 'satir' %}", 'add-to-cart__added',
                 '{% render \'price\'', 'inline_asset_content',
                 'sticky-add-to-cart__image', 'sticky-add-to-cart__info',
                 'sticky-add-to-cart__price', 'sticky-add-to-cart__hemen',
                 'sticky-add-to-cart__button', 'vks-satir'):
        if s.count(imza) != v.count(imza):
            raise SystemExit('DUR %s: korunmasi gereken imza degisti: %s' % (LIQ, imza))
    # Seridin markup'i BAYT BAYT ayni: <sticky-add-to-cart ... </sticky-add-to-cart>
    if _dilim(v, '<sticky-add-to-cart', '</sticky-add-to-cart>') != \
       _dilim(s, '<sticky-add-to-cart', '</sticky-add-to-cart>'):
        raise SystemExit('DUR %s: serit markup\'i degisti (tasarim degismemeli)' % LIQ)
    # KAPSAM KAPISI — WhatsApp capasi bu surumde YOK
    for yasak in ('via-wa-serit', 'data-via-wa', 'wa.me', 'data-wa-phone'):
        if s.count(yasak) != v.count(yasak):
            raise SystemExit('DUR %s: kapsam disi ekleme: %s' % (LIQ, yasak))
    # EKLENENLER — her biri TAM BIR KEZ (ya da beklenen sayida)
    for ad, say in (('--vm-serit-ust', 1), ('--vm-bant-ust', 1), ('__viaSeritMobil', 2),
                    ('sticky-add-to-cart__bar', 1),  # yalniz betigin querySelector'i
                    ('ResizeObserver', 4), ('MutationObserver', 4), ('vm-cookie', 2),
                    ('data-via-serit-izleniyor', 2)):
        if s.count(ad) != v.count(ad) + say:
            raise SystemExit('DUR %s: %s sayisi %d artmaliydi, %d artti'
                             % (LIQ, ad, say, s.count(ad) - v.count(ad)))
    if s.count('<script') != v.count('<script') + 1 or s.count('</script>') != v.count('</script>') + 1:
        raise SystemExit('DUR %s: <script> sayisi 1 artmaliydi' % LIQ)
    # Betik sadece OLCER: ag istegi / olay / depolama / DOM yazimi YOK
    bet = _dilim(s, '{%- comment -%} #996132', '</script>')
    for yasak in ('fetch(', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'fbq(',
                  'gtag(', 'dataLayer', 'document.write', 'innerHTML', 'eval(',
                  'location.href', '.click()', 'cart/add', 'removeChild', 'appendChild'):
        if yasak in bet:
            raise SystemExit('DUR %s: betikte yasak cagri: %s' % (LIQ, yasak))
    if bet.count('setProperty') != 2:
        raise SystemExit('DUR %s: betikte tam 2 setProperty olmali' % LIQ)
    # Cerez bandi belgenin SONUNDA render ediliyor -> belge sonu beklenmek ZORUNDA
    # (onceki surumde olculdu: beklemeyen surum bandi hic goremiyordu).
    if bet.count('DOMContentLoaded') != 1 or "window.addEventListener('load'" not in bet:
        raise SystemExit('DUR %s: betik belge sonunu beklemiyor' % LIQ)
    _numara_kapisi(v, s, LIQ)
    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % LIQ)
    return s


def uygula(k, v):
    if k == CSS:
        return _css(v)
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
        yaz(os.path.join(B, 'SONRASI', f), s)
        md[k] = {'once': md5(o), 'sonra': md5(s)}
        print('%-38s %s -> %s  (%d -> %d bayt, %d -> %d satir)'
              % (k, md5(o), md5(s), len(o.encode('utf-8')), len(s.encode('utf-8')),
                 o.count('\n') + 1, s.count('\n') + 1))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
