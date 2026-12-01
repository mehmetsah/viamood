# #996128 — ANASAYFA KART GORSEL ORANI: 3/4 -> 2/3
# (Yunus: «anasayfadaki urun kartlarinda gorsel kirpiliyor.» 30 Kas karari:
#  anasayfanin TAMAMINDA 2/3 — «Evin favorileri», «Yeni Gelenler» VE .vu-img.
#  Kare gorsellerdeki EK kirpma kabul; 995332 (canvas ile icerik kutusuna oturtma)
#  yaklasimi YOK.)
#
# OLCUM (canli, 29 Kas, 1920px, anasayfadaki 94 kart): kap her kartta 320x426 px
# (oran 0,75) ve .vmh2 img{object-fit:cover}. Urun gorsellerinin ~%74'u 1200x1800
# yani 2:3 = 0,667 -> fark UST+ALTTAN kirpiliyor: 48 kartta %11 kirpma olculdu.
# Magaza geneli (1251 urunun one cikan gorseli): 2:3 ~%74 · 1:1 ~%16 · diger ~%10.
#
# TEK dosya, IKI capa. Ikisi de {% style %} blogunun icinde, ayni deger:
#   1) .vmh2-product-image  (:886) — «Evin favorileri» + «Yeni Gelenler» kartlari.
#      Ayni satir ici kart kodunu (sections/via-mood-home-v2.liquid:244) BUTUN
#      `urunler` bloklari paylasiyor, bu yuzden tek satir ikisini birden cevirir.
#   2) .vu-img              (:929) — 4 `vitrin` blogunun 3'erli mini urun seridi.
#
# Baska HICBIR sey degismez. Kapilar bunu bayt bayt dogrular:
#   · {% style %} DISINDAKI her sey (markup, 6 script blogu, {% schema %}) ayni.
#   · Diger 8 aspect-ratio (16/10, 1/1, auto, 1600/707, 1) aynen kalir.
#   · Renk kumesi, secici sayilari, uzunluk ve satir sayisi ayni.
# DEGISEN BAYT SAYISI: 4. ('3/4' -> '2/3' iki kez; uzunluk degismez.)
#
# NEDEN @media YOK: oran genisliten bagimsiz bir KAP orani; 1280 px'te de 390 px'te
# de ayni. Dosyada bu iki seciciyi ezen tek bir @media kurali yok ve baska hicbir
# tema dosyasi bu secicilere dokunmuyor (base.css, via-mobile-app.css,
# via-product-overrides.css, empire-overrides.css tarandi: 0 eslesme).
#
# LF: tum okuma/yazma IKILI kipte (platform cevirisi yok). Shopify'a ve md5'e giden
# icerik her zaman LF. Bkz. kok .gitattributes ve bas.py'nin PUT oncesi CR kapisi.
import os, re

HOME = 'sections/via-mood-home-v2.liquid'
SIRA = [HOME]                          # tek dosya; GERI de ayni listeyi ters kosar

STIL = ('{% style %}', '{% endstyle %}')

KART_CAPA = ('  .vmh2-product-image{aspect-ratio:3/4;border-radius:18px;overflow:hidden;'
             'background:#ece5dc;position:relative;display:block}\n')
KART_YENI = ('  .vmh2-product-image{aspect-ratio:2/3;border-radius:18px;overflow:hidden;'
             'background:#ece5dc;position:relative;display:block}\n')

VU_CAPA = ('  .vu-img{aspect-ratio:3/4;border-radius:12px;overflow:hidden;'
           'background:#ece5dc;display:block}\n')
VU_YENI = ('  .vu-img{aspect-ratio:2/3;border-radius:12px;overflow:hidden;'
           'background:#ece5dc;display:block}\n')

CAPALAR = [('kart kabi', KART_CAPA, KART_YENI), ('vitrin mini kabi', VU_CAPA, VU_YENI)]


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


# ---------- kapi yardimcilari ----------
def _dilim(s, bas, son):
    i = s.index(bas)
    return s[i:s.index(son, i) + len(son)]


def _stil_disi(s):
    """{% style %}...{% endstyle %} blogu CIKARILMIS hali — markup + script + schema."""
    d = _dilim(s, *STIL)
    return s.replace(d, '')


def _renkler(s):
    """Stil blogundaki renk kumesi. CSS YORUMLARI once sokulur: '#996128' gibi kart
    numaralari hex renk saniliyor (bu depoda olculmus ariza sinifi — bkz.
    tema-yamalari/996127-siparis-ikon/yama.py ve tests/994753-m6-rozet-kapi.mjs)."""
    stil = re.sub(r'/\*[\s\S]*?\*/', '', _dilim(s, *STIL))
    return set(x.lower() for x in re.findall('#[0-9a-fA-F]{3,6}', stil))


def _oranlar(s):
    """Dosyadaki TUM aspect-ratio degerleri, gectikleri sirayla."""
    return re.findall(r'aspect-ratio:\s*([^;}!]+)', s)


def _farkli_konumlar(v, s):
    return [i for i in range(len(v)) if v[i] != s[i]]


def _home(v):
    if 'aspect-ratio:2/3' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % HOME)

    # 1) Her capa TAM BIR KEZ
    for ad, capa, _y in CAPALAR:
        n = v.count(capa)
        if n != 1:
            raise SystemExit('DUR %s: %s capasi %d kez (1 beklenirdi)' % (HOME, ad, n))

    s = v
    for _ad, capa, yeni in CAPALAR:
        s = s.replace(capa, yeni)

    # 2) Uzunluk ve satir sayisi AYNI — '3/4' ile '2/3' ayni uzunlukta
    if len(s) != len(v):
        raise SystemExit('DUR %s: uzunluk degisti (%d -> %d); yalniz 4 bayt degismeliydi'
                         % (HOME, len(v), len(s)))
    if s.count('\n') != v.count('\n'):
        raise SystemExit('DUR %s: satir sayisi degisti' % HOME)

    # 3) Degisen konum sayisi TAM 4 ve hepsi '3'->'2' / '4'->'3'
    fark = _farkli_konumlar(v, s)
    if len(fark) != 4:
        raise SystemExit('DUR %s: %d bayt degisti, 4 beklenirdi' % (HOME, len(fark)))
    for i in fark:
        if (v[i], s[i]) not in (('3', '2'), ('4', '3')):
            raise SystemExit('DUR %s: beklenmeyen bayt degisimi %r -> %r (konum %d)'
                             % (HOME, v[i], s[i], i))

    # 4) Degisen 4 bayt da {% style %} blogunun ICINDE
    bas = v.index(STIL[0])
    son = v.index(STIL[1], bas) + len(STIL[1])
    for i in fark:
        if not (bas < i < son):
            raise SystemExit('DUR %s: {%% style %%} blogu disinda bayt degisti (konum %d)' % (HOME, i))

    # 5) Stil DISI her sey bayt bayt ayni: markup, scriptler, schema
    if _stil_disi(v) != _stil_disi(s):
        raise SystemExit('DUR %s: {%% style %%} disindaki icerik degisti '
                         '(markup/script/schema)' % HOME)

    # 6) Diger aspect-ratio degerleri aynen; yalniz iki 3/4 -> 2/3
    ov, osn = _oranlar(v), _oranlar(s)
    if len(ov) != len(osn):
        raise SystemExit('DUR %s: aspect-ratio sayisi degisti (%d -> %d)' % (HOME, len(ov), len(osn)))
    for a, b in zip(ov, osn):
        if a != b and not (a.strip() == '3/4' and b.strip() == '2/3'):
            raise SystemExit('DUR %s: beklenmeyen oran degisimi %r -> %r' % (HOME, a, b))
    if ov.count('3/4') != 2 or osn.count('3/4') != 0 or osn.count('2/3') != 2:
        raise SystemExit('DUR %s: 3/4 sayisi %d -> %d, 2/3 sayisi %d (2 -> 0 ve 2 beklenirdi)'
                         % (HOME, ov.count('3/4'), osn.count('3/4'), osn.count('2/3')))

    # 7) Renk kumesi SABIT LISTEYE degil, yamadan ONCEKI haline karsi olculur
    if _renkler(v) != _renkler(s):
        raise SystemExit('DUR %s: renk kumesi degisti' % HOME)

    # 8) Secici sayilari degismedi — yeni secici UYDURULMADI
    for sec in ('.vmh2-product-image', '.vu-img', '.vmh2-product-card', '.vmh2-products',
                '@media', '{% style %}', '{% schema %}', '<script'):
        if s.count(sec) != v.count(sec):
            raise SystemExit('DUR %s: %r sayisi degisti (%d -> %d)'
                             % (HOME, sec, v.count(sec), s.count(sec)))

    # 9) object-fit:cover yerinde — oran kapisinin anlami buna bagli
    if '.vmh2 img{display:block;width:100%;height:100%;object-fit:cover}' not in s:
        raise SystemExit('DUR %s: .vmh2 img object-fit kurali degisti' % HOME)

    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % HOME)
    return s


def uygula(k, v):
    if k == HOME:
        return _home(v)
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
        print('%-38s %s -> %s' % (k, md5(o), md5(s)))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
