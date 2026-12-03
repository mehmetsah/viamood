# #996133 — FOOTER ODEME LOGOLARI.
# Iskelet 996132-mobil-serit/bas.py'den KOPYA (o pakete dokunulmadi). YEREL kosar:
#     python tema-yamalari/yerel-bas.py 996133-footer-logo [KURU=1 | KIP=... ]
#
# BU PAKETTE FARKLI OLAN TEK SEY: bir IKILI VARLIK da yukleniyor
#   assets/via-pay-halkode.png  (kirp-halkode.py'nin urettigi kirpilmis PNG, YENI dosya)
# Sira ZORUNLU: ONCE PNG, SONRA Liquid. Tersi olursa Liquid'in <img>'i olmayan bir
# dosyayi gosterir -> footer'da KIRIK GORSEL. PNG once basilirsa en kotu ihtimalle
# temada kullanilmayan bir dosya durur (gorsel etki SIFIR).
#
# KIP=ONIZLEME (varsayilan): canliyi themeDuplicate ile KOPYALAR (ya da ONIZLEME_ID verilen
#              temayi kullanir) ve yamayi ONA basar. CANLIYA YAZMAZ.
# KIP=CANLI  : canli temaya basar — CANLI_ONAY anahtari sart (+ yerel-bas.py'de --canliya-bas).
# KIP=GERI   : TEMA_ID temasinda Liquid'i ONCESI'ne dondurur. PNG SILINMEZ — silme geri
#              alinamaz bir istir; kullanilmayan varlik zararsizdir. Silmek isteyen icin
#              komut cikti olarak YAZILIR, calistirilmaz.
# SIFIRLA=1  : (yalniz onizlemede) onizleme temasini once CANLI TABANINA esitler.
# KURU=1     : kapilar kosar, YAZMA YOK.

import base64
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

B = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, B); import yama

T = os.environ['SHOPIFY_ADMIN_ACCESS_TOKEN']
D = os.environ['SHOPIFY_STORE_DOMAIN']
V = os.environ['SHOPIFY_API_VERSION']
H = {'X-Shopify-Access-Token': T}

CANLI = '195348856964'
ONAY = '996133-yunus'
ONIZLEME_AD = '996133 footer odeme logolari ONIZLEME (Yunus)'
# Footer HER sayfada — kontrol icin uc ayri sablon verilir.
ORNEK = [
    ('anasayfa', '/'),
    ('koleksiyon', '/collections/cok-satanlar-1'),
    ('urun', '/products/etiketli-18li-antrasit-ekonomik-kirilmaz-saklama-kabi-seti-x6-175-12-05-lt'),
]

M = json.loads(yama.oku(os.path.join(B, 'md5.json')))
SIRA = yama.SIRA                                     # metin dosyalari (Liquid)
VARLIK = [k for k in M if M[k].get('ikili')]         # ikili varliklar (PNG)
md5 = lambda s: hashlib.md5(s.encode('utf-8')).hexdigest()
KIP = os.environ.get('KIP', 'ONIZLEME')
KURU = bool(os.environ.get('KURU'))

for k in SIRA:
    if M[k]['once'] is None:
        raise SystemExit('DUR: metin dosyasi YENI olamaz; md5.json bozuk: ' + k)
if len(VARLIK) != 1 or VARLIK[0] != 'assets/via-pay-halkode.png':
    raise SystemExit('DUR: beklenen tek ikili varlik yok: %r' % (VARLIK,))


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


def get_ikili(t, k):
    """Ikili varligin BAYTLARINI dondurur (Shopify 'attachment' base64 verir)."""
    try:
        a = json.load(urllib.request.urlopen(
            urllib.request.Request(url(t, k), headers=H), timeout=60))['asset']
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    if a.get('attachment'):
        return base64.b64decode(a['attachment'])
    if a.get('value') is not None:
        return a['value'].encode('utf-8')
    return None


def put(t, k, v):
    if '\r' in v:                      # CR KAPISI — canliya asla CRLF gitmez
        raise SystemExit('DUR: CR iceren icerik gonderilemez: ' + k)
    return urllib.request.urlopen(urllib.request.Request(
        url(t), data=json.dumps({'asset': {'key': k, 'value': v}}).encode(), method='PUT',
        headers=dict(H, **{'Content-Type': 'application/json'})), timeout=60).status


def put_ikili(t, k, b):
    return urllib.request.urlopen(urllib.request.Request(
        url(t), data=json.dumps({'asset': {
            'key': k, 'attachment': base64.b64encode(b).decode('ascii')}}).encode(),
        method='PUT', headers=dict(H, **{'Content-Type': 'application/json'})), timeout=120).status


def dosya(klasor, k):
    y = os.path.join(B, klasor, k.replace('/', '__'))
    s = yama.oku(y)                    # IKILI kip -> her zaman LF
    bek = M[k]['once'] if klasor == 'ONCESI' else M[k]['sonra']
    if md5(s) != bek:
        raise SystemExit('DUR: %s/%s dosyasi md5.json ile tutmuyor' % (klasor, k))
    return s


def varlik_baytlari(k):
    b = open(os.path.join(B, 'YENI', k.split('/')[-1]), 'rb').read()
    h = hashlib.md5(b).hexdigest()
    if h != M[k]['sonra'] or len(b) != M[k]['bayt']:
        raise SystemExit('DUR: YENI/%s md5.json ile tutmuyor (%s, %d bayt)'
                         % (k.split('/')[-1], h, len(b)))
    if b[:8] != b'\x89PNG\r\n\x1a\n':
        raise SystemExit('DUR: PNG imzasi yok: ' + k)
    return b


def bekle(t, k, h):
    g = None
    for _ in range(12):
        time.sleep(2)
        v = get(t, k)
        g = md5(v) if v is not None else None
        if g == h:
            return g
    return g


def bekle_ikili(t, k, h):
    g = None
    for _ in range(12):
        time.sleep(2)
        b = get_ikili(t, k)
        g = hashlib.md5(b).hexdigest() if b is not None else None
        if g == h:
            return g
    return g


# ---------------- GERI ----------------
if KIP == 'GERI':
    t = os.environ['TEMA_ID']
    for k in reversed(SIRA):
        v = get(t, k)
        h = md5(v) if v is not None else None
        if h == M[k]['once']:
            print('ZATEN-ONCESI', k); continue
        if h != M[k]['sonra']:
            print('DUR: ne oncesi ne sonrasi', k, h); sys.exit(1)
        o = dosya('ONCESI', k)
        if KURU:
            print('KURU GERI (yazilmadi)', k, h, '->', M[k]['once']); continue
        print('GERI PUT', k, put(t, k, o), 'GET-BACK', bekle(t, k, M[k]['once']) == M[k]['once'])
    for k in VARLIK:
        print('VARLIK BIRAKILDI (silinmedi, zararsiz):', k)
        print('  silmek istenirse:  curl -X DELETE -H "X-Shopify-Access-Token: ***" '
              '"%s"' % url(t, k))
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

# ikili varlik kapilari — temada ZATEN varsa ve ayniysa atlanir, FARKLIysa DURULUR
varlik_yeni = {}
for k in VARLIK:
    b = varlik_baytlari(k)
    mevcut = get_ikili(t, k)
    if mevcut is None:
        varlik_yeni[k] = b
        print('ON-KAPI OK (yeni varlik)', k, M[k]['sonra'], M[k]['bayt'], 'bayt')
    elif hashlib.md5(mevcut).hexdigest() == M[k]['sonra']:
        print('ZATEN-BASILI', k)
    else:
        print('DUR: temada ayni adda FARKLI bir varlik var', k,
              hashlib.md5(mevcut).hexdigest()); sys.exit(1)

if not yeni and not varlik_yeni:
    print('YAPILACAK IS YOK (hepsi ZATEN-BASILI)'); sys.exit(0)
if KURU:
    print('KURU: PUT YOK'); sys.exit(0)

# ---------------- yazim + GET-back + geri alma ----------------
# ONCE ikili varlik (PNG), SONRA metin (Liquid) — ters sira kirik gorsel yaratir.
basilan = []
try:
    for k in VARLIK:
        if k not in varlik_yeni:
            continue
        st = put_ikili(t, k, varlik_yeni[k])
        g = bekle_ikili(t, k, M[k]['sonra'])
        print('PUT (ikili)', k, st, 'GET-BACK', 'OK' if g == M[k]['sonra'] else '!!' + str(g))
        if g != M[k]['sonra']:
            raise RuntimeError('get-back ' + k)
        time.sleep(0.6)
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
        put(t, k, once[k]); print('GERI', k)
    print('NOT: ikili varlik silinmedi (kullanilmayan dosya zararsiz).')
    sys.exit(1)

print('BASIM TAMAM tema', t)
for ad, yol in ORNEK:
    ayrac = '&' if '?' in yol else '?'
    print('onizleme (%-11s): https://viamood.com.tr%s%spreview_theme_id=%s' % (ad, yol, ayrac, t))
