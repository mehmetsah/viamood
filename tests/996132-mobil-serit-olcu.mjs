// #996132 — URUN DETAYDA ALT NAV GIZLENIR + CEREZ BANDI CAKISMASI · CIVI
//
// KAPSAM (Yunus, 2 Ara duzeltmesi): yalniz alt nav gizlenir, serit ekranin altina
// iner, cerez bandi seridin ustune alinir, #wa-fab YERINDE KALIR (yalniz konumu
// seridin/bandin ustune alinir). Seride WhatsApp EKLENMEZ, seridin tasarimi DEGISMEZ.
//
// Iki bolum, HICBIRINDE AG ERISIMI YOK:
//   A · paket butunlugu (yalniz dosya okuma)
//   B · gercek kaskad + vurus sinamasi (Playwright, route-fulfill ile SENTETIK sayfa)
//
// B'nin sentetik sayfasi uydurma DEGIL: DOM iskeleti 2 Ara'da canli urun sayfasinda
// olculen yapinin aynisi (serit cocuklari, cerez bandi, alt nav, #wa-fab), CSS ise
// REFERANS/kaskad-alinti.css (canli via-mobile-app.css / via-cookie-consent.liquid /
// via-mobile-bottom-nav.liquid / whatsapp-sticky.liquid alintilari) + paketin ONCESI
// ya da SONRASI via-product-overrides.css'i AYNI SIRADA yukleniyor. Boylece kapi,
// canlidaki cakismanin kendisini olcuyor.
//
// Kullanim:  node tests/996132-mobil-serit-olcu.mjs [--bolum=A|B]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const require_ = createRequire('file:///C:/Projeler/viamood/package.json');
const KOK = 'C:/Projeler/viamood';
const P = path.join(KOK, 'tema-yamalari/996132-mobil-serit');
const CSS = 'assets/via-product-overrides.css';
const LIQ = 'sections/product-information.liquid';

let gecen = 0, kalan = [];
const ok = (ad, kosul, ek = '') => {
  if (kosul) { gecen++; console.log('  ok  ' + ad + (ek ? '  (' + ek + ')' : '')); }
  else { kalan.push(ad + (ek ? '  (' + ek + ')' : '')); console.log('  !!  ' + ad + (ek ? '  (' + ek + ')' : '')); }
};
const esit = (ad, a, b) => ok(ad, a === b, JSON.stringify(a) + (a === b ? '' : ' != ' + JSON.stringify(b)));
const okuUtf = (y) => Buffer.from(readFileSync(y)).toString('utf8').replace(/\r\n/g, '\n');
const md5 = (y) => createHash('md5').update(readFileSync(y)).digest('hex');
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const say = (s, a) => s.split(a).length - 1;
const dosya = (kl, k) => path.join(P, kl, k.replace(/\//g, '__'));
const dilim = (x, a, b) => { const i = x.indexOf(a); return x.slice(i, x.indexOf(b, i) + b.length); };

const BOLUM = (process.argv.find((a) => a.startsWith('--bolum=')) || '').split('=')[1] || 'AB';
const M = JSON.parse(okuUtf(path.join(P, 'md5.json')));

// ===================== A · PAKET BUTUNLUGU =====================
if (BOLUM.includes('A')) {
  console.log('\n=== A · paket butunlugu ===');
  const o = { [CSS]: okuUtf(dosya('ONCESI', CSS)), [LIQ]: okuUtf(dosya('ONCESI', LIQ)) };
  const s = { [CSS]: okuUtf(dosya('SONRASI', CSS)), [LIQ]: okuUtf(dosya('SONRASI', LIQ)) };

  for (const k of [CSS, LIQ]) {
    esit('md5 ONCESI ' + k, md5(dosya('ONCESI', k)), M[k].once);
    esit('md5 SONRASI ' + k, md5(dosya('SONRASI', k)), M[k].sonra);
    ok('CR yok ONCESI ' + k, !o[k].includes('\r'));
    ok('CR yok SONRASI ' + k, !s[k].includes('\r'));
    ok('LF ile bitiyor ' + k, s[k].endsWith('\n'));
  }

  // --- CSS: yalniz SONA eklendi, mevcut hicbir bayt degismedi ---
  ok('CSS: SONRASI, ONCESI ile BASLIYOR (tek bayt degismedi)', s[CSS].startsWith(o[CSS]));
  const BLOK = s[CSS].slice(o[CSS].length);
  esit('CSS: eklenen blok uzunlugu = fark', BLOK.length, s[CSS].length - o[CSS].length);
  ok('CSS: 996126 (>=750px) blogu bayt bayt duruyor',
    s[CSS].includes('/* ── #996126 · ayse:888 · YALNIZ MASAÜSTÜ'));
  ok('CSS: 996129 kurali bozulmadi', s[CSS].includes('.add-to-cart__added { pointer-events: none; }'));
  esit('CSS: @media sayisi +2', say(s[CSS], '@media') - say(o[CSS], '@media'), 2);
  esit('CSS: !important +' + say(BLOK, '!important'),
    say(s[CSS], '!important') - say(o[CSS], '!important'), say(BLOK, '!important'));
  const renk = (x) => [...new Set((yorumsuz(x).match(/#[0-9a-fA-F]{3,6}\b/g) || []).map((v) => v.toLowerCase()))].sort().join(',');
  esit('CSS: renk kumesi DEGISMEDI (yorumsuz)', renk(s[CSS]), renk(o[CSS]));
  const yo = yorumsuz(o[CSS]), ys = yorumsuz(s[CSS]);
  for (const [ad, n] of [['#vm-cookie', 2], ['nav.vm-bottom-nav', 1], ['#wa-fab', 1],
    ['.vm-search', 1], ['--vm-serit-ust', 4], ['--vm-bant-ust', 1], ['data-stuck', 4],
    ['display: none !important', 1], ['body:has(', 8], ['.sticky-add-to-cart__bar', 5],
    ['padding-bottom', 2]])
    esit('CSS(yorumsuz): ' + ad + ' +' + n, say(ys, ad) - say(yo, ad), n);

  // --- KAPSAM KAPILARI (Yunus, 2 Ara duzeltmesi) ---
  for (const yasak of ['.via-wa-serit', 'grid-template-areas', 'wa.me',
    '#wa-fab { display: none', 'vks-satir'])
    ok('CSS KAPSAM: «' + yasak + '» YOK', !BLOK.includes(yasak));
  ok('CSS KAPSAM: #wa-fab GIZLENMIYOR, yalniz konumu degisiyor',
    /#wa-fab \{ bottom: calc\(max\(var\(--vm-serit-ust/.test(BLOK)
    && !/#wa-fab[^}]*display/.test(yorumsuz(BLOK)));
  ok('CSS KAPSAM: #wa-fab hem seridin hem BANDIN ustune aliniyor',
    BLOK.includes('max(var(--vm-serit-ust, 114px), var(--vm-bant-ust, 0px)) + 12px'));
  // SERIDIN GORUNURLUK DAVRANISI DEGISMEZ (Yunus, 2 Ara — «her zaman gorunur» IPTAL):
  // serit bugunku gibi sayfa ici dugmeler ekrandan cikinca cikar.
  for (const yasak of ['opacity', 'transform', 'pointer-events', 'visibility', 'animation', 'transition'])
    ok('CSS KAPSAM: serit gorunurluk ozelligi «' + yasak + '» YOK', !yorumsuz(BLOK).includes(yasak));
  // SERIDIN TASARIMINA DOKUNULMADI — butun bildirimler ayristirilir
  const IZIN = ['bottom', 'display', 'padding-bottom'];
  const ozellikler = [...new Set([...yorumsuz(BLOK).matchAll(/\{([^{}]*)\}/g)]
    .flatMap((m) => m[1].split(';').map((x) => x.split(':')[0].trim()).filter(Boolean)))].sort();
  esit('CSS: eklenen blokta YALNIZ konum ozellikleri var',
    ozellikler.join(','), IZIN.join(','));
  // SERIT YOKKEN alt bosluk 0, VARKEN olculen bant -> iki ayri kural, ikincisi daha ozgul
  ok('CSS: serit YOKKEN body alt bosluk 0',
    BLOK.includes('sticky-add-to-cart[data-variant-available="true"]) { padding-bottom: 0 !important; }'));
  ok('CSS: serit VARKEN body alt bosluk = olculen bant',
    BLOK.includes('.sticky-add-to-cart__bar[data-stuck="true"]) { padding-bottom: var(--vm-serit-ust, 114px) !important; }'));
  esit('CSS: data-stuck kapili kurallarin HEPSI stok kosulunu da tasiyor',
    say(BLOK, 'sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]'),
    say(BLOK, '.sticky-add-to-cart__bar[data-stuck="true"]'));
  for (const ad of ['#vm-cookie', '#wa-fab'])
    ok('CSS: ' + ad + ' kurali YALNIZ serit varken (data-stuck kapisi)',
      BLOK.includes('.sticky-add-to-cart__bar[data-stuck="true"]) ' + ad + ' {'));
  ok('CSS: alt nav kurali `urun detay + serit var` kosuluna bagli',
    BLOK.includes('body:has(main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]) nav.vm-bottom-nav { display: none !important; }'));
  ok('CSS: masaustu kurali YALNIZ cerez bandi (serit yapisikken)',
    BLOK.includes('@media (min-width: 750px) {\n  body:has(main[data-template^="product"] '
      + 'sticky-add-to-cart[data-variant-available="true"] .sticky-add-to-cart__bar[data-stuck="true"]) #vm-cookie {'));
}

// ===================== A2 · LIQUID KAPILARI =====================
if (BOLUM.includes('A')) {
  console.log('\n=== A2 · liquid kapilari ===');
  const o = okuUtf(dosya('ONCESI', LIQ)), s = okuUtf(dosya('SONRASI', LIQ));
  for (const [ad, a, b] of [['schema', '{% schema %}', '{% endschema %}'],
    ['stylesheet', '{% stylesheet %}', '{% endstylesheet %}'],
    ['ld+json', '<script type="application/ld+json">', '</script>']])
    ok('LIQ: ' + ad + ' bolumu BAYT BAYT ayni', dilim(o, a, b) === dilim(s, a, b));

  // SERIDIN MARKUP'I BAYT BAYT AYNI — «seridin tasarimi degismesin» kapisinin ta kendisi
  ok('LIQ: <sticky-add-to-cart> … </sticky-add-to-cart> BAYT BAYT ayni',
    dilim(o, '<sticky-add-to-cart', '</sticky-add-to-cart>') ===
    dilim(s, '<sticky-add-to-cart', '</sticky-add-to-cart>'));

  for (const imza of ['<sticky-add-to-cart', '</sticky-add-to-cart>', 'data-variant-available',
    'ref="stickyBar"', 'data-stuck="false"', 'ref="addToCartButton"',
    'on:click="/handleAddToCartClick"', 'data-via-hemen-al', 'add-to-cart__added',
    "{% render 'via-kargo-sayaci', kip: 'satir' %}", 'sticky-add-to-cart__image',
    'sticky-add-to-cart__info', 'sticky-add-to-cart__price', 'sticky-add-to-cart__hemen',
    'sticky-add-to-cart__button', 'vks-satir'])
    esit('LIQ: korunan imza ' + imza, say(s, imza), say(o, imza));

  // --- KAPSAM KAPILARI: WhatsApp capasi bu surumde YOK ---
  for (const yasak of ['via-wa-serit', 'data-via-wa', 'wa.me', 'data-wa-phone', '<svg'])
    esit('LIQ KAPSAM: «' + yasak + '» eklenmedi', say(s, yasak), say(o, yasak));

  for (const [ad, n] of [['--vm-serit-ust', 1], ['--vm-bant-ust', 1], ['__viaSeritMobil', 2],
    ['sticky-add-to-cart__bar', 1], ['ResizeObserver', 4], ['MutationObserver', 4],
    ['vm-cookie', 2], ['data-via-serit-izleniyor', 2]])
    esit('LIQ: eklenen ' + ad + ' +' + n, say(s, ad) - say(o, ad), n);
  esit('LIQ: <script> +1', say(s, '<script') - say(o, '<script'), 1);

  // --- NUMARA KAPISI: «WhatsApp numarasi yeni YAZILMAZ» (Yunus, 2 Ara) ---
  const uzun = (x) => [...new Set(x.match(/(?<!\d)\d{7,}(?!\d)/g) || [])];
  esit('LIQ: yamada YENI uzun rakam dizisi yok',
    uzun(s).filter((v) => !uzun(o).includes(v)).length, 0);
  esit('CSS: yamada YENI uzun rakam dizisi yok',
    uzun(okuUtf(dosya('SONRASI', CSS))).filter((v) => !uzun(okuUtf(dosya('ONCESI', CSS))).includes(v)).length, 0);

  // --- BETIK: YALNIZ OLCER; ag/olay/depolama/DOM yazimi yok ---
  const bet = dilim(s, '{%- comment -%} #996132', '</script>');
  for (const yasak of ['fetch(', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'fbq(',
    'gtag(', 'dataLayer', 'document.write', 'innerHTML', 'eval(', 'location.href',
    '.click()', 'cart/add', 'preventDefault', 'removeChild', 'appendChild'])
    ok('LIQ betik: ' + yasak + ' YOK', !bet.includes(yasak));
  esit('LIQ betik: tam 2 setProperty (serit + bant)', say(bet, 'setProperty'), 2);
  ok('LIQ betik: olculen deger offsetHeight + hesaplanan alt bosluk',
    bet.includes('el.offsetHeight') && bet.includes("parseFloat(c.bottom)"));
  ok('LIQ betik: getBoundingClientRect KULLANILMIYOR (serit gizliyken ekran disinda)',
    !yorumsuz(bet).includes('getBoundingClientRect'));
  ok('LIQ betik: bant GIZLIYKEN 0 yazilir',
    bet.includes("c.display === 'none'") && bet.includes("c.visibility === 'hidden'")
    && bet.includes('parseFloat(window.getComputedStyle(k).opacity) === 0'));
  ok('LIQ betik: tek atislik bayrak', bet.includes('if (window.__viaSeritMobil) return;'));
  // Cerez bandi belgenin SONUNDA render ediliyor -> belge sonu beklenmek ZORUNDA
  esit('LIQ betik: DOMContentLoaded bekliyor', say(bet, 'DOMContentLoaded'), 1);
  ok('LIQ betik: yukleme sonunda yeniden olculur', bet.includes("window.addEventListener('load'"));
  ok('LIQ betik: bant izleniyor (gorunurlugu degisince yeniden olcer)',
    bet.includes("attributeFilter: ['class', 'style', 'hidden']"));

  // --- YAMA IKINCI KEZ UYGULANAMAZ ---
  ok('SONRASI CSS zaten-basili isareti tasiyor', okuUtf(dosya('SONRASI', CSS)).includes('#996132'));
  ok('SONRASI LIQ zaten-basili isareti tasiyor', s.includes('#996132'));
}

// ===================== B · GERCEK KASKAD + VURUS SINAMASI =====================
const SENTETIK_CSS_DEGISKENLERI = `:root{
  --padding-sm:12px; --padding-lg:12px; --gap-md:12px; --margin-3xs:4px;
  --height-buy-buttons:52px; --layer-sticky:8; --shadow-popover:0 2px 8px #0002;
  --color-background:#fff; --style-border-radius-buttons-primary:10px;
  --font-paragraph--size:14px; --font-paragraph-small--size:16px;
  --empire-ink-soft:#14201d; --empire-bg:#fff; --empire-orange:#f25334;
  --ease-out-quad:ease-out;
}
*{box-sizing:border-box} html,body{margin:0}
body{min-height:3000px;font-family:sans-serif}`;

function sentetikSayfa({ sablon = 'product', mevcut = true, kip = 'SONRASI',
                         bant = true, stuck = true } = {}) {
  const liqS = okuUtf(dosya('SONRASI', LIQ));
  // bolum stylesheet'i (iki surumde de BAYT BAYT ayni — A2 kapisi bunu dogruladi)
  const bolumCss = dilim(liqS, '{% stylesheet %}', '{% endstylesheet %}')
    .replace('{% stylesheet %}', '').replace('{% endstylesheet %}', '');
  const refCss = okuUtf(path.join(P, 'REFERANS/kaskad-alinti.css'));
  // cerez bandi markup'i REFERANS'tan: metin uzunlugu bandin YUKSEKLIGINI belirler,
  // cakisma olcumu de yukseklige bagli -> kisaltilmaz.
  const bandHam = okuUtf(path.join(P, 'REFERANS/cerez-bandi-markup.html'));
  const bandMarkup = bant
    ? bandHam.slice(bandHam.indexOf('-->') + 4).replace('id="vm-cookie"', 'id="vm-cookie" class="is-on"')
    : '';
  const paketCss = okuUtf(dosya(kip, CSS));
  // Betik SONRASI liquid'den SOKULUR (uydurulmaz)
  const betik = dilim(liqS, '    (function () {\n      if (window.__viaSeritMobil)', '    })();');
  // #wa-fab: canlidaki yapinin aynisi (whatsapp-sticky.liquid:13-16). Numara YAZILMAZ.
  const fab = '<div class="wa-fab" id="wa-fab" data-wa-phone="TESTNUMARA">' +
    '<button type="button" class="wa-fab__main"><span class="wa-fab__icon"></span></button></div>';
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${SENTETIK_CSS_DEGISKENLERI}</style>
<style>${bolumCss}</style>
<style>${refCss}</style>
<style>${paketCss}</style>
</head><body>
<main class="content-for-layout" data-template="${sablon}">
  <sticky-add-to-cart class="sticky-add-to-cart" data-variant-available="${mevcut}" data-product-id="1">
    <div class="sticky-add-to-cart__bar color-scheme-1" data-stuck="${stuck}" ref="stickyBar" role="region">
      <div class="vks-satir"><span class="vks-satir__metin">3 saat 12 dk icinde siparis verirseniz bugun kargoda</span></div>
      <div class="sticky-add-to-cart__image"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" width="52" height="52" class="sticky-add-to-cart__image-img"></div>
      <div class="sticky-add-to-cart__info" data-has-image="true" data-singleton="true"><span class="sticky-add-to-cart__title">Etiketli 18'li Antrasit Ekonomik Kirilmaz Saklama Kabi Seti</span></div>
      <div class="sticky-add-to-cart__price"><span class="price">490,00TL</span></div>
      <button type="button" class="sticky-add-to-cart__hemen via-hemen-al" data-via-hemen-al>Hemen al</button>
      <button type="button" class="sticky-add-to-cart__button add-to-cart-button button" ref="addToCartButton">
        <span class="add-to-cart-text"><span class="add-to-cart-text__content"><span>Sepete ekle</span></span></span>
        <span class="add-to-cart__added"><span class="svg-wrapper add-to-cart__added-icon"></span></span>
      </button>
    </div>
  </sticky-add-to-cart>
  <div style="height:2400px"></div>
${kip === 'SONRASI' ? '<script>' + betik + '</script>' : ''}
</main>
<nav class="vm-bottom-nav"><a class="vm-bottom-nav__item" href="/">Ana</a><a class="vm-bottom-nav__item" href="/search">Ara</a></nav>
<div class="vm-search" id="vm-search" hidden><div class="vm-search__bar">ara</div></div>
${fab}
${bandMarkup}
</body></html>`;
}

if (BOLUM.includes('B')) {
  console.log('\n=== B · sentetik sayfada gercek kaskad (AG YOK) ===');
  const { chromium } = require_('playwright');
  const t = await chromium.launch({ channel: 'chrome' });

  const olc = async (sec, w) => {
    const ctx = await t.newContext({ viewport: { width: w, height: 844 }, isMobile: w <= 749, hasTouch: w <= 749 });
    await ctx.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: sentetikSayfa(sec) }));
    const sf = await ctx.newPage();
    await sf.goto('https://sentetik.test/olcum', { waitUntil: 'load' });
    await sf.waitForTimeout(250);
    const d = await sf.evaluate(() => {
      const g = (s) => { const el = document.querySelector(s); if (!el) return null;
        const b = el.getBoundingClientRect(), c = getComputedStyle(el);
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: c.bottom, disp: c.display }; };
      const vur = (s) => { const el = document.querySelector(s); if (!el) return 'OGE YOK';
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) return 'GIZLI';
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'EKRAN DISI';
        const u = document.elementsFromPoint(x, y)[0];
        if (!u) return 'BOS';
        const ad = u.tagName.toLowerCase() + (u.id ? '#' + u.id : '') +
          (typeof u.className === 'string' && u.className ? '.' + u.className.trim().split(/\s+/)[0] : '');
        const kap = u.closest('a,button');
        return { ust: ad, icinde: el === u || el.contains(u), ayniDugme: kap === el.closest('a,button') }; };
      const kirp = (s) => { const el = document.querySelector(s); return el ? el.scrollWidth - el.clientWidth : null; };
      // iki dikdortgen kesisiyor mu (ortusme kanitinin ta kendisi)
      const kesisme = (a, b) => {
        if (!a || !b || !a.w || !b.w) return null;
        const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        return x * y;
      };
      const serit = g('.sticky-add-to-cart__bar'), cookie = g('#vm-cookie'), fab = g('#wa-fab');
      return {
        serit, cookie, fab,
        gorsel: g('.sticky-add-to-cart__image'), bilgi: g('.sticky-add-to-cart__info'),
        fiyat: g('.sticky-add-to-cart__price'), hemen: g('.sticky-add-to-cart__hemen'),
        sepet: g('.sticky-add-to-cart__button'), kargo: g('.vks-satir'),
        nav: g('nav.vm-bottom-nav'), arama: g('.vm-search'),
        navGorunur: !!(document.querySelector('nav.vm-bottom-nav') && getComputedStyle(document.querySelector('nav.vm-bottom-nav')).display !== 'none'),
        fabGorunur: !!(document.querySelector('#wa-fab') && getComputedStyle(document.querySelector('#wa-fab')).display !== 'none'),
        fabBicim: (() => { const e = document.querySelector('.wa-fab__main'); if (!e) return null;
          const c = getComputedStyle(e), b = e.getBoundingClientRect();
          return { w: Math.round(b.width), h: Math.round(b.height), r: c.borderRadius, bg: c.backgroundColor }; })(),
        fabSeritKesisme: kesisme(fab, serit),
        fabBantKesisme: kesisme(fab, cookie),
        bodyPb: getComputedStyle(document.body).paddingBottom,
        seritUst: getComputedStyle(document.documentElement).getPropertyValue('--vm-serit-ust').trim() || '(yok)',
        bantUst: getComputedStyle(document.documentElement).getPropertyValue('--vm-bant-ust').trim() || '(yok)',
        VURUS_sepet: vur('.sticky-add-to-cart__button'), VURUS_hemen: vur('.sticky-add-to-cart__hemen'),
        VURUS_fab: vur('.wa-fab__main'), VURUS_kabul: vur('.vm-cc-accept'),
        fiyatKirpma: kirp('.sticky-add-to-cart__price'), tasma: document.documentElement.scrollWidth - innerWidth,
        vpH: innerHeight,
        seritOpak: (() => { const e = document.querySelector('.sticky-add-to-cart__bar');
          return e ? parseFloat(getComputedStyle(e).opacity) : null; })(),
        seritCevrim: (() => { const e = document.querySelector('.sticky-add-to-cart__bar');
          return e ? getComputedStyle(e).transform : null; })(),
      };
    });
    await ctx.close();
    return d;
  };

  // --- B1 · ZORUNLU ALT IS: cerez bandi acikken serit dugmeleri tiklanabilir mi ---
  console.log('\n-- B1 · SERIT GORUNURKEN (data-stuck=true) + bant ACIKKEN vurus hedefi --');
  for (const w of [320, 360, 390, 430, 749, 1280]) {
    const o = await olc({ kip: 'ONCESI' }, w);
    const s = await olc({ kip: 'SONRASI' }, w);
    // «Sepete ekle» YALNIZ <=600px'te kapaniyor: cerez bandi orada bottom:72px'e
    // ciktigi icin (via-cookie-consent.liquid:10) seridin uzerine biniyor. 601-749'da
    // bant 16px'te ve seritten dar oldugu icin sag uctaki sepet dugmesi aciktir —
    // 2 Ara canli olcumu de 749px'te `span.add-to-cart-text` dondurmustu.
    // «Hemen al» ise ORTADA oldugu icin 1280 dahil TUM genisliklerde kapaniyordu.
    if (w <= 600)
      ok(`B1 ${w}px ONCESI: «Sepete ekle» merkezi BANDIN kabul dugmesinde (negatif kanit)`,
        o.VURUS_sepet.ust === 'button#vmCcAccept.vm-cc-accept', JSON.stringify(o.VURUS_sepet));
    else if (w <= 749)
      ok(`B1 ${w}px ONCESI: «Sepete ekle» acik (bant 16px'te ve daha dar) — canli olcumle ayni`,
        o.VURUS_sepet.icinde === true, JSON.stringify(o.VURUS_sepet));
    ok(`B1 ${w}px ONCESI: «Hemen al» merkezi BANDIN altinda (negatif kanit)`,
      !o.VURUS_hemen.icinde, JSON.stringify(o.VURUS_hemen));
    ok(`B1 ${w}px SONRASI: «Sepete ekle» vurusu DUGMENIN ICINDE`,
      s.VURUS_sepet.icinde === true && s.VURUS_sepet.ayniDugme === true, JSON.stringify(s.VURUS_sepet));
    ok(`B1 ${w}px SONRASI: «Hemen al» vurusu DUGMENIN ICINDE`,
      s.VURUS_hemen.icinde === true, JSON.stringify(s.VURUS_hemen));
    ok(`B1 ${w}px SONRASI: bandin «Kabul Et»i HALA tiklanabilir`,
      s.VURUS_kabul.icinde === true, JSON.stringify(s.VURUS_kabul));
    ok(`B1 ${w}px SONRASI: #wa-fab GORUNUR ve kendi vurusunu aliyor`,
      s.fabGorunur === true && s.VURUS_fab.icinde === true, JSON.stringify(s.VURUS_fab));
    esit(`B1 ${w}px SONRASI: #wa-fab seridi ORTMUYOR (kesisme alani 0)`, s.fabSeritKesisme, 0);
    esit(`B1 ${w}px SONRASI: #wa-fab cerez bandini ORTMUYOR (kesisme alani 0)`, s.fabBantKesisme, 0);
    esit(`B1 ${w}px SONRASI: fiyat kirpilmasi 0`, s.fiyatKirpma, 0);
    ok(`B1 ${w}px SONRASI: yatay tasma yok`, s.tasma <= 0, String(s.tasma));
    // SERIDIN TASARIMI DEGISMEDI: ONCESI'ndeki kutular (yerlesim disinda) birebir
    for (const k of ['gorsel', 'bilgi', 'fiyat', 'hemen', 'sepet', 'kargo'])
      esit(`B1 ${w}px serit kutusu «${k}» ONCESI ile AYNI OLCUDE`,
        s[k] && `${s[k].w}x${s[k].h}`, o[k] && `${o[k].w}x${o[k].h}`);
  }
  globalThis.__olc = olc;
  globalThis.__t = t;
}

if (BOLUM.includes('B')) {
  const olc = globalThis.__olc, t = globalThis.__t;

  // --- B2 · alt nav yalniz URUN DETAYDA ve yalniz SERIT VARKEN gizlenir ---
  console.log('\n-- B2 · nav / #wa-fab / .vm-search / body ve negatif kanitlar (390px) --');
  const u = await olc({ kip: 'SONRASI' }, 390);
  const uO = await olc({ kip: 'ONCESI' }, 390);
  ok('B2 ONCESI: alt nav GORUNUR (negatif kanit)', uO.navGorunur);
  ok('B2 SONRASI: alt nav urun detayda GIZLI', !u.navGorunur);
  ok('B2 ONCESI: #wa-fab gorunur', uO.fabGorunur);
  ok('B2 SONRASI: #wa-fab HALA GORUNUR (kapsam duzeltmesi)', u.fabGorunur);
  esit('B2 SONRASI: #wa-fab bicimi ONCESI ile BIREBIR ayni',
    JSON.stringify(u.fabBicim), JSON.stringify(uO.fabBicim));
  esit('B2 SONRASI: serit alt bosluga oturdu (bottom)', u.serit.bottom, '0px');
  esit('B2 ONCESI: serit nav yuzunden 64px yukarida', uO.serit.bottom, '64px');
  esit('B2 ONCESI: body alt bosluk nav icin sabit 70px', uO.bodyPb, '70px');
  esit('B2 SONRASI: body alt bosluk = olculen serit bandi (arada bosluk yok)', u.bodyPb, u.seritUst);
  ok('B2 SONRASI: --vm-serit-ust betik tarafindan YAZILDI', /^\d+px$/.test(u.seritUst), u.seritUst);
  ok('B2 SONRASI: --vm-bant-ust betik tarafindan YAZILDI', /^\d+px$/.test(u.bantUst), u.bantUst);
  esit('B2 SONRASI: cerez bandi = serit bandi + 12px',
    u.cookie.bottom, parseInt(u.seritUst, 10) + 12 + 'px');
  esit('B2 ONCESI: .vm-search overlay nav icin 64px yukarida', uO.arama.bottom, '64px');
  esit('B2 SONRASI: .vm-search overlay alt bosluk 0', u.arama.bottom, '0px');
  // KOLEKSIYON sayfasi: hicbir kural uygulanmamali
  const kol = await olc({ kip: 'SONRASI', sablon: 'collection' }, 390);
  ok('B2 negatif: KOLEKSIYON sayfasinda alt nav YERINDE', kol.navGorunur);
  ok('B2 negatif: KOLEKSIYON sayfasinda #wa-fab YERINDE', kol.fabGorunur);
  // Koleksiyonda #wa-fab'in yeri temanin KENDI kuralindan gelir (via-mobile-app.css:1118,
  // serit DOM'da ve data-stuck="true" -> 200px). Kapi: paket onu DEGISTIRMEMELI.
  const kolO = await olc({ kip: 'ONCESI', sablon: 'collection' }, 390);
  esit('B2 negatif: KOLEKSIYON #wa-fab yeri ONCESI ile AYNI', kol.fab.bottom, kolO.fab.bottom);
  esit('B2 negatif: KOLEKSIYON serit yeri ONCESI ile AYNI', kol.serit.bottom, kolO.serit.bottom);
  esit('B2 negatif: KOLEKSIYON body alt bosluk 70px (degismedi)', kol.bodyPb, '70px');
  // TUKENMIS varyant: serit yoksa nav gizlenmez
  const tuk = await olc({ kip: 'SONRASI', mevcut: false }, 390);
  ok('B2 negatif: TUKENMIS varyantta alt nav YERINDE (altta gezinme kalmali)', tuk.navGorunur);
  // data-stuck="true" olsa bile: serit display:none, olculen bant 0 -> kural stok
  // kosulunu tasimasaydi alt bosluk 0'a duser, nav icerigin ustune binerdi.
  esit('B2 negatif: TUKENMIS varyantta body alt bosluk 70px (nav icin)', tuk.bodyPb, '70px');
  const tukY = await olc({ kip: 'SONRASI', mevcut: false, stuck: false }, 390);
  esit('B2 negatif: TUKENMIS + serit yokken de body alt bosluk 70px', tukY.bodyPb, '70px');
  ok('B2 negatif: TUKENMIS varyantta #wa-fab yerinde', tuk.fabGorunur);

  // --- B2b · SAYFA BASI: serit HENUZ CIKMAMISKEN (data-stuck="false") ---
  // Yunus, 2 Ara: «sserit bugunku gibi sayfa ici dugmeler ekrandan cikinca gorunsun;
  // gorunmedigi anda altta gereksiz bosluk kalmasin; bant ve balon eski yerinde dursun.»
  console.log('\n-- B2b · sayfa basi: serit yokken (390px) --');
  const y = await olc({ kip: 'SONRASI', stuck: false }, 390);
  const yO = await olc({ kip: 'ONCESI', stuck: false }, 390);
  esit('B2b SONRASI: serit GORUNMUYOR (opaklik 0 — temanin kendi davranisi)', y.seritOpak, 0);
  esit('B2b ONCESI: serit de gorunmuyordu (negatif kanit)', yO.seritOpak, 0);
  esit('B2b SONRASI: seridin gizleme cevrimi ONCESI ile AYNI', y.seritCevrim, yO.seritCevrim);
  esit('B2b serit CIKINCA opaklik 1 (gorunurluk ucusu bozulmadi)', u.seritOpak, 1);
  esit('B2b ONCESI serit cikinca da opaklik 1', uO.seritOpak, 1);
  ok('B2b SONRASI: alt nav urun detayda GIZLI (serit olmasa da)', !y.navGorunur);
  ok('B2b ONCESI: alt nav gorunurdu (negatif kanit)', yO.navGorunur);
  esit('B2b ONCESI: body alt bosluk 70px (nav icin)', yO.bodyPb, '70px');
  esit('B2b SONRASI: body alt bosluk 0 — GEREKSIZ BOSLUK YOK', y.bodyPb, '0px');
  esit('B2b SONRASI: cerez bandi BUGUNKU yerinde', y.cookie.bottom, yO.cookie.bottom);
  esit('B2b SONRASI: #wa-fab BUGUNKU yerinde', y.fab.bottom, yO.fab.bottom);
  ok('B2b SONRASI: bandin «Kabul Et»ı tiklanabilir', y.VURUS_kabul.icinde === true, JSON.stringify(y.VURUS_kabul));
  // Serit yokken #wa-fab'i bandin ustune temanin KENDI JS'i kaldiriyor
  // (whatsapp-sticky.liquid:273-290; sentetik sayfada o JS yok). Kapi bu yuzden
  // «paket durumu degistirmiyor»: olcumler ONCESI ile BIREBIR ayni olmali.
  esit('B2b SONRASI: #wa-fab vurusu ONCESI ile AYNI (paket karismiyor)',
    JSON.stringify(y.VURUS_fab), JSON.stringify(yO.VURUS_fab));
  esit('B2b SONRASI: #wa-fab/bant kesismesi ONCESI ile AYNI', y.fabBantKesisme, yO.fabBantKesisme);
  ok('B2b serit cikinca alt bosluk 0 → olculen serit bandi (icerik serit altinda kalmaz)',
    y.bodyPb === '0px' && u.bodyPb === u.seritUst && parseInt(u.seritUst, 10) > 100,
    y.bodyPb + ' -> ' + u.bodyPb);

  // --- B3 · #wa-fab konumu: serit + bant ustunde, bant kapaninca geri iner ---
  console.log('\n-- B3 · #wa-fab konumu (390px) --');
  esit('B3 bant ACIK: #wa-fab = bant ustu + 12px',
    u.fab.bottom, parseInt(u.bantUst, 10) + 12 + 'px');
  const bantsiz = await olc({ kip: 'SONRASI', bant: false }, 390);
  esit('B3 bant YOK: --vm-bant-ust 0px', bantsiz.bantUst, '0px');
  esit('B3 bant YOK: #wa-fab = serit ustu + 12px',
    bantsiz.fab.bottom, parseInt(bantsiz.seritUst, 10) + 12 + 'px');
  esit('B3 bant YOK: #wa-fab seridi ORTMUYOR', bantsiz.fabSeritKesisme, 0);
  ok('B3 bant YOK: #wa-fab bugunku 80px`in USTUNDE (serit 80px`i asiyor)',
    parseInt(bantsiz.fab.bottom, 10) > 80, bantsiz.fab.bottom);
  // Serit YOKKEN paket #wa-fab'a DOKUNMAZ: temanin kendi kurali gecerli (B2b olcuyor).
  esit('B3 serit YOKKEN #wa-fab temanin kendi yerinde (paket karismiyor)', y.fab.bottom, yO.fab.bottom);

  // --- B4 · MASAUSTU (1280px) birebir ayni: tek fark cerez bandinin yeri ---
  console.log('\n-- B4 · masaustu 1280px: 996126 cikisi korunuyor mu --');
  const mO = await olc({ kip: 'ONCESI' }, 1280);
  const mS = await olc({ kip: 'SONRASI' }, 1280);
  for (const k of ['serit', 'gorsel', 'bilgi', 'fiyat', 'hemen', 'sepet', 'kargo'])
    esit('B4 1280px ' + k + ' kutusu BIREBIR ayni', JSON.stringify(mS[k]), JSON.stringify(mO[k]));
  ok('B4 1280px #wa-fab YERINDE', mS.fabGorunur);
  esit('B4 1280px #wa-fab bugunku yerinde (20px, masaustunde kural yok)', mS.fab.bottom, mO.fab.bottom);
  esit('B4 1280px body alt bosluk degismedi', mS.bodyPb, mO.bodyPb);
  ok('B4 1280px TEK fark: cerez bandinin yeri',
    mS.cookie.bottom !== mO.cookie.bottom, mO.cookie.bottom + ' -> ' + mS.cookie.bottom);
  const mY = await olc({ kip: 'SONRASI', stuck: false }, 1280);
  const mYO = await olc({ kip: 'ONCESI', stuck: false }, 1280);
  esit('B4 1280px serit YAPISIK DEGILSE bant bugunku yerinde kalir', mY.cookie.bottom, mYO.cookie.bottom);
  esit('B4 1280px serit YAPISIK DEGILSE #wa-fab bugunku yerinde', mY.fab.bottom, mYO.fab.bottom);
  esit('B4 1280px serit YAPISIK DEGILSE body alt bosluk degismedi', mY.bodyPb, mYO.bodyPb);

  await t.close();
}

console.log('\n================ SONUC ================');
console.log('gecen: ' + gecen + ' | kalan: ' + kalan.length);
if (kalan.length) { kalan.forEach((x) => console.log('  !! ' + x)); process.exit(1); }
console.log('HEPSI YESIL');
