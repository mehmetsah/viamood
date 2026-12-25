# %15 ZAM — YEREL ÇALIŞTIRICI (kimlik taşıyıcı)
#
# scripts/corap30-calistir.py ile AYNI kalıp. Tek işi: repo kökündeki .env.local'den
# YALNIZ 3 Shopify anahtarını okuyup alt sürece ORTAM DEĞİŞKENİ olarak geçirmek.
# Değerler hiçbir çıktıya, loga, dosyaya ya da commit'e YAZILMAZ — yalnız
# "3 anahtar yuklendi" satırı basılır.
#
# KULLANIM
#   python scripts/zam15-calistir.py [AD=DEGER ...] [--yaz]
#
#   python scripts/zam15-calistir.py KIP=YEDEK                        # yedek + CSV (repo disi), YAZMA YOK
#   python scripts/zam15-calistir.py KURU=1                           # kapilar kosar, YAZMA YOK
#   python scripts/zam15-calistir.py KIP=YAZ  CANLI_ONAY=zam15-yunus --yaz
#   python scripts/zam15-calistir.py KIP=DOGRULA                      # basimdan sonra bagimsiz taze GET
#   python scripts/zam15-calistir.py KIP=GERI CANLI_ONAY=zam15-yunus --yaz
#
# KAPILAR
#   · KIP=YAZ ve KIP=GERI yalnizca --yaz bayragi da verilirse gecer (betigin kendi
#     CANLI_ONAY kapisinin USTUNE ikinci kilit). Bayrak tek basina kullanilamaz.
#   · Yalniz izinli degiskenler gecer; kabukta kalmis eski bir KIP/KURU sizmaz.
#   · Bu betik HICBIR dosya yazmaz.
#
# LF: .env.local ikili kipte okunur ve LF'e normallestirilir.
import os, subprocess, sys

try: sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception: pass

ANAHTARLAR = ('SHOPIFY_ADMIN_ACCESS_TOKEN', 'SHOPIFY_STORE_DOMAIN', 'SHOPIFY_API_VERSION')
GECEN = ('KURU', 'KIP', 'CANLI_ONAY', 'YEDEK_YOLU')
YAZAN_KIPLER = ('YAZ', 'GERI')
KULLANIM = ('kullanim: python scripts/zam15-calistir.py [' + '|'.join(GECEN)
            + '=DEGER ...] [--yaz]')


def oku_lf(y):
    """Dosyayi IKILI kipte okur ve her zaman LF dondurur (platformdan bagimsiz)."""
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8-sig')


def kimlik(kok):
    """.env.local'den yalniz SHOPIFY_* anahtarlari. Degerler DONDURULUR, basilmaz."""
    y = os.path.join(kok, '.env.local')
    if not os.path.isfile(y): raise SystemExit('DUR: bulunamadi: ' + y)
    d = {}
    for s in oku_lf(y).split('\n'):
        s = s.strip()
        if not s or s.startswith('#') or '=' not in s: continue
        ad, deger = s.split('=', 1)
        ad = ad.strip()
        if ad in ANAHTARLAR: d[ad] = deger.strip().strip('"').strip("'")
    eksik = [a for a in ANAHTARLAR if not d.get(a)]
    if eksik: raise SystemExit('DUR: .env.local icinde eksik/bos: ' + ', '.join(eksik))
    return d


B = os.path.dirname(os.path.abspath(__file__))   # .../scripts
KOK = os.path.dirname(B)                          # depo koku
ISCI = os.path.join(B, 'zam15-fiyat.py')

arg = sys.argv[1:]
yaz_bayragi = '--yaz' in arg
arg = [a for a in arg if a != '--yaz']

ek = {}
for a in arg:
    if '=' not in a: raise SystemExit('DUR: anlasilmayan arguman: ' + a + '\n' + KULLANIM)
    ad, deger = a.split('=', 1); ad = ad.strip().upper()
    if ad not in GECEN:
        raise SystemExit('DUR: izin verilmeyen degisken: ' + ad + ' (izinli: ' + ', '.join(GECEN) + ')')
    ek[ad] = deger

if not os.path.isfile(ISCI):
    raise SystemExit('DUR: isci betik yok: ' + ISCI)

kip = ek.get('KIP', '').upper()
if kip in YAZAN_KIPLER and not yaz_bayragi:
    raise SystemExit('DUR: KIP=%s CANLI fiyatlara YAZAR; --yaz bayragi da gerekir.' % kip)
if yaz_bayragi and kip not in YAZAN_KIPLER:
    raise SystemExit('DUR: --yaz yalniz KIP=YAZ ya da KIP=GERI ile kullanilir.')

ortam = dict(os.environ)
for a in GECEN: ortam.pop(a, None)      # kabukta kalmis eski deger sizmasin
ortam.update(kimlik(KOK))
ortam.update(ek)
ortam['PYTHONIOENCODING'] = 'utf-8'
ortam['PYTHONDONTWRITEBYTECODE'] = '1'

print('isci   : scripts/zam15-fiyat.py')
print('kipler :', ' '.join('%s=%s' % (a, ek[a]) for a in sorted(ek)) or '(yok - varsayilan KURU)')
print('kimlik : .env.local -> %d anahtar yuklendi (degerler basilmaz)' % len(ANAHTARLAR))
print('-' * 72)
sys.stdout.flush()

sys.exit(subprocess.run([sys.executable, '-X', 'utf8', '-B', ISCI], cwd=KOK, env=ortam).returncode)
