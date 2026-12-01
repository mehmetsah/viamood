# #996129 — «SEPETE EKLE» DUGMESININ ORTASINDAKI GORUNMEZ KATMAN
# (Yunus/Meta: Event Setup Tool «Sepete ekle»yi ALGILAMIYOR. 30 Kas karari:
#  `.add-to-cart__added { pointer-events: none; }` — tek kural.)
#
# OLCUM (canli urun sayfasi, 29 Kas):
#   document.elementFromPoint(dugme merkezi) -> span.add-to-cart__added
#   { pointerEvents:"auto", position:"absolute", w:32, h:32, opacity:"1", visibility:"visible" }
# Katman base.css:4085'te tanimli (top/left %50 + translate -50% -50%) ve
# `pointer-events` ayari YOK -> dugmenin TAM ORTASINI kapliyor. Gercek kullanici
# tiklamasi dugmeye baloncuklandigi icin site calisiyor; ama tiklanan ogeyi
# elementFromPoint ile bulup secici ureten araclar (Meta Event Setup Tool, GTM
# tiklama tetikleyicileri, Hotjar/Clarity) ellerine metinsiz, href'siz 32x32 bir
# <span> gectigi icin dugmeyi baglayamiyor. Diger dugmelerde boyle bir cocuk yok;
# onlari algilamasinin sebebi bu.
#
# TEK dosya, TEK capa: assets/via-product-overrides.css'in SONUNA tek kural eklenir.
# Dosyanin mevcut hicbir bayti degismez (kapi: s == v + BLOK).
#
# NICIN BU DOSYA: theme.liquid:56 ile HER SAYFADA, base.css'ten SONRA yukleniyor.
# Ozgulluk base.css ile ayni (0,1,0); sonra gelen kazanir -> `!important` GEREKMEZ
# (ve eklenmez: bu dosyada !important enflasyonu zaten olculmus bir sorun).
#
# GORSEL ETKI SIFIR: kural yalnizca VURUS SINAMASINI (hit-testing) degistirir;
# konum, boyut, opaklik, animasyon (`[data-added='true']` -> atc-slide) aynen kalir.
# Cocuk `.add-to-cart__added-icon` kendi `pointer-events` degerini YAZMADIGI icin
# miras alir — alt agacin tamami tiklamaya saydam olur.
#
# LF: tum okuma/yazma IKILI kipte. Bkz. kok .gitattributes ve bas.py'nin CR kapisi.
import os, re

CSS = 'assets/via-product-overrides.css'
SIRA = [CSS]

SECICI = '.add-to-cart__added'

BLOK = """
/* ==================================================================
   #996129 · «SEPETE EKLE» DÜĞMESİNİN ORTASINDAKİ GÖRÜNMEZ KATMAN
   Ölçüldü (29 Kas, canlı ürün sayfası): elementFromPoint(düğme merkezi)
   `button`u değil `span.add-to-cart__added`ı döndürüyordu — 32×32, metinsiz,
   href'siz, opacity:1 ve `pointer-events` ayarı YOK (base.css:4085). Katman
   düğmenin tam ortasını kaplıyor. Gerçek tıklama düğmeye baloncuklandığı için
   site çalışıyor; ama tıklanan öğeyi elementFromPoint ile bulup seçici üreten
   araçlar (Meta Event Setup Tool, GTM tıklama tetikleyicileri, Hotjar, Clarity)
   ellerine anlamsız bir <span> geçtiği için «Sepete ekle»yi algılamıyor.
   Katman yalnızca bir onay animasyonu; tıklama hedefi olması amaçlanmamıştı.
   `!important` YOK ve GEREKMİYOR: temada bu seçiciye `pointer-events` atayan
   BAŞKA HİÇBİR kural yok — 500 varlığın 362'si (js/liquid/css) tarandı, seçici
   yalnız base.css:4085/4099/4105'te geçiyor ve orada `pointer-events` atanmıyor.
   Ayrıca bu dosya base.css'ten SONRA yükleniyor (stylesheets.liquid:2 →
   theme.liquid:56), yani sıra da lehimize. Görsel etki sıfır; yalnız vuruş
   sınaması (hit-testing) değişir, konum/boyut/opaklık/animasyon aynı kalır.
   ================================================================== */
.add-to-cart__added { pointer-events: none; }
"""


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
    """CSS yorumlari sokulmus hali. SAYIM kapilari bunu kullanir: eklenen blogun
    ACIKLAMA yorumu, secici adini (`span.add-to-cart__added`) ve `pointer-events`
    sozcugunu METIN olarak iceriyor — yorum kod sayilmamali. Ayni ariza sinifi
    renk kapisinda da olculmustu (bkz. 996127/996128 yama.py)."""
    return re.sub(r'/\*[\s\S]*?\*/', '', s)


def _renkler(s):
    """Dosyadaki renk kumesi. CSS YORUMLARI once sokulur: '#996129' gibi kart
    numaralari hex renk saniliyor (bu depoda olculmus ariza sinifi — bkz.
    996127/996128 yama.py ve tests/994753-m6-rozet-kapi.mjs)."""
    return set(x.lower() for x in re.findall('#[0-9a-fA-F]{3,6}', _yorumsuz(s)))


def _css(v):
    if '#996129' in v or SECICI in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis ya da secici dosyada var' % CSS)
    if not v.endswith('\n'):
        raise SystemExit('DUR %s: dosya satir sonuyla bitmiyor; ekleme guvenli degil' % CSS)
    if '\r' in v:
        raise SystemExit('DUR %s: canli icerikte CR var' % CSS)

    s = v + BLOK

    # 1) MEVCUT ICERIK BAYT BAYT AYNI — blok yalnizca SONA eklendi
    if s[:len(v)] != v or s[len(v):] != BLOK:
        raise SystemExit('DUR %s: blok dosyanin sonuna eklenmedi' % CSS)
    if len(s) != len(v) + len(BLOK):
        raise SystemExit('DUR %s: uzunluk farki %d, beklenen %d' % (CSS, len(s) - len(v), len(BLOK)))
    if s.count('\n') != v.count('\n') + BLOK.count('\n'):
        raise SystemExit('DUR %s: satir sayisi beklenenden farkli' % CSS)

    # 2) TEK kural, TEK secici, TEK ozellik — sayimlar YORUMSUZ metinde
    vy, sy = _yorumsuz(v), _yorumsuz(s)
    if sy.count(SECICI) != 1:
        raise SystemExit('DUR %s: %s (yorumsuz) %d kez (1 beklenirdi)'
                         % (CSS, SECICI, sy.count(SECICI)))
    if vy.count(SECICI) != 0:
        raise SystemExit('DUR %s: secici ONCESI dosyada zaten var' % CSS)
    if sy.count('pointer-events') != vy.count('pointer-events') + 1:
        raise SystemExit('DUR %s: pointer-events sayisi %d -> %d (yalniz 1 artmaliydi)'
                         % (CSS, vy.count('pointer-events'), sy.count('pointer-events')))
    if sy.count('{') != vy.count('{') + 1 or sy.count('}') != vy.count('}') + 1:
        raise SystemExit('DUR %s: suslu parantez sayisi yalniz 1 artmaliydi' % CSS)
    if sy.count('@media') != vy.count('@media'):
        raise SystemExit('DUR %s: @media sayisi degisti' % CSS)
    # Blok, yorum + TEK kuraldan baska hicbir sey icermez
    if _yorumsuz(BLOK).strip() != '.add-to-cart__added { pointer-events: none; }':
        raise SystemExit('DUR %s: blokta yorum ve tek kuraldan baska icerik var' % CSS)

    # 3) !important EKLENMEDI — ozgulluk degil SIRA kazanir
    if sy.count('!important') != vy.count('!important'):
        raise SystemExit('DUR %s: !important sayisi degisti (%d -> %d)'
                         % (CSS, vy.count('!important'), sy.count('!important')))
    if '!important' in BLOK.split('*/')[-1]:
        raise SystemExit('DUR %s: kuralda !important var' % CSS)

    # 4) Renk kumesi degismedi (yorumdaki #996129 renk sanilmasin diye yorumlar sokulur)
    if _renkler(v) != _renkler(s):
        raise SystemExit('DUR %s: renk kumesi degisti' % CSS)

    # 5) Kural GERCEKTEN beklenen bicimde
    if '.add-to-cart__added { pointer-events: none; }\n' not in s:
        raise SystemExit('DUR %s: kural beklenen bicimde degil' % CSS)

    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % CSS)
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
        f = k.replace('/', '__')
        o = oku(os.path.join(B, 'ONCESI', f))
        s = uygula(k, o)
        yaz(os.path.join(B, 'SONRASI', f), s)
        md[k] = {'once': md5(o), 'sonra': md5(s)}
        print('%-38s %s -> %s' % (k, md5(o), md5(s)))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
