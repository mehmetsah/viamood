// #996134 — MOBILDE SABIT SERIT SAYFA BASINDAN ITIBAREN ACIK · OLCU CIVISI
//
// Iki bolum:
//   A · paket butunlugu (dosya okuma, AG YOK)
//   B · gercek kaskad + vurus sinamasi (Playwright, route-fulfill ile SENTETIK sayfa)
//
// Sentetik sayfa 996132'nin duzeneginden KOPYA: bolum stylesheet'i 996132'nin SONRASI
// liquid'inden, cevre kurallari 996132/REFERANS/kaskad-alinti.css'ten okunur. O pakete
// YAZILMAZ; md5'leri 996132/md5.json ile sinanir, degisirse bu civi DURUR.
//
// Kosum:  node tests/996134-serit-hep-acik-olcu.mjs [--bolum=A|B|AB]
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';

const require_ = createRequire('file:///C:/Projeler/viamood/package.json');
const KOK = 'C:/Projeler/viamood';
const P = path.join(KOK, 'tema-yamalari/996134-serit-hep-acik');
const P132 = path.join(KOK, 'tema-yamalari/996132-mobil-serit');
const CSS = 'assets/via-product-overrides.css';
const LIQ = 'sections/product-information.liquid';

let gecti = 0; const kalan = [];
const ok = (ad, kosul, ek = '') => {
  if (kosul) { gecti++; } else { kalan.push(ad + (ek ? '  <- ' + ek : '')); console.log('  KALDI  ' + ad + (ek ? '  <- ' + ek : '')); }
};
const esit = (ad, a, b) => ok(ad, a === b, JSON.stringify(a) + (a === b ? '' : ' != ' + JSON.stringify(b)));
const okuUtf = (y) => Buffer.from(readFileSync(y)).toString('utf8').replace(/\r\n/g, '\n');
const md5 = (y) => createHash('md5').update(readFileSync(y)).digest('hex');
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const say = (s, a) => s.split(a).length - 1;
const dosya = (kl, k) => path.join(P, kl, k.replace(/\//g, '__'));
const dosya132 = (kl, k) => path.join(P132, kl, k.replace(/\//g, '__'));
const dilim = (x, a, b) => { const i = x.indexOf(a); return x.slice(i, x.indexOf(b, i) + b.length); };

const BOLUM = (process.argv.find((a) => a.startsWith('--bolum=')) || '').split('=')[1] || 'AB';
const M = JSON.parse(okuUtf(path.join(P, 'md5.json')));
const M132 = JSON.parse(okuUtf(path.join(P132, 'md5.json')));

const U = 'main[data-template^="product"] sticky-add-to-cart[data-variant-available="true"]';
const KAPI = '.sticky-add-to-cart__bar[data-stuck="true"]';
// 996132'nin DOKUNULMAYACAK dort kurali (1, 2(bottom), 4, 8).
const DOKUNMA = [
  `body:has(${U}) nav.vm-bottom-nav { display: none !important; }`,
  `body:has(${U}) .vm-search { bottom: 0 !important; }`,
  `body:has(${U}) .sticky-add-to-cart__bar { bottom: env(safe-area-inset-bottom, 0px) !important; }`,
  `body:has(${U} ${KAPI}) #vm-cookie { bottom: calc(var(--vm-serit-ust, 151px) + 12px) !important; }`,
];
// kapisi KALKAN uc kural — SONRASI'nda tam bu halleriyle bulunmali
const KAPISIZ = [
  `body:has(${U}) { padding-bottom: var(--vm-serit-ust, 114px) !important; }`,
  `body:has(${U}) #vm-cookie { bottom: calc(var(--vm-serit-ust, 114px) + 12px) !important; }`,
  `body:has(${U}) #wa-fab { bottom: calc(max(var(--vm-serit-ust, 114px), var(--vm-bant-ust, 0px)) + 12px) !important; }`,
];
const SILINEN = `body:has(${U}) { padding-bottom: 0 !important; }`;

const v = okuUtf(dosya('ONCESI', CSS));
const s = okuUtf(dosya('SONRASI', CSS));

if (BOLUM.includes('A')) {
  console.log('\n=== A · paket butunlugu (AG YOK) ===');

  // --- A1 · md5 + satir sonu ---
  esit('A1 ONCESI md5 = md5.json', md5(dosya('ONCESI', CSS)), M[CSS].once);
  esit('A1 SONRASI md5 = md5.json', md5(dosya('SONRASI', CSS)), M[CSS].sonra);
  esit('A1 pakette TEK dosya var', Object.keys(M).length, 1);
  ok('A1 ONCESI\'de CR yok', !readFileSync(dosya('ONCESI', CSS)).includes(13));
  ok('A1 SONRASI\'nda CR yok', !readFileSync(dosya('SONRASI', CSS)).includes(13));
  esit('A1 ONCESI = canlidaki dosya (996132 SONRASI)', M[CSS].once, M132[CSS].sonra);
  esit('A1 996132 paketinin liquid\'i DEGISMEDI', md5(dosya132('SONRASI', LIQ)), M132[LIQ].sonra);
  esit('A1 996132 paketinin CSS SONRASI\'si DEGISMEDI', md5(dosya132('SONRASI', CSS)), M132[CSS].sonra);

  // --- A2 · 996132 blogunun DISINDA tek bayt degismedi ---
  const i996132 = v.indexOf('#996132');
  ok('A2 996132 basligi ONCESI\'nde tek', say(v, '#996132') === 1 && i996132 > 0);
  esit('A2 996132 blogundan ONCEKI her sey BIREBIR ayni', s.slice(0, i996132), v.slice(0, i996132));
  const BLOK = s.slice(s.indexOf('\n\n\n/* ====' , i996132));
  ok('A2 yeni blok dosyanin SONUNDA ve tek', say(s, '#996134 - SERIT MOBILDE') === 1 && s.endsWith(BLOK));
  esit('A2 SONRASI = (capali ONCESI) + BLOK', s.length - BLOK.length + BLOK.length, s.length);

  // --- A3 · dokunulmayan kurallar birebir ---
  for (const [i, k] of DOKUNMA.entries()) {
    esit(`A3 dokunulmayan kural ${i + 1} ONCESI'nde tek`, say(v, k), 1);
    esit(`A3 dokunulmayan kural ${i + 1} SONRASI'nda BIREBIR duruyor`, say(s, k), 1);
  }
  esit('A3 masaustu kurali (>=750px) ONCESI ile BIREBIR',
    dilim(s, '@media (min-width: 750px) {', '}\n'), dilim(v, '@media (min-width: 750px) {', '}\n'));

  // --- A4 · kapi kalkmasi + silinen satir (negatif kanit) ---
  for (const [i, k] of KAPISIZ.entries()) {
    esit(`A4 kapisi kalkan kural ${i + 3} ONCESI'nde YOK (negatif kanit)`, say(v, k), 0);
    esit(`A4 kapisi kalkan kural ${i + 3} SONRASI'nda tek`, say(s, k), 1);
    esit(`A4 kapili hali ${i + 3} SONRASI'nda YOK`, say(s, k.replace(`${U})`, `${U} ${KAPI})`)), 0);
  }
  esit('A4 silinen satir ONCESI\'nde VARDI (negatif kanit)', say(v, SILINEN), 1);
  esit('A4 silinen satir SONRASI\'nda YOK', say(s, SILINEN), 0);

  // --- A5 · sayimlar (yorumsuz) ---
  const cv = yorumsuz(v), cs = yorumsuz(s);
  for (const [ad, fark] of [['data-stuck', -3], ['padding-bottom', -1], ['!important', -1],
                            ['@media', 1], ['#vm-cookie', 0], ['#wa-fab', 0],
                            ['nav.vm-bottom-nav', 0], ['body:has(', -1], ['wa.me', 0]])
    esit(`A5 ${ad} sayisi ${fark >= 0 ? '+' : ''}${fark}`, say(cs, ad) - say(cv, ad), fark);
  esit('A5 geriye TEK data-stuck kaldi', say(cs, 'data-stuck'), 1);
  const MASA = '@media (min-width: 750px) {';
  const mobil = yorumsuz(s.slice(s.indexOf('#996132'), s.indexOf(MASA)));
  const masa = yorumsuz(s.slice(s.indexOf(MASA)));
  esit('A5 996132 MOBIL blogunda hic data-stuck KURALI yok', say(mobil, 'data-stuck'), 0);
  esit('A5 data-stuck kapisi YALNIZ masaustu kuralinda', say(masa, KAPI), 1);
  const renk = (x) => [...new Set((yorumsuz(x).match(/#[0-9a-fA-F]{3,6}\b/g) || []).map((c) => c.toLowerCase()))].sort();
  esit('A5 renk kumesi degismedi', JSON.stringify(renk(s)), JSON.stringify(renk(v)));

  // --- A6 · yeni blok: YALNIZ uc bildirim, hicbiri tasarim ozelligi degil ---
  const bildirimler = [...yorumsuz(BLOK).matchAll(/\{([^{}]*)\}/g)]
    .flatMap((m) => m[1].split(';')).map((d) => d.split(':')[0].trim()).filter(Boolean).sort();
  esit('A6 blok bildirimleri tam olarak {transform, opacity, transition-property}',
    JSON.stringify(bildirimler), JSON.stringify(['opacity', 'transform', 'transition-property']));
  for (const yasak of ['!important', 'display', 'bottom', 'grid', 'font', 'color', 'border',
                       'background', 'padding', 'margin', 'z-index', 'position', 'wa.me',
                       'data-stuck', '#wa-fab', '#vm-cookie', ':has('])
    esit(`A6 blokta «${yasak}» YOK`, say(yorumsuz(BLOK), yasak), 0);
  esit('A6 blok tek @media, o da max-width:749px', say(yorumsuz(BLOK), '@media'), 1);
  ok('A6 blok <=749px ile kapili', yorumsuz(BLOK).includes('@media (max-width: 749px)'));

  // --- A7 · transform degeri TEMANIN KENDI gorunur halinden (uydurulmadi) ---
  const liq132 = okuUtf(dosya132('SONRASI', LIQ));
  const gorunurHal = dilim(liq132, ".sticky-add-to-cart__bar[data-stuck='true'] {", '}');
  const temaCevrim = (gorunurHal.match(/transform:\s*([^;]+);/) || [])[1].trim();
  esit('A7 temanin gorunur hali okundu', temaCevrim, 'translateX(-50%) translateY(0%)');
  ok('A7 blok transform\'u temanin degeriyle BIREBIR', yorumsuz(BLOK).includes('transform: ' + temaCevrim + ';'),
    temaCevrim);
  ok('A7 blok opacity\'si temanin degeriyle ayni (1)', /opacity:\s*1\s*;/.test(yorumsuz(BLOK)));
  ok('A7 temanin stok kapisi (display:none) DURUYOR, blok ona dokunmuyor',
    liq132.includes("sticky-add-to-cart:not([data-variant-available='true']) .sticky-add-to-cart__bar") &&
    !yorumsuz(BLOK).includes('display'));

  // --- A8 · yama ikinci kez uygulanamaz ---
  ok('A8 SONRASI\'nda #996134 damgasi var (yama tekrar uygulanamaz)', s.includes('#996134'));
  esit('A8 ONCESI\'nde #996134 damgasi YOK', say(v, '#996134'), 0);
}

if (BOLUM.includes('B')) {
  console.log('\n=== B · sentetik sayfada gercek kaskad (AG YOK) ===');
  const { chromium } = require_('playwright');
  const t = await chromium.launch({ channel: 'chrome' });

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

  const liqS = okuUtf(dosya132('SONRASI', LIQ));
  const bolumCss = dilim(liqS, '{% stylesheet %}', '{% endstylesheet %}')
    .replace('{% stylesheet %}', '').replace('{% endstylesheet %}', '');
  const refCss = okuUtf(path.join(P132, 'REFERANS/kaskad-alinti.css'));
  const bandHam = okuUtf(path.join(P132, 'REFERANS/cerez-bandi-markup.html'));
  const betik = dilim(liqS, '    (function () {\n      if (window.__viaSeritMobil)', '    })();');

  function sentetikSayfa({ mevcut = true, kip = 'SONRASI', bant = true, stuck = false } = {}) {
    const bandMarkup = bant
      ? bandHam.slice(bandHam.indexOf('-->') + 4).replace('id="vm-cookie"', 'id="vm-cookie" class="is-on"')
      : '';
    const paketCss = okuUtf(dosya(kip, CSS));
    const fab = '<div class="wa-fab" id="wa-fab" data-wa-phone="TESTNUMARA">' +
      '<button type="button" class="wa-fab__main"><span class="wa-fab__icon"></span></button></div>';
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${SENTETIK_CSS_DEGISKENLERI}</style>
<style>${bolumCss}</style>
<style>${refCss}</style>
<style>${paketCss}</style>
</head><body>
<main class="content-for-layout" data-template="product">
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
  <div style="height:2400px" id="uzun-icerik"></div>
  <div id="son-icerik" style="height:40px;background:#eee">son icerik</div>
<script>${betik}</script>
</main>
<nav class="vm-bottom-nav"><a class="vm-bottom-nav__item" href="/">Ana</a><a class="vm-bottom-nav__item" href="/search">Ara</a></nav>
<div class="vm-search" id="vm-search" hidden><div class="vm-search__bar">ara</div></div>
${fab}
${bandMarkup}
</body></html>`;
  }

  const olc = async (sec, w) => {
    const ctx = await t.newContext({ viewport: { width: w, height: 844 }, isMobile: w <= 749, hasTouch: w <= 749 });
    await ctx.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: sentetikSayfa(sec) }));
    const sf = await ctx.newPage();
    await sf.goto('https://sentetik.test/olcum', { waitUntil: 'load' });
    await sf.waitForTimeout(250);
    const d = await sf.evaluate(() => {
      const g = (s) => { const el = document.querySelector(s); if (!el) return null;
        const b = el.getBoundingClientRect(), c = getComputedStyle(el);
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
                 bottom: c.bottom, disp: c.display, opak: parseFloat(c.opacity),
                 cevrim: c.transform, gecis: c.transitionProperty }; };
      const vur = (s) => { const el = document.querySelector(s); if (!el) return 'OGE YOK';
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) return 'GIZLI';
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'EKRAN DISI';
        const u = document.elementsFromPoint(x, y)[0];
        if (!u) return 'BOS';
        const ad = u.tagName.toLowerCase() + (u.id ? '#' + u.id : '') +
          (typeof u.className === 'string' && u.className ? '.' + u.className.trim().split(/\s+/)[0] : '');
        return { ust: ad, icinde: el === u || el.contains(u), ayniDugme: u.closest('a,button') === el.closest('a,button') }; };
      const kesisme = (a, b) => {
        if (!a || !b || !a.w || !b.w) return null;
        const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        return x * y;
      };
      const serit = g('.sticky-add-to-cart__bar'), cookie = g('#vm-cookie'), fab = g('#wa-fab');
      return {
        serit, cookie, fab, vpH: innerHeight,
        gorsel: g('.sticky-add-to-cart__image'), bilgi: g('.sticky-add-to-cart__info'),
        fiyat: g('.sticky-add-to-cart__price'), hemen: g('.sticky-add-to-cart__hemen'),
        sepet: g('.sticky-add-to-cart__button'), kargo: g('.vks-satir'),
        navGorunur: getComputedStyle(document.querySelector('nav.vm-bottom-nav')).display !== 'none',
        fabGorunur: getComputedStyle(document.querySelector('#wa-fab')).display !== 'none',
        seritBantKesisme: kesisme(serit, cookie),
        seritFabKesisme: kesisme(serit, fab),
        bodyPb: getComputedStyle(document.body).paddingBottom,
        seritUst: getComputedStyle(document.documentElement).getPropertyValue('--vm-serit-ust').trim() || '(yok)',
        // sayfanin SON icerigi seridin altinda mi kaliyor (sayfa sonuna kaydirilmis halde)
        sonIcerikAlti: (() => { scrollTo(0, document.body.scrollHeight);
          const e = document.getElementById('son-icerik'); const b = e.getBoundingClientRect();
          const sb = document.querySelector('.sticky-add-to-cart__bar').getBoundingClientRect();
          const r = (sb.width && getComputedStyle(document.querySelector('.sticky-add-to-cart__bar')).display !== 'none')
            ? Math.max(0, Math.round(Math.min(b.bottom, sb.bottom) - Math.max(b.top, sb.top))) : 0;
          scrollTo(0, 0); return r; })(),
        VURUS_sepet: vur('.sticky-add-to-cart__button'), VURUS_hemen: vur('.sticky-add-to-cart__hemen'),
        VURUS_kabul: vur('.vm-cc-accept'),
        tasma: document.documentElement.scrollWidth - innerWidth,
      };
    });
    await ctx.close();
    return d;
  };

  const GEN = [320, 360, 390, 430, 749, 1280];

  // --- B1 · SAYFA BASI (data-stuck="false") — isin ta kendisi ---
  console.log('\n-- B1 · SAYFA BASI (data-stuck=false): serit gorunur mu --');
  for (const w of GEN) {
    const o = await olc({ kip: 'ONCESI', stuck: false }, w);
    const n = await olc({ kip: 'SONRASI', stuck: false }, w);
    const mobil = w <= 749;
    ok(`B1 ${w}px ONCESI: serit GORUNMEZ (opacity 0) — negatif kanit`, o.serit.opak === 0, String(o.serit.opak));
    ok(`B1 ${w}px ONCESI: serit ekranin ALTINDA (cevrim otelenmis)`, o.serit.cevrim !== 'none' &&
      !/matrix\(1, 0, 0, 1, -?\d+(\.\d+)?, 0\)/.test(o.serit.cevrim), o.serit.cevrim);
    if (mobil) {
      esit(`B1 ${w}px SONRASI: serit opakligi 1`, n.serit.opak, 1);
      ok(`B1 ${w}px SONRASI: serit kutusu EKRANIN ICINDE`,
        n.serit.y + n.serit.h <= n.vpH + 1 && n.serit.y >= 0, `y=${n.serit.y} h=${n.serit.h} vp=${n.vpH}`);
      esit(`B1 ${w}px SONRASI: gecis KAPALI (acilista kayma yok)`, n.serit.gecis, 'none');
      ok(`B1 ${w}px SONRASI: alt bosluk serit bandina esit`,
        parseFloat(n.bodyPb) > 0 && Math.abs(parseFloat(n.bodyPb) - parseFloat(n.seritUst)) < 1,
        `pb=${n.bodyPb} serit-ust=${n.seritUst}`);
      esit(`B1 ${w}px SONRASI: son icerik seridin ALTINDA KALMIYOR`, n.sonIcerikAlti, 0);
      esit(`B1 ${w}px SONRASI: serit <-> cerez bandi kesismesi 0`, n.seritBantKesisme, 0);
      esit(`B1 ${w}px SONRASI: serit <-> #wa-fab kesismesi 0`, n.seritFabKesisme, 0);
      ok(`B1 ${w}px SONRASI: cerez bandi seridin USTUNDE`, n.cookie.y + n.cookie.h <= n.serit.y + 1,
        `bant alti=${n.cookie.y + n.cookie.h} serit ust=${n.serit.y}`);
      ok(`B1 ${w}px SONRASI: #wa-fab seridin USTUNDE`, n.fab.y + n.fab.h <= n.serit.y + 1);
      esit(`B1 ${w}px SONRASI: alt nav GIZLI`, n.navGorunur, false);
      esit(`B1 ${w}px SONRASI: #wa-fab GORUNUR (gizlenmedi)`, n.fabGorunur, true);
      esit(`B1 ${w}px SONRASI: yatay tasma yok`, n.tasma, 0);
      ok(`B1 ${w}px SONRASI: «Sepete ekle» vurusu DUGMENIN ICINDE`,
        n.VURUS_sepet.icinde === true, JSON.stringify(n.VURUS_sepet));
      ok(`B1 ${w}px SONRASI: «Hemen al» vurusu DUGMENIN ICINDE`,
        n.VURUS_hemen.icinde === true, JSON.stringify(n.VURUS_hemen));
      ok(`B1 ${w}px SONRASI: bandin «Kabul Et»i HALA tiklanabilir`,
        n.VURUS_kabul.icinde === true, JSON.stringify(n.VURUS_kabul));
    } else {
      esit(`B1 ${w}px (masaustu) SONRASI: serit ONCESI gibi GORUNMEZ`, n.serit.opak, o.serit.opak);
      esit(`B1 ${w}px (masaustu) SONRASI: cevrim ONCESI ile ayni`, n.serit.cevrim, o.serit.cevrim);
      esit(`B1 ${w}px (masaustu) SONRASI: alt bosluk ONCESI ile ayni`, n.bodyPb, o.bodyPb);
      esit(`B1 ${w}px (masaustu) SONRASI: nav durumu ONCESI ile ayni`, n.navGorunur, o.navGorunur);
    }
  }

  // --- B2 · KAYDIRILMIS (data-stuck="true") — gerileme olmamali ---
  console.log('\n-- B2 · KAYDIRILMIS (data-stuck=true): 996132 davranisi korunuyor mu --');
  for (const w of GEN) {
    const o = await olc({ kip: 'ONCESI', stuck: true }, w);
    const n = await olc({ kip: 'SONRASI', stuck: true }, w);
    for (const [ad, al] of [['serit kutusu', (d) => [d.serit.x, d.serit.y, d.serit.w, d.serit.h]],
                            ['kargo satiri', (d) => [d.kargo.x, d.kargo.y, d.kargo.w, d.kargo.h]],
                            ['urun gorseli', (d) => [d.gorsel.x, d.gorsel.w, d.gorsel.h]],
                            ['Hemen al', (d) => [d.hemen.x, d.hemen.y, d.hemen.w, d.hemen.h]],
                            ['Sepete ekle', (d) => [d.sepet.x, d.sepet.y, d.sepet.w, d.sepet.h]],
                            ['alt bosluk', (d) => d.bodyPb],
                            ['cerez bandi', (d) => [d.cookie.x, d.cookie.y, d.cookie.w, d.cookie.h]],
                            ['#wa-fab', (d) => [d.fab.x, d.fab.y, d.fab.w, d.fab.h]],
                            ['nav gorunur', (d) => d.navGorunur]])
      esit(`B2 ${w}px kaydirilmis: ${ad} ONCESI ile BIREBIR`,
        JSON.stringify(al(n)), JSON.stringify(al(o)));
    esit(`B2 ${w}px kaydirilmis: serit opakligi 1`, n.serit.opak, 1);
    esit(`B2 ${w}px kaydirilmis: tasma yok`, n.tasma, 0);
  }

  // --- B3 · TUKENMIS VARYANT — mevcut davranis korunmali ---
  console.log('\n-- B3 · TUKENMIS VARYANT (data-variant-available=false) --');
  for (const w of GEN) {
    const o = await olc({ kip: 'ONCESI', mevcut: false, stuck: false }, w);
    const n = await olc({ kip: 'SONRASI', mevcut: false, stuck: false }, w);
    esit(`B3 ${w}px tukenmis: serit display:none (SONRASI)`, n.serit.disp, 'none');
    esit(`B3 ${w}px tukenmis: serit ONCESI ile ayni`, n.serit.disp, o.serit.disp);
    esit(`B3 ${w}px tukenmis: alt bosluk ONCESI ile BIREBIR`, n.bodyPb, o.bodyPb);
    esit(`B3 ${w}px tukenmis: alt nav GORUNUR kaldi`, n.navGorunur, true);
    esit(`B3 ${w}px tukenmis: nav ONCESI ile ayni`, n.navGorunur, o.navGorunur);
    esit(`B3 ${w}px tukenmis: cerez bandi ONCESI ile BIREBIR`,
      JSON.stringify([n.cookie.x, n.cookie.y, n.cookie.w, n.cookie.h]),
      JSON.stringify([o.cookie.x, o.cookie.y, o.cookie.w, o.cookie.h]));
    esit(`B3 ${w}px tukenmis: #wa-fab ONCESI ile BIREBIR`,
      JSON.stringify([n.fab.x, n.fab.y, n.fab.w, n.fab.h]),
      JSON.stringify([o.fab.x, o.fab.y, o.fab.w, o.fab.h]));
  }

  // --- B4 · BANT KAPALIYKEN de serit acik (bant varligina bagli olmamali) ---
  console.log('\n-- B4 · CEREZ BANDI KAPALIYKEN --');
  for (const w of [390, 749]) {
    const n = await olc({ kip: 'SONRASI', stuck: false, bant: false }, w);
    esit(`B4 ${w}px bant yok: serit yine acik`, n.serit.opak, 1);
    ok(`B4 ${w}px bant yok: serit ekranin icinde`, n.serit.y + n.serit.h <= n.vpH + 1);
    ok(`B4 ${w}px bant yok: alt bosluk yine serit bandina esit`,
      Math.abs(parseFloat(n.bodyPb) - parseFloat(n.seritUst)) < 1, `${n.bodyPb} / ${n.seritUst}`);
  }

  await t.close();
}

console.log(`\n${gecti} gecti, ${kalan.length} kaldi`);
if (kalan.length) { console.log('\nKALANLAR:'); kalan.forEach((k) => console.log('  - ' + k)); process.exit(1); }
