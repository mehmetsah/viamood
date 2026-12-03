# -*- coding: utf-8 -*-
"""
#996135 · 9.5 TEMA — «Siparişiniz Alındı» YALNIZ gerçekten sipariş varken yazar.

ÖLÇÜLMÜŞ ARIZA (29 Kas 2026, `vm0tmx21t1ud`): 490,00 TL tahsil edildi, sipariş
oluşmadı, müşteri yine de yeşil onay ikonu + «Siparişiniz Alındı!» + «1-3 iş günü
içinde kargoya verilir» + «Sipariş onayı e-postanıza gönderildi» gördü. Üçü de
YANLIŞTI: e-posta gitmedi, kargo olmayacak, sipariş yok.

Sunucu tarafı (bu paketten AYRI, aynı dalda) artık böyle bir durumda sonuç
sayfasına `?durum=siparis-bekliyor` ekliyor ve `order` parametresini EKLEMİYOR.
Bu yama o işareti karşılar.

TASARIM KARARLARI
  · CSS ile iki durum. JS metin YAZMAZ — attribute'u markup'tan ÖNCE koşan ufak bir
    betik koyar, geri kalanı kaskad halleder. Böylece «önce yanlış metin görünüp
    sonra düzelme» (FOUC) olmaz: müşteri hiçbir karede «Siparişiniz Alındı» görmez.
  · Purchase'a HİÇ DOKUNULMAZ. Tema zaten Meta Purchase'ı da GA4 purchase'ı da
    yalnız `order` parametresi varken atıyor; sunucu o parametreyi bu dalda
    göndermediği için olay kendiliğinden atılmıyor. Betiğe kapı EKLEMEK, başarı
    yolundaki Purchase'ı riske atardı — eklenmedi (ölçümle doğrulanıyor).
  · BAŞARI YOLU BAYT BAYT AYNI: `durum` parametresi yoksa `data-vm-odeme-durum`
    hiç yazılmaz, hiçbir yeni kural eşleşmez, sayfa bugünküyle birebir aynıdır.
  · Sepet temizleme DEĞİŞMEZ: para çekildi, müşteri ikinci kez ödememeli.
  · «Ödeme Referansı» satırı DURUR ve öne çıkar — elle kurtarmanın anahtarı o.
"""
import re

LIQ = 'sections/via-order-success.liquid'
SIRA = [LIQ]

# ───────────────────────── ÇAPALAR ─────────────────────────

ESKI = []
YENI = []

# ① Erken işaret: markup'tan ÖNCE koşar, bu yüzden ilk boyamada kaskad hazırdır.
ESKI.append("""<div class="via-success">
  <div class="via-success__icon">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.5 12.5 10 18 19.5 7" />
    </svg>
  </div>
  <h1>{{ section.settings.title | default: 'Siparişiniz Alındı!' }}</h1>
  <p class="via-success__lead">{{ section.settings.subtitle | default: 'Teşekkür ederiz — ödemeniz başarıyla tamamlandı, siparişiniz hazırlanıyor.' }}</p>
""")
YENI.append("""{%- comment -%}
  #996135 — ÖDEME ALINDI ama SİPARİŞ OLUŞMADI hâli.
  Sunucu (halkode/iyzico callback) bu durumda `?durum=siparis-bekliyor` ekler ve
  `order` parametresini EKLEMEZ. Aşağıdaki betik markup'tan ÖNCE koştuğu için
  müşteri hiçbir karede yanlış metni görmez (FOUC yok). `durum` yoksa hiçbir şey
  yazılmaz → sayfa bugünküyle BİREBİR aynı kalır.
{%- endcomment -%}
<script>
  (function(){
    try {
      if (new URLSearchParams(window.location.search).get('durum') === 'siparis-bekliyor') {
        document.documentElement.setAttribute('data-vm-odeme-durum', 'bekliyor');
      }
    } catch (e) { /* sessiz — sayfanın geri kalanı etkilenmez */ }
  })();
</script>

{%- comment -%}
  ⛔ VARSAYILAN GİZLE — markup'tan ÖNCE.
  Bu dört kural dosyanın altındaki `{% stylesheet %}` bloğunda da var; ORASI
  markup'tan ~70 satır SONRA geldiği için, ayrıştırıcı oraya varmadan BAŞARILI
  ödeme yapmış bir müşteri «siparişiniz tamamlanamadı / Tekrar ödeme yapmayın»
  metnini bir kare görebilirdi (bağımsız inceleme, 3 Ara 2026). Burada tekrar
  edilmesi bilinçli: başarı yolunda yanlış metin HİÇBİR karede görünmemeli.
  Aşağıdaki blok yalnız GİZLER; görünüm/ölçü kuralı içermez.
{%- endcomment -%}
<style>
  .via-success [data-vm-bekliyor],
  .via-success svg[data-vm-ikon-bekliyor] { display: none; }
</style>

<div class="via-success">
  <div class="via-success__icon">
    <svg data-vm-ikon-basarili viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.5 12.5 10 18 19.5 7" />
    </svg>
    <svg data-vm-ikon-bekliyor viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" />
    </svg>
  </div>
  <h1 data-vm-basarili>{{ section.settings.title | default: 'Siparişiniz Alındı!' }}</h1>
  <h1 data-vm-bekliyor>Ödemeniz alındı — sipariş kaydınız tamamlanamadı</h1>
  <p class="via-success__lead" data-vm-basarili>{{ section.settings.subtitle | default: 'Teşekkür ederiz — ödemeniz başarıyla tamamlandı, siparişiniz hazırlanıyor.' }}</p>
  <p class="via-success__lead" data-vm-bekliyor>Ödemeniz bankadan başarıyla alındı. Sipariş kaydınız teknik bir aksaklık yüzünden tamamlanamadı. Lütfen aşağıdaki ödeme referansıyla WhatsApp'tan bize yazın, siparişinizi hemen oluşturalım. <strong>Tekrar ödeme yapmayın.</strong></p>
""")

# ② «Sipariş onayı e-postanıza gönderildi» — bu dalda YANLIŞ (sipariş yok, e-posta yok).
ESKI.append("""    <div class="via-success__row via-success__row--muted">
      <span class="via-success__ikonlu">""")
YENI.append("""    <div class="via-success__row via-success__row--muted" data-vm-basarili>
      <span class="via-success__ikonlu">""")

# ③ Referansın niçin önemli olduğunu söyleyen blok + WhatsApp — yalnız bekleyen hâlde.
ESKI.append("""  </div>

  <div class="via-success__info">
    <div class="via-success__info-item">""")
YENI.append("""    <div class="via-success__row via-success__row--muted" data-vm-bekliyor>
      <span class="via-success__ikonlu">
        <svg class="via-ikon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5" /><path d="M12 16h.01" />
        </svg>
        Yukarıdaki ödeme referansını saklayın — bize yazarken bu numarayı iletin.
      </span>
    </div>
  </div>

  <p class="via-success__bekliyor-yardim" data-vm-bekliyor>
    <a href="https://wa.me/{{ section.settings.whatsapp | default: '905531707132' }}">WhatsApp'tan bize yazın →</a>
  </p>

  <div class="via-success__info" data-vm-basarili>
    <div class="via-success__info-item">""")

# ④ «Siparişini Takip Et» — ortada sipariş yokken takip edilecek bir şey de yok.
ESKI.append("""  <p style="margin:14px 0 6px"><a href="/pages/siparis-takip" """)
YENI.append("""  <p style="margin:14px 0 6px" data-vm-basarili><a href="/pages/siparis-takip" """)

# ⑤ Kaskad. Varsayılan: bekleyen hâlin parçaları GİZLİ. `durum` yoksa hiçbir
#    kural değişmez → başarı yolu bugünküyle BİREBİR aynı.
ESKI.append("""  @media (max-width: 749px) {
    /* #996127 — h1 clamp() tabanina iner, ikon sabit kalirsa oran yeniden bozulur */
    .via-success__icon { width: 44px; height: 44px; }
    .via-success__icon svg { width: 21px; height: 21px; }
  }
</style>""")
YENI.append("""  @media (max-width: 749px) {
    /* #996127 — h1 clamp() tabanina iner, ikon sabit kalirsa oran yeniden bozulur */
    .via-success__icon { width: 44px; height: 44px; }
    .via-success__icon svg { width: 21px; height: 21px; }
  }

  /* ===================== #996135 · ODEME ALINDI, SIPARIS YOK =====================
     VARSAYILAN: bekleyen halin parcalari GIZLI. `?durum=siparis-bekliyor` yoksa
     `data-vm-odeme-durum` hic yazilmaz, asagidaki ikinci kume HIC eslesmez ve
     sayfa bugunkuyle BIREBIR ayni kalir. Tek yeni varsayilan kural, bekleyen
     parcalari gizleyen satir. */
  [data-vm-bekliyor] { display: none; }
  html[data-vm-odeme-durum="bekliyor"] [data-vm-basarili] { display: none; }
  html[data-vm-odeme-durum="bekliyor"] h1[data-vm-bekliyor] { display: block; }
  html[data-vm-odeme-durum="bekliyor"] p[data-vm-bekliyor] { display: block; }
  html[data-vm-odeme-durum="bekliyor"] div[data-vm-bekliyor] { display: flex; }
  /* Ikon: yesil onay yerine bekleme saati. Daire RENGI de degisir ki tek bakista
     «tamam» ile karismasin; sekiller marka diline uygun cizgi SVG (emoji YOK). */
  svg[data-vm-ikon-bekliyor] { display: none; }
  html[data-vm-odeme-durum="bekliyor"] svg[data-vm-ikon-basarili] { display: none; }
  html[data-vm-odeme-durum="bekliyor"] svg[data-vm-ikon-bekliyor] { display: block; }
  html[data-vm-odeme-durum="bekliyor"] .via-success__icon {
    background: #fff4e5; color: #b26a00;
  }
  html[data-vm-odeme-durum="bekliyor"] .via-success__lead { color: #7a4a00; }
  .via-success__bekliyor-yardim { margin: 4px 0 18px; }
  .via-success__bekliyor-yardim a {
    color: #25D366; font-weight: 700; text-decoration: none; font-size: 15px;
  }
</style>""")

# ───────────────────────── KAPILAR ─────────────────────────

YASAK = (
    'fbq(', 'gtag(', 'viaPurchaseGonder', 'viaMetaPurchase', '__viaMetaPur',
    'vm_ga4_purchase', 'via_fb_pur', 'localStorage', 'sessionStorage',
    'cart/clear', 'vm_clear_cart', '!important',
)


def _liquid(v):
    assert '#996135' not in v, 'DUR: yama zaten uygulanmis'
    assert 'data-vm-odeme-durum' not in v, 'DUR: isaret zaten var'
    assert '#996130' in v, 'DUR: ONCESI 996130 SONRASI degil'

    s = v
    for i, (eski, yeni) in enumerate(zip(ESKI, YENI)):
        assert s.count(eski) == 1, 'DUR: capa %d tek degil (%d)' % (i, s.count(eski))
        s = s.replace(eski, yeni)

    # Capa disinda hicbir sey degismedi mi?
    bekle = v
    for eski, yeni in zip(ESKI, YENI):
        bekle = bekle.replace(eski, yeni)
    assert s == bekle, 'DUR: capa disinda icerik degismis'

    # --- PURCHASE'A DOKUNULMADI (en sert kapi) ---
    # Betik blogu (script ... /script) bayt bayt AYNI kalmali: Purchase, GA4, sepet
    # temizleme, yas kapisi, kalem sozu -- hicbirine dokunulmadi.
    def betik(metin):
        i = metin.index('<script>\n(function(){\n  var params = new URLSearchParams')
        j = metin.index('</script>', i)
        return metin[i:j]
    assert betik(s) == betik(v), 'DUR: olcum/Purchase betigi degismis'

    # Yeni eklenen parcalarda olay/depolama cagrisi OLMAMALI.
    yeni_parcalar = ''.join(YENI)
    for t in YASAK:
        assert t not in yeni_parcalar, 'DUR: yeni blokta yasak ifade: %s' % t

    # Erken betik YALNIZ attribute yazar.
    i = s.index('<script>\n  (function(){')
    j = s.index('</script>', i)
    erken = s[i:j]
    assert erken.count('setAttribute') == 1, 'DUR: erken betik tek is yapmali'
    assert 'document.documentElement.setAttribute' in erken
    for t in ('fetch(', 'XMLHttpRequest', 'innerHTML', 'document.write', 'cookie'):
        assert t not in erken, 'DUR: erken betikte yasak ifade: %s' % t

    # BULGU 3 kapisi: varsayilan-gizle kurali markup'tan ONCE olmali.
    k = s.index('<style>')
    h1 = s.index('<h1 data-vm-bekliyor')
    assert k < h1, 'DUR: varsayilan-gizle CSS markuptan SONRA kaldi (FOUC riski)'
    erken_css = s[k:s.index('</style>', k)]
    assert erken_css.count('display: none') == 1, 'DUR: erken CSS tek is yapmali'
    for t in ('color', 'font', 'margin', 'padding', 'background', 'width', '!important'):
        assert t not in erken_css, 'DUR: erken CSS gorunum kurali tasiyor: %s' % t

    # BULGU 11 kapisi: bekleyen baslik «hazirlaniyor» DEMEZ (govdeyle celisirdi).
    b = s[h1:s.index('</h1>', h1)]
    assert 'hazırlanıyor' not in b, 'DUR: bekleyen baslik govdeyle celisiyor'
    assert 'tamamlanamadı' in b, 'DUR: bekleyen baslik durumu soylemiyor'

    # 9.5 METIN KARARI (Yunus, 4 Ara): uyari e-postasi 9B'ye kadar YOK -> sayfa
    # «ekibimiz bilgilendirildi» DEMEZ (yanlis bilgi olurdu). Yerine musteriye
    # ne yapacagi soylenir. 9B'de e-posta canliya cikinca cumle geri eklenecek.
    li = s.index('class="via-success__lead" data-vm-bekliyor')
    lead = s[li:s.index('</p>', li)]
    for t in ('bilgilendirild', 'elle oluştur', 'ekibimiz'):
        assert t not in lead, 'DUR: bekleyen metin olmayan bir isi vaat ediyor: ' + t
    assert 'WhatsApp' in lead, 'DUR: bekleyen metin musteriye ne yapacagini soylemiyor'
    assert 'ödeme referans' in lead, 'DUR: bekleyen metin referansi istemiyor'
    assert 'Tekrar ödeme yapmayın' in lead, 'DUR: cift odeme uyarisi dusmus'

    # Sayimlar.
    def say(metin, p):
        return len(re.findall(re.escape(p), metin))
    # Isaret sayilari TEK TEK bilinir; «olu secici» ve «unutulmus isaret» ikisi de burada yakalanir.
    #   data-vm-basarili   : markup 5 (h1 - lead - e-posta satiri - info blogu - takip linki) + CSS 1
    #   data-vm-bekliyor   : markup 4 (h1 - lead - referans satiri - WhatsApp) + CSS 4
    #   ikon isaretleri    : markup 1'er, CSS 1 ve 2
    # +1'ler erken <style> blogundan (bulgu 3): orada hem [data-vm-bekliyor]
    # hem svg[data-vm-ikon-bekliyor] bir kez daha geciyor.
    for isaret, bekle in (('data-vm-basarili', 6), ('data-vm-bekliyor', 9),
                          ('data-vm-ikon-basarili', 2), ('data-vm-ikon-bekliyor', 4)):
        assert say(s, isaret) == bekle, 'DUR: %s sayisi %d (beklenen %d)' % (isaret, say(s, isaret), bekle)
    assert say(s, '<h1') == 2 and say(s, '</h1>') == 2, 'DUR: h1 sayisi'
    # HER yeni secici markup'ta KARSILIK bulmali -- olu kural birakilmaz.
    # Govde = ERKEN <style> ile ASIL stil blogu ARASI. (Erken blok bulgu 3'te
    # markup'tan ONCE'ye alindigi icin `s.index('<style>')` artik govdeyi bos
    # birakiyordu; iki ucu da acikca sinirliyoruz.)
    govde = s[s.index('</style>') + len('</style>'):s.rindex('<style>')]
    for sec, etiket in (('h1[data-vm-bekliyor]', '<h1 data-vm-bekliyor>'),
                        ('p[data-vm-bekliyor]', 'class="via-success__lead" data-vm-bekliyor'),
                        ('div[data-vm-bekliyor]', 'via-success__row--muted" data-vm-bekliyor'),
                        ('svg[data-vm-ikon-bekliyor]', '<svg data-vm-ikon-bekliyor'),
                        ('svg[data-vm-ikon-basarili]', '<svg data-vm-ikon-basarili')):
        assert sec in s, 'DUR: secici yok: %s' % sec
        assert etiket in govde, 'DUR: OLU SECICI (markup karsiligi yok): %s' % sec
    # Basari yolundaki metinler DURUYOR.
    for t in ("default: 'Siparişiniz Alındı!'",
              'Sipariş onayı e-postanıza gönderildi',
              '1-3 iş günü içinde kargoya verilir',
              'Kargo takip numarası SMS ile gönderilir',
              'Siparişini Takip Et →',
              'Alışverişe Devam Et →',
              'data-order-no-val', 'data-status-link', 'data-order-items', 'data-pid'):
        assert t in s, 'DUR: basari yolundan parca dusmus: %s' % t
    # Schema DEGISMEDI.
    assert s[s.index('{% schema %}'):] == v[v.index('{% schema %}'):], 'DUR: schema degismis'
    return s


def uygula(ad, metin):
    # Surucu METIN verir, METIN bekler (bas.py sozlesmesi; 996134 ile ayni).
    assert isinstance(metin, str), 'DUR: uygula metin bekler'
    assert '\r' not in metin, 'DUR: CR var'
    if ad == LIQ:
        return _liquid(metin)
    raise AssertionError('DUR: beklenmeyen dosya: %s' % ad)


# ── Surucu sozlesmesi (bas.py bunlari cagirir) ───────────────────────────────
# 996134 paketindekiyle BIREBIR ayni: okurken satir sonlari normallesir, yazarken
# CR kapisi vardir (tema dosyalari LF olmak ZORUNDA; CRLF md5'i kaydirir).
def oku(y):
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))
