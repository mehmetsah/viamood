# -*- coding: utf-8 -*-
# #996134 - MOBILDE SABIT SERIT SAYFA BASINDAN ITIBAREN ACIK
#
# ISTEK (Yunus, 3 Ara): «Urun detay sayfasinda, mobilde (<=749 px), alttaki sabit
# "Sepete ekle" seridi (kargo satiri + urun + Hemen al + sepet) sayfa acildigi andan
# itibaren HEP altta gorunsun; kaydirmayi beklemesin. Seridin tasarimi degismesin.
# Alt nav urun detayda gizli kalsin. Body alt boslugu serit yuksekligine esit olsun.
# Cerez bandi ve #wa-fab her durumda seridin ustunde dursun. Tukenmis varyantta
# mevcut davranis korunsun. Masaustu (1280) degismesin.»
# Ek karar (Yunus, 3 Ara): acilis ANIMASYONSUZ - serit ilk karede yerinde.
#
# BUGUNKU MEKANIZMA (3 Ara'da olculdu):
#   - Seridi gosteren/gizleyen sey, bolumun KENDI {% stylesheet %}'i:
#       taban            product-information.liquid:275-311  opacity:0 + translateY(100%+40px)
#       @starting-style  :294-297
#       gecis            :313-320  0.3s, allow-discrete
#       GORUNUR HAL      :322-325  transform: translateX(-50%) translateY(0%); opacity: 1;
#       stok kapisi      :327-331  display:none
#   - `data-stuck` oznitelgini YAZAN kod depoda YOK: markupta sabit data-stuck="false",
#     degeri temanin <sticky-add-to-cart> custom elementi ceviriyor. Bu yuzden JS ile
#     zorla "true" yazmak YANLIS olurdu (iki yazici carpisir) -> cozum SAF CSS.
#   - Seridin gorunurluguyle yarisan baska kural YOK: via-product-overrides.css'in
#     .sticky-add-to-cart__bar kurallari (:558-612) izgara/olcu; via-mobile-app.css
#     yalniz :1090-1094 `bottom` (996132 ile eziliyor) ve :1117-1121 #wa-fab.
#
# NICIN !important YOK: ezdigimiz kurallarin ozgullugu .sticky-add-to-cart__bar[data-stuck]
# (0,2,0), taban (0,1,0), gecis (0,1,0); bizimki (0,3,2) -> hepsinden yuksek ve yarisan
# !important yok. Ozgulluk esit olmadiginda yukleme sirasinin hukmu yoktur. Gereksiz
# !important ileride temanin KENDI duzeltmesini de ezerdi.
# NICIN :has() YOK: serit zaten <sticky-add-to-cart>'in ICINDE (temanin kendi :327
# secicisi bunu kanitliyor) -> duz soy secici yetiyor; stok kapisi secicinin KENDISINDE.
#
# TEK dosya, DORT yerinde capa + dosya sonuna TEK blok:
#   assets/via-product-overrides.css
#     capa 1: 996132'nin 2. kurali (`padding-bottom: 0`) SILINIR  (3. kuralla ayni secici)
#     capa 2: 3. kuraldan (body alt boslugu) data-stuck kapisi KALKAR
#     capa 3: 4. kuraldan (#vm-cookie)       data-stuck kapisi KALKAR
#     capa 4: 5. kuraldan (#wa-fab)          data-stuck kapisi KALKAR
#     blok  : seridi <=749px'te gorunur kilan uc bildirim
#   >=750px kurali (:705) ve 996132'nin 1., 2., 4. kurallari DOKUNULMAZ.
#
# LF: tum okuma/yazma IKILI kipte. bas.py'nin PUT oncesi CR kapisi yerinde.
import os, re

CSS = 'assets/via-product-overrides.css'
SIRA = [CSS]

# Temanin KENDI gorunur hali (product-information.liquid:323) - deger BURADAN kopyalandi,
# uydurulmadi. Civi ikisini karsilastiriyor.
TEMA_GORUNUR = 'translateX(-50%) translateY(0%)'

BLOK = """

/* ==================================================================
   #996134 - SERIT MOBILDE SAYFA BASINDAN ITIBAREN ACIK (Yunus, 3 Ara)
   Degerler temanin KENDI gorunur halinden (product-information.liquid:322-325)
   BIREBIR alindi; translateX(-50%) ortalamayi korur, yeni sayi uydurulmadi.
   display'e DOKUNULMUYOR -> tukenmis varyantin display:none kapisi (:327-331)
   oldugu gibi calisiyor ve serit orada yine cizilmiyor.
   transition-property: none -> acilista kayma/solma olmaz (Yunus: «ilk karede
   yerinde»); @starting-style boylece etkisizlesir. Temanin serit JS'ine HIC
   dokunulmuyor: data-stuck ne yaparsa yapsin mobilde serit acik kalir.
   !important YOK - ozgulluk (0,3,2) ezilen kurallarin hepsinden yuksek.
   ================================================================== */
@media (max-width: 749px) {
  main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]
  .sticky-add-to-cart__bar {
    transform: translateX(-50%) translateY(0%);
    opacity: 1;
    transition-property: none;
  }
}
"""


def oku(y):
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))


def _renksiz(s):
    """CSS yorumlari sokulmus hali. '#996134' gibi is numaralari hex renk sanilmasin."""
    return re.sub(r'/\*[\s\S]*?\*/', '', s)


def _renkler(s):
    return set(x.lower() for x in re.findall(r'#[0-9a-fA-F]{3,6}\b', _renksiz(s)))


KAPI = '.sticky-add-to-cart__bar[data-stuck="true"]'
# 996132'nin DOKUNULMAYAN kurallari - yamadan sonra BIREBIR durmalilar.
DOKUNMA = (
    'body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) nav.vm-bottom-nav { display: none !important; }',
    'body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .vm-search { bottom: 0 !important; }',
    'body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .sticky-add-to-cart__bar { bottom: env(safe-area-inset-bottom, 0px) !important; }',
    'body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #vm-cookie { bottom: calc(var(--vm-serit-ust, 151px) + 12px) !important; }',
)

ESKI = ['   996126 (>=750px) blogu ve seridin masaustu gorunumu DEGISMEDI (olculdu: 1280\'de\n   tum kutular birebir ayni). SERIDIN GORUNURLUK DAVRANISI DA DEGISMEDI: bugunku\n   gibi sayfa ici dugmeler ekrandan cikinca cikiyor (data-stuck="true").', '  /* 2 — SERIT YOKKEN: nav gittigi icin via-mobile-app.css:32\'nin 70px\'lik alt boslugu\n         OLU BOSLUK olurdu -> 0. Serit zaten ekran disinda (bolum stylesheet\'i:\n         translateY(calc(100% + 40px))), bant ve #wa-fab BUGUNKU yerlerinde kalir. */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) { padding-bottom: 0 !important; }\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .sticky-add-to-cart__bar { bottom: env(safe-area-inset-bottom, 0px) !important; }', '  /* 3 — SERIT VARKEN (data-stuck="true"): alt bosluk seridin olculen bandi kadar olur,\n         boylece sayfanin son icerigi seridin ALTINDA KALMAZ. Ozgulluk 2. kuraldan\n         yuksek (ayni kosul + 1 sinif + 1 oznitelik daha). TUKENMIS varyant kapisi burada\n         da var: serit display:none oldugunda olculen bant 0 doner, alt bosluk 0\'a duser\n         ve nav duruyorken icerigin altini kapatirdi. */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) { padding-bottom: var(--vm-serit-ust, 114px) !important; }', '  /* 4 — CEREZ BANDI, YALNIZ serit varken seridin USTUNE alinir (zorunlu alt is,\n         Yunus 1 Ara). Serit yokken bant via-cookie-consent.liquid:10\'daki 72px\'inde\n         kalir. YALNIZ KONUM: bandin gorunumu (genislik, zemin, yaricap, golge,\n         dugmeler) hicbir durumda degismiyor. */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #vm-cookie { bottom: calc(var(--vm-serit-ust, 114px) + 12px) !important; }', '  /* 5 — #wa-fab GORUNUR KALIR (bicimi, boyutu, rengi temanin kendi kurallarinda:\n         whatsapp-sticky.liquid:71,100 — dokunulmadi). YALNIZ serit varken seridin VE\n         cerez bandinin ustune alinir; serit yokken temanin kendi 80px\'i gecerli.\n         Ezilen kural via-mobile-app.css:1118-1120\'nin sabit 200px\'i (ayni kosul). */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #wa-fab { bottom: calc(max(var(--vm-serit-ust, 114px), var(--vm-bant-ust, 0px)) + 12px) !important; }']

YENI = ["   996126 (>=750px) blogu ve seridin masaustu gorunumu DEGISMEDI (olculdu: 1280'de\n   tum kutular birebir ayni). #996134 (3 Ara) ILE DEGISEN: seridin MOBILDEKI\n   gorunurlugu artik sayfa basindan itibaren acik (dosya sonundaki 996134 blogu) ve\n   asagidaki 3., 4., 5. kuraldaki YAPISIKLIK KAPISI kaldirildi. Masaustu kurali\n   (>=750px, asagida) kapili KALDI - masaustu davranisi hic degismedi.", '  /* 2 - #996134 (3 Ara): serit artik MOBILDE HEP ACIK (dosya sonundaki 996134 blogu),\n         bu yuzden «serit yokken alt bosluk 0» kurali ANLAMSIZ kaldi ve SILINDI: kapisi\n         kalkan 3. kuralla secicisi BIREBIR ayni olurdu, celisen olu kural birakilmadi.\n         Serit yine ekranin en altina iner (safe-area dahil). */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) .sticky-add-to-cart__bar { bottom: env(safe-area-inset-bottom, 0px) !important; }', '  /* 3 - #996134: alt bosluk seridin OLCULEN bandi kadar olur, boylece sayfanin son\n         icerigi seridin ALTINDA KALMAZ. data-stuck KAPISI KALKTI — serit sayfa\n         basindan beri acik, kapi beklense alt bosluk 0 kalir ve icerik altta kalirdi.\n         TUKENMIS varyant kapisi YERINDE: [data-variant-available="true"] duruyor, yani\n         serit display:none iken bu kural HIC calismaz ve nav duruyorken icerigin\n         altini kapatmaz (996132\'de olculen tuzak). */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) { padding-bottom: var(--vm-serit-ust, 114px) !important; }', '  /* 4 - CEREZ BANDI seridin USTUNE alinir (zorunlu alt is, Yunus 1 Ara). #996134:\n         data-stuck kapisi kalkti, artik sayfa basinda da ustte. YALNIZ KONUM: bandin\n         gorunumu (genislik, zemin, yaricap, golge, dugmeler) hicbir durumda\n         degismiyor. Masaustu kurali (asagida, >=750px) KAPILI KALIYOR. */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) #vm-cookie { bottom: calc(var(--vm-serit-ust, 114px) + 12px) !important; }', '  /* 5 - #wa-fab GORUNUR KALIR (bicimi, boyutu, rengi temanin kendi kurallarinda:\n         whatsapp-sticky.liquid:71,100 - dokunulmadi). YALNIZ seridin VE cerez bandinin\n         ustune alinir; #996134 ile data-stuck kapisi kalkti. Ezilen kural\n         via-mobile-app.css:1118-1120 (o da data-stuck kapili, bu yuzden sayfa basinda\n         hic calismiyor; ozgullugumuz zaten daha yuksek). */\n  body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) #wa-fab { bottom: calc(max(var(--vm-serit-ust, 114px), var(--vm-bant-ust, 0px)) + 12px) !important; }']


def _css(v):
    if '#996134' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % CSS)
    if '#996132' not in v:
        raise SystemExit('DUR %s: 996132 blogu yok - yanlis taban' % CSS)

    s = v
    for i, (eski, yeni) in enumerate(zip(ESKI, YENI), 1):
        if s.count(eski) != 1:
            raise SystemExit('DUR %s: capa %d dosyada %d kez (1 olmaliydi)'
                             % (CSS, i, s.count(eski)))
        s = s.replace(eski, yeni)

    # --- silinen TEK satir: 996132'nin 2. kurali. ONCESI'nde VARDI (negatif kanit). ---
    SILINEN = ('body:has(main[data-template^="product"] sticky-add-to-cart'
               '[data-variant-available="true"]) { padding-bottom: 0 !important; }')
    if SILINEN not in v:
        raise SystemExit('DUR %s: silinecek satir ONCESI\'nde yok' % CSS)
    if SILINEN in s:
        raise SystemExit('DUR %s: silinecek satir hala duruyor' % CSS)

    if not s.endswith('}\n'):
        raise SystemExit('DUR %s: dosya beklenen bicimde bitmiyor' % CSS)
    # Capalardan BASKA hicbir sey degismedigini BAGIMSIZCA dogrula: v'den capalari
    # tek tek uygulayip sonucu karsilastir (capa sayisindan bagimsiz).
    bekle = v
    for eski, yen in zip(ESKI, YENI):
        bekle = bekle.replace(eski, yen)
    if s != bekle:
        raise SystemExit('DUR %s: capa disinda icerik degismis' % CSS)
    onEk = len(s)
    s = s + BLOK
    if s[:onEk] != bekle or s[onEk:] != BLOK:
        raise SystemExit('DUR %s: blok eklenmesi butunlugu bozdu' % CSS)

    cv, cs = _renksiz(v), _renksiz(s)

    # --- 1) KAPSAM: blok yalniz UC bildirim, hicbiri tasarim ozelligi degil ---
    IZIN = {'transform', 'opacity', 'transition-property'}
    gorulen = set()
    for govde in re.findall(r'\{([^{}]*)\}', _renksiz(BLOK)):
        for bildirim in govde.split(';'):
            ad = bildirim.split(':')[0].strip()
            if ad:
                gorulen.add(ad)
    if gorulen != IZIN:
        raise SystemExit('DUR %s: blokta izinsiz/eksik bildirim: %s' % (CSS, sorted(gorulen)))
    # Not: ozellik ADLARINI yukaridaki `gorulen != IZIN` kapisi zaten tam olarak
    # sinirliyor (display, bottom, grid, font... hicbiri giremez). Burada yalniz
    # bildirim ADI olmayan, blogun HER YERINDE yasak olan ifadeler siniyor.
    # `width` ARANMAZ: `@media (max-width: 749px)` mesru sekilde iceriyor.
    for yasak in ('!important', 'wa.me', '.via-wa-serit', '#wa-fab', '#vm-cookie',
                  'data-stuck', 'grid-template-areas'):
        if yasak in _renksiz(BLOK):
            raise SystemExit('DUR %s: blokta yasak ifade: %s' % (CSS, yasak))
    if TEMA_GORUNUR not in _renksiz(BLOK):
        raise SystemExit('DUR %s: transform degeri temanin :323 degeri degil' % CSS)

    # --- 2) SAYIMLAR (yorumsuz) ---
    for ad, fark in (('data-stuck', -3), ('padding-bottom', -1), ('!important', -1),
                     ('@media', +1), ('#vm-cookie', 0), ('#wa-fab', 0),
                     ('nav.vm-bottom-nav', 0), ('body:has(', -1), ('wa.me', 0)):
        if cs.count(ad) != cv.count(ad) + fark:
            raise SystemExit('DUR %s: %s sayisi %+d olmaliydi, %+d oldu'
                             % (CSS, ad, fark, cs.count(ad) - cv.count(ad)))
    if cs.count('data-stuck') != 1:
        raise SystemExit('DUR %s: geriye TEK data-stuck kalmaliydi (masaustu :705), %d var'
                         % (CSS, cs.count('data-stuck')))
    if _renkler(s) != _renkler(v):
        raise SystemExit('DUR %s: renk kumesi degisti' % CSS)

    # --- 3) DOKUNULMAYANLAR birebir duruyor mu ---
    for kural in DOKUNMA:
        if s.count(kural) != v.count(kural) or s.count(kural) != 1:
            raise SystemExit('DUR %s: dokunulmamasi gereken kural degismis: %s'
                             % (CSS, kural[:70]))

    # --- 4/5) data-stuck NEREDE kaldi: yorumlar DAHIL, HAM metin uzerinde olculur
    # (yorumsuz metinde blok sinirlarini bulmak mumkun degil, sinirlar yorum).
    # 996132 blogu `#996132` basligiyla, masaustu kurali `@media (min-width: 750px) {`
    # ile basliyor. Mobil dilimde TEK data-stuck bile kalmamali; masaustunde TAM bir tane.
    MASA = '@media (min-width: 750px) {'
    if s.count('#996132') != 1 or s.count(MASA) != 1:
        raise SystemExit('DUR %s: 996132/masaustu capasi tekil degil' % CSS)
    # Dilimler HAM metinden alinir (sinirlar yorum), sonra YORUMLAR SOKULUR: aciklama
    # metninde `data-stuck`tan soz etmek serbest, KURAL olarak gecmesi yasak.
    mobil = _renksiz(s[s.index('#996132'):s.index(MASA)])
    masa = _renksiz(s[s.index(MASA):])
    if 'data-stuck' in mobil:
        raise SystemExit('DUR %s: 996132 mobil blogunda hala data-stuck KURALI var' % CSS)
    if masa.count(KAPI) != 1 or masa.count('data-stuck') != 1:
        raise SystemExit('DUR %s: masaustu kapisi tek degil (kapi=%d, data-stuck=%d)'
                         % (CSS, masa.count(KAPI), masa.count('data-stuck')))

    if '\r' in s:
        raise SystemExit('DUR %s: cikista CR var' % CSS)
    return s


def uygula(k, v):
    if k == CSS:
        return _css(v)
    raise SystemExit('yama bu dosyaya degil: ' + k)


if __name__ == '__main__':
    import hashlib, json
    B = os.path.dirname(os.path.abspath(__file__))
    md5 = lambda s: hashlib.md5(s.encode('utf-8')).hexdigest()
    md = {}
    for k in SIRA:
        ad = k.replace('/', '__')
        o = oku(os.path.join(B, 'ONCESI', ad))
        n = uygula(k, o)
        yaz(os.path.join(B, 'SONRASI', ad), n)
        md[k] = {'once': md5(o), 'sonra': md5(n)}
        print('%s  %s -> %s  (%d -> %d bayt)' % (k, md[k]['once'][:8], md[k]['sonra'][:8],
                                                 len(o.encode('utf-8')), len(n.encode('utf-8'))))
    open(os.path.join(B, 'md5.json'), 'wb').write(
        (json.dumps(md, indent=1, ensure_ascii=False) + '\n').encode('utf-8'))
    print('md5.json yazildi')
