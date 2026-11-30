# #996127 — SIPARIS ALINDI / ODEME HATASI IKONU: 72px -> 52px
# (Yunus 29 Kas: «sipariş alındı sayfasındaki ikon çok büyük duruyor.»
#  30 Kas karari: 52/25 px. /pages/odeme-hata'daki UYARI dairesi de AYNI ORANDA
#  kuculsun — orada ikon bir SVG degil METIN karakteri (⚠), bu yuzden font-size
#  ve line-height BIRLIKTE degisir.)
#
# OLCUM (canli, 29 Kas, 1568px): daire 72x72, tik SVG 34x34 (oran 0,472),
# h1 35,2px -> daire basligin 2,05 KATI. Dosyada tek bir @media YOK; h1
# clamp(1.6rem,4vw,2.2rem) ile kuculurken ikon sabit kaliyor, yani orantisizlik
# MOBILDE daha belirgin. Yeni olcude daire basligin 1,48 katina iner.
#
# IKI dosya, uc capa. Baska HICBIR sey degismez — ne renk, ne animasyon, ne kenarlik,
# ne markup, ne script, ne schema (kapilar bunu bayt bayt dogrular):
#   1) sections/via-order-error.liquid   — .via-err__icon: 72->52, margin 24->20,
#      font-size 38->27 (38 x 52/72 = 27,4), line-height 72->52 (daire yuksekligine esit).
#   2) sections/via-order-success.liquid — .via-success__icon: 72->52, margin 24->20;
#      .via-success__icon svg: 34->25 (34 x 52/72 = 24,6; oran 25/52 = 0,481 ~ 0,472).
#
# SIRA: hata sayfasi ONCE. via-order-success.liquid GA4 purchase ve Meta Purchase
# kodunu tasiyor; en riskli dosya en SONA alindi, boylece bir hata durumunda geri
# alinacak yazim sayisi en az olur. GERI ters sirayla isler.
#
# KENARLIK: .via-err__icon'daki `border: 2px solid` DEGISMEZ. Daire kuculdugu icin
# kenarlik orantili olarak kalinlasir; bu bilincli — 1px'e indirmek cizginin
# mevcut gorunurlugunu bozardi ve istenen yalnizca BOYUTTU.
#
# LF: tum okuma/yazma IKILI kipte (platform cevirisi yok). Shopify'a ve md5'e giden
# icerik her zaman LF. Bkz. kok .gitattributes ve bas.py'nin PUT oncesi CR kapisi.
import os, re

ERR = 'sections/via-order-error.liquid'
OK = 'sections/via-order-success.liquid'
SIRA = [ERR, OK]                       # hata sayfasi once; GERI ters sirayla isler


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


# ---------- sections/via-order-error.liquid ----------
ERR_CAPA = ('  .via-err__icon { width: 72px; height: 72px; margin: 0 auto 24px; border-radius: 50%; '
            'background: #fff3f3; color: #c62828; font-size: 38px; line-height: 72px; '
            'border: 2px solid #ffcdd2; }\n')
ERR_YENI = ('  .via-err__icon { width: 52px; height: 52px; margin: 0 auto 20px; border-radius: 50%; '
            'background: #fff3f3; color: #c62828; font-size: 27px; line-height: 52px; '
            'border: 2px solid #ffcdd2; }\n')

# ---------- sections/via-order-success.liquid ----------
OK_CAPA1 = '    width: 72px; height: 72px; margin: 0 auto 24px; border-radius: 50%;\n'
OK_YENI1 = '    width: 52px; height: 52px; margin: 0 auto 20px; border-radius: 50%;\n'
OK_CAPA2 = '  .via-success__icon svg { width: 34px; height: 34px; display: block; }\n'
OK_YENI2 = '  .via-success__icon svg { width: 25px; height: 25px; display: block; }\n'

# ---------- MOBIL (<=749px) — her iki dosyaya EKLENEN tek @media blogu ----------
# NEDEN: masaustunde daire/h1 orani 2,05 -> 1,48'e indi, AMA 390 px'te h1
# clamp(1.6rem,4vw,2.2rem) TABANINA (25,6px) iniyor ve ikon sabit kaldigi icin oran
# 2,03'te kaliyordu (olculdu, tests/996127-ikon-olcu.mjs ilk turu). Mobilde daire 44px:
#   basari: tik 21px  -> 21/44 = 0,477  (masaustu 0,481, oncesi 0,472)
#   hata  : font 23px -> 38 x 44/72 = 23,2;  23/44 = 0,523 (masaustu 0,519, oncesi 0,528)
#   hata'da line-height daire yuksekligine ESIT kalir — ⚠ METIN karakteri, dikey
#   ortalama bu yolla calisiyor.
# margin-bottom 20px'te BIRAKILDI: istenen yalnizca ikon boyutuydu, bosluk degil.
# Kirilim 749px: temanin her yerinde kullanilan mevcut mobil esigi (via-mobile-app.css).
# Bloklar </style>'in HEMEN ONUNE eklenir -> ayni ozgulluk, SONRA gelen kazanir.
KAPANIS = '</style>\n'

ERR_MEDYA = """  @media (max-width: 749px) {
    /* #996127 — h1 clamp() tabanina iner, ikon sabit kalirsa oran yeniden bozulur */
    .via-err__icon { width: 44px; height: 44px; font-size: 23px; line-height: 44px; }
  }
"""

OK_MEDYA = """  @media (max-width: 749px) {
    /* #996127 — h1 clamp() tabanina iner, ikon sabit kalirsa oran yeniden bozulur */
    .via-success__icon { width: 44px; height: 44px; }
    .via-success__icon svg { width: 21px; height: 21px; }
  }
"""

# Yamadan sonra BAYT BAYT ayni kalmasi gereken bolumler
SCRIPT = ('<script>', '</script>')
SEMA = ('{% schema %}', '{% endschema %}')


def _dilim(s, bas, son):
    i = s.index(bas)
    return s[i:s.index(son, i) + len(son)]


def _renkler(s):
    """Stil blogundaki renk kumesi. CSS YORUMLARI once sokulur: '#996127' gibi kart
    numaralari hex renk saniliyordu (bu depoda olculmus arıza sinifi — bkz.
    tests/994753-m6-rozet-kapi.mjs'teki ayni not)."""
    stil = re.sub(r'/\*[\s\S]*?\*/', '', _dilim(s, '<style>', '</style>'))
    return set(x.lower() for x in re.findall('#[0-9a-fA-F]{3,6}', stil))


def _capa_bir_kez(v, dosya, capalar):
    for ad, capa in capalar:
        n = v.count(capa)
        if n != 1:
            raise SystemExit('DUR %s: %s capasi %d kez (1 beklenirdi)' % (dosya, ad, n))


def _ortak_kapilar(v, s, dosya):
    """Her iki dosya icin gecerli: script/schema/renk/CR kapilari.
    Renk kumesi SABIT LISTEYE degil, YAMADAN ONCEKI haline karsi olculur —
    boylece kapi dosya ileride buyudukce bakim istemez ve yamanin tek bir rengi
    bile degistirmedigini dogrudan kanitlar. Canli dosyanin kendisi degismisse
    zaten bas.py'nin ONCESI md5 kapisi durdurur."""
    for ad, (bas, son) in (('script', SCRIPT), ('schema', SEMA)):
        if _dilim(v, bas, son) != _dilim(s, bas, son):
            raise SystemExit('DUR %s: %s bolumu degisti' % (dosya, ad))
    if _renkler(s) != _renkler(v):
        raise SystemExit('DUR %s: renk kumesi degisti: %s -> %s'
                         % (dosya, sorted(_renkler(v)), sorted(_renkler(s))))
    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % dosya)


def _medya_kapilari(v, s, dosya, medya, secici_sayisi):
    """@media blogu EKLENDI: dosya ONCE hic @media icermiyordu (olculdu)."""
    if '@media' in v:
        raise SystemExit('DUR %s: dosyada zaten @media var — bu yama tek blok varsayiyor' % dosya)
    if s.count('@media') != 1 or s.count(medya) != 1:
        raise SystemExit('DUR %s: @media blogu 1 kez eklenmedi (%d)' % (dosya, s.count('@media')))
    # Uzunluk: sayi degisimleri uzunlugu KORUR (72px->52px vb.), tek fark eklenen blok.
    if len(s) != len(v) + len(medya):
        raise SystemExit('DUR %s: uzunluk farki %d, beklenen %d (yalniz @media eklenmeliydi)'
                         % (dosya, len(s) - len(v), len(medya)))
    if s.count('\n') != v.count('\n') + medya.count('\n'):
        raise SystemExit('DUR %s: satir sayisi beklenenden farkli' % dosya)
    # @media </style>'in ONUNDE olmali ki ayni ozgullukte SONRA gelsin
    if s.index(medya) > s.index(KAPANIS):
        raise SystemExit('DUR %s: @media blogu </style> disinda kaldi' % dosya)
    # Mobil blok YALNIZ mevcut ikon secicilerini yeniden tanimlar; yeni secici UYDURMAZ.
    kok = '.via-err__icon' if dosya == ERR else '.via-success__icon'
    if s.count(kok) != v.count(kok) + secici_sayisi:
        raise SystemExit('DUR %s: %s secici sayisi %d artmaliydi, %d arttı'
                         % (dosya, kok, secici_sayisi, s.count(kok) - v.count(kok)))


def _err(v):
    if '.via-err__icon { width: 52px' in v or '@media' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % ERR)
    _capa_bir_kez(v, ERR, [('ikon', ERR_CAPA), ('style kapanisi', KAPANIS)])
    s = v.replace(ERR_CAPA, ERR_YENI).replace(KAPANIS, ERR_MEDYA + KAPANIS)
    _ortak_kapilar(v, s, ERR)
    _medya_kapilari(v, s, ERR, ERR_MEDYA, 1)
    if 'width: 44px; height: 44px; font-size: 23px; line-height: 44px' not in s:
        raise SystemExit('DUR %s: mobil olcu yanlis' % ERR)
    if '⚠' not in s:
        raise SystemExit('DUR %s: uyari karakteri kayboldu' % ERR)
    if 'border: 2px solid #ffcdd2' not in s:
        raise SystemExit('DUR %s: kenarlik degisti' % ERR)
    if '72px' in s or '38px' in s:
        raise SystemExit('DUR %s: eski olcu hala duruyor' % ERR)
    return s


def _ok(v):
    if 'width: 52px; height: 52px' in v or '@media' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % OK)
    _capa_bir_kez(v, OK, [('daire', OK_CAPA1), ('svg', OK_CAPA2), ('style kapanisi', KAPANIS)])
    s = (v.replace(OK_CAPA1, OK_YENI1).replace(OK_CAPA2, OK_YENI2)
          .replace(KAPANIS, OK_MEDYA + KAPANIS))
    _ortak_kapilar(v, s, OK)
    _medya_kapilari(v, s, OK, OK_MEDYA, 2)
    if ('.via-success__icon { width: 44px; height: 44px; }' not in s
            or '.via-success__icon svg { width: 21px; height: 21px; }' not in s):
        raise SystemExit('DUR %s: mobil olcu yanlis' % OK)
    if 'animation: viaPop' not in s or '@keyframes viaPop' not in s:
        raise SystemExit('DUR %s: viaPop animasyonu bozuldu' % OK)
    if '<path d="M4.5 12.5 10 18 19.5 7" />' not in s:
        raise SystemExit('DUR %s: tik SVG yolu degisti' % OK)
    if '72px' in s or '34px' in s:
        raise SystemExit('DUR %s: eski olcu hala duruyor' % OK)
    # purchase kodu dokunulmamis olmali (script dilimi zaten kapili, bu ek guvence)
    for imza in ('via-pur-', 'vm_ga4_purchase_', 'viaMetaPurchase'):
        if s.count(imza) != v.count(imza):
            raise SystemExit('DUR %s: purchase kodu degisti (%s)' % (OK, imza))
    return s


def uygula(k, v):
    if k == ERR:
        return _err(v)
    if k == OK:
        return _ok(v)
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
        print('%-34s %s -> %s' % (k, md5(o), md5(s)))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
