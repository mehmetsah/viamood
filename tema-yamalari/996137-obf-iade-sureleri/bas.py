# #996137 - IADE SURELERI + ON BILGILENDIRME FORMU. BES ASSET, IKISI DEGISIR, UCU YENI.
# Iskelet 996135-siparis-bekliyor/bas.py'den KOPYA (o pakete dokunulmadi). YEREL kosar:
#     python tema-yamalari/yerel-bas.py 996137-obf-iade-sureleri [KURU=1 | KIP=...]
#
# KIP=ONIZLEME (varsayilan): canliyi themeDuplicate ile KOPYALAR (ya da ONIZLEME_ID verilen
#              temayi kullanir) ve yamayi ONA basar. CANLIYA YAZMAZ.
# KIP=CANLI  : canli temaya (195348856964) basar - CANLI_ONAY sart (+ --canliya-bas bayragi).
# KIP=GERI   : TEMA_ID temasinda degisen dosyalari ONCESI'ne dondurur, YENI dosyalari SILER.
# SIFIRLA=1  : (yalniz onizlemede) onizleme temasini once CANLI TABANINA esitler.
# KURU=1     : kapilar kosar, YAZMA YOK. Kopya acilmaz; kapilar canli OKUNARAK olculur.
#
# ⚠ BU PAKETTE YENI DOSYA VAR (996135/996136'da yoktu): iki snippet + bir sablon.
#   Onlar icin md5.json'da "once": null durur ve kapi "canlida 404 olmali" der; yama
#   CALISTIRILMAZ, SONRASI dosyasi AYNEN basilir. GERI kipinde bu uc dosya SILINIR.
#
# ⚠ SIRA (yama.SIRA): once snippet + sablon, SONRA onlari render eden bolumler. Tersi
#   olsaydi bolum bir sure var olmayan snippet'i render eder, sayfa bos cizilirdi.
#
# Akis: GET -> md5 == ONCESI (ya da == SONRASI -> ZATEN-BASILI) -> yama.uygula -> md5 ==
# SONRASI -> SONRASI dosyasiyla bayt bayt -> CR KAPISI -> PUT -> 12x2 s GET-back.
# Hata olursa yazilmis dosyalar TERS sirayla eski icerikleriyle geri yazilir (YENI olanlar
# silinir).
import json, urllib.request, urllib.parse, urllib.error, os, hashlib, time, sys

B = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, B); import yama

T = os.environ['SHOPIFY_ADMIN_ACCESS_TOKEN']
D = os.environ['SHOPIFY_STORE_DOMAIN']
V = os.environ['SHOPIFY_API_VERSION']
H = {'X-Shopify-Access-Token': T}

CANLI = '195348856964'
ONAY = '996137-yunus'
ONIZLEME_AD = '996137 obf iade sureleri ONIZLEME (Yunus)'
# Onizleme linkleri. Olcum: iki yasal sayfanin METNI, odeme sayfasindaki ONAY SATIRI ve
# ON BILGILENDIRME FORMU PENCERESI. Bu olcum SIPARIS OLUSTURMAZ ve odeme GONDERMEZ.
# ⚠ /pages/on-bilgilendirme-formu, SAYFA KAYDI admin'den acilana kadar 404 verir
#   (sablonu bu paket basar, sayfayi Yunus acar).
ORNEK = [
    ('iade', '/pages/iade-ve-teslimat'),
    ('mesafeli', '/pages/mesafeli-satis-sozlesmesi'),
    ('odeme', '/pages/odeme'),
    ('obf sayfasi', '/pages/on-bilgilendirme-formu'),
]

M = json.loads(yama.oku(os.path.join(B, 'md5.json')))
SIRA = yama.SIRA
YENI_DOSYALAR = yama.YENI_DOSYALAR
md5 = lambda s: hashlib.md5(s.encode('utf-8')).hexdigest()
KIP = os.environ.get('KIP', 'ONIZLEME')
KURU = bool(os.environ.get('KURU'))

for k in SIRA:
    if k in YENI_DOSYALAR:
        if M[k]['once'] is not None:
            raise SystemExit('DUR: YENI dosyanin "once" degeri null olmali: ' + k)
    elif M[k]['once'] is None:
        raise SystemExit('DUR: degisen dosyanin "once" degeri bos: ' + k)


def gql(q, v=None):
    r = json.load(urllib.request.urlopen(urllib.request.Request(
        'https://%s/admin/api/%s/graphql.json' % (D, V),
        data=json.dumps({'query': q, 'variables': v or {}}).encode(),
        headers=dict(H, **{'Content-Type': 'application/json'})), timeout=90))
    if r.get('errors'):
        raise SystemExit('GQL ' + json.dumps(r['errors'])[:400])
    return r['data']


def url(t, k=None):
    u = 'https://%s/admin/api/%s/themes/%s/assets.json' % (D, V, t)
    return u + ('?asset%5Bkey%5D=' + urllib.parse.quote(k) if k else '')


def get(t, k):
    try:
        return json.load(urllib.request.urlopen(
            urllib.request.Request(url(t, k), headers=H), timeout=60))['asset']['value']
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def put(t, k, v):
    if '\r' in v:                      # CR KAPISI - canliya asla CRLF gitmez
        raise SystemExit('DUR: CR iceren icerik gonderilemez: ' + k)
    return urllib.request.urlopen(urllib.request.Request(
        url(t), data=json.dumps({'asset': {'key': k, 'value': v}}).encode(), method='PUT',
        headers=dict(H, **{'Content-Type': 'application/json'})), timeout=60).status


def sil(t, k):
    """YENI dosyalari geri almanin tek yolu: asset'i silmek."""
    try:
        return urllib.request.urlopen(urllib.request.Request(
            url(t, k), method='DELETE', headers=H), timeout=60).status
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 404
        raise


def dosya(klasor, k):
    y = os.path.join(B, klasor, k.replace('/', '__'))
    s = yama.oku(y)                    # IKILI kip -> her zaman LF
    bek = M[k]['once'] if klasor == 'ONCESI' else M[k]['sonra']
    if md5(s) != bek:
        raise SystemExit('DUR: %s/%s dosyasi md5.json ile tutmuyor' % (klasor, k))
    return s


def bekle(t, k, h):
    """h None ise 'silinmis olmasini' bekler."""
    g = None
    for _ in range(12):
        time.sleep(2)
        v = get(t, k)
        g = md5(v) if v is not None else None
        if g == h:
            return g
    return g


# ---------------- GERI ----------------
if KIP == 'GERI':
    t = os.environ['TEMA_ID']
    for k in reversed(SIRA):
        v = get(t, k)
        h = md5(v) if v is not None else None
        if h == M[k]['once']:          # YENI dosyalarda once=None, yani 404 = zaten oncesi
            print('ZATEN-ONCESI', k); continue
        if h != M[k]['sonra']:
            print('DUR: ne oncesi ne sonrasi', k, h); sys.exit(1)
        if k in YENI_DOSYALAR:
            if KURU:
                print('KURU GERI (silinmedi)', k, h, '-> YOK'); continue
            print('GERI SIL', k, sil(t, k), 'GET-BACK', bekle(t, k, None) is None)
            continue
        o = dosya('ONCESI', k)
        if KURU:
            print('KURU GERI (yazilmadi)', k, h, '->', M[k]['once']); continue
        print('GERI PUT', k, put(t, k, o), 'GET-BACK', bekle(t, k, M[k]['once']) == M[k]['once'])
    sys.exit(0)

# ---------------- tema secimi ----------------
if KIP == 'CANLI':
    if os.environ.get('CANLI_ONAY') != ONAY:
        raise SystemExit('DUR: KIP=CANLI icin CANLI_ONAY=%s gerekir (onay yok)' % ONAY)
    t = CANLI
elif os.environ.get('ONIZLEME_ID'):
    t = os.environ['ONIZLEME_ID']
elif KURU:
    t = CANLI
    print('KURU: kopya acilmadi, kapilar canli uzerinde OKUNARAK olculuyor')
else:
    d = gql('mutation($id:ID!,$n:String){themeDuplicate(id:$id,name:$n)'
            '{newTheme{id name} userErrors{field message}}}',
            {'id': 'gid://shopify/OnlineStoreTheme/' + CANLI, 'n': ONIZLEME_AD})['themeDuplicate']
    if d['userErrors']:
        raise SystemExit('DUP ' + json.dumps(d['userErrors']))
    # themeDuplicate userErrors BOS birakip newTheme=null dondurebiliyor (olculdu,
    # 3 Ara 2026): en olasi sebep magazanin TEMA SAYISI SINIRI. SALT OKUMA bir
    # listeleme ile sayiyi basip anlasilir sekilde duruyoruz. Jeton ASLA basilmaz.
    if not d.get('newTheme'):
        try:
            r = urllib.request.urlopen(urllib.request.Request(
                'https://%s/admin/api/%s/themes.json' % (D, V), headers=H), timeout=60)
            tl = json.load(r)['themes']
            dokum = chr(10).join('   %-14s %-12s %s' % (x['id'], x['role'], x['name'][:60])
                                 for x in sorted(tl, key=lambda z: z['id']))
            raise SystemExit(('DUR: onizleme kopyasi ACILAMADI (themeDuplicate -> newTheme=null,'
                              ' userErrors bos). Magazada %d tema var; Shopify tema sayisini'
                              ' sinirliyor. Eski ONIZLEME temalarindan biri SILINMELI (silmeyi'
                              ' Yunus yapar) ya da ONIZLEME_ID=<mevcut tema> ile kosulmali.')
                             % len(tl) + chr(10) + dokum)
        except SystemExit:
            raise
        except Exception as e:
            raise SystemExit('DUR: onizleme kopyasi ACILAMADI; tema listesi de okunamadi: %s' % e)
    t = d['newTheme']['id'].split('/')[-1]
    print('ONIZLEME_TEMA', t)
    s = None
    for _ in range(60):
        time.sleep(5)
        s = gql('query($id:ID!){theme(id:$id){processing role}}', {'id': d['newTheme']['id']})['theme']
        if not s['processing']:
            break
    print('KOPYA HAZIR', s)
    if s is None or s['role'] == 'MAIN':
        raise SystemExit('DUR: kopya MAIN gorunuyor')

if t == CANLI and KIP != 'CANLI' and not KURU:
    raise SystemExit('DUR: canliya yalniz KIP=CANLI ile yazilir')

# ---------------- SIFIRLA ----------------
if os.environ.get('SIFIRLA'):
    if t == CANLI:
        raise SystemExit('DUR: SIFIRLA canlida kosmaz')
    for k in SIRA:
        c = get(CANLI, k)
        h = md5(c) if c is not None else None
        if h != M[k]['once']:
            print('DUR: canli tabani != ONCESI', k, h); sys.exit(1)
    for k in SIRA:
        v = get(t, k)
        h = md5(v) if v is not None else None
        if h == M[k]['once']:
            continue
        if KURU:
            print('KURU SIFIRLA (yazilmadi)', k, h, '->', M[k]['once']); continue
        if k in YENI_DOSYALAR:
            print('SIFIRLA SIL', k, sil(t, k), bekle(t, k, None) is None)
        else:
            print('SIFIRLA', k, put(t, k, dosya('ONCESI', k)),
                  bekle(t, k, M[k]['once']) == M[k]['once'])

# ---------------- kapilar (HEPSI yazimdan ONCE) ----------------
canli = {k: get(t, k) for k in SIRA}
for k in SIRA:
    print('TEMA', t, k, md5(canli[k]) if canli[k] is not None else 'YOK')

yeni, once = {}, {}
for k in SIRA:
    v = canli[k]
    h = md5(v) if v is not None else None
    if h == M[k]['sonra']:
        print('ZATEN-BASILI', k); continue
    if k in YENI_DOSYALAR:
        # YENI dosya: temada HIC olmamali. Varsa ve SONRASI degilse, elle bir sey
        # yazilmis demektir - ustune yazmayiz, dururuz.
        if v is not None:
            print('DUR: YENI sanilan dosya temada VAR ve beklenen icerik degil', k, h); sys.exit(1)
        s = dosya('SONRASI', k)
        if '\r' in s:
            print('DUR: SONRASI dosyasinda CR var', k); sys.exit(1)
        once[k], yeni[k] = None, s
        print('ON-KAPI OK (YENI)', k)
        continue
    if v is None:
        print('DUR: dosya temada yok', k); sys.exit(1)
    if h != M[k]['once']:
        print('DUR: tema', t, k, h, '!= ONCESI', M[k]['once']); sys.exit(1)
    if '\r' in v:
        print('DUR: canli icerikte CR var', k); sys.exit(1)
    s = yama.uygula(k, v)
    if md5(s) != M[k]['sonra']:
        print('DUR: yama md5', k, md5(s), '!=', M[k]['sonra']); sys.exit(1)
    if s != dosya('SONRASI', k):
        print('DUR: yama cikisi SONRASI dosyasiyla bayt bayt ayni degil', k); sys.exit(1)
    if '\r' in s:
        print('DUR: yama cikisinda CR var', k); sys.exit(1)
    once[k], yeni[k] = v, s
    print('ON-KAPI OK', k)

if not yeni:
    print('YAPILACAK IS YOK (hepsi ZATEN-BASILI)'); sys.exit(0)
if KURU:
    print('KURU: PUT YOK'); sys.exit(0)

# ---------------- yazim + GET-back + geri alma ----------------
basilan = []
try:
    for k in SIRA:
        if k not in yeni:
            continue
        st = put(t, k, yeni[k]); basilan.append(k)
        g = bekle(t, k, M[k]['sonra'])
        print('PUT', k, st, 'GET-BACK', 'OK' if g == M[k]['sonra'] else '!!' + str(g))
        if g != M[k]['sonra']:
            raise RuntimeError('get-back ' + k)
        time.sleep(0.6)
except Exception as e:
    print('HATA', repr(e)[:300], '-> GERI-ALMA')
    for k in reversed(basilan):
        if once[k] is None:
            sil(t, k); print('GERI-SIL', k)
        else:
            put(t, k, once[k]); print('GERI', k)
    sys.exit(1)

print('BASIM TAMAM tema', t)
for ad, yol in ORNEK:
    ayrac = '&' if '?' in yol else '?'
    print('onizleme (%-12s): https://viamood.com.tr%s%spreview_theme_id=%s' % (ad, yol, ayrac, t))
