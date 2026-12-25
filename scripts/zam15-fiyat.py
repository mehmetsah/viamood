# -*- coding: utf-8 -*-
# %15 ZAM — fiyat yazma betiği  (tüm AKTİF ürünler · satış fiyatı + üstü çizili fiyat)
#
# NEDEN: Yunus, mağazadaki bütün aktif ürünlerin bütün varyantlarında satış fiyatını
# (price) %15 artırmak istiyor. Üstü çizili fiyat (compareAtPrice) DOLUYSA o da %15
# artar; böylece indirim oranı olabildiğince korunur. BOŞ olan alan DOLDURULMAZ.
# Üstü çizili fiyat yeni satış fiyatının ALTINDA kalıyorsa (girdide de öyleydi) üstü
# çizili fiyat KALDIRILIR (null); fiyat yine zamlanır. Yedekte eski değer durur,
# KIP=GERI onu geri yazar.
#
# KALIP: scripts/corap30-fiyat.py ile aynı (PR #49). Oradaki FİYAT KAPISI burada da
# aynen var: canlı fiyat yedektekiyle birebir aynı değilse hiçbir şey yazılmaz.
#
# ÇALIŞTIRMA (kimlik .env.local'den YALNIZ alt sürece; bkz. zam15-calistir.py):
#     python scripts/zam15-calistir.py KIP=YEDEK                        # yedek + CSV, YAZMA YOK
#     python scripts/zam15-calistir.py KURU=1                           # kapılar koşar, YAZMA YOK
#     python scripts/zam15-calistir.py KIP=YAZ  CANLI_ONAY=zam15-yunus --yaz
#     python scripts/zam15-calistir.py KIP=DOGRULA                      # basımdan sonra bağımsız GET
#     python scripts/zam15-calistir.py KIP=GERI CANLI_ONAY=zam15-yunus --yaz
#     python scripts/zam15-fiyat.py --kendini-sina                      # yuvarlama çivisi (ağ yok)
#
# YUVARLAMA (kesin kural — Yunus, 25 Ara):
#     yeni_kurus = (eski_kurus * 1,15 // 1000 + 1) * 1000     # 1000 kuruş = 10 TL
#     price ve compare_at AYRI AYRI hesaplanır. Sonuç HER ZAMAN bir sonraki onluğa
#     YUKARI çıkar ve sonu 0 olur; kuruş kalmaz.
#     341,55 -> 350 · 340,00 -> 350 · 349,99 -> 350 · 488,75 -> 490 · 350,00 -> 360
# Decimal/tamsayı aritmetiği; kayan nokta YOK.
#
# BU BETİK hiçbir şey SİLMEZ, ürün/varyant OLUŞTURMAZ, stok · başlık · SKU · açıklama ·
# görsel · SEO · etiket · durum alanlarına DOKUNMAZ. Yalnız price + compareAtPrice yazar.
# Taslak (DRAFT) / arşiv (ARCHIVED) ürünler ile hediye kartları KAPSAM DIŞI.
import csv, json, os, sys, time, urllib.request, urllib.error
from decimal import Decimal

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTLAR = os.path.join(os.environ.get('YEDEK_YOLU') or r'C:\Projeler\viamood-notlar', 'zam15')
YEDEK = os.path.join(NOTLAR, 'zam15-oncesi.json')
YEDEK_CSV = os.path.join(NOTLAR, 'zam15-oncesi.csv')
KURU_CSV = os.path.join(NOTLAR, 'zam15-kuru.csv')
SKU_CSV = os.path.join(NOTLAR, 'fiyat-raporu-sku.csv')
SKU_CANLI_CSV = os.path.join(NOTLAR, 'fiyat-raporu-sku-canli.csv')
KANIT = os.path.join(NOTLAR, 'zam15-basim-kaniti.md')

KIP = os.environ.get('KIP', '').upper()
ONAY = 'zam15-yunus'
CARPAN = Decimal('1.15')
ADIM = 1000              # kuruş — 10 TL
SAPMA_SINIRI = Decimal('2')   # yüzde puanı
HATA_TAVANI = 20         # bu kadar ürün hata verirse iş durur (sistemik arıza)


# ---------------------------- yardımcılar ----------------------------
def dur(*m):
    print('DUR:', *m)
    sys.exit(1)


def kurus(s):
    """'450.00' -> 45000. Kayan nokta kullanılmaz."""
    if s is None:
        return None
    k = Decimal(str(s)) * 100
    if k != k.to_integral_value():
        dur('tam kuruş olmayan değer:', s)
    return int(k)


def tl(k):
    if k is None:
        return None
    return '%d.%02d' % (k // 100, k % 100)


def tl_vir(k):
    """CSV için Türkçe ondalık: 341.55 -> '341,55'"""
    return '' if k is None else tl(k).replace('.', ',')


def onluga_yukari(k):
    """Kuruş değerini SONRAKİ onluğa yukarı taşır: (taban(k/10)+1)*10 TL cinsinden.
    Yunus'un örnekleri bu işlevi tarif eder: 341,55->350 · 340,00->350 · 349,99->350
    · 488,75->490 · 350,00->360 (10'un katı olsa bile bir basamak yukarı)."""
    return (int(Decimal(k) // ADIM) + 1) * ADIM


def yeni_kurus(eski):
    """%15 ekle, sonra SONRAKİ onluğa YUKARI yuvarla (sonu her zaman 0)."""
    return onluga_yukari(Decimal(eski) * CARPAN)


def oran(fiyat_k, compare_k):
    """İndirim oranı (yüzde puan, 2 hane). compare boşsa None."""
    if not compare_k:
        return None
    return (Decimal(compare_k - fiyat_k) * 100 / Decimal(compare_k)).quantize(Decimal('0.01'))


def kendini_sina():
    """Yuvarlama çivisi — ağa çıkmaz, kimlik istemez."""
    kotu = 0

    # 1) Yunus'un örnekleri: SONUÇ (eski × 1,15) sonraki onluğa yukarı taşınır.
    print('1) onluga_yukari(sonuc)   — Yunus\'un ornekleri')
    for sonuc, bek in [('341.55', '350.00'), ('340.00', '350.00'), ('349.99', '350.00'),
                       ('488.75', '490.00'), ('350.00', '360.00')]:
        g = tl(onluga_yukari(kurus(sonuc)))
        ok = g == bek
        kotu += 0 if ok else 1
        print('  %s  %10s -> %-10s (beklenen %s)' % ('OK ' if ok else '!!!', sonuc, g, bek))

    # 2) Tam kural: eski fiyat -> yeni fiyat (×1,15 + yukarı onluk)
    print('2) yeni_kurus(eski)       — tam kural')
    ornek = [('300.00', '350.00'),    # 345,00 -> 350
             ('304.35', '360.00'),    # 350,00 -> 360
             ('425.00', '490.00'),    # 488,75 -> 490
             ('27.00', '40.00'),      # 31,05  -> 40
             ('8.00', '10.00'),       # 9,20   -> 10
             ('490.00', '570.00'),    # 563,50 -> 570
             ('1999.00', '2300.00'),  # 2298,85-> 2300
             ('5000.00', '5760.00'),  # 5750,00-> 5760
             ('399.90', '460.00'),    # 459,885-> 460
             ('0.01', '10.00')]
    for eski, bek in ornek:
        g = tl(yeni_kurus(kurus(eski)))
        ok = g == bek
        kotu += 0 if ok else 1
        print('  %s  %10s -> %-10s (beklenen %s)' % ('OK ' if ok else '!!!', eski, g, bek))

    # 3) Değişmezler: kuruş kalmaz, değer her zaman artar
    print('3) degismezler            — kurus kalmaz, deger artar')
    for e in range(1, 600000, 977):
        y = yeni_kurus(e)
        if y % ADIM != 0:
            print('  !!! kurus kaldi:', tl(e), tl(y)); kotu += 1; break
        if y <= e:
            print('  !!! artmadi:', tl(e), tl(y)); kotu += 1; break
    else:
        print('  OK   614 deger: hepsi 10 TL katı ve eskisinden büyük')
    print()
    print('CIVI:', 'GECTI' if not kotu else 'TAKILDI (%d)' % kotu)
    sys.exit(1 if kotu else 0)


if '--kendini-sina' in sys.argv:
    kendini_sina()

T = os.environ['SHOPIFY_ADMIN_ACCESS_TOKEN']
D = os.environ['SHOPIFY_STORE_DOMAIN']
V = os.environ['SHOPIFY_API_VERSION']
H = {'X-Shopify-Access-Token': T, 'Content-Type': 'application/json'}


def gql(q, v=None, deneme=5):
    govde = json.dumps({'query': q, 'variables': v or {}}).encode('utf-8')
    for i in range(deneme):
        try:
            r = json.load(urllib.request.urlopen(
                urllib.request.Request('https://%s/admin/api/%s/graphql.json' % (D, V),
                                       data=govde, headers=H), timeout=90))
        except urllib.error.HTTPError as e:
            if e.code in (429, 502, 503) and i < deneme - 1:
                time.sleep(2 * (i + 1))
                continue
            raise
        hata = r.get('errors')
        if hata:
            if 'THROTTLED' in json.dumps(hata) and i < deneme - 1:
                time.sleep(2 * (i + 1))
                continue
            dur('GraphQL', json.dumps(hata, ensure_ascii=False)[:500])
        return r['data']
    dur('GraphQL: deneme hakkı bitti')


# ---------------------------- canlı okuma ----------------------------
VARYANT_ALANLARI = ('variants(first:100){ nodes { id title sku price compareAtPrice '
                    'inventoryQuantity } }')
Q_SAYFA = ('query($c:String){ products(first:50, after:$c, query:"status:active"){ '
           'pageInfo{ hasNextPage endCursor } '
           'nodes { id handle title status isGiftCard ' + VARYANT_ALANLARI + ' } } }')
Q_URUN = ('query($ids:[ID!]!){ nodes(ids:$ids){ ... on Product { id handle title status '
          'isGiftCard ' + VARYANT_ALANLARI + ' } } }')


def urun_kaydi(n):
    return {
        'handle': n['handle'], 'baslik': n['title'], 'durum': n['status'],
        'hediye_karti': bool(n['isGiftCard']),
        'varyantlar': [{
            'varyant_id': v['id'].split('/')[-1], 'varyant': v['title'],
            'sku': v['sku'] or '', 'fiyat': v['price'],
            'compare_at': v['compareAtPrice'], 'stok': v['inventoryQuantity'],
        } for v in n['variants']['nodes']],
    }


def aktifleri_tara():
    """Admin API GET — status:active ürünlerin tamamı, sayfalanarak."""
    out, sira, c = {}, [], None
    while True:
        d = gql(Q_SAYFA, {'c': c})
        p = d['products']
        for n in p['nodes']:
            uid = n['id'].split('/')[-1]
            sira.append(uid)
            out[uid] = urun_kaydi(n)
        if not p['pageInfo']['hasNextPage']:
            break
        c = p['pageInfo']['endCursor']
        time.sleep(0.4)
    return sira, out


def canli_oku(urun_idleri):
    """Admin API GET — verilen ürün id'leri -> varyantlar."""
    out = {}
    gid = ['gid://shopify/Product/%s' % u for u in urun_idleri]
    for i in range(0, len(gid), 20):
        d = gql(Q_URUN, {'ids': gid[i:i + 20]})
        for n in d['nodes']:
            if n is None:
                dur('ürün bulunamadı (silinmiş olabilir) — parti', i // 20 + 1)
            out[n['id'].split('/')[-1]] = urun_kaydi(n)
        if len(gid) > 20:
            time.sleep(0.35)
    return out


Q_INDIRIM = ('{ automaticDiscountNodes(first:50){ nodes { id automaticDiscount { __typename '
             '... on DiscountAutomaticBasic { title status } '
             '... on DiscountAutomaticBxgy { title status } '
             '... on DiscountAutomaticFreeShipping { title status } '
             '... on DiscountAutomaticApp { title status } } } } }')


def otomatik_indirimler():
    d = gql(Q_INDIRIM)
    out = []
    for n in d['automaticDiscountNodes']['nodes']:
        a = n.get('automaticDiscount') or {}
        out.append({'id': n['id'], 'tip': a.get('__typename', '?'),
                    'baslik': a.get('title', '?'), 'durum': a.get('status', '?')})
    return out


def fiyat_listeleri():
    """Sabit fiyatlı pazar var mı? (varsa DOKUNULMAZ, rapor edilir)"""
    out = {'priceLists': 'okunamadi', 'catalogs': 'okunamadi'}
    try:
        d = gql('{ priceLists(first:20){ nodes{ id name currency fixedPricesCount } } }')
        out['priceLists'] = d['priceLists']['nodes']
    except SystemExit:
        raise
    except Exception as e:
        out['priceLists'] = 'hata: %s' % repr(e)[:120]
    try:
        d = gql('{ catalogs(first:20, type: MARKET){ nodes{ id title status } } }')
        out['catalogs'] = d['catalogs']['nodes']
    except SystemExit:
        raise
    except Exception as e:
        out['catalogs'] = 'hata: %s' % repr(e)[:120]
    return out


# ---------------------------- kayıt üretimi ----------------------------
def kayit_uret(sira, canli):
    """Her varyant için eski/yeni değerler + oran + bayraklar."""
    kayit, atlanan = [], []
    for u in sira:
        p = canli[u]
        if p['durum'] != 'ACTIVE':
            atlanan.append('%s (%s): durum=%s' % (p['baslik'], u, p['durum']))
            continue
        if p['hediye_karti']:
            atlanan.append('%s (%s): hediye karti' % (p['baslik'], u))
            continue
        for v in p['varyantlar']:
            ek = kurus(v['fiyat'])
            ec = kurus(v['compare_at'])
            if not ek:
                atlanan.append('%s / %s: fiyat 0' % (p['baslik'], v['varyant']))
                continue
            yk = yeni_kurus(ek)
            yc = yeni_kurus(ec) if ec else None
            # Üstü çizili fiyat yeni satış fiyatının altında/eşit kalıyorsa (girdide de
            # öyleydi: c@ <= price) üstü çizili fiyat KALDIRILIR (null). price yine artar.
            c_kaldir = bool(yc is not None and yc <= yk)
            if c_kaldir:
                yc = None
            eo, yo = oran(ek, ec), (oran(yk, yc) if yc else None)
            sapma = bool(eo is not None and yo is not None
                         and abs(yo - eo) > SAPMA_SINIRI)
            kayit.append({
                'urun_id': u, 'handle': p['handle'], 'baslik': p['baslik'],
                'varyant_id': v['varyant_id'], 'varyant': v['varyant'], 'sku': v['sku'],
                'stok': v['stok'],
                'eski_fiyat': tl(ek), 'eski_compare_at': tl(ec),
                'yeni_fiyat': tl(yk), 'yeni_compare_at': tl(yc),
                'eski_oran': None if eo is None else str(eo),
                'yeni_oran': None if yo is None else str(yo),
                'sapma': sapma, 'c_kaldir': c_kaldir,
                'zam_yuzde': str((Decimal(yk - ek) * 100 / Decimal(ek)).quantize(Decimal('0.01'))),
            })
    return kayit, atlanan


CSV_BASLIK = ['#', 'urun_id', 'handle', 'urun', 'varyant', 'sku', 'eski_fiyat', 'yeni_fiyat',
              'eski_compare_at', 'yeni_compare_at', 'eski_oran_%', 'yeni_oran_%',
              'zam_%', 'oran_sapmasi_2puan_ustu', 'USTU_CIZILI_KALDIRILDI']


def csv_yaz(yol, kayit):
    os.makedirs(NOTLAR, exist_ok=True)
    with open(yol, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(CSV_BASLIK)
        for i, k in enumerate(kayit, 1):
            w.writerow([
                i, k['urun_id'], k['handle'], k['baslik'], k['varyant'], k['sku'],
                tl_vir(kurus(k['eski_fiyat'])), tl_vir(kurus(k['yeni_fiyat'])),
                tl_vir(kurus(k['eski_compare_at'])), tl_vir(kurus(k['yeni_compare_at'])),
                (k['eski_oran'] or '').replace('.', ','),
                (k['yeni_oran'] or '').replace('.', ','),
                (k['zam_yuzde'] or '').replace('.', ','),
                'EVET' if k['sapma'] else '', 'EVET' if k['c_kaldir'] else '',
            ])


# ---------------------------- SKU bazlı fiyat raporu ----------------------------
SKU_BASLIK = ['SKU', 'Ürün adı', 'Varyant', 'Eski fiyat', 'Yeni fiyat',
              'Eski üstü çizili', 'Yeni üstü çizili', 'Zam %', 'Not']
SKU_YOK = '(SKU yok)'
C_KALDIR_NOT = 'üstü çizili kaldırıldı (eski c@ fiyattan düşüktü)'


def sku_notu(k, yeni_f, yeni_c):
    notlar = []
    if k['c_kaldir']:
        notlar.append(C_KALDIR_NOT)
    zam = (Decimal(yeni_f - kurus(k['eski_fiyat'])) * 100
           / Decimal(kurus(k['eski_fiyat']))).quantize(Decimal('0.01'))
    if zam > 20:
        notlar.append('yuvarlama nedeniyle %%%s' % str(zam).replace('.', ','))
    return ' · '.join(notlar), zam


def sku_rapor(yol, kayit, canli_v=None, baslik_eki=''):
    """683 varyantın tamamı için tek dosya. canli_v verilirse 'yeni' sütunları
    CANLIDAN GERİ OKUNAN gerçek değerlerdir."""
    os.makedirs(NOTLAR, exist_ok=True)
    sku_yok = 0
    uyusmaz = 0
    with open(yol, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(SKU_BASLIK)
        for k in kayit:
            if canli_v is None:
                yf, yc = kurus(k['yeni_fiyat']), kurus(k['yeni_compare_at'])
            else:
                v = canli_v.get(k['varyant_id'])
                if v is None:
                    yf, yc = None, None
                else:
                    yf, yc = kurus(v['fiyat']), kurus(v['compare_at'])
                if (yf, yc) != (kurus(k['yeni_fiyat']), kurus(k['yeni_compare_at'])):
                    uyusmaz += 1
            sku = k['sku'] or SKU_YOK
            if not k['sku']:
                sku_yok += 1
            notu, _ = sku_notu(k, yf if yf else kurus(k['eski_fiyat']), yc)
            if canli_v is not None and yf is None:
                notu = ('canlida bulunamadi · ' + notu).strip(' ·')
            zam = '' if not yf else str((Decimal(yf - kurus(k['eski_fiyat'])) * 100
                                        / Decimal(kurus(k['eski_fiyat']))).quantize(Decimal('0.01')))
            w.writerow([sku, k['baslik'], k['varyant'],
                        tl_vir(kurus(k['eski_fiyat'])), tl_vir(yf),
                        tl_vir(kurus(k['eski_compare_at'])), tl_vir(yc),
                        zam.replace('.', ','), notu])
        w.writerow([])
        w.writerow(['TOPLAM VARYANT', len(kayit)])
        w.writerow(['SKU YOK olan varyant', sku_yok])
        w.writerow(['üstü çizili kaldırılan varyant', sum(1 for k in kayit if k['c_kaldir'])])
        w.writerow(['zammı %20 aşan varyant',
                    sum(1 for k in kayit if Decimal(k['zam_yuzde']) > 20)])
        if canli_v is not None:
            w.writerow(['beklenenle uyusmayan varyant', uyusmaz])
    print('SKU RAPORU%s: %s  (SKU yok: %d%s)'
          % (baslik_eki, yol, sku_yok,
             '' if canli_v is None else ', uyusmayan: %d' % uyusmaz))
    return sku_yok, uyusmaz


# ---------------------------- yedek ----------------------------
def yedek_yaz():
    print('Admin API GET — aktif urunler taraniyor (sayfalama)...')
    sira, canli = aktifleri_tara()
    kayit, atlanan = kayit_uret(sira, canli)
    kapsam = sorted(set(k['urun_id'] for k in kayit), key=sira.index)

    ind = otomatik_indirimler()
    pl = fiyat_listeleri()
    govde = {
        'olusturma': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'kaynak': 'Shopify Admin API GET (graphql.json %s)' % V,
        'aciklama': 'Tum AKTIF urunlere %15 zam — price ve (dolu olan) compareAtPrice.',
        'yuvarlama': {'karar': 'ZAM15',
                      'kural': '(eski_kurus * 1.15 // 1000 + 1) * 1000',
                      'aciklama': '%15 ekle, sonraki onluga YUKARI yuvarla (kurus kalmaz)'},
        'kapsam': {'olcut': 'status:active, hediye karti degil, fiyat > 0',
                   'urun': len(kapsam), 'varyant': len(kayit),
                   'compare_at_dolu': sum(1 for k in kayit if k['eski_compare_at']),
                   'compare_at_bos': sum(1 for k in kayit if not k['eski_compare_at']),
                   'ustu_cizili_kaldirilan': sum(1 for k in kayit if k['c_kaldir']),
                   'zam_20_ustu': sum(1 for k in kayit if Decimal(k['zam_yuzde']) > 20),
                   'oran_sapmasi': sum(1 for k in kayit if k['sapma'])},
        'kapsam_disi': atlanan,
        'otomatik_indirimler': ind,
        'fiyat_listeleri': pl,
        'geri_alma': 'python scripts/zam15-calistir.py KIP=GERI CANLI_ONAY=%s --yaz' % ONAY,
        'urunler': kapsam,
        'varyantlar': kayit,
    }
    os.makedirs(NOTLAR, exist_ok=True)
    with open(YEDEK, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(govde, f, ensure_ascii=False, indent=1)
        f.write('\n')
    csv_yaz(YEDEK_CSV, kayit)
    sku_rapor(SKU_CSV, kayit)

    print('YEDEK YAZILDI :', YEDEK)
    print('                ', YEDEK_CSV)
    print('kapsam        : %d urun / %d varyant' % (len(kapsam), len(kayit)))
    print('compare_at    : %d dolu / %d bos' % (govde['kapsam']['compare_at_dolu'],
                                                govde['kapsam']['compare_at_bos']))
    print('c@ kaldirilan : %d · zam %%20 ustu: %d'
          % (govde['kapsam']['ustu_cizili_kaldirilan'], govde['kapsam']['zam_20_ustu']))
    print('kapsam disi   :', len(atlanan) or 'yok')
    for a in atlanan[:10]:
        print('   -', a)
    print('fiyat listesi :', json.dumps(pl, ensure_ascii=False)[:200])
    return govde


def yedek_oku():
    if not os.path.isfile(YEDEK):
        dur('yedek yok:', YEDEK,
            '\n     once: python scripts/zam15-calistir.py KIP=YEDEK')
    govde = json.load(open(YEDEK, encoding='utf-8'))
    if govde.get('yuvarlama', {}).get('karar') != 'ZAM15':
        dur('yedekteki yuvarlama karari ZAM15 degil:', govde.get('yuvarlama'))
    if not govde.get('varyantlar') or not govde.get('urunler'):
        dur('yedek bos ya da bozuk:', YEDEK)
    return govde


# ---------------------------- kapılar ----------------------------
def kapilar(govde, canli):
    """Yazımdan ÖNCE hepsi koşar. Biri tutmazsa hiçbir şey yazılmaz."""
    sonuc, hata = [], []
    n_var = len(govde['varyantlar'])
    sonuc.append(('1 yedek dosyasi okundu (%d varyant)' % n_var, True, 'var'))

    canli_v, canli_u = {}, {}
    for u, p in canli.items():
        canli_u[u] = p
        for v in p['varyantlar']:
            canli_v[v['varyant_id']] = v

    yedek_ids = set(k['varyant_id'] for k in govde['varyantlar'])
    eksik = [k for k in yedek_ids if k not in canli_v]
    fazla = [k for k in canli_v if k not in yedek_ids]
    sonuc.append(('2 varyant kumesi ayni', not (eksik or fazla),
                  'eksik %d / fazla %d' % (len(eksik), len(fazla))))
    if eksik:
        hata.append('2 canlida bulunamayan varyant: %s' % eksik[:5])
    if fazla:
        hata.append('2 yedekte olmayan CANLI varyant (yeni eklenmis?): %s' % fazla[:5])

    bayat, hesap, sinir = [], [], []
    for k in govde['varyantlar']:
        v = canli_v.get(k['varyant_id'])
        if v is None:
            continue
        ek, ec = kurus(k['eski_fiyat']), kurus(k['eski_compare_at'])
        yk, yc = kurus(k['yeni_fiyat']), kurus(k['yeni_compare_at'])
        ad = '%s / %s' % (k['baslik'][:34], k['varyant'])

        # 3 — canlı fiyat VE compare_at yedektekiyle birebir aynı (md5 kapısının karşılığı)
        if kurus(v['fiyat']) != ek:
            bayat.append('%s: canli fiyat %s != yedek %s' % (ad, v['fiyat'], k['eski_fiyat']))
        if kurus(v['compare_at']) != ec:
            bayat.append('%s: canli c@ %s != yedek %s' % (ad, v['compare_at'], k['eski_compare_at']))
        # 4 — yeni değerler dosyadan DEĞİL, kuraldan yeniden hesaplanır
        if yeni_kurus(ek) != yk:
            hesap.append('%s: dosya %s != kural %s' % (ad, k['yeni_fiyat'], tl(yeni_kurus(ek))))
        if ec:
            beklenen_c = None if k['c_kaldir'] else yeni_kurus(ec)
            if yc != beklenen_c:
                hesap.append('%s: c@ dosya %s != kural %s'
                             % (ad, k['yeni_compare_at'], tl(beklenen_c) or 'BOS'))
            if k['c_kaldir'] and yeni_kurus(ec) > yk:
                hesap.append('%s: c@ kaldirilmis ama yeni c@ (%s) fiyattan (%s) buyuk'
                             % (ad, tl(yeni_kurus(ec)), k['yeni_fiyat']))
        elif yc is not None:
            hesap.append('%s: compare_at BOS ama dosyada yeni c@ var (%s)'
                         % (ad, k['yeni_compare_at']))
        elif k['c_kaldir']:
            hesap.append('%s: compare_at BOS ama c@ kaldirma isareti var' % ad)
        # 5 — sınırlar: fiyat artmış ve tam onluk; yazılacak c@ her zaman fiyattan büyük
        if not (yk > ek > 0) or yk % ADIM != 0:
            sinir.append('%s: fiyat %s' % (ad, k['yeni_fiyat']))
        if yc is not None:
            if yc % ADIM != 0:
                sinir.append('%s: c@ tam onluk degil %s' % (ad, k['yeni_compare_at']))
            if yc <= yk:
                sinir.append('%s: yazilacak c@ (%s) <= fiyat (%s) — kaldirilmaliydi'
                             % (ad, k['yeni_compare_at'], k['yeni_fiyat']))
        elif k['c_kaldir'] and not ec:
            sinir.append('%s: c@ kaldirma isareti ama eskiden de bostu' % ad)

    # 6 — ürünler hâlâ ACTIVE ve hediye kartı değil
    durum = ['%s: %s' % (p['baslik'][:34], p['durum'])
             for u, p in canli_u.items() if p['durum'] != 'ACTIVE']
    hediye = [p['baslik'][:34] for p in canli_u.values() if p['hediye_karti']]

    for ad, liste in (('3 canli fiyat+c@ yedekle ayni (bayat yok)', bayat),
                      ('4 yeni degerler kuralla dogrulandi', hesap),
                      ('5 sinirlar (artis, tam onluk, c@>fiyat)', sinir),
                      ('6a tum urunler hala ACTIVE', durum),
                      ('6b hediye karti yok', hediye)):
        sonuc.append((ad, not liste, ('%d TAKILDI' % len(liste)) if liste else 'tumu gecti'))
        if liste:
            hata.append('%s -> %s%s' % (ad, liste[:3], ' ...' if len(liste) > 3 else ''))

    print()
    print('KAPILAR')
    for ad, ok, bilgi in sonuc:
        print('  %s  %-44s %s' % ('OK ' if ok else '!!!', ad, bilgi))

    # bilgi amaçlı (kapı değil)
    ind = otomatik_indirimler()
    for i in ind:
        print('      . otomatik indirim: %-26s %-24s %s'
              % (i['tip'], i['baslik'][:24], i['durum']))
    pl = fiyat_listeleri()
    print('      . fiyat listesi      :', json.dumps(pl, ensure_ascii=False)[:160])
    return hata


# ---------------------------- yazma ----------------------------
M_YAZ = ('mutation($productId:ID!,$variants:[ProductVariantsBulkInput!]!){'
         ' productVariantsBulkUpdate(productId:$productId, variants:$variants){'
         ' productVariants { id price compareAtPrice } userErrors { field message } } }')


def giris_uret(ks, geri):
    """Mutasyon gövdesi.
    · compare_at eskiden BOŞSA alan hiç konmaz (boş alan doldurulmaz).
    · c_kaldir varyantında compareAtPrice = null gönderilir (üstü çizili kaldırılır);
      price yine zamlanır. GERİ alırken eski compare_at geri yazılır."""
    out, bekle = [], {}
    for k in ks:
        f = k['eski_fiyat'] if geri else k['yeni_fiyat']
        c = k['eski_compare_at'] if geri else k['yeni_compare_at']
        g = {'id': 'gid://shopify/ProductVariant/%s' % k['varyant_id'], 'price': f}
        if k['eski_compare_at']:          # alan yalnız eskiden DOLU olanlarda gönderilir
            g['compareAtPrice'] = c       # c None ise üstü çizili KALDIRILIR
        out.append(g)
        bekle[k['varyant_id']] = (kurus(f), kurus(c))
    return out, bekle


def urun_yaz(urun_id, varyantlar):
    r = gql(M_YAZ, {'productId': 'gid://shopify/Product/%s' % urun_id,
                    'variants': varyantlar})['productVariantsBulkUpdate']
    if r['userErrors']:
        raise RuntimeError('userErrors %s' % json.dumps(r['userErrors'], ensure_ascii=False))
    return r['productVariants']


def get_back(urun_id, bekle):
    """Yazımdan sonra TAZE GET: beklenen değerler yerine oturdu mu?"""
    gercek = {}
    for i in range(5):
        time.sleep(1.0 if i == 0 else 1.5)
        p = canli_oku([urun_id])[urun_id]
        gercek = {v['varyant_id']: (kurus(v['fiyat']), kurus(v['compare_at']))
                  for v in p['varyantlar']}
        if all(gercek.get(vid) == bek for vid, bek in bekle.items()):
            return True, gercek
    return False, gercek


def yaz_veya_geri(govde, geri):
    """geri=False: yeni fiyatları yazar. geri=True: yedekteki eski değerlere döner."""
    sira = list(govde['urunler'])
    kayit = {}
    for k in govde['varyantlar']:
        kayit.setdefault(k['urun_id'], []).append(k)
    if geri:
        sira = list(reversed(sira))

    yazilan_urun = yazilan_var = c_kaldirilan = 0
    hatali, satir = [], []
    for n, u in enumerate(sira, 1):
        ks = kayit[u]
        giris, bekle = giris_uret(ks, geri)
        if not geri:
            c_kaldirilan += sum(1 for k in ks if k['c_kaldir'])
        ilk = ks[0]
        nereden = ilk['yeni_fiyat'] if geri else ilk['eski_fiyat']
        nereye = ilk['eski_fiyat'] if geri else ilk['yeni_fiyat']
        try:
            urun_yaz(u, giris)
            tamam, gercek = get_back(u, bekle)
            if not tamam:
                raise RuntimeError('get-back tutmadi: %s' % json.dumps(gercek)[:200])
            yazilan_urun += 1
            yazilan_var += len(giris)
            print('%4d/%d  %-40s %9s -> %-9s %2d var.  GET-BACK OK'
                  % (n, len(sira), ks[0]['baslik'][:40], nereden, nereye, len(giris)))
            satir.append('| %d | %s | `%s` | %s → %s | %d | OK |'
                         % (n, ks[0]['baslik'], u, nereden, nereye, len(giris)))
        except Exception as e:
            hatali.append((u, ks[0]['baslik'], repr(e)[:200]))
            print('%4d/%d  %-40s  !!! HATA: %s' % (n, len(sira), ks[0]['baslik'][:40], repr(e)[:120]))
            satir.append('| %d | %s | `%s` | %s → %s | %d | **HATA** |'
                         % (n, ks[0]['baslik'], u, nereden, nereye, len(giris)))
            if len(hatali) >= HATA_TAVANI:
                print()
                print('DUR: %d urunde hata — sistemik ariza sayildi, kalan urunlere DOKUNULMADI.'
                      % len(hatali))
                break
        time.sleep(0.8)

    os.makedirs(NOTLAR, exist_ok=True)
    bas = ['# %15 zam — ' + ('GERİ ALMA' if geri else 'BASIM') + ' kanıtı', '',
           'Zaman: %s · Yuvarlama: ZAM15 (×1,15 → sonraki onluk)'
           % time.strftime('%Y-%m-%d %H:%M:%S'), '',
           'Yazılan ürün: **%d/%d** · yazılan varyant: **%d** · üstü çizili kaldırılan: **%d** '
           '· hatalı ürün: **%d**' % (yazilan_urun, len(sira), yazilan_var, c_kaldirilan,
                                      len(hatali)), '',
           'Geri alma: `%s`' % govde['geri_alma'], '',
           '| # | Ürün | Ürün id | Fiyat | Varyant | GET-back |',
           '|---|---|---|---|---|---|']
    if hatali:
        bas += ['']
    with open(KANIT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(bas + satir))
        if hatali:
            f.write('\n\n## HATALI ÜRÜNLER\n\n')
            for u, b, e in hatali:
                f.write('- `%s` %s — %s\n' % (u, b, e))
        else:
            f.write('\n')
    print()
    print('OZET: yazilan urun %d/%d · yazilan varyant %d · c@ kaldirilan %d · hatali urun %d'
          % (yazilan_urun, len(sira), yazilan_var, c_kaldirilan, len(hatali)))
    for u, b, e in hatali:
        print('  !!! HATALI', u, b[:40], e[:120])
    print('Kanit:', KANIT)
    print('Geri alma:', govde['geri_alma'])
    return len(hatali)


# ---------------------------- doğrulama ----------------------------
def dogrula(govde, canli):
    """Yazımdan SONRA: betiğin kendi GET-back'inden BAĞIMSIZ, tüm varyantlar taze GET."""
    canli_v = {}
    for p in canli.values():
        for v in p['varyantlar']:
            canli_v[v['varyant_id']] = v
    kotu, c_kaldir_ok = [], 0
    for k in govde['varyantlar']:
        v = canli_v.get(k['varyant_id'])
        ad = '%s / %s' % (k['baslik'][:34], k['varyant'])
        if v is None:
            kotu.append('%s: varyant YOK' % ad)
            continue
        if kurus(v['fiyat']) != kurus(k['yeni_fiyat']):
            kotu.append('%s: price %s != %s' % (ad, v['fiyat'], k['yeni_fiyat']))
        if kurus(v['compare_at']) != kurus(k['yeni_compare_at']):
            kotu.append('%s: compareAt %s != %s'
                        % (ad, v['compare_at'], k['yeni_compare_at'] or 'BOS'))
        elif k['c_kaldir']:
            c_kaldir_ok += 1
    # Canlıdan GERİ OKUNAN gerçek değerlerle SKU raporu
    sku_rapor(SKU_CANLI_CSV, govde['varyantlar'], canli_v=canli_v, baslik_eki=' (CANLI)')
    print()
    print('BAGIMSIZ DOGRULAMA (taze GET)')
    print('  okunan varyant        :', len(canli_v))
    print('  yedekteki varyant     :', len(govde['varyantlar']))
    print('  c@ kaldirildi & dogru : %d/%d'
          % (c_kaldir_ok, sum(1 for k in govde['varyantlar'] if k['c_kaldir'])))
    print('  uyusmayan             :', len(kotu))
    for x in kotu[:12]:
        print('   !!!', x)
    print()
    print('SONUC:', 'GECTI' if not kotu else 'TAKILDI')
    sys.exit(1 if kotu else 0)


# ---------------------------- özet ----------------------------
def ozet(kayil):
    t_e = sum(kurus(k['eski_fiyat']) for k in kayil)
    t_y = sum(kurus(k['yeni_fiyat']) for k in kayil)
    zamlar = [Decimal(k['zam_yuzde']) for k in kayil]
    c_kaldir = [k for k in kayil if k['c_kaldir']]
    print()
    print('KAPSAM : %d urun / %d varyant  (hepsinin fiyati yazilacak)'
          % (len(set(k['urun_id'] for k in kayil)), len(kayil)))
    print('c@     : %d dolu / %d bos (bos olan alan DOLDURULMAZ) · kaldirilacak %d'
          % (sum(1 for k in kayil if k['eski_compare_at']),
             sum(1 for k in kayil if not k['eski_compare_at']), len(c_kaldir)))
    print('TOPLAM : %s -> %s  (gerceklesen zam %%%.3f)'
          % (tl(t_e), tl(t_y), 100.0 * (t_y - t_e) / t_e))
    print('VARYANT BASINA: min %%%s · ortalama %%%s · maks %%%s'
          % (min(zamlar), (sum(zamlar) / len(zamlar)).quantize(Decimal('0.01')), max(zamlar)))
    sapan = [k for k in kayil if k['sapma']]
    asan = [k for k in kayil if Decimal(k['zam_yuzde']) > 20]
    print()
    print('ORAN FARKI 2 PUANI ASAN VARYANT: %d' % len(sapan))
    for k in sapan[:30]:
        print('   %-40s %-14s oran %%%s -> %%%s  (fiyat %s->%s, c@ %s->%s)'
              % (k['baslik'][:40], k['varyant'][:14], k['eski_oran'], k['yeni_oran'],
                 k['eski_fiyat'], k['yeni_fiyat'], k['eski_compare_at'], k['yeni_compare_at']))
    print()
    print('ZAMMI %%20\'YI ASAN VARYANT: %d' % len(asan))
    for k in sorted(asan, key=lambda x: Decimal(x['zam_yuzde']), reverse=True):
        print('   %%%-6s %-44s %-14s %s -> %s  (sku %s)'
              % (k['zam_yuzde'], k['baslik'][:44], k['varyant'][:14],
                 k['eski_fiyat'], k['yeni_fiyat'], k['sku'] or SKU_YOK))
    print()
    print('USTU CIZILI KALDIRILAN VARYANT (yeni c@ <= yeni fiyat): %d' % len(c_kaldir))
    for k in c_kaldir:
        print('   %-44s %-14s fiyat %s->%s · c@ %s-> (bos)  (sku %s)'
              % (k['baslik'][:44], k['varyant'][:14], k['eski_fiyat'], k['yeni_fiyat'],
                 k['eski_compare_at'], k['sku'] or SKU_YOK))


# ---------------------------- akış ----------------------------
def main():
    kuru = (KIP == '') or bool(os.environ.get('KURU'))
    print('ZAM %%15 . tum aktif urunler    kip=%s' % (KIP or 'KURU'))
    print('yedek  :', YEDEK)

    if KIP == 'YEDEK':
        yedek_yaz()
        print()
        print('Sonraki adim: python scripts/zam15-calistir.py KURU=1')
        return

    if KIP not in ('', 'YAZ', 'GERI', 'DOGRULA'):
        dur('bilinmeyen KIP:', KIP, '(YEDEK | KURU | DOGRULA | YAZ | GERI)')
    if KIP in ('YAZ', 'GERI') and os.environ.get('CANLI_ONAY') != ONAY:
        dur('KIP=%s icin CANLI_ONAY=%s gerekir (onay yok)' % (KIP, ONAY))

    govde = yedek_oku()
    print('Admin API GET — %d urun okunuyor...' % len(govde['urunler']))
    canli = canli_oku(govde['urunler'])

    if KIP == 'DOGRULA':
        dogrula(govde, canli)
        return

    if KIP == 'GERI':
        print()
        print('GERI ALMA — yedekteki eski fiyat ve compare_at geri yazilacak')
        sys.exit(1 if yaz_veya_geri(govde, geri=True) else 0)

    hata = kapilar(govde, canli)
    if hata:
        print()
        for h in hata:
            print('  !!!', h)
        dur('kapilar gecilemedi — HICBIR SEY YAZILMADI')

    ozet(govde['varyantlar'])
    csv_yaz(KURU_CSV, govde['varyantlar'])
    sku_rapor(SKU_CSV, govde['varyantlar'])
    print()
    print('CSV   :', KURU_CSV)

    if kuru:
        print()
        print('KURU: HICBIR SEY YAZILMADI. %d varyantin fiyati yazilacakti.'
              % len(govde['varyantlar']))
        print('Yazmak icin: python scripts/zam15-calistir.py KIP=YAZ CANLI_ONAY=%s --yaz' % ONAY)
        return

    print()
    print('YAZILIYOR — %d urun, %d varyant' % (len(govde['urunler']), len(govde['varyantlar'])))
    kod = yaz_veya_geri(govde, geri=False)
    print()
    print('Sonraki adim: python scripts/zam15-calistir.py KIP=DOGRULA'
          '   (bagimsiz taze GET + %s)' % os.path.basename(SKU_CANLI_CSV))
    sys.exit(1 if kod else 0)


if __name__ == '__main__':
    main()
