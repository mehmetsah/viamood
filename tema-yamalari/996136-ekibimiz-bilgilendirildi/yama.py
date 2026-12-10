# -*- coding: utf-8 -*-
"""
#996136 — «ekibimiz bilgilendirildi ve siparisinizi elle olusturacak» cumlesi GERI.

NICIN AYRI PAKET: 996135 canlida, md5 kapili ve `KIP=GERI` hedefi. Onun SONRASI'ni
degistirmek geri alma yolunu ve kanit zincirini bozardi (996134'un 996132'ye
dokunmamasiyla ayni gerekce). Bu paketin ONCESI'si = 996135'in SONRASI'si =
bugunku canli dosya (md5 bd0112e72965cd2d761051ac91d9797e, 25 555 B).

NICIN SIMDI: 9.5 (4 Ara) cumleyi BILEREK cikardi — uyari e-postasi yoktu, «ekibimiz
bilgilendirildi» o gun YANLIS BILGI olurdu. 9B uyari e-postasini kuruyor; cumle
ancak e-posta CANLIDA calistiktan SONRA dogru olur. Bu yuzden paket hazirlanir,
ONIZLEME alinir ve DURULUR — canliya basma Yunus'un ayri onayiyla, e-postadan sonra.

KAPI YONU TERSINE DONDU: 996135'in yama.py:231-232'si `bilgilendirild` / `ekibimiz` /
`elle olustur` gecmesini YASAKLIYOR. Bu paket ayni uc kelimeyi ZORUNLU kiliyor.
Celismiyorlar: 996135 kendi donmus SONRASI'ini (GERI hedefi) olcuyor, bu paket
kendi SONRASI'ini. Ikisi ayri dosya.

WHATSAPP KALIYOR (Yunus, 9 Ara: «ikisi birlikte») — cumle eklenirken musterinin
elindeki ikinci yol kaldirilmiyor, «Lutfen ... yazin» yerine «Dilerseniz ... da
yazabilirsiniz» oluyor: is bizde, kanal hala acik.
"""
import re

# Tema VARLIK ANAHTARI (bas.py bunu '/' -> '__' cevirip yerel dosyayi bulur, :92).
LIQ = 'sections/via-order-success.liquid'
SIRA = [LIQ]

# ───────────────────────── TEK CAPA ─────────────────────────
# Lead paragrafinin TAMAMI degistiriliyor; baska hicbir satira dokunulmuyor.

ESKI = (
    '<p class="via-success__lead" data-vm-bekliyor>Ödemeniz bankadan başarıyla alındı. '
    'Sipariş kaydınız teknik bir aksaklık yüzünden tamamlanamadı. Lütfen aşağıdaki ödeme '
    "referansıyla WhatsApp'tan bize yazın, siparişinizi hemen oluşturalım. "
    '<strong>Tekrar ödeme yapmayın.</strong></p>',
)

YENI = (
    '<p class="via-success__lead" data-vm-bekliyor>Ödemeniz bankadan başarıyla alındı. '
    'Sipariş kaydınız teknik bir aksaklık yüzünden tamamlanamadı; <strong>ekibimiz '
    'bilgilendirildi ve siparişinizi elle oluşturacak.</strong> Dilerseniz aşağıdaki ödeme '
    "referansıyla WhatsApp'tan da yazabilirsiniz. <strong>Tekrar ödeme yapmayın.</strong></p>",
)

# ───────────────────────── KAPILAR ─────────────────────────

YASAK = (
    'fbq(', 'gtag(', 'viaPurchaseGonder', 'viaMetaPurchase', '__viaMetaPur',
    'vm_ga4_purchase', 'via_fb_pur', 'localStorage', 'sessionStorage',
    'cart/clear', 'vm_clear_cart', '!important',
)

# Bu uc kelime 9B'nin SOZU. Dordu de (yama.py - civi - iki olcum betigi) ayni
# kelimeleri olcuyor; biri atlanirsa cumle sessizce dusebilir.
ZORUNLU_YENI = ('ekibimiz bilgilendirildi', 'elle oluşturacak')
# Cumle eklenirken DUSMEMESI gerekenler — 9.5'in kazanimlari.
ZORUNLU_KALAN = ('WhatsApp', 'ödeme referans', 'Tekrar ödeme yapmayın')


def _liquid(v):
    assert '#996136' not in v, 'DUR: yama zaten uygulanmis'
    assert 'ekibimiz bilgilendirildi' not in v, 'DUR: cumle ONCESI\'nde zaten var'
    # ONCESI, 996135'in SONRASI'si olmak ZORUNDA (canli dosya).
    assert '#996135' in v, 'DUR: ONCESI 996135 SONRASI degil'
    assert 'data-vm-odeme-durum' in v, 'DUR: 9A isareti yok -> yanlis ONCESI'

    s = v
    for i, (eski, yeni) in enumerate(zip(ESKI, YENI)):
        assert s.count(eski) == 1, 'DUR: capa %d tek degil (%d)' % (i, s.count(eski))
        s = s.replace(eski, yeni)

    # Capa disinda hicbir sey degismedi mi?
    bekle = v
    for eski, yeni in zip(ESKI, YENI):
        bekle = bekle.replace(eski, yeni)
    assert s == bekle, 'DUR: capa disinda icerik degismis'

    # --- EN SERT KAPI: olcum/Purchase betigine DOKUNULMADI ---
    # 996135 bu kapiyi kurdu; burada da bayt bayt korunuyor. Bu paket yalniz BIR
    # paragraf metni degistiriyor; betige dokunmasi icin hicbir sebep yok.
    def betik(metin):
        i = metin.index('<script>\n(function(){\n  var params = new URLSearchParams')
        j = metin.index('</script>', i)
        return metin[i:j]
    assert betik(s) == betik(v), 'DUR: olcum/Purchase betigi degismis'

    # Yeni parcada olay/depolama cagrisi OLMAMALI.
    yeni_parcalar = ''.join(YENI)
    for t in YASAK:
        assert t not in yeni_parcalar, 'DUR: yeni parca yasak cagri tasiyor: %s' % t

    # --- 9B.6 METIN KAPISI: uc kelime ZORUNLU (996135'te yasakti) ---
    li = s.index('class="via-success__lead" data-vm-bekliyor')
    lead = s[li:s.index('</p>', li)]
    for t in ZORUNLU_YENI:
        assert t in lead, 'DUR: 9B cumlesi eksik: ' + t
    for t in ZORUNLU_KALAN:
        assert t in lead, 'DUR: 9.5 kazanimi dusmus: ' + t
    # «Lutfen ... yazin» emri «Dilerseniz ... da yazabilirsiniz»e dondu: is BIZDE.
    assert 'Lütfen aşağıdaki' not in lead, 'DUR: is musteriye yikilmis gibi duruyor'
    assert 'Dilerseniz' in lead, 'DUR: WhatsApp yolu istege bagli sunulmuyor'
    # Vaat edilen sey YALNIZ bekleyen metinde — basari metnine sizmasin.
    bi = s.index('class="via-success__lead" data-vm-basarili')
    basari_lead = s[bi:s.index('</p>', bi)]
    for t in ZORUNLU_YENI:
        assert t not in basari_lead, 'DUR: cumle BASARI metnine sizdi: ' + t

    # Baslik DEGISMEDI (9.5'in kendi kapisi) — govdeyle celisen vaat yok.
    h1 = s.index('<h1 data-vm-bekliyor>')
    b = s[h1:s.index('</h1>', h1)]
    assert 'hazırlanıyor' not in b, 'DUR: bekleyen baslik govdeyle celisiyor'
    assert 'tamamlanamadı' in b, 'DUR: bekleyen baslik durumu soylemiyor'

    # --- SAYIMLAR: isaret sayilari DEGISMEMELI (olu secici / unutulmus isaret) ---
    def say(metin, p):
        return len(re.findall(re.escape(p), metin))
    for isaret in ('data-vm-basarili', 'data-vm-bekliyor',
                   'data-vm-ikon-basarili', 'data-vm-ikon-bekliyor',
                   '<h1', '</h1>', 'data-vm-odeme-durum'):
        assert say(s, isaret) == say(v, isaret), \
            'DUR: %s sayisi degismis (%d -> %d)' % (isaret, say(v, isaret), say(s, isaret))
    # <strong> SAYISI ARTTI: tam olarak 1 (eklenen vurgu). Fazlasi kapsam asimi.
    assert say(s, '<strong>') == say(v, '<strong>') + 1, 'DUR: <strong> sayisi beklenmedik'
    assert say(s, '</strong>') == say(v, '</strong>') + 1, 'DUR: </strong> kapanisi eksik/fazla'
    # Yeni telefon numarasi ya da yeni baglanti YAZILMADI.
    assert say(s, 'wa.me') == say(v, 'wa.me'), 'DUR: wa.me sayisi degismis'
    assert say(s, 'href=') == say(v, 'href='), 'DUR: baglanti sayisi degismis'

    # Basari yolundan parca dusmedi (996135'in kapisi aynen).
    for t in ('Siparişiniz Alındı', 'Sipariş onayı e-postanıza gönderildi',
              '1-3 iş günü içinde kargoya verilir',
              'Kargo takip numarası SMS ile gönderilir',
              'Siparişini Takip Et →', 'Alışverişe Devam Et →',
              'data-order-no-val', 'data-status-link', 'data-order-items', 'data-pid'):
        assert t in s, 'DUR: basari yolundan parca dusmus: %s' % t

    # CSS ve schema BAYT BAYT ayni — bu paket yalniz metin degistiriyor.
    assert s[s.index('{% schema %}'):] == v[v.index('{% schema %}'):], 'DUR: schema degismis'
    # CSS BAYT BAYT ayni. Dikkat: bu dosyada `{% stylesheet %}` BLOGU YOK — o metin
    # yalniz :37'deki yorumda geciyor, lead'den ONCE. Ona gore dilim alinirsa kapi
    # degisen paragrafi kendi kapsamina alir ve HER ZAMAN kirmizi doner (10 Ara'da
    # olculdu). Gercek CSS iki <style> blogunda: :44-47 (erken, FOUC) ve :129-193.
    def stiller(metin):
        p, i = [], 0
        while True:
            i = metin.find('<style>', i)
            if i < 0:
                return p
            j = metin.index('</style>', i)
            p.append(metin[i:j])
            i = j
    assert stiller(s) == stiller(v), 'DUR: CSS degismis'
    assert len(stiller(s)) == 2, 'DUR: <style> blogu sayisi 2 degil'

    # Boyut: tek paragraf buyumesi. 200 bayttan fazlasi kapsam asimidir.
    assert 0 < len(s) - len(v) < 200, 'DUR: boyut degisimi beklenenden buyuk: %d' % (len(s) - len(v))

    assert '#996136' not in s, 'DUR: dosyaya paket numarasi yazilmamali (cumle yeter)'
    return s


def uygula(ad, metin):
    # Surucu METIN verir, METIN bekler (bas.py sozlesmesi; 996135 ile ayni).
    assert isinstance(metin, str), 'DUR: uygula metin bekler'
    assert '\r' not in metin, 'DUR: CR var'
    if ad == LIQ:
        return _liquid(metin)
    raise AssertionError('DUR: beklenmeyen dosya: %s' % ad)


# ── Surucu sozlesmesi (bas.py bunlari cagirir) ───────────────────────────────
# 996135 paketindekiyle BIREBIR ayni: okurken satir sonlari normallesir, yazarken
# CR kapisi vardir (tema dosyalari LF olmak ZORUNDA; CRLF md5'i kaydirir).
def oku(y):
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))
