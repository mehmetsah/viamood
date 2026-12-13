# -*- coding: utf-8 -*-
"""
#996137 · İADE SÜRELERİ DÜZELTMESİ + ÖN BİLGİLENDİRME FORMU.

NİÇİN (Mesafeli Sözleşmeler Yönetmeliği uyumu, Yunus 13 Ara 2026):
  · /pages/iade-ve-teslimat "cayma bildiriminden itibaren 10 GÜN içinde malı geri
    gönderir" diyordu → yönetmelik 14 gün.
  · Para iadesi süresinin BAŞLANGICI iki sayfada da yanlıştı ve birbiriyle ÇELİŞİYORDU:
    iade sayfası "cayma bildiriminin ulaştığı tarihten itibaren 14 gün", mesafeli
    sözleşme ise "malın iadesinin ardından 14 gün" diyordu. Güncel kural taşıyıcıya
    teslim tarihini esas alıyor.
  · İade kargosunun PTT ile ÜCRETSİZ olduğu ve iade kodunun nasıl alındığı hiçbir yasal
    metinde geçmiyordu (akış gerçek ve ölçüldü: src/lib/actions/returns.ts).
  · Ön Bilgilendirme Formu HİÇ YOKTU; ödeme hiçbir onay alınmadan başlıyordu.
  · Vergi dairesi iki yerde "Beyoğlu" yazıyordu; doğrusu Beylikdüzü (Yunus teyidi).

TASARIM KARARLARI
  · ÇELİŞKİ YAPISAL OLARAK ÇÖZÜLDÜ: ortak üç hüküm artık iki yere ayrı ayrı YAZILMIYOR;
    her iki yasal sayfa ve ÖBF `snippets/via-iade-kurallari.liquid`in AYNI bölümlerini
    render ediyor. Metin bir yerde değişirse üçü birden değişir.
  · ÖBF'nin sabit metni de tek kaynakta (`snippets/via-obf-metin.liquid`): kalıcı sayfa
    `sepet: 'genel'`, ödeme penceresi `sepet: 'canli'` ile aynı snippet'i basar.
  · ONAY KUTUSU yöntem seçicinin HEMEN ALTINDA: kart formu da, havale/kapıda gövdesi de,
    yan sütundaki ana düğme de bu satırın ALTINDA/SONRASINDA gelir → müşteri hiçbir
    ödeme düğmesini onay satırını görmeden göremez.
  · ÖDEME AKIŞINA DOKUNULMADI: imza, sağlayıcı çağrısı, taslak sipariş, 9A/9B kaydı
    aynen duruyor. Eklenen tek şey, her ödeme yolunun BAŞINDA duran onay kapısı ve
    yüke/sepet niteliklerine yazılan üç onay alanı.
  · KAPIDA KART hiçbir YENİ yasal metinde anılmıyor (Yunus: bilerek kapalı). Temanın
    eski `codCard` dizeleri bu yamanın konusu değil, aynen duruyor; ÖBF penceresindeki
    tutar kutusu ise özetle AYNI hesabı kullandığı için komisyon satırını yalnız
    gerçekten varsa gösterir (sayı asla özetle çelişmez).
  · BAŞARI YOLU: onay kutusu işaretliyse akış bugünküyle birebir aynı; eklenen üç alan
    sunucuda bayrak kapalıyken de zararsız (bkz. src/lib/odeme/obf.ts).
"""

LEGAL = 'sections/via-legal-page.liquid'
CHECKOUT = 'sections/via-checkout.liquid'
KURALLAR = 'snippets/via-iade-kurallari.liquid'
OBF = 'snippets/via-obf-metin.liquid'
SABLON = 'templates/page.on-bilgilendirme-formu.json'

# Sıra ÖNEMLİ: önce YENİ dosyalar (snippet + şablon) basılır, sonra onları render eden
# bölümler. Tersi olsaydı bölüm bir süre için var olmayan snippet'i render ederdi.
SIRA = [KURALLAR, OBF, SABLON, LEGAL, CHECKOUT]

# Bu üçü YENİ dosya: ONCESI yok, SONRASI dosyadan AYNEN basılır (uygula çağrılmaz).
YENI_DOSYALAR = (KURALLAR, OBF, SABLON)

ESKI_L = []
YENI_L = []
ESKI_C = []
YENI_C = []


# --------------------- sections/via-legal-page.liquid ---------------------

# 1) Yeni belge türü: başlık.
ESKI_L.append("""    when 'hakkimizda'
      assign doc_title = 'Hakkımızda'
""")
YENI_L.append("""    when 'hakkimizda'
      assign doc_title = 'Hakkımızda'
    when 'onbilgi'
      assign doc_title = 'Ön Bilgilendirme Formu'
""")

# 2) "Son güncelleme" DEĞİŞEN BELGEDE değişir. 994357'de bu değer panel ayarı olmaktan
#    çıkarılıp sabitlenmişti; bugün iade/mesafeli metinleri gerçekten değişti, KVKK'nin
#    vergi dairesi düzeldi ve ÖBF yeni eklendi. Az önce değiştirdiğimiz bir yasal
#    sayfanın üstünde "Mayıs 2026" yazması yanlış olurdu. Değişmeyen belgelerde
#    (gizlilik - hakkimizda - politika - sayfa) tarih AYNEN kalır.
#    SÜSLÜ PARANTEZ YOK (bkz. dosyanın kendi uyarısı: liquid bloğu erken kapanır).
ESKI_L.append("""  assign updated = 'Mayıs 2026'
""")
YENI_L.append("""  assign updated = 'Mayıs 2026'
  case doc
    when 'iade'
      assign updated = 'Aralık 2026'
    when 'mesafeli'
      assign updated = 'Aralık 2026'
    when 'kvkk'
      assign updated = 'Aralık 2026'
    when 'onbilgi'
      assign updated = 'Aralık 2026'
  endcase
""")

# 3) Mesafeli madde 1.1 - vergi dairesi.
ESKI_L.append("""  <li><strong>Vergi Dairesi:</strong> Beyoğlu</li>
""")
YENI_L.append("""  <li><strong>Vergi Dairesi:</strong> Beylikdüzü</li>
""")

# 4) Mesafeli Madde 5 - cayma hakkı. Bildirim kanalı artık YALNIZ yazılı/kalıcı veri
#    saklayıcısı (e-posta); "veya telefonla" kalktı. Geri gönderme/geri ödeme/taşıyıcı
#    hükümleri ortak snippet'ten gelir -> iade sayfasıyla BİREBİR aynı cümleler.
ESKI_L.append("""<h2>Madde 5 — Cayma Hakkı</h2>
<p>Alıcı, sözleşme konusu ürünün kendisine veya gösterdiği adresteki kişi/kuruluşa tesliminden itibaren 14 (on dört) gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin cayma hakkına sahiptir. Cayma bildirimi e-posta veya telefonla satıcıya iletilir; ürünün kullanılmamış olması ve faturanın iadesi gerekir. Geri ödeme, malın iadesinin ardından 14 gün içinde tüketicinin ödeme aracına uygun şekilde yapılır.</p>
""")
YENI_L.append("""<h2>Madde 5 — Cayma Hakkı</h2>
<p><strong>5.1</strong> Alıcı, sözleşme konusu ürünün kendisine veya gösterdiği adresteki kişi/kuruluşa tesliminden itibaren 14 (on dört) gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin cayma hakkına sahiptir. Cayma bildirimi, yazılı olarak veya kalıcı veri saklayıcısı ile, <a href="mailto:{{ settings.company_email }}">{{ settings.company_email }}</a> adresine iletilir. İade edilecek ürün faturasıyla birlikte gönderilir. Cayma süresi içinde malın işleyişine, teknik özelliklerine ve kullanım talimatlarına uygun şekilde kullanılmasından doğan değişiklik ve bozulmalardan tüketici sorumlu değildir.</p>

<h3>5.2 — Malın geri gönderilmesi</h3>
{% render 'via-iade-kurallari', bolum: 'geri-gonderme' %}

<h3>5.3 — Geri ödeme ve süresinin başlangıcı</h3>
{% render 'via-iade-kurallari', bolum: 'geri-odeme' %}

<h3>5.4 — İade taşıyıcısı ve iade kodu</h3>
{% render 'via-iade-kurallari', bolum: 'tasiyici' %}
""")

# 5) İade sayfası bölüm 2 - cayma bildirimi YALNIZ e-posta; telefon ayrı satırda genel
#    iletişim olarak kalır (Yunus kararı).
ESKI_L.append("""<p>İletişim için: <a href="mailto:{{ settings.company_email }}">{{ settings.company_email }}</a> · <a href="tel:+90{{ company_phone_intl }}">{{ settings.company_phone }}</a></p>
""")
YENI_L.append("""<p><strong>Cayma bildirimi için:</strong> <a href="mailto:{{ settings.company_email }}">{{ settings.company_email }}</a></p>
<p>İletişim: <a href="tel:+90{{ company_phone_intl }}">{{ settings.company_phone }}</a></p>
""")

# 6) İade sayfası bölüm 3 - geri ödeme süresinin BAŞLANGICI (ortak snippet).
ESKI_L.append("""<h2>3. Satıcının Yükümlülükleri</h2>
<p>Satıcı, cayma hakkının kullanıldığına ilişkin bildirimin kendisine ulaştığı tarihten itibaren 14 gün içinde, varsa malın teslim masrafları dahil tüm ödemeleri tüketicinin ödeme aracına uygun şekilde tek seferde iade etmekle yükümlüdür.</p>
""")
YENI_L.append("""<h2>3. Satıcının Yükümlülükleri</h2>
{% render 'via-iade-kurallari', bolum: 'geri-odeme' %}
""")

# 7) İade sayfası bölüm 4 - 10 gün -> 14 gün + PTT/ücretsiz/iade kodu. Son cümle
#    (kullanımdan doğan değişiklikler) AYNEN korunur.
ESKI_L.append("""<h2>4. Tüketicinin Yükümlülükleri</h2>
<p>Tüketici, cayma hakkını kullandığını bildirdiği tarihten itibaren 10 gün içinde malı satıcıya geri göndermek zorundadır. Cayma süresi içinde malın işleyişine, teknik özelliklerine ve kullanım talimatlarına uygun bir şekilde kullanıldığı takdirde meydana gelen değişiklik ve bozulmalardan tüketici sorumlu değildir.</p>
""")
YENI_L.append("""<h2>4. Tüketicinin Yükümlülükleri</h2>
{% render 'via-iade-kurallari', bolum: 'geri-gonderme' %}
{% render 'via-iade-kurallari', bolum: 'tasiyici' %}
<p>Cayma süresi içinde malın işleyişine, teknik özelliklerine ve kullanım talimatlarına uygun bir şekilde kullanıldığı takdirde meydana gelen değişiklik ve bozulmalardan tüketici sorumlu değildir.</p>
""")

# 8) KVKK bölüm 7 - vergi dairesi.
ESKI_L.append("""  <strong>Vergi Dairesi:</strong> Beyoğlu Vergi Dairesi Müdürlüğü<br>
""")
YENI_L.append("""  <strong>Vergi Dairesi:</strong> Beylikdüzü Vergi Dairesi Müdürlüğü<br>
""")

# 9) Yeni belge dalı: Ön Bilgilendirme Formu (kalıcı sayfa).
ESKI_L.append("""{%- when 'sayfa' -%}
{{ page.content }}
""")
YENI_L.append("""{%- when 'onbilgi' -%}
{% render 'via-obf-metin', sepet: 'genel' %}

{%- when 'sayfa' -%}
{{ page.content }}
""")

# 10) Şema seçeneği (tema editöründen de seçilebilsin).
ESKI_L.append("""        { "value": "hakkimizda", "label": "Hakkımızda" },
""")
YENI_L.append("""        { "value": "hakkimizda", "label": "Hakkımızda" },
        { "value": "onbilgi", "label": "Ön Bilgilendirme Formu" },
""")


def _legal(v):
    s = v
    for e, y in zip(ESKI_L, YENI_L):
        assert s.count(e) == 1, 'DUR: capa tek degil (%d): %s' % (s.count(e), e[:70])
        s = s.replace(e, y, 1)
    # ---- KAPILAR ----
    assert 'Beyoğlu' not in s, 'DUR: Beyoglu kalmis'
    assert s.count('Beylikdüzü') == 2, 'DUR: Beylikduzu sayisi 2 degil'
    assert '10 gün içinde malı' not in s, 'DUR: 10 gun ifadesi kalmis'
    assert 'malın iadesinin ardından' not in s, 'DUR: "depoya varinca" ifadesi kalmis'
    assert 'e-posta veya telefonla' not in s, 'DUR: telefonla cayma bildirimi kalmis'
    # Ortak hükümler İKİ sayfada da AYNI snippet'ten geliyor.
    assert s.count("render 'via-iade-kurallari', bolum: 'geri-odeme'") == 2, 'DUR: geri-odeme 2 yerde olmali'
    assert s.count("render 'via-iade-kurallari', bolum: 'geri-gonderme'") == 2, 'DUR: geri-gonderme 2 yerde olmali'
    assert s.count("render 'via-iade-kurallari', bolum: 'tasiyici'") == 2, 'DUR: tasiyici 2 yerde olmali'
    assert "render 'via-obf-metin', sepet: 'genel'" in s, 'DUR: OBF dali yok'
    assert "when 'onbilgi'" in s, 'DUR: onbilgi dali yok'
    # Dokunulmayan belgeler yerinde.
    for t in ("when 'gizlilik'", "when 'kvkk'", "when 'hakkimizda'", "when 'politika'",
              "when 'sayfa'", 'Madde 9 — Satıcının Hak ve Yükümlülükleri',
              '5. Cayma Hakkının İstisnaları', '6. Teslimat',
              "template.name == 'policy'", 'vl-eyebrow', 'vl-title', 'vl-meta'):
        assert t in s, 'DUR: dokunulmamasi gereken parca dusmus: %s' % t
    # Uydurma iletişim bilgisi YOK: sabit e-posta adresi eklenmedi.
    assert 'info@' not in s and 'viahomedecor' not in s, 'DUR: sabit e-posta adresi girmis'
    return s


# --------------------- sections/via-checkout.liquid ---------------------

# 1) ONAY SATIRI - yöntem seçicinin hemen altında, her ödeme düğmesinden önce.
ESKI_C.append("""          {%- comment -%} Seçilen yöntemin içeriği — ALTTA tek alanda açılır {%- endcomment -%}
""")
YENI_C.append("""          {%- comment -%}
            ÖN BİLGİLENDİRME FORMU + MESAFELİ SATIŞ SÖZLEŞMESİ ONAYI (13 Ara 2026).
            Yeri BİLEREK burası: yöntem seçiciden HEMEN SONRA, seçilen yöntemin
            gövdesinden ve HER ödeme düğmesinden ÖNCE. Kart formu da, havale/kapıda
            gövdesi de bu satırın ALTINDA çizilir; yan sütundaki ana düğme de onaysız
            pasiftir. Müşteri hiçbir ödeme düğmesine bu satırı görmeden ulaşamaz.
          {%- endcomment -%}
          <div class="vco-onay" data-vco-onay>
            <label class="vco-onay__lbl">
              <input type="checkbox" data-vco-obf-chk>
              <span><a href="#" data-vco-obf-ac>Ön Bilgilendirme Formu</a>'nu ve <a href="/pages/mesafeli-satis-sozlesmesi" target="_blank" rel="noopener">Mesafeli Satış Sözleşmesi</a>'ni okudum, onaylıyorum.</span>
            </label>
          </div>

          {%- comment -%} Seçilen yöntemin içeriği — ALTTA tek alanda açılır {%- endcomment -%}
""")

# 2) ÖBF PENCERESİ - sabit metin snippet'ten (kalıcı sayfayla AYNI kaynak), sepete göre
#    değişen üç kutuyu JS doldurur.
ESKI_C.append("""      <a href="{{ routes.all_products_collection_url }}" class="vco-back">← Alışverişe Devam Et</a>
    </aside>
  </div>
</div>
""")
YENI_C.append("""      <a href="{{ routes.all_products_collection_url }}" class="vco-back">← Alışverişe Devam Et</a>
    </aside>
  </div>

  {%- comment -%}
    ÖN BİLGİLENDİRME FORMU PENCERESİ. Sabit metin `snippets/via-obf-metin.liquid`ten
    gelir — /pages/on-bilgilendirme-formu ile AYNI kaynak, iki yere ayrı yazılmaz.
    Sepete göre değişen üç kutuyu (ürünler · tutarlar · ödeme şekli) JS doldurur;
    tutar satırı Sipariş Özeti ile BİREBİR aynı hesabı kullanır.
  {%- endcomment -%}
  <div class="vco-obf" data-vco-obf hidden>
    <div class="vco-obf__arka" data-vco-obf-kapat></div>
    <div class="vco-obf__kutu" role="dialog" aria-modal="true" aria-label="Ön Bilgilendirme Formu">
      <div class="vco-obf__bas">
        <strong>Ön Bilgilendirme Formu</strong>
        <button type="button" class="vco-obf__x" data-vco-obf-kapat aria-label="Kapat">×</button>
      </div>
      <div class="vco-obf__govde">
        {% render 'via-obf-metin', sepet: 'canli' %}
      </div>
      <div class="vco-obf__alt">
        <button type="button" class="vco-obf__onayla" data-vco-obf-onayla>Okudum, onaylıyorum</button>
      </div>
    </div>
  </div>
</div>
""")

# 3) CSS.
ESKI_C.append("""</style>

<script>
""")
YENI_C.append("""
  /* ----- Ön Bilgilendirme Formu onayı + penceresi (13 Ara 2026) ----- */
  .vco-onay { margin: 14px 0 4px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: #fcfbf9; transition: border-color .2s, background .2s; }
  .vco-onay.is-uyari { border-color: #c0392b; background: #fdf3f1; }
  .vco-onay__lbl { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; font-size: 13.5px; line-height: 1.5; }
  .vco-onay__lbl input { margin: 2px 0 0; width: 17px; height: 17px; flex: 0 0 auto; accent-color: var(--o); cursor: pointer; }
  .vco-onay__lbl a { color: var(--o); text-decoration: underline; text-underline-offset: 2px; }
  .vco-obf[hidden] { display: none; }
  .vco-obf { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
  .vco-obf__arka { position: absolute; inset: 0; background: rgba(20,18,16,.55); }
  .vco-obf__kutu { position: relative; display: flex; flex-direction: column; width: min(760px, 100%); max-height: 88vh; background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.28); }
  .vco-obf__bas { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line); font-size: 15px; }
  .vco-obf__x { border: 0; background: transparent; font-size: 26px; line-height: 1; cursor: pointer; color: var(--muted); padding: 0 4px; }
  .vco-obf__govde { overflow-y: auto; padding: 18px; font-size: 13.5px; line-height: 1.65; color: var(--ink); -webkit-overflow-scrolling: touch; }
  .vco-obf__govde h2 { font-size: 15px; font-weight: 800; margin: 20px 0 8px; }
  .vco-obf__govde h2:first-child { margin-top: 0; }
  .vco-obf__govde p { margin: 0 0 10px; }
  .vco-obf__govde ul { margin: 0 0 12px; padding-left: 20px; }
  .vco-obf__govde li { margin-bottom: 5px; }
  .vco-obf__govde a { color: var(--o); text-decoration: underline; }
  .vco-obf__tablo { margin: 8px 0 14px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
  .vco-obf__sr, .vco-obf__st { display: flex; gap: 10px; justify-content: space-between; padding: 9px 12px; border-top: 1px solid var(--line); }
  .vco-obf__tablo > :first-child { border-top: 0; }
  .vco-obf__sr span:first-child { flex: 1 1 auto; }
  .vco-obf__st--tp { background: #faf8f4; font-size: 14.5px; }
  .vco-obf__alt { padding: 12px 18px; border-top: 1px solid var(--line); background: #fcfbf9; }
  .vco-obf__onayla { width: 100%; padding: 12px; border: 0; border-radius: 10px; background: var(--o); color: #fff; font-size: 14.5px; font-weight: 700; cursor: pointer; }
  .vco-obf__onayla:hover { background: #d84526; }
  @media (max-width: 520px) {
    .vco-obf { padding: 0; }
    .vco-obf__kutu { max-height: 100vh; height: 100%; border-radius: 0; width: 100%; }
    .vco-obf__sr { flex-wrap: wrap; }
  }
</style>

<script>
""")

# 4) Onay yardımcıları + pencere doldurucu. Yeri: ortak sipariş yükünden hemen önce.
ESKI_C.append("""  /* ============ Ortak sipariş payload ============ */
""")
YENI_C.append("""  /* ============ Ön Bilgilendirme Formu onayı (13 Ara 2026) ============
     Onay kutusu İŞARETLENMEDEN hiçbir ödeme yolu başlamaz. Kapı BEŞ ödeme yolunda
     birden: hkOde (Halköde "Öde"), startPayment (İyzico), startPaymentPaytr (PayTR),
     submitHavale, submitCod — artı yan sütun düğmesinde updateCta. Sunucuda da ikinci
     kilit vardır (src/lib/odeme/obf.ts); tarayıcı kapısı tek başına delil sayılmaz.
     ⚠ İYZİCO/PAYTR'de kart formunun AÇILMASI bile Shopify'da taslak sipariş yaratır;
     bu yüzden o iki yolda onaysız form HİÇ açılmaz. Halköde'de form yerelde çizilir ve
     sunucuya istek gitmez, bu yüzden form görünür ama "Öde" kilitlidir. */
  var OBF_SURUM = 'OBF-20261213';
  var OBF_UYARI = 'Ödemeye geçmeden önce Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi onayını işaretleyin.';
  function obfKutu(){ return root.querySelector('[data-vco-obf-chk]'); }
  function obfOnayli(){ var k=obfKutu(); return !!(k && k.checked); }
  function obfVurgula(){
    var s=$('[data-vco-onay]'); if(!s) return;
    s.classList.add('is-uyari');
    try{ s.scrollIntoView({behavior:'smooth', block:'center'}); }catch(e){}
    setTimeout(function(){ s.classList.remove('is-uyari'); }, 2400);
  }
  function obfKartIpucu(){
    var g=$('[data-vco-kart-gate]');
    if(g){ g.textContent='Ön Bilgilendirme Formu\\'nu onaylayın — kart formu sonra açılacak.'; g.style.display='block'; }
  }
  function obfSatir(ad, deger, tepe){
    return '<div class="vco-obf__st'+(tepe?' vco-obf__st--tp':'')+'"><span>'+vakEsc(ad)+'</span><span>'+deger+'</span></div>';
  }
  /* Pencere her açılışta TAZE doldurulur: müşteri sepeti/yöntemi değiştirdiyse
     onayladığı metin o anki siparişi anlatsın. */
  function obfDoldur(){
    var c = state.cart || { items: [] };
    var kutu = $('[data-obf-sepet]');
    if(kutu){
      if(c.items && c.items.length){
        var h='<div class="vco-obf__tablo">';
        c.items.forEach(function(it){
          h+='<div class="vco-obf__sr"><span>'+vakEsc(it.product_title||it.title||'Ürün')+'</span>'
            +'<span>'+it.quantity+' adet × '+money(it.price)+'</span>'
            +'<span><b>'+money(it.price*it.quantity)+'</b></span></div>';
        });
        kutu.innerHTML = h+'</div>';
      } else { kutu.innerHTML = '<p>Sepetiniz boş.</p>'; }
    }
    var tp = $('[data-obf-toplam]');
    if(tp){
      /* Sipariş Özeti ile BİREBİR aynı hesap (renderSummary) — iki yerde iki ayrı
         tutar çıkmasın diye ifade kopyalandı, uydurulmadı. */
      var sub = grossKurus(c), ship = effShip();
      var disc = Math.min(discountKurus(sub), sub);
      var fee = codFeeKurus(sub, ship);
      var h2 = '<div class="vco-obf__tablo">' + obfSatir('Ara toplam', money(sub));
      if(disc>0) h2 += obfSatir('İndirim', '−'+money(disc));
      h2 += obfSatir('Kargo', ship===0 ? '<b style="color:var(--ok)">Ücretsiz</b>' : moneyTl(ship));
      if(fee>0) h2 += obfSatir('Kapıda kart komisyonu (%4)', '+'+money(fee));
      h2 += obfSatir('Ödenecek toplam (KDV dahil)', '<b>'+money(Math.max(0, sub-disc) + ship*100 + fee)+'</b>', true);
      tp.innerHTML = h2+'</div>';
    }
    var od = $('[data-obf-odeme]');
    if(od){
      var ad = state.payMethod==='havale' ? 'Havale / EFT'
             : state.payMethod==='cod' ? (state.codMethod==='kart' ? 'Kapıda kart ile ödeme' : 'Kapıda nakit ödeme')
             : 'Kredi / banka kartı (Halköde altyapısı, 3D Secure)';
      var ek = '';
      if(state.payMethod==='kart'){
        var ts = hkEl('taksit');
        var n = ts ? (parseInt(ts.value,10)||1) : 1;
        ek = n>1 ? (n+' taksit') : 'Tek çekim';
      }
      od.innerHTML = '<div class="vco-obf__tablo">' + obfSatir('Seçilen ödeme şekli', ad)
        + (ek ? obfSatir('Ödeme planı', ek) : '') + '</div>';
    }
  }
  function obfAc(){
    var p=$('[data-vco-obf]'); if(!p) return;
    obfDoldur();
    p.hidden=false;
    document.documentElement.style.overflow='hidden';
    var g=p.querySelector('.vco-obf__govde'); if(g) g.scrollTop=0;
  }
  function obfKapat(){
    var p=$('[data-vco-obf]'); if(!p) return;
    p.hidden=true;
    document.documentElement.style.overflow='';
  }

  /* ============ Ortak sipariş payload ============ */
""")

# 5) Yük: onay kanıtı sunucuya taşınır (sunucu siparişin note_attributes'ına yazar).
ESKI_C.append("""      kaynak: (window.viaKaynak && window.viaKaynak.oku()) || null, /* #994887 trafik kaynagi */
""")
YENI_C.append("""      kaynak: (window.viaKaynak && window.viaKaynak.oku()) || null, /* #994887 trafik kaynagi */
      /* Onay kanıtı — sunucu siparişin note_attributes'ına yazar (13 Ara 2026). */
      obf_onay: obfOnayli() ? '1' : '0',
      obf_surum: OBF_SURUM,
      obf_zaman: new Date().toISOString(),
""")

# 6) Sepet nitelikleri: onay sepette de iz bıraksın (terk edilen sepet incelemesi için).
ESKI_C.append("""      _tr_payment_method:state.payMethod,
""")
YENI_C.append("""      _tr_payment_method:state.payMethod,
      _tr_obf_onay: obfOnayli() ? '1':'0', _tr_obf_surum: OBF_SURUM, _tr_obf_zaman: new Date().toISOString(),
""")

# 7) Yan sütun düğmesi: onaysız PASİF ve niçin pasif olduğu üstünde yazar.
ESKI_C.append("""      if(state.payMethod==='cod') ok = ok && !!state.codMethod; // kapıda: nakit/kart seçilmeli
""")
YENI_C.append("""      if(state.payMethod==='cod') ok = ok && !!state.codMethod; // kapıda: nakit/kart seçilmeli
      /* Onay kapısı — "Adres, kargo ve ödeme seçin" metni burada yanıltıcı olurdu. */
      if(ok && !obfOnayli()){ btn.disabled=true; btn.textContent='Ön Bilgilendirme Formu\\'nu onaylayın'; return; }
""")

# 8) Halköde "Öde": onaysız ödeme BAŞLAMAZ (kart sunucuya gitmez, para çekilmez).
ESKI_C.append("""  function hkOde(){
    if(hk.busy) return;
    hkErr('');
""")
YENI_C.append("""  function hkOde(){
    if(hk.busy) return;
    hkErr('');
    if(!obfOnayli()){ hkErr(OBF_UYARI); obfVurgula(); return; }
""")

# 9) İyzico: form AÇILIŞI bile taslak sipariş yaratır -> onaysız hiç açılmaz.
ESKI_C.append("""  function startPayment(opts){
    opts = opts || {};
""")
YENI_C.append("""  function startPayment(opts){
    opts = opts || {};
    if(!obfOnayli()){ obfKartIpucu(); if(!opts.auto){ status(OBF_UYARI); obfVurgula(); } return; }
""")

# 10) PayTR: aynı gerekçe.
ESKI_C.append("""  function startPaymentPaytr(opts){
    opts = opts || {};
""")
YENI_C.append("""  function startPaymentPaytr(opts){
    opts = opts || {};
    if(!obfOnayli()){ obfKartIpucu(); if(!opts.auto){ status(OBF_UYARI); obfVurgula(); } return; }
""")

# 11) Havale.
ESKI_C.append("""  function submitHavale(){
    if(state.orderBusy) return;
""")
YENI_C.append("""  function submitHavale(){
    if(state.orderBusy) return;
    if(!obfOnayli()){ status(OBF_UYARI); obfVurgula(); return; }
""")

# 12) Kapıda ödeme.
ESKI_C.append("""  function submitCod(){
    if(state.orderBusy) return;
""")
YENI_C.append("""  function submitCod(){
    if(state.orderBusy) return;
    if(!obfOnayli()){ status(OBF_UYARI); obfVurgula(); return; }
""")

# 13) Olay bağlayıcıları - yan sütun CTA dinleyicisinin hemen ardına.
ESKI_C.append("""  // Ödeme yöntemi seç
  root.querySelectorAll('.vco-pm').forEach(function(el){
""")
YENI_C.append("""  // Ön Bilgilendirme Formu — pencere + onay kutusu
  root.addEventListener('click', function(e){
    if(e.target.closest('[data-vco-obf-ac]')){ e.preventDefault(); obfAc(); return; }
    if(e.target.closest('[data-vco-obf-kapat]')){ e.preventDefault(); obfKapat(); return; }
    if(e.target.closest('[data-vco-obf-onayla]')){
      e.preventDefault();
      var k=obfKutu(); if(k && !k.checked) k.checked=true;
      obfKapat(); updateCta();
      if(state.step===2 && state.payMethod==='kart') autoTrigger();
      return;
    }
  });
  (function(){
    var k=obfKutu();
    if(k) k.addEventListener('change', function(){
      updateCta();
      if(k.checked && state.step===2 && state.payMethod==='kart') autoTrigger();
    });
  })();
  document.addEventListener('keydown', function(e){
    if(e.key==='Escape'){ var p=$('[data-vco-obf]'); if(p && !p.hidden) obfKapat(); }
  });

  // Ödeme yöntemi seç
  root.querySelectorAll('.vco-pm').forEach(function(el){
""")


def _checkout(v):
    s = v
    for e, y in zip(ESKI_C, YENI_C):
        assert s.count(e) == 1, 'DUR: capa tek degil (%d): %s' % (s.count(e), e[:70])
        s = s.replace(e, y, 1)
    # ---- KAPILAR ----
    for t in ('data-vco-obf-chk', 'data-vco-obf-ac', 'data-vco-obf', 'data-vco-onay',
              "render 'via-obf-metin', sepet: 'canli'", 'data-obf-sepet', 'data-obf-toplam',
              'data-obf-odeme', 'OBF-20261213'):
        assert t in s, 'DUR: eksik: %s' % t
    # BEŞ ödeme yolunun hepsinde kapı var; yan sütun düğmesi ayrıca.
    assert s.count('if(!obfOnayli())') == 5, 'DUR: odeme yolu kapisi 5 degil: %d' % s.count('if(!obfOnayli())')
    assert s.count('if(ok && !obfOnayli())') == 1, 'DUR: CTA kapisi yok'
    # Kapı ödeme çağrısından ÖNCE (yalnız "var" demek yetmez).
    for ad, cagri in (('hkOde', '/api/v1/payment/halkode/initialize'),
                      ('startPayment', '/api/v1/payment/iyzico/initialize'),
                      ('startPaymentPaytr', '/api/v1/payment/paytr/initialize'),
                      ('submitHavale', '/api/v1/payment/havale/create'),
                      ('submitCod', '/api/v1/payment/cod/create')):
        g = s.index('function ' + ad + '(')
        k = s.index('obfOnayli()', g)
        c = s.index(cagri, g)
        assert k < c, 'DUR: %s icinde kapi cagridan SONRA' % ad
    # Onay kanıtı yüke ve sepet niteliklerine giriyor.
    assert "obf_onay: obfOnayli() ? '1' : '0'" in s, 'DUR: yukte obf_onay yok'
    assert '_tr_obf_onay' in s, 'DUR: sepet niteliginde obf yok'
    # ÖDEME AKIŞI DEĞİŞMEDİ: imza/sağlayıcı/taslak yolundaki parçalar duruyor.
    for t in ('/api/v1/payment/halkode/initialize', 'document.write(data.form_html)',
              'kuponReddedildi', 'saveAttrs().then', 'hkTaksitSorgu', 'renderHalkodeForm',
              'viaMetaInitiateCheckout', 'vmTesekkureGit', 'clearCartAfterOrder'):
        assert t in s, 'DUR: odeme akisindan parca dusmus: %s' % t
    # Schema DEĞİŞMEDİ.
    assert s[s.index('{% schema %}'):] == v[v.index('{% schema %}'):], 'DUR: schema degismis'
    # Bu yamanın EKLEDİĞİ satırlarda yasak ifade yok (temanın ESKİ dizeleri konu dışı).
    yeni_metin = '\n'.join(YENI_C)
    for yasak in ('info@', 'viahomedecor', 'kampanya koşul', 'eşiği aş'):
        assert yasak not in yeni_metin, 'DUR: yasak ifade eklenmis: %s' % yasak
    return s


def uygula(ad, metin):
    # Surucu METIN verir, METIN bekler (bas.py sozlesmesi; 996136 ile ayni).
    assert isinstance(metin, str), 'DUR: uygula metin bekler'
    assert '\r' not in metin, 'DUR: CR var'
    if ad == LEGAL:
        return _legal(metin)
    if ad == CHECKOUT:
        return _checkout(metin)
    raise AssertionError('DUR: beklenmeyen dosya: %s' % ad)


# -- Surucu sozlesmesi (bas.py bunlari cagirir) -------------------------------
# 996136 paketindekiyle BIREBIR ayni: okurken satir sonlari normallesir, yazarken
# CR kapisi vardir (tema dosyalari LF olmak ZORUNDA; CRLF md5'i kaydirir).
def oku(y):
    b = open(y, 'rb').read()
    return b.replace(b'\r\n', b'\n').replace(b'\r', b'\n').decode('utf-8')


def yaz(y, s):
    if '\r' in s:
        raise SystemExit('DUR: CR iceren icerik yazilamaz: ' + y)
    open(y, 'wb').write(s.encode('utf-8'))
