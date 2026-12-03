# -*- coding: utf-8 -*-
"""#996133 · FOOTER ODEME LOGOLARI — jenerik cizgi-SVG yerine GERCEK marka logolari.

KAPSAM (KESIN KARARLAR + Yunus'un 3 Ara tasarim duzeltmesi):
  - Visa / Mastercard / Troy : Shopify'in YERLESIK ikonu (`payment_type_svg_tag`).
        HARICI DOSYA YOK. Yerlesik bos donerse bugunku METIN kalir.
        OLCULDU (3 Ara): ucu de yerlesik geliyor (pi-visa / pi-master / pi-troy).
  - Halkode : viamood-notlar/kaynak/halkode.png'nin KIRPILMIS, SAYDAM kopyasi.
        Bugunku «Halkbank» cipinin yerine gecer. Halkbank logosu ARANMAZ.
  - Kapida Odeme / Havale/EFT : marka DEGIL hizmet -> bugunku cip + metin AYNEN
        (kapi: bu iki cipin markup'i BAYT BAYT ayni).

3 ARA TASARIM DUZELTMESI (Yunus, birebir): «marka ciplerindeki beyaz zeminler
kalksin, 6 cipin hepsi ayni yukseklikte ve ayni stilde olsun — Kapida Odeme /
Havale-EFT ciplerinin mevcut koyu cip stili olcu alinsin, o iki cipe DOKUNMA.»

Bunun uc sonucu var:
  1) Marka cipine BEYAZ ZEMIN verilmez; zemin/kenarlik/kose yaricapi yukaridaki
     mevcut `.vf-pay__chip` kuralindan AYNEN gelir (her cip kendi --c tonuyla).
  2) Shopify'in yerlesik ikonu KENDI KARTINI da ciziyor (visa lacivert, mastercard
     siyah, troy BEYAZ) + .07 opakliginda kenarlik. Koyu serit uzerinde bunlar
     kutulu lekeler olarak duruyordu -> dolgu degerleriyle gizlenir. Degerler
     3 Ara'da CANLI ciktidan olculdu, kopyalari REFERANS/yerlesik-*.svg'de.
  3) Kart kalkinca her ikonun MUREKKEBI kutunun farkli bir bolumunu dolduruyor
     (visa %35, mastercard %64, troy %63). Bu yuzden her SVG'nin viewBox'i
     OLCULEN murekkep kutusuna kirpilir -> tek `height: 16px` dort logoyu da
     AYNI gorsel yukseklige getirir.

IKI VARYANT (tek sinifla, saf CSS):
  B (VARSAYILAN) `.vf-pay` uzerinde `vf-pay--mono` -> logolar tek renk BEYAZ.
  A              o sinif kaldirilir               -> logolar kendi renklerinde.
Baska hicbir sey degismez; onizlemede A/B yan yana bu sinif acilip kapatilarak
gosterilebilir.

TEK DOSYA, DORT CAPA: sections/via-footer.liquid
  A) <style> icine marka cipi kurallari
  B) dort marka cipinin markup'i (visa, mc, troy, halk)
  C) kullanilmayan `.vf-pay__chip--halk { --c: ... }` satiri SILINIR
  D) `.vf-pay` kapsayicisina varsayilan varyant sinifi (`vf-pay--mono`) eklenir
"""
import hashlib
import io
import json
import os
import re

KOK = os.path.dirname(os.path.abspath(__file__))
LIQ = 'sections/via-footer.liquid'
SIRA = [LIQ]

# 3 Ara'da CANLI ciktidan olculen degerler (REFERANS/yerlesik-*.svg ile ayni).
KART_DOLGU = ['[stroke="#000"]', '[fill="#000"][opacity=".07"]',
              '[fill="#142FBD"]', '[fill="#1532CB"]',
              '[fill="#1C1C1C"]', '[fill="#232323"]', '[fill="#fff"]']
# murekkep kutusuna kirpilmis viewBox'lar (OLCULDU, 20x olcekte piksel piksel)
VIEWBOX = {'visa': '5 8 27.65 8.45', 'master': '7 4 24 15.3', 'troy': '3.05 5.4 32.6 15.05'}
ESKI_VB = 'viewBox="0 0 38 24" width="38" height="24"'


def oku(y):
    return io.open(y, 'rb').read().decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    os.makedirs(os.path.dirname(y), exist_ok=True)
    io.open(y, 'wb').write(s.encode('utf-8'))


# ====================== A) CSS CAPASI ======================
A_CAPA = """  #shopify-section-{{ section.id }} .vf-pay__chip--havale { --c: #7c3aed; }
"""

_GIZLE = ',\n'.join('  #shopify-section-{{ section.id }} .vf-pay__chip--marka svg %s' % s
                    for s in KART_DOLGU)

A_YENI = """  #shopify-section-{{ section.id }} .vf-pay__chip--havale { --c: #7c3aed; }

  /* ── #996133 · MARKA LOGOSU CIPLERI ───────────────────────────────────
     Yunus (3 Ara): «beyaz zeminler kalksin, 6 cipin hepsi ayni yukseklikte ve
     ayni stilde olsun — Kapida Odeme / Havale-EFT ciplerinin mevcut koyu cip
     stili olcu alinsin, o iki cipe DOKUNMA.»
     Zemin, kenarlik, kose yaricapi ve --c tonu yukaridaki .vf-pay__chip
     kuralindan AYNEN geliyor; burada YALNIZ yukseklik sabitleniyor ve ic bosluk
     logo icin simetrik yapiliyor (marka cipinde 24px'lik ikon kutusu yok, o
     yuzden sol/sag 12px). Yukseklik 38px: kapida/havale cipinin OLCULEN
     yuksekligiyle birebir ayni. */
  #shopify-section-{{ section.id }} .vf-pay__chip--marka {
    box-sizing: border-box;
    height: 38px;
    padding: 0 12px;
    gap: 0;
  }

  /* Halkode cipinin renk jetonu — eski `.vf-pay__chip--halk` satirindan TASINDI
     (o satir sinif adi degistigi icin olu kalmisti, silindi). Deger AYNI. */
  #shopify-section-{{ section.id }} .vf-pay__chip--halkode { --c: #2563eb; }

  /* Shopify'in yerlesik ikonu kendi KARTINI da ciziyor (visa lacivert,
     mastercard siyah, troy BEYAZ) ve .07 opakliginda bir kenarlik koyuyor. Koyu
     serit uzerinde bunlar kutulu lekeler olarak duruyordu; asagidaki dolgu
     degerleriyle gizleniyor. Degerler 3 Ara'da CANLI ciktidan olculdu
     (kopyalar: REFERANS/yerlesik-visa|master|troy.svg). Shopify ileride cizimi
     degistirirse kural tutmaz ve kart geri gelir — KIRILMA degil, eski goruntu. */
%(gizle)s {
    display: none;
  }

  /* Dort logonun da viewBox'i MUREKKEP kutusuna kirpildi (markup'taki replace),
     bu yuzden tek yukseklik hepsini AYNI gorsel yukseklige getiriyor. */
  #shopify-section-{{ section.id }} .vf-pay__chip--marka svg,
  #shopify-section-{{ section.id }} .vf-pay__chip--marka img {
    height: 16px;
    width: auto;
    display: block;
  }

  /* ── VARYANT B (VARSAYILAN) — logolar tek renk BEYAZ ──────────────────
     A varyanti icin markup'taki `vf-pay--mono` sinifi kaldirilir; baska hicbir
     sey degismez. Kart govdeleri zaten gizli oldugu icin filtre yalniz markanin
     kendi cizgilerine uygulanir. */
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--marka svg,
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--marka img {
    filter: brightness(0) invert(1);
  }

  /* Mastercard'in iki halkasi tek renge dondurulunce BIRLESIP tek beyaz lekeye
     iniyor, marka taninmaz oluyor (3 Ara'da onizlemede olculdu). Markanin tek renk
     resmi kullanimi halkalarin KESISIMINI bos birakir; bir filtre bunu yapamaz. Bu
     yuzden YALNIZ bu cipte filtre kapatilip dolgular dogrudan veriliyor: iki halka
     beyaz, kesisim cipin KENDI zemini (ifade yukaridaki .vf-pay__chip kuralinin
     birebir AYNISI — yeni renk tanimlanmiyor).

     !important NICIN: Shopify'in yerlesik ikonlarinda her yol SATIR ICI stil
     tasiyor — style="fill:#EB001B;fill:color(display-p3 ...)" (3 Ara'da olculdu).
     Satir ici bildirim, ozgullugu ne olursa olsun bir sinif kuralini yener;
     author !important bunun tek carsidir. Kart govdelerini GIZLEYEN kurallar
     `display` kullandigi icin !important'siz calisiyor — bu uc bildirim pakette
     !important alan TEK yerdir ve hicbir TEMA kuralini ezmez, yalniz Shopify'in
     kendi satir ici dolgusunu ezer. */
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--mc svg {
    filter: none;
  }
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--mc svg [fill="#EB001B"],
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--mc svg [fill="#F79E1B"] {
    fill: #fff !important;
  }
  #shopify-section-{{ section.id }} .vf-pay--mono .vf-pay__chip--mc svg [fill="#FF5F00"] {
    fill: color-mix(in srgb, var(--c) 14%%, var(--vf-ink)) !important;
  }

  /* Yerlesik ikon bos donerse bugunku METIN gorunur (kendi dosyamiz aranmaz). */
  #shopify-section-{{ section.id }} .vf-pay__yazi {
    font-weight: 700;
    font-size: 13px;
    line-height: 1;
    letter-spacing: 0.2px;
    color: #f1f5f9;
  }
""" % {'gizle': _GIZLE}


# ====================== B) MARKUP CAPASI ======================
B_CAPA = """        <span class="vf-pay__chip vf-pay__chip--visa">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg></span>
          VISA
        </span>
        <span class="vf-pay__chip vf-pay__chip--mc">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg></span>
          MasterCard
        </span>
        <span class="vf-pay__chip vf-pay__chip--troy">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M14 15h4"/></svg></span>
          Troy
        </span>
        <span class="vf-pay__chip vf-pay__chip--halk">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v8M12 10v8M19 10v8"/><path d="M3 20h18"/></svg></span>
          Halkbank
        </span>
"""


def _marka(tip, sinif, etiket):
    vb = VIEWBOX[tip]
    return (
        "        {%%- capture vf_%(t)s -%%}{{ '%(t)s' | payment_type_svg_tag }}{%%- endcapture -%%}\n"
        "        {%%- assign vf_%(t)s = vf_%(t)s | replace: '%(eski)s', "
        "'viewBox=\"%(vb)s\" width=\"%(g)s\" height=\"%(y)s\"' -%%}\n"
        '        <span class="vf-pay__chip vf-pay__chip--marka vf-pay__chip--%(s)s" title="%(e)s">\n'
        "          {%%- if vf_%(t)s contains '<svg' -%%}{{ vf_%(t)s }}"
        '{%%- else -%%}<span class="vf-pay__yazi">%(e)s</span>{%%- endif -%%}\n'
        '        </span>\n'
    ) % {'t': tip, 's': sinif, 'e': etiket, 'eski': ESKI_VB,
         'vb': vb, 'g': vb.split()[2], 'y': vb.split()[3]}


B_YENI = (
    "        {%- comment -%}\n"
    "          #996133 — GERCEK MARKA LOGOLARI. Visa/Mastercard/Troy icin Shopify'in\n"
    "          YERLESIK ikonu kullanilir (lisans Shopify tarafinda, harici dosya yok);\n"
    "          filtre bos donerse bugunku METIN gorunur — kendi dosyamiz ARANMAZ.\n"
    "          viewBox her ikonun OLCULEN murekkep kutusuna kirpiliyor ki dort logo da\n"
    "          cipte AYNI gorsel yukseklikte dursun (kart govdeleri CSS'te gizleniyor).\n"
    "          Halkode logosu temaya yuklenen kirpilmis, SAYDAM PNG'dir.\n"
    "        {%- endcomment -%}\n"
    + _marka('visa', 'visa', 'Visa')
    + _marka('master', 'mc', 'Mastercard')
    + _marka('troy', 'troy', 'Troy')
    + '        <span class="vf-pay__chip vf-pay__chip--marka vf-pay__chip--halkode" title="Halköde">\n'
      '          <img src="{{ \'via-pay-halkode.png\' | asset_url }}" alt="Halköde" '
      'width="74" height="16" loading="lazy" decoding="async">\n'
      '        </span>\n'
)

# ====================== C) OLU SATIRIN SILINMESI ======================
C_CAPA = """  #shopify-section-{{ section.id }} .vf-pay__chip--halk   { --c: #2563eb; }
"""
C_YENI = ''

# ====================== D) VARSAYILAN VARYANT SINIFI ======================
D_CAPA = '<div class="vf-pay" aria-label="Ödeme yöntemleri">'
D_YENI = '<div class="vf-pay vf-pay--mono" aria-label="Ödeme yöntemleri">'

# Bu iki cip DEGISMEZ — kapi bunlarin BAYT BAYT ayni kaldigini sinar.
KORUNAN = """        <span class="vf-pay__chip vf-pay__chip--kapida">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="7" width="20" height="10" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M5.5 12h.01M18.5 12h.01"/></svg></span>
          Kapıda Ödeme
        </span>
        <span class="vf-pay__chip vf-pay__chip--havale">
          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg></span>
          Havale/EFT
        </span>
"""


def _renksiz(s):
    return re.sub(r'/\*[\s\S]*?\*/', '',
                  re.sub(r'\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}', '', s))


def _renkler(s):
    return set(m.lower() for m in re.findall(r'#[0-9a-fA-F]{3,8}\b', _renksiz(s)))


def uygula(k, v):
    if k != LIQ:
        raise SystemExit('DUR: bilinmeyen dosya ' + k)
    if '#996133' in v:
        raise SystemExit('DUR: yama zaten uygulanmis')

    for ad, capa in (('A/CSS', A_CAPA), ('B/MARKUP', B_CAPA), ('C/OLU-SATIR', C_CAPA),
                     ('D/KAPSAYICI', D_CAPA), ('KORUNAN', KORUNAN)):
        n = v.count(capa)
        if n != 1:
            raise SystemExit('DUR: %s capasi %d kez bulundu (1 beklenirdi)' % (ad, n))

    s = (v.replace(A_CAPA, A_YENI, 1).replace(B_CAPA, B_YENI, 1)
          .replace(C_CAPA, C_YENI, 1).replace(D_CAPA, D_YENI, 1))

    # --- KORUNAN BOLUMLER ---
    if KORUNAN not in s:
        raise SystemExit('DUR: Kapida Odeme / Havale cipleri degisti (degismemeliydi)')
    if s[:v.index('<style>')] != v[:v.index('<style>')]:
        raise SystemExit('DUR: <style> oncesi bolum degisti')
    if s[s.index('{% schema %}'):] != v[v.index('{% schema %}'):]:
        raise SystemExit('DUR: {% schema %} bolumu degisti')

    # --- MEVCUT CIP KURALLARI DEGISMEDI ---
    for imza in ('.vf-pay__chip {', '.vf-pay__ico {', '.vf-pay__ico svg {', '.vf-pay {',
                 'padding: 6px 12px 6px 6px;', 'border-radius: 6px;',
                 'background: color-mix(in srgb, var(--c) 14%, var(--vf-ink));',
                 'border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);',
                 'background: color-mix(in srgb, var(--c) 24%, var(--vf-ink));',
                 '--c: #1a56db;', '--c: #ef5a1a;', '--c: #0ea5a4;',
                 '--c: #16a34a;', '--c: #7c3aed;'):
        if s.count(imza) != v.count(imza):
            raise SystemExit('DUR: mevcut cip kurali degisti: %s' % imza)
    # Mastercard kesisimi cipin KENDI zeminini kullaniyor -> ayni ifade bir kez DAHA geciyor.
    # Yeni renk tanimlanmadiginin kaniti: artis tam 1 ve yalniz `fill:` baglaminda.
    ZEM = 'color-mix(in srgb, var(--c) 14%, var(--vf-ink))'
    if s.count(ZEM) != v.count(ZEM) + 1:
        raise SystemExit('DUR: cip zemini ifadesi %d kez artti (1 beklenirdi)'
                         % (s.count(ZEM) - v.count(ZEM)))
    if s.count('fill: ' + ZEM + ' !important;') != 1:
        raise SystemExit('DUR: zemin ifadesi fill: olarak 1 kez gecmeliydi')
    # #2563eb jetonu TASINDI: --halk silindi, --halkode eklendi -> toplam AYNI
    if s.count('--c: #2563eb;') != v.count('--c: #2563eb;'):
        raise SystemExit('DUR: #2563eb jetonu tasinmadi, sayisi degisti')
    if '.vf-pay__chip--halk ' in s or '.vf-pay__chip--halk{' in s or '.vf-pay__chip--halk,' in s:
        raise SystemExit('DUR: olu .vf-pay__chip--halk kurali hala duruyor')

    # --- SAYIMLAR (yorumlar sokulerek) ---
    sv, ss = _renksiz(v), _renksiz(s)
    for ad, say in (('payment_type_svg_tag', 3), ('vf-pay__chip--marka', 16),
                    ('vf-pay__yazi', 4), ('asset_url', 1), ('capture', 6),
                    ('vf-pay--mono', 7), ('| replace:', 3)):
        if ss.count(ad) != sv.count(ad) + say:
            raise SystemExit('DUR: %s sayisi %d artmaliydi, %d artti'
                             % (ad, say, ss.count(ad) - sv.count(ad)))
    KUTU = '<span class="vf-pay__ico">'
    if sv.count(KUTU) != 6 or ss.count(KUTU) != 2:
        raise SystemExit('DUR: ikon kutusu 6 -> 2 olmaliydi (%d -> %d)'
                         % (sv.count(KUTU), ss.count(KUTU)))

    # --- KART GOVDESI GIZLEME KURALLARI: yedisi de yerinde ---
    for d in KART_DOLGU:
        if ss.count(d) != 1:
            raise SystemExit('DUR: kart gizleme secicisi %s %d kez (1 beklenirdi)'
                             % (d, ss.count(d)))
    # --- viewBox kirpmasi: uc ikon icin de ---
    for tip, vb in VIEWBOX.items():
        if ss.count('viewBox=\\"%s\\"' % vb) != 1 and ss.count('viewBox="%s"' % vb) != 1:
            raise SystemExit('DUR: %s icin kirpilmis viewBox yok' % tip)
    if ss.count(ESKI_VB) != 3:
        raise SystemExit('DUR: replace kaynagi (eski viewBox) 3 kez gecmeliydi, %d'
                         % ss.count(ESKI_VB))

    # --- KAPSAM KAPILARI ---
    for yasak in ('halkbank', 'Halkbank', 'shop.enabled_payment_types', 'content_for', 'wa.me'):
        if yasak in A_YENI + B_YENI:
            raise SystemExit('DUR: kapsam disi icerik: %s' % yasak)
    if 'mastercard' in B_YENI:
        raise SystemExit("DUR: Shopify tipi 'master' olmali, 'mastercard' degil")
    for url in re.findall(r'https?://[^\s"\'<>]+', _renksiz(A_YENI + B_YENI)):
        raise SystemExit('DUR: eklenen metinde dis URL var: %s' % url)

    # --- RENK KAPISI ---
    # Eklenebilecek TEK yeni renk kumesi: Shopify'in yerlesik ikonlarinda OLCULEN
    # kart govdesi dolgulari (yalniz gizleme secicilerinde geciyorlar).
    IZINLI = {'#000', '#142fbd', '#1532cb', '#1c1c1c', '#232323',
              '#eb001b', '#f79e1b', '#ff5f00'}
    yeni_renk = _renkler(s) - _renkler(v)
    if not yeni_renk <= IZINLI:
        raise SystemExit('DUR: beklenmeyen yeni renk: %s' % sorted(yeni_renk - IZINLI))

    # --- YENI BLOKTA YALNIZ IZINLI BILDIRIMLER ---
    blok = _renksiz(s[s.index('#996133'):s.index('/* Hareketi azalt')])
    IZIN = {'box-sizing', 'height', 'padding', 'gap', 'display', 'width', 'filter', 'fill',
            'font-weight', 'font-size', 'line-height', 'letter-spacing', 'color', '--c'}
    disi = sorted({m for m in re.findall(r'(?m)^\s*(--?[a-z-]+|[a-z-]+)\s*:', blok)} - IZIN)
    if disi:
        raise SystemExit('DUR: yeni blokta izinsiz bildirim: %s' % disi)
    for yasak in ('position', 'z-index', 'transform', 'opacity:', 'transition',
                  'background', 'border-radius'):
        if yasak in blok:
            raise SystemExit('DUR: yeni blokta %s olmamaliydi (mevcut cip stili ezilmez)' % yasak)
    # !important YALNIZ mastercard'in iki dolgu bildiriminde olabilir (Shopify'in SATIR ICI
    # stilini yenmenin baska yolu yok). Baska her yerde yasak.
    onemli = [l.strip() for l in blok.split(chr(10)) if '!important' in l]
    if onemli != ['fill: #fff !important;',
                  'fill: color-mix(in srgb, var(--c) 14%, var(--vf-ink)) !important;']:
        raise SystemExit('DUR: !important yalniz mastercard dolgularinda olabilir: %s' % onemli)
    if ss.count('!important') != sv.count('!important') + 2:   # yorumlar sokulmus metin
        raise SystemExit('DUR: !important sayisi 2 artmaliydi, %d artti'
                         % (ss.count('!important') - sv.count('!important')))

    if '\r' in s:
        raise SystemExit('DUR: sonucta CR var')
    if s == v:
        raise SystemExit('DUR: dosya degismedi')
    return s


if __name__ == '__main__':
    md5 = {}
    for k in SIRA:
        ad = k.replace('/', '__')
        v = oku(os.path.join(KOK, 'ONCESI', ad))
        s = uygula(k, v)
        yaz(os.path.join(KOK, 'SONRASI', ad), s)
        a = hashlib.md5(v.encode('utf-8')).hexdigest()
        b = hashlib.md5(s.encode('utf-8')).hexdigest()
        md5[k] = {'once': a, 'sonra': b}
        print('%-34s %s -> %s  (%d -> %d bayt, %d -> %d satir)'
              % (k, a, b, len(v.encode('utf-8')), len(s.encode('utf-8')),
                 v.count('\n'), s.count('\n')))
    pb = io.open(os.path.join(KOK, 'YENI', 'via-pay-halkode.png'), 'rb').read()
    md5['assets/via-pay-halkode.png'] = {
        'once': None, 'sonra': hashlib.md5(pb).hexdigest(), 'ikili': True, 'bayt': len(pb)}
    print('%-34s YENI -> %s  (%d bayt, ikili)'
          % ('assets/via-pay-halkode.png', md5['assets/via-pay-halkode.png']['sonra'], len(pb)))
    io.open(os.path.join(KOK, 'md5.json'), 'w', encoding='utf-8', newline='').write(
        json.dumps(md5, indent=1, ensure_ascii=False) + '\n')
    print('md5.json yazildi')
