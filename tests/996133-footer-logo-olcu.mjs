// #996133 — FOOTER ODEME LOGOLARI · CIVI
//
// KAPSAM (KESIN KARARLAR): Visa/Mastercard/Troy = Shopify YERLESIK ikonu (harici dosya
// yok; bos donerse bugunku METIN kalir), Halkode = kirpilmis PNG, Kapida Odeme ve
// Havale/EFT = bugunku cip + metin AYNEN. Halkbank logosu ARANMAZ.
//
// Uc bolum, HICBIRINDE AG ERISIMI YOK:
//   A · paket butunlugu (yalniz dosya okuma)
//   G · Halkode PNG'sinin KENDISI — PNG cozulup piksel piksel olculur (zlib + unfilter):
//       imza, boyut, alfa yok, kenarlarda bosluk yok, marka renkleri yerinde
//   B · gercek kaskad (Playwright, SENTETIK footer): footer'in KENDI <style> blogu +
//       ONCESI ya da SONRASI .vf-pay markup'i. Liquid kucuk bir yerel degerlendirici ile
//       cozulur; payment_type_svg_tag IKI durumda da denenir: YERLESIK VAR / YERLESIK YOK.
//
// Kullanim:  node tests/996133-footer-logo-olcu.mjs [--bolum=A|G|B]
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import path from 'node:path';

const require_ = createRequire('file:///C:/Projeler/viamood/package.json');
const KOK = 'C:/Projeler/viamood';
const P = path.join(KOK, 'tema-yamalari/996133-footer-logo');
const LIQ = 'sections/via-footer.liquid';
const PNG = path.join(P, 'YENI/via-pay-halkode.png');

let gecen = 0;
const kalan = [];
const ok = (ad, kosul, ek = '') => {
  if (kosul) { gecen++; console.log('  ok  ' + ad + (ek ? '  (' + ek + ')' : '')); }
  else { kalan.push(ad + (ek ? '  (' + ek + ')' : '')); console.log('  !!  ' + ad + (ek ? '  (' + ek + ')' : '')); }
};
const esit = (ad, a, b) => ok(ad, a === b, JSON.stringify(a) + (a === b ? '' : ' != ' + JSON.stringify(b)));
const okuUtf = (y) => Buffer.from(readFileSync(y)).toString('utf8').replace(/\r\n/g, '\n');
const md5 = (y) => createHash('md5').update(readFileSync(y)).digest('hex');
const say = (s, a) => s.split(a).length - 1;
const dosya = (kl) => path.join(P, kl, LIQ.replace(/\//g, '__'));
const yorumsuz = (s) => s
  .replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const BOLUM = (process.argv.find((a) => a.startsWith('--bolum=')) || '').split('=')[1] || 'AGB';
const M = JSON.parse(okuUtf(path.join(P, 'md5.json')));
// 3 Ara'da CANLI ciktidan alinan YERLESIK ikonlar — B bolumu bunlarla kosar,
// uydurma sablonla degil. yama.py'deki degerlerle birebir ayni olmalilar.
const REF = Object.fromEntries(['visa', 'master', 'troy'].map(
  (k) => [k, okuUtf(path.join(P, 'REFERANS/yerlesik-' + k + '.svg'))]));
const KART_DOLGU = ['[stroke="#000"]', '[fill="#000"][opacity=".07"]',
  '[fill="#142FBD"]', '[fill="#1532CB"]',
  '[fill="#1C1C1C"]', '[fill="#232323"]', '[fill="#fff"]'];
const VIEWBOX = { visa: '5 8 27.65 8.45', master: '7 4 24 15.3', troy: '3.05 5.4 32.6 15.05' };
const ESKI_VB = 'viewBox="0 0 38 24" width="38" height="24"';

const ONCE = okuUtf(dosya('ONCESI'));
const SONRA = okuUtf(dosya('SONRASI'));

// Kapida Odeme + Havale/EFT cipleri — BAYT BAYT degismemeli
const KORUNAN = '        <span class="vf-pay__chip vf-pay__chip--kapida">\n'
  + '          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
  + '<rect x="2" y="7" width="20" height="10" rx="2"/><circle cx="12" cy="12" r="2.5"/>'
  + '<path d="M5.5 12h.01M18.5 12h.01"/></svg></span>\n'
  + '          Kap\u0131da \u00d6deme\n'
  + '        </span>\n'
  + '        <span class="vf-pay__chip vf-pay__chip--havale">\n'
  + '          <span class="vf-pay__ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
  + '<path d="M4 8h13l-3-3M20 16H7l3 3"/></svg></span>\n'
  + '          Havale/EFT\n'
  + '        </span>\n';

// ───────────────────────────── A · PAKET BUTUNLUGU ─────────────────────────────
if (BOLUM.includes('A')) {
  console.log('\nA · PAKET BUTUNLUGU');
  esit('ONCESI md5 = md5.json', md5(dosya('ONCESI')), M[LIQ].once);
  esit('SONRASI md5 = md5.json', md5(dosya('SONRASI')), M[LIQ].sonra);
  ok('ONCESI != SONRASI', ONCE !== SONRA);
  esit('SONRASI CR yok', say(Buffer.from(readFileSync(dosya('SONRASI'))).toString('latin1'), '\r'), 0);
  esit('ONCESI CR yok', say(Buffer.from(readFileSync(dosya('ONCESI'))).toString('latin1'), '\r'), 0);

  // --- degismeyen bolumler ---
  esit('<style> oncesi bayt bayt ayni',
    SONRA.slice(0, SONRA.indexOf('<style>')), ONCE.slice(0, ONCE.indexOf('<style>')));
  esit('{% schema %} ve sonrasi bayt bayt ayni',
    SONRA.slice(SONRA.indexOf('{% schema %}')), ONCE.slice(ONCE.indexOf('{% schema %}')));
  esit('ONCESI: kapida+havale cipleri 1 kez', say(ONCE, KORUNAN), 1);
  esit('SONRASI: kapida+havale cipleri BAYT BAYT ayni', say(SONRA, KORUNAN), 1);

  for (const imza of ['.vf-pay__chip {', '.vf-pay__ico {', '.vf-pay__ico svg {', '.vf-pay {',
    'padding: 6px 12px 6px 6px;', 'border-radius: 6px;',
    'background: color-mix(in srgb, var(--c) 14%, var(--vf-ink));',
    'border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);',
    'background: color-mix(in srgb, var(--c) 24%, var(--vf-ink));',
    '--c: #1a56db;', '--c: #ef5a1a;', '--c: #0ea5a4;',
    '--c: #16a34a;', '--c: #7c3aed;']) {
    esit('mevcut kural degismedi: ' + imza, say(SONRA, imza), say(ONCE, imza));
  }

  // Mastercard kesisimi cipin KENDI zeminini kullaniyor: ayni ifade bir kez DAHA
  // geciyor, yeni renk tanimlanmiyor.
  const ZEM = 'color-mix(in srgb, var(--c) 14%, var(--vf-ink))';
  esit('cip zemini ifadesi tam +1', say(SONRA, ZEM) - say(ONCE, ZEM), 1);
  esit('artis yalniz fill: baglaminda', say(SONRA, 'fill: ' + ZEM + ' !important;'), 1);

  // --- OLU SATIR SILINDI, JETON TASINDI ---
  esit('olu .vf-pay__chip--halk kurali SILINDI',
    say(SONRA, '.vf-pay__chip--halk   {'), 0);
  esit("ONCESI'nde o satir VARDI (negatif kanit)", say(ONCE, '.vf-pay__chip--halk   {'), 1);
  esit('#2563eb jetonu tasindi, sayisi AYNI', say(SONRA, '--c: #2563eb;'), say(ONCE, '--c: #2563eb;'));
  ok('jeton artik --halkode cipinde', SONRA.includes('.vf-pay__chip--halkode { --c: #2563eb; }'));

  // --- sayimlar (yorumlar sokulerek) ---
  const so = yorumsuz(ONCE);
  const ss = yorumsuz(SONRA);
  esit('payment_type_svg_tag 0 -> 3', say(so, 'payment_type_svg_tag') + '->' + say(ss, 'payment_type_svg_tag'), '0->3');
  esit('vf-pay__chip--marka 0 -> 16', say(so, 'vf-pay__chip--marka') + '->' + say(ss, 'vf-pay__chip--marka'), '0->16');
  esit('vf-pay__yazi 0 -> 4', say(so, 'vf-pay__yazi') + '->' + say(ss, 'vf-pay__yazi'), '0->4');
  esit('vf-pay--mono 0 -> 7', say(so, 'vf-pay--mono') + '->' + say(ss, 'vf-pay--mono'), '0->7');
  esit('ikon kutusu 6 -> 2 (kapida + havale)',
    say(so, '<span class="vf-pay__ico">') + '->' + say(ss, '<span class="vf-pay__ico">'), '6->2');
  esit('asset_url +1', say(ss, 'asset_url') - say(so, 'asset_url'), 1);
  esit('tema varligi yalniz via-pay-halkode.png', say(ss, "'via-pay-halkode.png' | asset_url"), 1);
  esit('capture/endcapture 3 cift', say(ss, 'capture'), 6);
  esit('viewBox kirpmasi 3 replace', say(ss, '| replace:'), 3);
  esit("Shopify tipi 'master' (mastercard DEGIL)", say(ss, "'master' | payment_type_svg_tag"), 1);
  esit("'mastercard' | filtresi YOK", say(ss, "'mastercard' |"), 0);
  esit("'visa' yerlesigi 1", say(ss, "'visa' | payment_type_svg_tag"), 1);
  esit("'troy' once yerlesik denenir", say(ss, "'troy' | payment_type_svg_tag"), 1);

  // --- KART GOVDESI GIZLEME: yedi secici, UCU DE REFERANS SVG'LERINDE GERCEKTEN VAR ---
  for (const d of KART_DOLGU) esit('kart gizleme secicisi 1 kez: ' + d, say(ss, d), 1);
  for (const [tip, svg] of Object.entries(REF)) {
    const bulunan = KART_DOLGU.filter((d) => {
      const m = d.match(/\[(\w+)="([^"]+)"\]/g) || [];
      return m.every((p) => {
        const [, a, b] = p.match(/\[(\w+)="([^"]+)"\]/);
        return svg.includes(a + '="' + b + '"');
      });
    });
    ok(tip + ': gizleme secicileri gercek SVG ile eslesiyor', bulunan.length >= 2,
      bulunan.join(' '));
  }

  // --- viewBox kirpmasi ---
  esit('eski viewBox replace kaynagi 3 kez', say(ss, ESKI_VB), 3);
  for (const [tip, vb] of Object.entries(VIEWBOX)) {
    esit(tip + ' icin kirpilmis viewBox', say(ss, 'viewBox="' + vb + '"'), 1);
    ok(tip + ': REFERANS SVG eski viewBox tasiyor', REF[tip].includes(ESKI_VB));
  }

  // --- KAPSAM KAPILARI ---
  esit('Halkbank metni kalmadi (logo ARANMADI)', say(ss, 'Halkbank'), 0);
  esit("ONCESI'nde Halkbank metni VARDI (negatif kanit)", say(so, 'Halkbank'), 1);
  esit('shop.enabled_payment_types kullanilmiyor (dongu degil, elle)', say(ss, 'shop.enabled_payment_types'), 0);
  esit('content_for eklenmedi', say(ss, 'content_for'), say(so, 'content_for'));
  const oncekiUrl = ONCE.match(/https?:\/\/[^\s"'<>]+/g) || [];
  for (const u of (SONRA.match(/https?:\/\/[^\s"'<>]+/g) || [])) {
    ok('dis URL eklenmedi: ' + u, oncekiUrl.includes(u));
  }
  esit('yeni WhatsApp numarasi yok', say(SONRA, 'wa.me'), say(ONCE, 'wa.me'));

  // --- RENK KAPISI ---
  const renk = (s) => [...new Set((yorumsuz(s).match(/#[0-9a-fA-F]{3,8}\b/g) || []).map((x) => x.toLowerCase()))];
  const yeni = renk(SONRA).filter((x) => !renk(ONCE).includes(x)).sort();
  esit('yeni renkler YALNIZ Shopify ikonlarinin OLCULEN dolgulari',
    JSON.stringify(yeni), JSON.stringify(['#000', '#142fbd', '#1532cb', '#1c1c1c',
      '#232323', '#eb001b', '#f79e1b', '#ff5f00']));
  for (const h of yeni) {
    // Deger olarak DEGIL, yalniz secici olarak geciyorlar (tek istisna: mastercard
    // halkalarinin #fff dolgusu — o da dosyada zaten var olan bir renk).
    ok('yeni renk yalniz SECICI olarak geciyor: ' + h,
      !ss.split(String.fromCharCode(10)).some((l) => l.includes(h)
        && !l.includes('vf-pay__chip--marka svg') && !l.includes('vf-pay__chip--mc svg')));
    ok('yeni renk GERCEK yerlesik SVG\'de var: ' + h,
      Object.values(REF).some((x) => x.toLowerCase().includes(h)));
  }

  // --- YENI CSS BLOGU: yalniz izinli bildirimler, MEVCUT CIP STILI EZILMIYOR ---
  const blok = yorumsuz(SONRA.slice(SONRA.indexOf('#996133'), SONRA.indexOf('/* Hareketi azalt')));
  ok('eklenen blok bulundu', blok.length > 400 && blok.length < 3000, blok.length + ' karakter');
  const IZIN = new Set(['box-sizing', 'height', 'padding', 'gap', 'display', 'width', 'filter', 'fill',
    'font-weight', 'font-size', 'line-height', 'letter-spacing', 'color', '--c']);
  const disi = [...new Set((blok.match(/(^|\n)\s*(--?[a-z-]+|[a-z-]+)\s*:/g) || [])
    .map((x) => x.trim().replace(/:$/, '')))].filter((x) => !IZIN.has(x));
  esit('yeni blokta izinsiz bildirim yok', JSON.stringify(disi), '[]');
  for (const yasak of ['position', 'z-index', 'transform', 'opacity:', 'transition',
    'background', 'border-radius']) {
    esit('yeni blokta ' + yasak + ' yok (mevcut cip stili ezilmiyor)', say(blok, yasak), 0);
  }
  // Shopify'in yerlesik ikonlarinda her yol SATIR ICI stil tasiyor
  // (style="fill:#EB001B;fill:color(display-p3 ...)") — satir ici bildirimi yenmenin
  // tek yolu author !important. Pakette !important alan TEK yer bu iki dolgudur ve
  // hicbir TEMA kuralini ezmez. (Kart GIZLEME kurallari `display` oldugu icin almiyor.)
  esit('!important yalniz mastercard dolgularinda',
    JSON.stringify(blok.split(String.fromCharCode(10)).map((l) => l.trim())
      .filter((l) => l.includes('!important'))),
    JSON.stringify(['fill: #fff !important;',
      'fill: color-mix(in srgb, var(--c) 14%, var(--vf-ink)) !important;']));
  esit('!important toplamda tam +2', say(ss, '!important') - say(so, '!important'), 2);

  // «beyaz zeminler kalksin» (Yunus, 3 Ara): blokta background bildirimi YOK (yukarida
  // kapilandi) ve #fff YALNIZ troy'un beyaz kart govdesini GIZLEYEN secicide geciyor.
  // «beyaz zeminler kalksin» (Yunus, 3 Ara): blokta background bildirimi YOK (yukarida
  // kapilandi). #fff iki yerde: troy'un BEYAZ kart govdesini gizleyen secici ve
  // B varyantinda mastercard halkalarinin dolgusu. Zemin olarak HICBIR yerde yok.
  esit('#fff yalniz gizleme secicisi + mastercard dolgusu',
    blok.split(String.fromCharCode(10)).filter((l) => l.includes('#fff')
      && !l.includes('vf-pay__chip--marka svg')
      && l.trim() !== 'fill: #fff !important;').length, 0);
  esit('#fff tam iki kez', say(blok, '#fff'), 2);
  ok('B varyantinda mastercard FILTRE yerine DOLGU aliyor',
    blok.includes('.vf-pay__chip--mc svg {') && blok.includes('filter: none;'));
  ok('mastercard kesisimi cipin KENDI zemini (yeni renk degil)',
    blok.includes('fill: color-mix(in srgb, var(--c) 14%, var(--vf-ink)) !important;'));

  // --- YUKSEKLIK: kapida/havale cipiyle AYNI ---
  ok('marka cipi yuksekligi 38px sabit', blok.includes('height: 38px;'));
  ok('ic bosluk simetrik 0 12px', blok.includes('padding: 0 12px;'));
  ok('logo yuksekligi 16px (dort logoda da ayni)', blok.includes('height: 16px;'));
  ok('B varyanti tek renk beyaz filtresi', blok.includes('filter: brightness(0) invert(1);'));
  ok('yama imzasi var (ikinci kez uygulanamaz)', say(SONRA, '#996133') > 0);
}

// ───────────────────── G · HALKODE PNG'SI (piksel piksel) ─────────────────────
function pngCoz(yol) {
  const b = readFileSync(yol);
  if (b.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('PNG imzasi yok');
  let i = 8; let w = 0; let h = 0; let derinlik = 0; let tip = -1;
  const idat = [];
  while (i < b.length) {
    const n = b.readUInt32BE(i);
    const ad = b.slice(i + 4, i + 8).toString('latin1');
    const veri = b.slice(i + 8, i + 8 + n);
    if (ad === 'IHDR') { w = veri.readUInt32BE(0); h = veri.readUInt32BE(4); derinlik = veri[8]; tip = veri[9]; }
    if (ad === 'IDAT') idat.push(veri);
    if (ad === 'IEND') break;
    i += 12 + n;
  }
  if (derinlik !== 8 || (tip !== 2 && tip !== 6)) throw new Error('beklenmeyen PNG kipi ' + derinlik + '/' + tip);
  const kanal = tip === 2 ? 3 : 4;
  const ham = inflateSync(Buffer.concat(idat));
  const sat = w * kanal;
  const px = Buffer.alloc(h * sat);
  for (let y = 0; y < h; y++) {
    const f = ham[y * (sat + 1)];
    const s = ham.slice(y * (sat + 1) + 1, y * (sat + 1) + 1 + sat);
    for (let x = 0; x < sat; x++) {
      const a = x >= kanal ? px[y * sat + x - kanal] : 0;
      const yk = y > 0 ? px[(y - 1) * sat + x] : 0;
      const kos = (x >= kanal && y > 0) ? px[(y - 1) * sat + x - kanal] : 0;
      let v = s[x];
      if (f === 1) v += a;
      else if (f === 2) v += yk;
      else if (f === 3) v += (a + yk) >> 1;
      else if (f === 4) {
        const p = a + yk - kos;
        const pa = Math.abs(p - a); const pb = Math.abs(p - yk); const pc = Math.abs(p - kos);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? yk : kos);
      }
      px[y * sat + x] = v & 255;
    }
  }
  return { w, h, kanal, px, bayt: b.length };
}

if (BOLUM.includes('G')) {
  console.log('\nG · HALKODE PNG (kirpilmis SAYDAM kopya; orijinal dosyaya dokunulmadi)');
  ok('YENI/via-pay-halkode.png var', existsSync(PNG));
  const im = pngCoz(PNG);
  esit('genislik x yukseklik', im.w + 'x' + im.h, '332x72');
  esit('yukseklik = 16px logonun 4.5 kati (retina pay)', im.h, 72);
  // Yunus (3 Ara): «Halkode PNG'sinin beyaz zeminini seffaf yap»
  esit('alfa kanali VAR (RGBA)', im.kanal, 4);
  ok('dosya 60 KB altinda', im.bayt < 60000, im.bayt + ' bayt');

  const p = (x, y) => {
    const o = (y * im.w + x) * 4;
    return [im.px[o], im.px[o + 1], im.px[o + 2], im.px[o + 3]];
  };
  const bos = (c) => c[3] < 16;                      // saydam = bos
  for (const [ad, x, y] of [['sol ust', 0, 0], ['sag ust', im.w - 1, 0],
    ['sol alt', 0, im.h - 1], ['sag alt', im.w - 1, im.h - 1]]) {
    ok('kose ' + ad + ' SAYDAM (beyaz kutu YOK)', bos(p(x, y)), p(x, y).join(','));
  }

  // BEYAZ ZEMIN NEGATIF KANITI: tuvalde beyaz-opak piksel orani ihmal edilebilir olmali
  let beyazOpak = 0; let opak = 0;
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      const c = p(x, y);
      if (c[3] > 200) { opak++; if (Math.min(c[0], c[1], c[2]) > 245) beyazOpak++; }
    }
  }
  const beyazPay = (100 * beyazOpak) / (im.w * im.h);
  ok('beyaz-opak piksel <= %2 (zemin basilmadi)', beyazPay <= 2, beyazPay.toFixed(2) + '%');
  ok('opak murekkep piksel var', opak > 2000, opak + ' px');

  // kirpma: PAY=0 -> murekkep kutunun kenarina kadar gelir (cip ici yukseklik hesabi buna dayali)
  const bosSutun = (x) => { for (let y = 0; y < im.h; y++) if (!bos(p(x, y))) return false; return true; };
  const bosSatir = (y) => { for (let x = 0; x < im.w; x++) if (!bos(p(x, y))) return false; return true; };
  let sol = 0; while (sol < im.w && bosSutun(sol)) sol++;
  let sag = 0; while (sag < im.w && bosSutun(im.w - 1 - sag)) sag++;
  let ust = 0; while (ust < im.h && bosSatir(ust)) ust++;
  let alt = 0; while (alt < im.h && bosSatir(im.h - 1 - alt)) alt++;
  ok('icerik var (tamami saydam degil)', sol < im.w);
  esit('sol kenarda bos sutun YOK (pay 0)', sol, 0);
  esit('sag kenarda bos sutun YOK (pay 0)', sag, 0);
  esit('ust kenarda bos satir YOK (pay 0)', ust, 0);
  esit('alt kenarda bos satir YOK (pay 0)', alt, 0);

  let lacivert = 0; let turuncu = 0;
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      const [r, g, bl, a] = p(x, y);
      if (a < 128) continue;
      if (bl > 90 && bl > r + 50 && bl > g + 40) lacivert++;
      if (r > 170 && r > g + 60 && r > bl + 90) turuncu++;
    }
  }
  ok('lacivert HALK pikselleri var', lacivert > 500, lacivert + ' px');
  ok('turuncu ODE pikselleri var', turuncu > 300, turuncu + ' px');
  esit('oran ~ 4.61 : 1', (im.w / im.h).toFixed(2), '4.61');
  // 16px yukseklikte cipteki genislik = markup'taki width niteligiyle AYNI olmali
  esit('16px yukseklikte genislik 74px (markup width ile ayni)', Math.round(16 * im.w / im.h), 74);
}

// ───────────────────────── B · GERCEK KASKAD (Playwright) ─────────────────────────
if (BOLUM.includes('B')) {
  console.log('\nB · GERCEK KASKAD — sentetik footer, ag erisimi YOK');
  console.log('   (yerlesik ikonlar REFERANS/yerlesik-*.svg: 3 Ara\'da CANLI ciktidan alindi)');
  const { chromium } = require_('playwright');

  // Bu dosyada kullanilan Liquid bicimlerini cozen asgari degerlendirici.
  const cozLiquid = (src, yerlesikVar) => {
    let s = src.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '');
    const yakala = {};
    s = s.replace(/\{%-?\s*capture\s+(\w+)\s*-?%\}([\s\S]*?)\{%-?\s*endcapture\s*-?%\}/g, (_, ad, icerik) => {
      const m = icerik.match(/\{\{\s*'(\w+)'\s*\|\s*payment_type_svg_tag[^}]*\}\}/);
      yakala[ad] = (m && yerlesikVar) ? REF[m[1]].trim() : '';
      return '';
    });
    // {%- assign X = X | replace: 'a', 'b' -%}
    s = s.replace(/\{%-?\s*assign\s+(\w+)\s*=\s*\1\s*\|\s*replace:\s*'([^']*)',\s*'([^']*)'\s*-?%\}/g,
      (_, ad, a, bb) => { if (ad in yakala) yakala[ad] = yakala[ad].split(a).join(bb); return ''; });
    s = s.replace(/\{%-?\s*if\s+(\w+)\s+contains\s+'<svg'\s*-?%\}([\s\S]*?)\{%-?\s*else\s*-?%\}([\s\S]*?)\{%-?\s*endif\s*-?%\}/g,
      (_, ad, a, bb) => ((yakala[ad] || '').includes('<svg') ? a : bb));
    s = s.replace(/\{\{\s*'via-pay-halkode\.png'\s*\|\s*asset_url\s*\}\}/g, 'file:///' + PNG.replace(/\\/g, '/'));
    s = s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, ad) => (ad in yakala ? yakala[ad] : ''));
    return s;
  };

  const payDilimi = (kaynak) => {
    // «Havale/EFT» <style> icindeki yorumda da geciyor -> capa HER ZAMAN .vf-pay'den SONRA aranir
    // SONRASI'nda sinif listesi uzadi (vf-pay--mono) -> kapanis tirnagi capaya girmez
    const bas = kaynak.indexOf('<div class="vf-pay');
    const son = kaynak.indexOf('</div>', kaynak.indexOf('Havale/EFT', bas));
    if (bas < 0 || son <= bas) throw new Error('.vf-pay dilimi bulunamadi');
    return kaynak.slice(bas, son + 6);
  };

  const sayfa = (kaynak, yerlesikVar) => {
    const stil = kaynak.slice(kaynak.indexOf('<style>') + 7, kaynak.indexOf('</style>'))
      .replace(/\{\{\s*section\.id\s*\}\}/g, 'test')
      .replace(/\{\{[^}]*\}\}/g, '')
      .replace(/\{%[\s\S]*?%\}/g, '');
    const pay = cozLiquid(payDilimi(kaynak), yerlesikVar);
    return '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">'
      + '<style>:root{--vf-ink:rgb(20,32,29);--vf-ink-soft:#1e2b25;--vf-muted:#9db3a9;--vf-line:#2b3a33}'
      + '*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#1e2b25}</style>'
      + '<style>' + stil + '</style></head><body><div id="shopify-section-test">'
      + '<div class="vf-bottom"><div class="vf-wrap vf-bottom__row"><div class="vf-copy">telif</div>'
      + pay + '</div></div></div></body></html>';
  };

  const olc = async (page) => page.evaluate(() => {
    const kap = document.querySelector('.vf-pay');
    const cipler = [...kap.querySelectorAll('.vf-pay__chip')];
    const cip = cipler.map((el) => {
      const r = el.getBoundingClientRect();
      const c = getComputedStyle(el);
      const l = el.querySelector('svg, img');
      const lr = l && l.getBoundingClientRect();
      return {
        sinif: el.className.replace('vf-pay__chip ', ''),
        g: Math.round(r.width), y: Math.round(r.height),
        zemin: c.backgroundColor, kenar: c.borderTopWidth,
        kenarRenk: c.borderTopColor, yaricap: c.borderRadius,
        metin: (el.textContent || '').trim(),
        logo: lr ? { g: Math.round(lr.width), y: Math.round(lr.height),
          suzgec: l ? getComputedStyle(l).filter : null } : null,
        // kart govdesi gercekten gizlendi mi
        gizliSayi: l && l.tagName === 'svg'
          ? [...l.querySelectorAll('*')].filter((e) => getComputedStyle(e).display === 'none').length : null,
        gorunurSayi: l && l.tagName === 'svg'
          ? [...l.querySelectorAll('path,rect,circle')].filter((e) => getComputedStyle(e).display !== 'none').length : null,
        // mastercard: iki halka + kesisim dolgusu (tek renk varyantinda halkalar
        // birlesmesin diye kesisim cipin KENDI zeminini aliyor)
        mcHalka: l && l.tagName === 'svg'
          ? [...l.querySelectorAll('[fill="#EB001B"],[fill="#F79E1B"]')]
            .map((e) => getComputedStyle(e).fill) : null,
        mcKesisim: l && l.tagName === 'svg'
          ? [...l.querySelectorAll('[fill="#FF5F00"]')].map((e) => getComputedStyle(e).fill) : null,
      };
    });
    return {
      cip,
      kapG: Math.round(kap.getBoundingClientRect().width),
      satir: new Set(cipler.map((el) => Math.round(el.getBoundingClientRect().top))).size,
      tasma: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });

  const tarayici = await chromium.launch({ channel: 'chrome' });
  for (const g of [360, 390, 600, 1280]) {
    const ctx = await tarayici.newContext({ viewport: { width: g, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.route('**/*', (r) => {
      const u = r.request().url();
      return (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('about:')) ? r.continue() : r.abort();
    });
    const al = async (kaynak, yerlesik, mono) => {
      await page.setContent(sayfa(kaynak, yerlesik), { waitUntil: 'load' });
      if (mono === false) await page.evaluate(() => document.querySelector('.vf-pay').classList.remove('vf-pay--mono'));
      await page.waitForTimeout(90);
      return olc(page);
    };

    const o = await al(ONCE, true);
    const sB = await al(SONRA, true);          // B varyanti (varsayilan, mono)
    const sA = await al(SONRA, true, false);   // A varyanti (kendi renkleri)
    const sy = await al(SONRA, false);         // yerlesik ikon YOK -> metin yedegi

    console.log('  — ' + g + ' px —');
    esit(g + ': ONCESI cip sayisi 6', o.cip.length, 6);
    esit(g + ': SONRASI cip sayisi 6', sB.cip.length, 6);
    esit(g + ': ONCESI cip yuksekligi hepsi 38 (taban)', [...new Set(o.cip.map((c) => c.y))].join(','), '38');
    esit(g + ': B varyanti — 6 cipin HEPSI 38 px', [...new Set(sB.cip.map((c) => c.y))].join(','), '38');
    esit(g + ': A varyanti — 6 cipin HEPSI 38 px', [...new Set(sA.cip.map((c) => c.y))].join(','), '38');
    esit(g + ': yerlesik YOKken de hepsi 38 px', [...new Set(sy.cip.map((c) => c.y))].join(','), '38');

    for (const sn of ['kapida', 'havale']) {
      const a = o.cip.find((c) => c.sinif.includes(sn));
      const b = sB.cip.find((c) => c.sinif.includes(sn));
      esit(g + ': --' + sn + ' cipi BIREBIR ayni', JSON.stringify(b), JSON.stringify(a));
    }

    const marka = sB.cip.filter((c) => c.sinif.includes('marka'));
    const hizmet = sB.cip.filter((c) => !c.sinif.includes('marka'));
    esit(g + ': marka cipi 4 tane', marka.length, 4);
    esit(g + ': BEYAZ ZEMIN YOK', marka.filter((c) => c.zemin === 'rgb(255, 255, 255)').length, 0);
    esit(g + ': marka ciplerinin kenarligi hizmet cipiyle AYNI kalinlikta',
      [...new Set(marka.map((c) => c.kenar))].join(','), hizmet[0].kenar);
    esit(g + ': marka ciplerinin kose yaricapi hizmet cipiyle AYNI',
      [...new Set(marka.map((c) => c.yaricap))].join(','), hizmet[0].yaricap);
    esit(g + ': dort logo da AYNI yukseklikte (16 px)',
      [...new Set(marka.map((c) => c.logo && c.logo.y))].join(','), '16');
    esit(g + ': A varyantinda da 16 px',
      [...new Set(sA.cip.filter((c) => c.sinif.includes('marka')).map((c) => c.logo && c.logo.y))].join(','), '16');

    // kart govdeleri gizlendi mi (SVG'li uc cip)
    for (const c of marka.filter((x) => x.gizliSayi !== null)) {
      ok(g + ': ' + c.sinif.split('--').pop() + ' kart govdesi gizlendi',
        c.gizliSayi >= 2 && c.gorunurSayi >= 1, 'gizli ' + c.gizliSayi + ', gorunur ' + c.gorunurSayi);
    }
    // varyant farki YALNIZ filtrede
    // B varyanti: UC logo filtreyle beyazlar; mastercard halkalari birlesmesin diye
    // filtre yerine DOGRUDAN dolgu alir (3 Ara'da olculen kusurun duzeltmesi).
    esit(g + ': B — mastercard disindaki ucu filtreyle beyaz',
      [...new Set(marka.filter((c) => !c.sinif.includes('--mc')).map((c) => c.logo.suzgec))].join('|'),
      'brightness(0) invert(1)');
    const mcB = marka.find((c) => c.sinif.includes('--mc'));
    esit(g + ': B — mastercard cipinde filtre YOK', mcB.logo.suzgec, 'none');
    esit(g + ': B — mastercard iki halkasi BEYAZ',
      JSON.stringify(mcB.mcHalka), JSON.stringify(['rgb(255, 255, 255)', 'rgb(255, 255, 255)']));
    esit(g + ': B — kesisim halkalardan FARKLI (birlesmiyor)',
      mcB.mcKesisim[0] !== 'rgb(255, 255, 255)', true);
    const mcCip = sB.cip.find((c) => c.sinif.includes('--mc'));
    esit(g + ': B — kesisim cipin KENDI zemini', mcB.mcKesisim[0], mcCip.zemin);
    const mcA = sA.cip.find((c) => c.sinif.includes('--mc'));
    // Shopify'in satir ici stili display-p3 bildiriyor (#EB001B / #F79E1B / #FF5F00)
    esit(g + ': A — mastercard KENDI renklerinde (kirmizi + turuncu)',
      JSON.stringify(mcA.mcHalka),
      JSON.stringify(['color(display-p3 0.9216 0 0.1059)', 'color(display-p3 0.9686 0.6196 0.1059)']));
    esit(g + ': A — kesisim KENDI renginde', mcA.mcKesisim[0], 'color(display-p3 1 0.3725 0)');
    esit(g + ': A varyantinda filtre YOK',
      [...new Set(sA.cip.filter((c) => c.sinif.includes('marka')).map((c) => c.logo.suzgec))].join('|'), 'none');
    esit(g + ': A ve B cip kutulari BIREBIR ayni (fark yalniz renk)',
      JSON.stringify(sB.cip.map((c) => [c.g, c.y])),
      JSON.stringify(sA.cip.map((c) => [c.g, c.y])));

    const hk = sB.cip.find((c) => c.sinif.includes('halkode'));
    esit(g + ': Halkode logosu 74x16', hk.logo.g + 'x' + hk.logo.y, '74x16');
    esit(g + ': Halkode cipinde metin yok (yalniz logo)', hk.metin, '');
    esit(g + ': Halkbank metni gitti', sB.cip.filter((c) => c.metin.includes('Halkbank')).length, 0);
    esit(g + ": ONCESI'nde Halkbank metni VARDI", o.cip.filter((c) => c.metin.includes('Halkbank')).length, 1);

    const yedek = sy.cip.filter((c) => c.sinif.includes('marka'));
    esit(g + ': yerlesik yokken Visa/Mastercard/Troy METIN',
      yedek.slice(0, 3).map((c) => c.metin).join('|'), 'Visa|Mastercard|Troy');
    esit(g + ': yerlesik yokken Halkode yine LOGO', yedek[3].logo && yedek[3].logo.y, 16);
    esit(g + ': yerlesik yokken BOS KUTU yok', yedek.filter((c) => !c.metin && !c.logo).length, 0);

    esit(g + ': yatay tasma yok', sB.tasma, false);
    esit(g + ": ONCESI'nde de tasma yoktu", o.tasma, false);
    ok(g + ': serit daraldi ya da ayni kaldi', sB.satir <= o.satir, o.satir + ' satir -> ' + sB.satir);
    await ctx.close();
  }
  await tarayici.close();
}

console.log('\n' + gecen + ' gecti, ' + kalan.length + ' kaldi');
if (kalan.length) { kalan.forEach((x) => console.log('  !! ' + x)); process.exit(1); }
