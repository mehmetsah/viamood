# #996131 — /pages/odeme ADIM URL'LERI  (?adim=sepet|teslimat)
#
# OLCUM (canli tema 195348856964, 29 Kas; 2 Ara'da dosya md5'i ile TEYIT EDILDI):
#   [data-go="2"] tiklandi -> data-step 1->2, .vco-panel--1 display:none,
#   .vco-panel--2 display:block, stepper is-done/is-active ... AMA
#   `location.href` DEGISMEDI ve `history.length` 4 -> 4 KALDI.
#   Reklamcinin adim bazli donusum olcememesinin tam sebebi bu: olcecek URL yok.
#
# TEK dosya (sections/via-checkout.liquid), BES CAPA — yalnizca <script> blogu:
#   (1) yardimcilar (VIA_ADIM_AD, _viaOtoKart, viaAdimYaz, viaAdimOku)
#   (2) goStep(n) -> goStep(n, urlYaz) + URL yazimi
#   (3) autoTrigger() basina _viaOtoKart kapisi
#   (4) popstate dinleyicisi (geri/ileri tusu)
#   (5) acilista ?adim okumasi (/cart.js then'inin sonu)
# <style>, markup ve {% schema %} BAYT BAYT korunur (kapilar bunu olcuyor).
#
# UC KARAR (plan, 2 Ara):
#   (a) GIRIS URL'INE ?adim=sepet YAZILMAZ — acilista history'ye dokunulmaz;
#       fazladan bir yazim Meta'nin History dinleyicisi yuzunden IKINCI bir
#       PageView dogurabilir. Adim 1 = parametresiz URL.
#   (b) `?adim=sonuc` YOK — goStep(3) canli akista hic cagrilmiyor (olu panel).
#   (c) Dogrudan ?adim=teslimat linkinde kart formu KENDILIGINDEN acilmaz:
#       autoTrigger adim 2'de adres+kargo hazirsa kart yolunu basliyor, kargo
#       loadCarriers icinde OTOMATIK seciliyor, adres prefillLastAddr ile
#       localStorage'dan doluyor. Halkode yolunda bu yerel (sunucuya istek yok)
#       ama iyzico/paytr yolunda initialize Shopify'da TASLAK SIPARIS aciyor ->
#       paylasilan bir link, hatirlanan adresle birlikte siparis dogurmasin.
#       Ilk dokunusta (pointerdown) normale doner.
#
# LF: tum okuma/yazma IKILI kipte. Bkz. kok .gitattributes ve bas.py'nin CR kapisi.
import os, re

SEC = 'sections/via-checkout.liquid'
SIRA = [SEC]

# ---------------------------------------------------------------- CAPA 1
C1_ESKI = "  /* ============ Step navigasyonu ============ */\n"

C1_YENI = """  /* ============ #996131 · ADIM URL'i — ?adim=sepet|teslimat ============
     NİÇİN: bu sayfada üç adım AYNI belgede duruyor, adım yalnız CSS ile değişiyor
     (:262-264). 29 Kas ölçümü: data-step 1→2 oldu, paneller yer değiştirdi, ama
     `location.href` DEĞİŞMEDİ ve history.length 4 → 4 kaldı → reklam tarafı adım
     bazlı dönüşüm kuramıyor, çünkü ölçecek bir URL yok.
     ÇÖZÜM: adıma geçişte adres çubuğu ?adim=sepet|teslimat olur. Reklamcı Events
     Manager'da «URL şunu içerir: adim=teslimat» kuralıyla özel dönüşüm tanımlar.
     MEVCUT PARAMETRELER KORUNUR — Halköde gizli kapısının ?halkode değeri ve #hash
     dahil; URLSearchParams kopyalanıp yalnız `adim` yazılır.
     3. ADIM URL ALMAZ: goStep(3) canlı akışta hiç çağrılmıyor, sonuç ayrı sayfada
     (/pages/siparis-alindi) — ?adim=sonuc ölü/yanıltıcı bir URL olurdu.
     GİRİŞ URL'İNE YAZILMAZ: sayfa açılışında history'ye DOKUNULMAZ. Niçin: her
     açılışta fazladan bir history yazımı, Meta'nın History dinleyicisi yüzünden
     İKİNCİ bir PageView doğurabilir. Adım 1 = parametresiz URL (kullanıcı 2'den
     geri dönerse ?adim=sepet).
     ===================================================================== */
  var VIA_ADIM_AD = { 1: 'sepet', 2: 'teslimat' };
  /* Doğrudan ?adim=teslimat linkinde kart formu KENDİLİĞİNDEN açılmaz. autoTrigger
     (aşağıda) adım 2'de adres+kargo hazırsa kart yolunu başlatıyor; kargo
     loadCarriers içinde otomatik seçiliyor ve adres prefillLastAddr ile cihazdan
     doluyor. Halköde yolunda form YERELDE çizilir (sunucuya istek gitmez) ama
     iyzico/paytr yolunda initialize Shopify'da TASLAK SİPARİŞ açıyor → paylaşılan
     bir link, hatırlanan adresle birlikte sipariş doğurmasın. İlk dokunuşta açılır. */
  var _viaOtoKart = true;
  function viaAdimYaz(n, degistir){
    try{
      var ad = VIA_ADIM_AD[n]; if(!ad) return;
      var q = new URLSearchParams(window.location.search);
      if(q.get('adim') === ad) return;                  /* aynı URL ikinci kez yazılmaz */
      q.set('adim', ad);
      window.history[degistir ? 'replaceState' : 'pushState'](
        { viaAdim: n }, '', window.location.pathname + '?' + q.toString() + window.location.hash);
    }catch(e){ /* sessiz — ödeme akışı önce gelir */ }
  }
  function viaAdimOku(){
    try{ return new URLSearchParams(window.location.search).get('adim') === 'teslimat' ? 2 : 1; }
    catch(e){ return 1; }
  }

  /* ============ Step navigasyonu ============ */
"""

# ---------------------------------------------------------------- CAPA 2
C2_ESKI = ("  function goStep(n){\n"
           "    state.step = n; root.setAttribute('data-step', n);\n")

C2_YENI = ("  function goStep(n, urlYaz){\n"
           "    state.step = n; root.setAttribute('data-step', n);\n"
           "    if(urlYaz !== false) viaAdimYaz(n);     /* #996131 — adım başına URL */\n")

# ---------------------------------------------------------------- CAPA 3
C3_ESKI = ("  function autoTrigger(){\n"
           "    if(state.step!==2 || state.payMethod!=='kart') return;\n")

C3_YENI = ("  function autoTrigger(){\n"
           "    if(!_viaOtoKart) return;   /* #996131 — doğrudan adım linki: ilk dokunuşa kadar kapalı */\n"
           "    if(state.step!==2 || state.payMethod!=='kart') return;\n")

# ---------------------------------------------------------------- CAPA 4
C4_ESKI = "      goStep(sn);\n    });\n  });\n\n  // Sidebar CTA\n"

C4_YENI = """      goStep(sn);
    });
  });

  /* #996131 — geri/ileri tuşu DOM'u URL'e eşitler. goStep'in URL yazan dalı KAPALI
     çağrılır (ikinci argüman false); açık çağrılsa her geri tuşu bir history kaydı
     daha ekler ve kayıtlar sonsuz birikir. */
  window.addEventListener('popstate', function(e){
    if(state.step === 3) return;                        /* sonuç ekranından geri dönülmez */
    var n = (e.state && e.state.viaAdim) || viaAdimOku();
    if(n === 2 && !(state.cart && state.cart.items && state.cart.items.length)){ n = 1; viaAdimYaz(1, true); }
    if(n !== state.step) goStep(n, false);
  });

  // Sidebar CTA
"""

# ---------------------------------------------------------------- CAPA 5
C5_ESKI = ("    setTimeout(prefillLastAddr, 800); // son kullanılan adresi "
           "(mahalle dahil) cihazdan hatırla\n  });\n")

C5_YENI = """    setTimeout(prefillLastAddr, 800); // son kullanılan adresi (mahalle dahil) cihazdan hatırla
    /* #996131 — ?adim=teslimat ile GELİNİRSE 2. adım açılır; BOŞ sepette adım 1'e
       düşer (URL de adım 1'e eşitlenir, yeni history kaydı EKLEMEDEN). Kart formu
       bu yolda kendiliğinden açılmaz — yukarıdaki _viaOtoKart. */
    try{
      if(viaAdimOku() === 2){
        if(cart && cart.items && cart.items.length){
          _viaOtoKart = false;
          root.addEventListener('pointerdown', function(){ _viaOtoKart = true; }, { capture:true, once:true });
          goStep(2, false);
        } else { viaAdimYaz(1, true); }
      }
    }catch(e){}
  });
"""

CAPALAR = [('1 yardimcilar', C1_ESKI, C1_YENI),
           ('2 goStep', C2_ESKI, C2_YENI),
           ('3 autoTrigger', C3_ESKI, C3_YENI),
           ('4 popstate', C4_ESKI, C4_YENI),
           ('5 acilista ?adim', C5_ESKI, C5_YENI)]

BEKLENEN_FARK = sum(len(y) - len(e) for _, e, y in CAPALAR)

# ONCESI'nde olmasi gereken sayimlar (2 Ara, canli dosyadan olculdu) ve SONRASI beklentisi.
# Sayimlar YORUMSUZ metinde yapilir: eklenen aciklamalar 'pushState', 'PageView',
# 'popstate' gibi sozcukleri METIN olarak iceriyor, yorum kod sayilmamali.
SAYIM = {
    'pushState':        (0, 1),
    'replaceState':     (0, 1),
    "'popstate'":       (0, 1),
    'goStep(':          (3, 5),
    'URLSearchParams':  (1, 3),
    'autoTrigger(':     (9, 9),
    'document.write':   (1, 1),
    'location.replace': (1, 1),
    'location.href':    (0, 0),
    'location.assign':  (0, 0),
    'viaAdimYaz(':      (0, 4),
    'viaAdimOku(':      (0, 3),
    '_viaOtoKart':      (0, 4),
    'VIA_ADIM_AD':      (0, 2),
    'goStep(n, false)': (0, 1),
    'goStep(2, false)': (0, 1),
    'data-step':        (8, 8),
}

# Halkode gizli kapisi (okuma satiri) bozulmadan durmali.
HALKODE_SATIR = ("    try { q = new URLSearchParams(window.location.search)"
                 ".get('halkode'); } catch(e){}\n")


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
    """/* ... */ yorumlari sokulmus hali. SAYIM kapilari bunu kullanir. `//` satir
    yorumlari SOKULMEZ (https:// gibi dizileri bozar); bu yuzden eklenen `//`
    yorumlarinda kapi sozcukleri (pushState/popstate/...) KULLANILMAZ."""
    return re.sub(r'/\*[\s\S]*?\*/', '', s)


def _dilim(s, bas, son):
    i = s.index(bas)
    j = s.index(son, i) + len(son)
    return s[i:j]


def _sec(v):
    if '#996131' in v or 'viaAdimYaz' in v:
        raise SystemExit('DUR %s: yama zaten uygulanmis' % SEC)
    if '\r' in v:
        raise SystemExit('DUR %s: canli icerikte CR var' % SEC)
    if 'adim' in _yorumsuz(v):
        raise SystemExit('DUR %s: ONCESI dosyada "adim" gecen kod var — cakisma' % SEC)

    s = v
    for ad, eski, yeni in CAPALAR:
        if s.count(eski) != 1:
            raise SystemExit('DUR %s: capa %s %d kez (1 beklenirdi)' % (SEC, ad, s.count(eski)))
        s = s.replace(eski, yeni, 1)
        if s.count(yeni) != 1:
            raise SystemExit('DUR %s: capa %s yazildiktan sonra 1 kez gorunmedi' % (SEC, ad))

    # 1) UZUNLUK — tam beklenen kadar buyudu
    if len(s) - len(v) != BEKLENEN_FARK:
        raise SystemExit('DUR %s: uzunluk farki %d, beklenen %d'
                         % (SEC, len(s) - len(v), BEKLENEN_FARK))

    # 2) <style>, markup ve {% schema %} BAYT BAYT ayni; yalniz <script> degisti
    if _dilim(v, '<style>', '</style>') != _dilim(s, '<style>', '</style>'):
        raise SystemExit('DUR %s: <style> dilimi degisti' % SEC)
    if v[:v.index('<script>')] != s[:s.index('<script>')]:
        raise SystemExit('DUR %s: <script> oncesi markup degisti' % SEC)
    if v[v.index('</script>'):] != s[s.index('</script>'):]:
        raise SystemExit('DUR %s: </script> sonrasi ({% schema %} dahil) degisti' % SEC)
    for k in ('<script>', '</script>', '<style>', '</style>', '{% schema %}', '{% endschema %}'):
        if s.count(k) != v.count(k) or s.count(k) != 1:
            raise SystemExit('DUR %s: %s sayisi bozuldu' % (SEC, k))

    # 3) SAYIMLAR (yorumsuz metinde)
    vy, sy = _yorumsuz(v), _yorumsuz(s)
    for k, (bo, bs) in SAYIM.items():
        if vy.count(k) != bo:
            raise SystemExit('DUR %s: ONCESI %s = %d, beklenen %d' % (SEC, k, vy.count(k), bo))
        if sy.count(k) != bs:
            raise SystemExit('DUR %s: SONRASI %s = %d, beklenen %d' % (SEC, k, sy.count(k), bs))

    # 4) ?adim=sonuc YOK (3. adim URL ALMAZ) ve 3 degeri haritada yok
    for kotu in ("'sonuc'", 'adim=sonuc', '3: ', "3:'"):
        if kotu in sy[sy.index('VIA_ADIM_AD'):sy.index('viaAdimOku')]:
            raise SystemExit('DUR %s: adim haritasinda 3. adim var (%s)' % (SEC, kotu))

    # 5) Halkode gizli kapisi ve siparis sonrasi location.replace DOKUNULMADI
    if s.count(HALKODE_SATIR) != 1:
        raise SystemExit('DUR %s: ?halkode okuma satiri degisti' % SEC)
    if 'window.location.replace(q);' not in s:
        raise SystemExit('DUR %s: siparis sonrasi location.replace kayboldu' % SEC)

    # 6) URL yazimi TEK yerden gecer: pushState/replaceState yalniz viaAdimYaz icinde
    govde = sy[sy.index('function viaAdimYaz'):sy.index('function viaAdimOku')]
    if govde.count('pushState') != 1 or govde.count('replaceState') != 1:
        raise SystemExit('DUR %s: history yazimi viaAdimYaz icinde tek yerde degil' % SEC)

    # 7) Yas/istemci saati yok, ag istegi yok — bu yama yalniz URL yazar
    yeni_kod = ''.join(_yorumsuz(y) for _, _, y in CAPALAR)
    for kotu in ('fetch(', 'XMLHttpRequest', 'fbq(', 'gtag(', 'dataLayer'):
        if kotu in yeni_kod:
            raise SystemExit('DUR %s: eklenen kodda %s var (bu yama yalniz URL yazar)' % (SEC, kotu))

    if '\r' in s:
        raise SystemExit('DUR %s: sonucta CR var' % SEC)
    return s


def uygula(k, v):
    if k == SEC:
        return _sec(v)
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
        print('%-32s %s -> %s' % (k, md5(o), md5(s)))
        print('bayt %d -> %d (fark %d, beklenen %d)   satir %d -> %d'
              % (len(o.encode('utf-8')), len(s.encode('utf-8')),
                 len(s) - len(o), BEKLENEN_FARK, o.count('\n') + 1, s.count('\n') + 1))
    yaz(os.path.join(B, 'md5.json'), json.dumps(md, ensure_ascii=False, indent=1) + '\n')
    print('md5.json yazildi')
