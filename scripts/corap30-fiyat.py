# -*- coding: utf-8 -*-
# ÇORAP %30 — fiyat yazma betiği  (#MADDE 8 · A1)
#
# NEDEN: «Çorap %30» otomatik indirimi 54 çorap ürününde ödemeyi kilitliyordu
# (sunucu indirimin BAŞLIĞINI geçersiz bir kupon kodu sanıp 422 döndürüyordu).
# Karar A1: otomatik indirim kapatıldı, %30 doğrudan ürün fiyatına yansıtılıyor.
# Böylece ürün detaydaki «Kazancınız … TL» rozeti de kodsuz çalışır hale gelir.
#
# KALIP: tema-yamalari/<paket>/bas.py ile aynı. Oradaki md5 kapısının yerini burada
# FİYAT KAPISI alır: canlı fiyat yedektekiyle birebir aynı değilse hiçbir şey yazılmaz.
#
# ÇALIŞTIRMA (kimlik .env.local'den YALNIZ alt sürece; bkz. corap30-calistir.py):
#     python scripts/corap30-calistir.py KIP=YEDEK
#     python scripts/corap30-calistir.py KURU=1
#     python scripts/corap30-calistir.py KIP=YAZ  CANLI_ONAY=corap30-yunus --yaz
#     python scripts/corap30-calistir.py KIP=GERI CANLI_ONAY=corap30-yunus --yaz
#
# KURAL (S2 — Yunus, 30 Kas):
#     yeni_kurus = (eski_kurus * 7 // 10) // 100 * 100   # %30 indir, TAM TL'ye aşağı yuvarla
#     yeni_compare_at = eski_fiyat
# Tamsayı kuruş aritmetiği; kayan nokta YOK. 450,00 -> 315,00 · 425,00 -> 297,00
#
# BU BETİK hiçbir şey SİLMEZ, ürün/varyant OLUŞTURMAZ, stok · başlık · açıklama ·
# görsel · SEO · etiket alanlarına DOKUNMAZ. Yalnız price + compareAtPrice yazar.
import json, os, sys, time, urllib.request, urllib.error
from decimal import Decimal

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

T = os.environ['SHOPIFY_ADMIN_ACCESS_TOKEN']
D = os.environ['SHOPIFY_STORE_DOMAIN']
V = os.environ['SHOPIFY_API_VERSION']
H = {'X-Shopify-Access-Token': T, 'Content-Type': 'application/json'}

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(KOK, 'scripts')
NOTLAR = os.environ.get('YEDEK_YOLU') or r'C:\Projeler\viamood-notlar'
YEDEK = os.path.join(NOTLAR, 'corap30-oncesi.json')
YEDEK_MD = os.path.join(NOTLAR, 'corap30-oncesi.md')
KANIT = os.path.join(NOTLAR, 'corap30-basim-kaniti.md')
URUNLER = os.path.join(B, 'corap30-urunler.json')

KIP = os.environ.get('KIP', '').upper()
ONAY = 'corap30-yunus'
BEKLENEN_KAYIT = 163
BEKLENEN_URUN = 54
BILINEN_INDIRIM = 'gid://shopify/DiscountAutomaticNode/1849411502212'   # «Çorap %30»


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
    return '%d.%02d' % (k // 100, k % 100)


def yeni_kurus(eski):
    """S2: %30 indir, TAM TL'ye aşağı yuvarla."""
    return (eski * 7 // 10) // 100 * 100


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
Q_URUN = ('query($ids:[ID!]!){ nodes(ids:$ids){ ... on Product { id handle title status '
          'variants(first:100){ nodes { id title sku price compareAtPrice inventoryQuantity } } } } }')


def canli_oku(urun_idleri):
    """Admin API GET — ürün -> varyantlar."""
    out = {}
    gid = ['gid://shopify/Product/%s' % u for u in urun_idleri]
    for i in range(0, len(gid), 20):
        d = gql(Q_URUN, {'ids': gid[i:i + 20]})
        for n in d['nodes']:
            if n is None:
                dur('ürün bulunamadı (silinmiş olabilir) — parti', i // 20 + 1)
            out[n['id'].split('/')[-1]] = {
                'handle': n['handle'], 'baslik': n['title'], 'durum': n['status'],
                'varyantlar': [{
                    'varyant_id': v['id'].split('/')[-1], 'varyant': v['title'],
                    'sku': v['sku'] or '', 'fiyat': v['price'],
                    'compare_at': v['compareAtPrice'], 'stok': v['inventoryQuantity'],
                } for v in n['variants']['nodes']],
            }
        if len(gid) > 20:
            time.sleep(0.4)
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


# ---------------------------- yedek ----------------------------
def urun_listesi():
    ids = json.load(open(URUNLER, encoding='utf-8'))
    if len(ids) != BEKLENEN_URUN or len(set(ids)) != BEKLENEN_URUN:
        dur('ürün listesi %d (beklenen %d, tekrarsız)' % (len(ids), BEKLENEN_URUN))
    return ids


def yedek_yaz():
    urun_idleri = urun_listesi()
    print('Admin API GET — %d ürün okunuyor...' % len(urun_idleri))
    canli = canli_oku(urun_idleri)

    kayit, uyari = [], []
    for u in urun_idleri:
        p = canli[u]
        if p['durum'] != 'ACTIVE':
            uyari.append('%s (%s) durum=%s' % (p['baslik'], u, p['durum']))
        for v in p['varyantlar']:
            ek = kurus(v['fiyat'])
            if v['compare_at'] is not None:
                uyari.append('%s / %s compare_at DOLU: %s'
                             % (p['baslik'], v['varyant'], v['compare_at']))
            kayit.append({
                'urun_id': u, 'handle': p['handle'], 'baslik': p['baslik'],
                'varyant_id': v['varyant_id'], 'varyant': v['varyant'], 'sku': v['sku'],
                'stok': v['stok'],
                'eski_fiyat': tl(ek), 'eski_compare_at': v['compare_at'],
                'yeni_fiyat': tl(yeni_kurus(ek)), 'yeni_compare_at': tl(ek),
            })

    if len(kayit) != BEKLENEN_KAYIT:
        dur('%d varyant okundu, %d bekleniyordu' % (len(kayit), BEKLENEN_KAYIT))

    ind = otomatik_indirimler()
    govde = {
        'olusturma': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'kaynak': 'Shopify Admin API GET (graphql.json %s)' % V,
        'aciklama': ('MADDE 8 / A1 — «Çorap %30» otomatik indirimi kapatıldı, '
                     '%30 doğrudan ürün fiyatına yansıtılıyor.'),
        'indirim': {'id': BILINEN_INDIRIM, 'baslik': 'Çorap %30', 'yuzde': 30,
                    'not': 'Yunus tarafından devre dışı bırakıldı (30 Kas 2026)',
                    'yedek_anindaki_otomatik_indirimler': ind},
        'yuvarlama': {'karar': 'S2', 'kural': '(eski_kurus * 7 // 10) // 100 * 100',
                      'aciklama': "%30 indir, TAM TL'ye aşağı yuvarla (425,00 -> 297,00)"},
        'sayilar': {'urun': len(urun_idleri), 'varyant': len(kayit)},
        'geri_alma': 'python scripts/corap30-calistir.py KIP=GERI CANLI_ONAY=%s --yaz' % ONAY,
        'varyantlar': kayit,
    }
    os.makedirs(NOTLAR, exist_ok=True)
    with open(YEDEK, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(govde, f, ensure_ascii=False, indent=1)
        f.write('\n')

    sat = ['# Çorap %30 — fiyat değişikliği ÖNCESİ durum', '',
           'Oluşturma: %s · Kaynak: Admin API GET · Yuvarlama: **S2** (tam TL, aşağı)'
           % govde['olusturma'], '',
           'Geri alma: `python scripts/corap30-calistir.py KIP=GERI CANLI_ONAY=%s --yaz`' % ONAY,
           '',
           '| # | Ürün | Varyant | Varyant id | Eski fiyat | Eski c@ | Yeni fiyat | Yeni c@ |',
           '|---|---|---|---|---|---|---|---|']
    for i, k in enumerate(kayit, 1):
        sat.append('| %d | %s | %s | `%s` | %s | %s | **%s** | **%s** |'
                   % (i, k['baslik'], k['varyant'], k['varyant_id'], k['eski_fiyat'],
                      k['eski_compare_at'] or '—', k['yeni_fiyat'], k['yeni_compare_at']))
    if uyari:
        sat += ['', '## UYARILAR', ''] + ['- ' + u for u in uyari]
    with open(YEDEK_MD, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(sat) + '\n')

    print('YEDEK YAZILDI :', YEDEK)
    print('                ', YEDEK_MD)
    print('kayit         : %d varyant / %d urun' % (len(kayit), len(urun_idleri)))
    print('uyari         :', len(uyari) or 'yok')
    for u in uyari[:10]:
        print('   -', u)
    return govde


def yedek_oku():
    if not os.path.isfile(YEDEK):
        dur('yedek yok:', YEDEK,
            '\n     once: python scripts/corap30-calistir.py KIP=YEDEK')
    govde = json.load(open(YEDEK, encoding='utf-8'))
    if len(govde.get('varyantlar', [])) != BEKLENEN_KAYIT:
        dur('yedekte %d kayit var, %d bekleniyordu'
            % (len(govde.get('varyantlar', [])), BEKLENEN_KAYIT))
    if govde.get('yuvarlama', {}).get('karar') != 'S2':
        dur('yedekteki yuvarlama karari S2 degil:', govde.get('yuvarlama'))
    return govde


# ---------------------------- kapılar ----------------------------
def kapilar(govde, canli):
    """Yazımdan ÖNCE hepsi koşar. Biri tutmazsa hiçbir şey yazılmaz."""
    sonuc, hata = [], []
    sonuc.append(('1 yedek dosyasi %d kayit' % BEKLENEN_KAYIT, True, 'var'))

    canli_v = {}
    for u, p in canli.items():
        for v in p['varyantlar']:
            canli_v[v['varyant_id']] = v

    yedek_ids = set(k['varyant_id'] for k in govde['varyantlar'])
    eksik = [k for k in yedek_ids if k not in canli_v]
    fazla = [k for k in canli_v if k not in yedek_ids]
    if eksik:
        hata.append('2 canlida bulunamayan varyant: %s' % eksik[:5])
    if fazla:
        hata.append('2 yedekte olmayan CANLI varyant (yeni eklenmis?): %s' % fazla[:5])

    bayat, c_dolu, hesap, sinir = [], [], [], []
    for k in govde['varyantlar']:
        v = canli_v.get(k['varyant_id'])
        if v is None:
            continue
        ek, yk = kurus(k['eski_fiyat']), kurus(k['yeni_fiyat'])
        ad = '%s / %s' % (k['baslik'][:34], k['varyant'])

        # 2 — canlı fiyat == yedekteki eski fiyat  (md5 kapısının karşılığı)
        if kurus(v['fiyat']) != ek:
            bayat.append('%s: canli %s != yedek %s' % (ad, v['fiyat'], k['eski_fiyat']))
        # 3 — canlı compare_at null
        if v['compare_at'] is not None:
            c_dolu.append('%s: compare_at=%s' % (ad, v['compare_at']))
        # 4 — yeni fiyat S2 kuralıyla YENİDEN hesaplanır
        if yeni_kurus(ek) != yk:
            hesap.append('%s: dosya %s != kural %s' % (ad, k['yeni_fiyat'], tl(yeni_kurus(ek))))
        if kurus(k['yeni_compare_at']) != ek:
            hesap.append('%s: yeni_c@ %s != eski fiyat %s'
                         % (ad, k['yeni_compare_at'], k['eski_fiyat']))
        # 5 — 0 < yeni < eski ve tam TL
        if not (0 < yk < ek) or yk % 100 != 0:
            sinir.append('%s: %s' % (ad, k['yeni_fiyat']))

    for ad, liste in (('2 canli fiyat yedekle ayni (bayat veri yok)', bayat),
                      ('3 canli compare_at bos', c_dolu),
                      ('4 yeni fiyat S2 kuraliyla dogrulandi', hesap),
                      ('5 0 < yeni < eski ve tam TL', sinir)):
        sonuc.append((ad, not liste, ('%d varyant TAKILDI' % len(liste)) if liste else 'tumu gecti'))
        if liste:
            hata.append('%s -> %s%s' % (ad, liste[:3], ' ...' if len(liste) > 3 else ''))

    # 6 — hiçbir otomatik indirim ACTIVE olmamalı
    ind = otomatik_indirimler()
    aktif = [i for i in ind if i['durum'] == 'ACTIVE']
    sonuc.append(('6 otomatik indirim ACTIVE degil', not aktif,
                  '%d dugum, %d aktif' % (len(ind), len(aktif))))
    if aktif:
        hata.append('6 AKTIF otomatik indirim var — %%30 IKI KEZ uygulanirdi: %s'
                    % [(i['baslik'], i['durum']) for i in aktif])

    print()
    print('KAPILAR')
    for ad, ok, bilgi in sonuc:
        print('  %s  %-44s %s' % ('OK ' if ok else '!!!', ad, bilgi))
    for i in ind:
        print('      . otomatik indirim: %-26s %-22s %s'
              % (i['tip'], i['baslik'], i['durum']))
    return hata


# ---------------------------- yazma ----------------------------
M_YAZ = ('mutation($productId:ID!,$variants:[ProductVariantsBulkInput!]!){'
         ' productVariantsBulkUpdate(productId:$productId, variants:$variants){'
         ' productVariants { id price compareAtPrice } userErrors { field message } } }')


def urun_yaz(urun_id, varyantlar):
    r = gql(M_YAZ, {'productId': 'gid://shopify/Product/%s' % urun_id,
                    'variants': varyantlar})['productVariantsBulkUpdate']
    if r['userErrors']:
        raise RuntimeError('userErrors %s' % json.dumps(r['userErrors'], ensure_ascii=False))
    return r['productVariants']


def get_back(urun_id, bekle):
    """Yazımdan sonra TAZE GET: beklenen değerler yerine oturdu mu?"""
    gercek = {}
    for _ in range(6):
        time.sleep(1.5)
        p = canli_oku([urun_id])[urun_id]
        gercek = {v['varyant_id']: (kurus(v['fiyat']),
                                    kurus(v['compare_at']) if v['compare_at'] else None)
                  for v in p['varyantlar']}
        if all(gercek.get(vid) == bek for vid, bek in bekle.items()):
            return True, gercek
    return False, gercek


def yaz_veya_geri(govde, geri):
    """geri=False: yeni fiyatları yazar. geri=True: yedekteki eski değerlere döner."""
    sira = urun_listesi()
    kayit = {}
    for k in govde['varyantlar']:
        kayit.setdefault(k['urun_id'], []).append(k)
    if geri:
        sira = list(reversed(sira))

    basilan, satir = [], []
    try:
        for n, u in enumerate(sira, 1):
            ks = kayit[u]
            if geri:
                giris = [{'id': 'gid://shopify/ProductVariant/%s' % k['varyant_id'],
                          'price': k['eski_fiyat'],
                          'compareAtPrice': k['eski_compare_at']} for k in ks]
                bekle = {k['varyant_id']: (kurus(k['eski_fiyat']),
                                           kurus(k['eski_compare_at'])) for k in ks}
                nereden, nereye = ks[0]['yeni_fiyat'], ks[0]['eski_fiyat']
            else:
                giris = [{'id': 'gid://shopify/ProductVariant/%s' % k['varyant_id'],
                          'price': k['yeni_fiyat'],
                          'compareAtPrice': k['yeni_compare_at']} for k in ks]
                bekle = {k['varyant_id']: (kurus(k['yeni_fiyat']),
                                           kurus(k['yeni_compare_at'])) for k in ks}
                nereden, nereye = ks[0]['eski_fiyat'], ks[0]['yeni_fiyat']

            urun_yaz(u, giris)
            basilan.append(u)
            tamam, gercek = get_back(u, bekle)
            print('%3d/%d  %-42s %9s -> %-9s %2d var.  GET-BACK %s'
                  % (n, len(sira), ks[0]['baslik'][:42], nereden, nereye, len(ks),
                     'OK' if tamam else '!! ' + json.dumps(gercek)))
            satir.append('| %d | %s | `%s` | %s → %s | %d | %s |'
                         % (n, ks[0]['baslik'], u, nereden, nereye, len(ks),
                            'OK' if tamam else 'HATA'))
            if not tamam:
                raise RuntimeError('get-back tutmadi: urun %s' % u)
            time.sleep(0.8)
    except Exception as e:
        print()
        print('HATA:', repr(e)[:400], '-> GERI ALMA (%d urun, ters sirayla)' % len(basilan))
        for u in reversed(basilan):
            ks = kayit[u]
            try:
                urun_yaz(u, [{'id': 'gid://shopify/ProductVariant/%s' % k['varyant_id'],
                              'price': k['eski_fiyat'],
                              'compareAtPrice': k['eski_compare_at']} for k in ks])
                print('  GERI', u, ks[0]['baslik'][:40])
            except Exception as e2:
                print('  !! GERI ALINAMADI', u, repr(e2)[:200])
            time.sleep(0.5)
        sys.exit(1)

    os.makedirs(NOTLAR, exist_ok=True)
    bas = ['# Çorap %30 — ' + ('GERİ ALMA' if geri else 'BASIM') + ' kanıtı', '',
           'Zaman: %s · Yuvarlama: S2 · Ürün: %d · Varyant: %d'
           % (time.strftime('%Y-%m-%d %H:%M:%S'), len(sira), len(govde['varyantlar'])), '',
           '| # | Ürün | Ürün id | Fiyat | Varyant | GET-back |',
           '|---|---|---|---|---|---|']
    with open(KANIT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(bas + satir) + '\n')
    print()
    print('TAMAM. Kanit:', KANIT)


# ---------------------------- akış ----------------------------
def main():
    kuru = (KIP == '') or bool(os.environ.get('KURU'))
    print('CORAP %%30 . MADDE 8 . A1    kip=%s' % (KIP or 'KURU'))
    print('yedek  :', YEDEK)

    if KIP == 'YEDEK':
        yedek_yaz()
        print()
        print('Sonraki adim: python scripts/corap30-calistir.py KURU=1')
        return

    if KIP not in ('', 'YAZ', 'GERI', 'DOGRULA'):
        dur('bilinmeyen KIP:', KIP, '(YEDEK | KURU | DOGRULA | YAZ | GERI)')
    if KIP in ('YAZ', 'GERI') and os.environ.get('CANLI_ONAY') != ONAY:
        dur('KIP=%s icin CANLI_ONAY=%s gerekir (onay yok)' % (KIP, ONAY))

    govde = yedek_oku()
    urun_idleri = urun_listesi()
    print('Admin API GET — %d urun okunuyor...' % len(urun_idleri))
    canli = canli_oku(urun_idleri)

    if KIP == 'DOGRULA':
        # Yazimdan SONRA: betigin kendi GET-back'inden BAGIMSIZ, 163 varyantin tamami
        # taze GET ile okunur ve yedekteki YENI degerlerle karsilastirilir.
        canli_v = {}
        for p in canli.values():
            for v in p['varyantlar']:
                canli_v[v['varyant_id']] = v
        kotu = []
        for k in govde['varyantlar']:
            v = canli_v.get(k['varyant_id'])
            ad = '%s / %s' % (k['baslik'][:34], k['varyant'])
            if v is None:
                kotu.append('%s: varyant YOK' % ad)
                continue
            if v['fiyat'] != k['yeni_fiyat']:
                kotu.append('%s: price %s != %s' % (ad, v['fiyat'], k['yeni_fiyat']))
            if v['compare_at'] != k['yeni_compare_at']:
                kotu.append('%s: compareAt %s != %s' % (ad, v['compare_at'], k['yeni_compare_at']))
        print()
        print('4b-1 BAGIMSIZ DOGRULAMA (taze GET)')
        print('  okunan varyant  :', len(canli_v))
        print('  beklenen        :', len(govde['varyantlar']))
        print('  uyusmayan       :', len(kotu))
        for x in kotu[:10]:
            print('   !!!', x)
        print()
        print('SONUC:', 'GECTI — %d/%d varyantta price=yeni, compareAtPrice=eski'
              % (len(govde['varyantlar']), len(govde['varyantlar'])) if not kotu else 'TAKILDI')
        sys.exit(1 if kotu else 0)

    if KIP == 'GERI':
        print()
        print('GERI ALMA — yedekteki eski fiyat ve compare_at geri yazilacak')
        yaz_veya_geri(govde, geri=True)
        return

    hata = kapilar(govde, canli)
    if hata:
        print()
        for h in hata:
            print('  !!!', h)
        dur('kapilar gecilemedi — HICBIR SEY YAZILMADI')

    kayit = {}
    for k in govde['varyantlar']:
        kayit.setdefault(k['urun_id'], []).append(k)
    print()
    print('%3s  %-42s %10s %10s %10s %4s' % ('#', 'URUN', 'ESKI', 'YENI', 'YENI c@', 'VAR'))
    t_eski = t_yeni = 0
    for n, u in enumerate(urun_idleri, 1):
        ks = kayit[u]
        print('%3d  %-42s %10s %10s %10s %4d'
              % (n, ks[0]['baslik'][:42], ks[0]['eski_fiyat'], ks[0]['yeni_fiyat'],
                 ks[0]['yeni_compare_at'], len(ks)))
        t_eski += kurus(ks[0]['eski_fiyat']) * len(ks)
        t_yeni += kurus(ks[0]['yeni_fiyat']) * len(ks)
    print('%3s  %-42s %10s %10s %10s %4d'
          % ('', 'TOPLAM (163 varyantin liste fiyati)', tl(t_eski), tl(t_yeni), '',
             len(govde['varyantlar'])))
    print('     gerceklesen indirim: %%%.3f' % (100.0 * (t_eski - t_yeni) / t_eski))

    if kuru:
        print()
        print('KURU: HICBIR SEY YAZILMADI. Yukaridaki %d varyant yazilacakti.'
              % len(govde['varyantlar']))
        print('Yazmak icin: python scripts/corap30-calistir.py KIP=YAZ CANLI_ONAY=%s --yaz' % ONAY)
        return

    print()
    print('YAZILIYOR — %d urun, %d varyant' % (len(urun_idleri), len(govde['varyantlar'])))
    yaz_veya_geri(govde, geri=False)


if __name__ == '__main__':
    main()
