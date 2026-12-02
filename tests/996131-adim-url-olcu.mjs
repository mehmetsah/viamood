// #996131 — /pages/odeme ADIM URL'LERI · CIVI
//
// A · PAKET BUTUNLUGU (yalniz dosya okuma, ag yok): md5'ler, uzunluk/satir farki, CR=0,
//     <style>/markup/{% schema %} bayt bayt ayni, sayim kapilari, eklenen kodda
//     fetch/fbq/gtag YOK.
// B · DAVRANIS (Playwright, SENTETIK sayfa): ONCESI ve SONRASI dosyalarindan goStep +
//     yeni capalarin kodu REGEX ile SOKULUP (ev kalibi: 996130-siparis-yasi.test.ts)
//     asgari bir DOM'a baglanir ve gercek tarayicida kosar. `state`, `status`,
//     `updateCta`, `loadCarriers`, `dataSig`, `startKart` SAPLANIR.
//     Sayfa `context.route()` ile YEREL uretilir -> HICBIR AGA cikilmaz.
//
// NOT: Meta PageView olcumu BU CIVIDE YOK. Otomatik tarayicida Meta pikseli hicbir olay
// gondermiyor (2 Ara'da dort ayri yolla olculdu: ag route'u, Image/fetch/sendBeacon/XHR
// sarmalayicilari, hem test alan adinda hem gercek alan adinda -> 0 istek). O soru
// onizleme/canli olcum betiginde ve Yunus'un kendi tarayicisinda yanitlanacak.
//
// Kosum: node tests/996131-adim-url-olcu.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const require_ = createRequire('file:///C:/Projeler/viamood/package.json');
const { chromium } = require_('playwright');

const KOK = path.resolve('C:/Projeler/viamood');
const P = path.join(KOK, 'tema-yamalari', '996131-adim-url');
const DOSYA = 'sections__via-checkout.liquid';
const ANAHTAR = 'sections/via-checkout.liquid';

let gecen = 0, kalan = 0;
const esit = (ad, bulunan, beklenen) => {
  const ok = JSON.stringify(bulunan) === JSON.stringify(beklenen);
  if (ok) { gecen++; console.log('  ok   ' + ad); }
  else { kalan++; console.log('  HATA ' + ad + '\n         bulunan : ' + JSON.stringify(bulunan) + '\n         beklenen: ' + JSON.stringify(beklenen)); }
};
const dogru = (ad, k) => esit(ad, !!k, true);

const oku = (y) => readFileSync(y).toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
const md5 = (s) => createHash('md5').update(Buffer.from(s, 'utf8')).digest('hex');
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dilim = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i) + b.length; return s.slice(i, j); };

const ONCESI = oku(path.join(P, 'ONCESI', DOSYA));
const SONRASI = oku(path.join(P, 'SONRASI', DOSYA));
const MD5 = JSON.parse(oku(path.join(P, 'md5.json')));

/* ===================== A · PAKET BUTUNLUGU ===================== */
console.log('\nA · PAKET BUTUNLUGU');

esit('md5 ONCESI = md5.json', md5(ONCESI), MD5[ANAHTAR].once);
esit('md5 SONRASI = md5.json', md5(SONRASI), MD5[ANAHTAR].sonra);
esit('ONCESI md5 (canli taban, 2 Ara GET)', md5(ONCESI), 'cf9323663c859cd17e1d1e6d2dc91bd9');
esit('SONRASI md5', md5(SONRASI), '53e28da0509f7a8bf32b7d5f3ef0423f');
esit('CR yok (ONCESI)', ONCESI.includes('\r'), false);
esit('CR yok (SONRASI)', SONRASI.includes('\r'), false);
esit('bayt ONCESI', Buffer.byteLength(ONCESI, 'utf8'), 145545);
esit('bayt SONRASI', Buffer.byteLength(SONRASI, 'utf8'), 149484);
esit('satir 1835 -> 1898', [ONCESI.split('\n').length, SONRASI.split('\n').length], [1835, 1898]);
esit('uzunluk farki (karakter)', SONRASI.length - ONCESI.length, 3722);

// <style>, markup ve {% schema %} BAYT BAYT ayni — yalniz <script> degisti
esit('<style> dilimi ayni', dilim(ONCESI, '<style>', '</style>') === dilim(SONRASI, '<style>', '</style>'), true);
esit('<script> oncesi markup ayni',
  ONCESI.slice(0, ONCESI.indexOf('<script>')) === SONRASI.slice(0, SONRASI.indexOf('<script>')), true);
esit('</script> sonrasi ({% schema %}) ayni',
  ONCESI.slice(ONCESI.indexOf('</script>')) === SONRASI.slice(SONRASI.indexOf('</script>')), true);
for (const k of ['<script>', '</script>', '<style>', '</style>', '{% schema %}', '{% endschema %}'])
  esit('tek ' + k, [ONCESI.split(k).length - 1, SONRASI.split(k).length - 1], [1, 1]);

// Sayimlar YORUMSUZ metinde (eklenen aciklamalar kapi sozcuklerini metin olarak iceriyor)
const oy = yorumsuz(ONCESI), sy = yorumsuz(SONRASI);
const say = (s, k) => s.split(k).length - 1;
const SAYIM = {
  'pushState': [0, 1], 'replaceState': [0, 1], "'popstate'": [0, 1],
  'goStep(': [3, 5], 'URLSearchParams': [1, 3], 'autoTrigger(': [9, 9],
  'document.write': [1, 1], 'location.replace': [1, 1],
  'location.href': [0, 0], 'location.assign': [0, 0],
  'viaAdimYaz(': [0, 4], 'viaAdimOku(': [0, 3], '_viaOtoKart': [0, 4],
  'VIA_ADIM_AD': [0, 2], 'goStep(n, false)': [0, 1], 'goStep(2, false)': [0, 1],
  'data-step': [8, 8],
};
for (const [k, [bo, bs]] of Object.entries(SAYIM))
  esit('sayim ' + k, [say(oy, k), say(sy, k)], [bo, bs]);

esit("adim sozcugu ONCESI kodunda yok", say(oy, 'adim'), 0);
esit("?adim=sonuc / 3. adim YOK", /adim=sonuc|'sonuc'/.test(sy), false);
esit('adim haritasi yalniz 1 ve 2', /VIA_ADIM_AD = \{ 1: 'sepet', 2: 'teslimat' \};/.test(SONRASI), true);
esit('?halkode okuma satiri degismedi',
  say(SONRASI, "try { q = new URLSearchParams(window.location.search).get('halkode'); } catch(e){}"), 1);
esit('siparis sonrasi location.replace duruyor', say(SONRASI, 'window.location.replace(q);'), 1);

// Eklenen kod yalniz URL yazar: ag istegi / olay gonderimi YOK
const yeniSatirlar = (() => {
  const o = new Set(ONCESI.split('\n'));
  return SONRASI.split('\n').filter((s) => !o.has(s)).join('\n');
})();
for (const kotu of ['fetch(', 'XMLHttpRequest', 'fbq(', 'gtag(', 'dataLayer', 'Date.now', 'new Date'])
  esit('eklenen kodda ' + kotu + ' YOK', yorumsuz(yeniSatirlar).includes(kotu), false);
esit('history yazimi TEK yerde (viaAdimYaz)',
  (() => { const g = sy.slice(sy.indexOf('function viaAdimYaz'), sy.indexOf('function viaAdimOku'));
    return [say(g, 'pushState'), say(g, 'replaceState')]; })(), [1, 1]);

/* ===================== B · DAVRANIS ===================== */
console.log('\nB · DAVRANIS (sentetik sayfa, gercek tarayici)');

// --- kod sokumu ---
const blok = (s, bas, son) => {
  const i = s.indexOf(bas);
  if (i < 0) throw new Error('sokum: bulunamadi: ' + bas);
  const j = s.indexOf(son, i);
  if (j < 0) throw new Error('sokum: kapanis bulunamadi: ' + son);
  return s.slice(i, j + son.length);
};
const YARDIMCI = blok(SONRASI, "  var VIA_ADIM_AD = {", "    catch(e){ return 1; }\n  }\n");
const GOSTEP_S = blok(SONRASI, '  function goStep(n, urlYaz){', "\n  }\n");
const GOSTEP_O = blok(ONCESI, '  function goStep(n){', "\n  }\n");
const AUTO_S = blok(SONRASI, '  function autoTrigger(){', "\n  }\n");
const AUTO_O = blok(ONCESI, '  function autoTrigger(){', "\n  }\n");
const POPSTATE = blok(SONRASI, "  window.addEventListener('popstate', function(e){", "\n  });\n");
const INIT = blok(SONRASI, '    try{\n      if(viaAdimOku() === 2){', '    }catch(e){}\n');

esit('sokum: yardimcilar viaAdimYaz+viaAdimOku iceriyor',
  [YARDIMCI.includes('function viaAdimYaz'), YARDIMCI.includes('function viaAdimOku')], [true, true]);
esit('sokum: goStep SONRASI urlYaz parametreli', GOSTEP_S.includes('viaAdimYaz(n)'), true);
esit('sokum: goStep ONCESI URL yazmiyor', /viaAdim|pushState/.test(GOSTEP_O), false);
esit('sokum: autoTrigger SONRASI kapili', AUTO_S.includes('_viaOtoKart'), true);
esit('sokum: autoTrigger ONCESI kapisiz', AUTO_O.includes('_viaOtoKart'), false);
esit('sokum: init blogu', INIT.includes('goStep(2, false)') && INIT.includes('viaAdimYaz(1, true)'), true);

const SAPLAMA = `
  var root = document.querySelector('.vco');
  var state = { step:1, cart:{ items:[{quantity:1}] }, payMethod:'kart', loadedSig:'',
                autoTimer:null, initInFlight:false };
  window.__c = { status:0, updateCta:0, loadCarriers:0, startKart:0, goStep:0 };
  function status(){ window.__c.status++; }
  function updateCta(){ window.__c.updateCta++; }
  function loadCarriers(){ window.__c.loadCarriers++; }
  function dataSig(){ return 'imza'; }
  function startKart(){ window.__c.startKart++; }
`;
const KUYRUK = `
  window.__state = state;
  window.__goStep = function(){ window.__c.goStep++; return goStep.apply(null, arguments); };
  window.__autoTrigger = function(){ return autoTrigger(); };
`;

const sayfa = (kip) => `<!doctype html><html><head><meta charset="utf-8"><title>996131 civi</title></head><body>
<div class="vco" data-step="1">
  <button type="button" class="vco-step is-active" data-go="1"><span class="vco-step__n">1</span></button>
  <button type="button" class="vco-step" data-go="2"><span class="vco-step__n">2</span></button>
  <div class="vco-step" data-go="3"><span class="vco-step__n">3</span></div>
</div>
<script>
(function(){
${SAPLAMA}
${kip === 'SONRASI' ? YARDIMCI : ''}
${kip === 'SONRASI' ? GOSTEP_S : GOSTEP_O}
${kip === 'SONRASI' ? AUTO_S : AUTO_O}
${kip === 'SONRASI' ? POPSTATE : ''}
${kip === 'SONRASI' ? 'window.__init = function(cart){\n' + INIT + '\n};' : 'window.__init = function(cart){};'}
${KUYRUK}
  // stepper tiklamasi — canli dosyadaki dinleyicinin aynisi (:1588-1595)
  root.querySelectorAll('.vco-step[data-go]').forEach(function(s){
    var sn = parseInt(s.dataset.go,10);
    if(sn===1 || sn===2) s.addEventListener('click', function(){
      if(state.step===3) return;
      if(sn===2 && !(state.cart && state.cart.items && state.cart.items.length)) return;
      window.__goStep(sn);
    });
  });
})();
</script></body></html>`;

const ORJ = 'https://olcum-996131.test';
const tarayici = await chromium.launch({ channel: 'chrome' });

async function baglam(kip) {
  const ctx = await tarayici.newContext({ viewport: { width: 1280, height: 900 } });
  const dis = [];
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(ORJ)) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: sayfa(kip) });
    dis.push(u);
    return route.abort();
  });
  const sf = await ctx.newPage();
  sf.on('pageerror', (e) => { kalan++; console.log('  HATA sayfa hatasi (' + kip + '): ' + String(e).slice(0, 200)); });
  return { ctx, sf, dis };
}
const durum = (sf) => sf.evaluate(() => ({
  step: document.querySelector('.vco').getAttribute('data-step'),
  arama: location.search, hash: location.hash, uzunluk: history.length,
  aktif: [...document.querySelectorAll('.vco-step')].map((s) => s.className),
}));

try {
  /* ---------- B1: ONCESI — negatif kanit ---------- */
  console.log('\n  B1 · ONCESI (negatif kanit)');
  {
    const { ctx, sf, dis } = await baglam('ONCESI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    const a = await durum(sf);
    await sf.click('.vco-step[data-go="2"]');
    const b = await durum(sf);
    esit('ONCESI: data-step 1 -> 2 (panel calisiyor)', [a.step, b.step], ['1', '2']);
    esit('ONCESI: location.search DEGISMEDI', [a.arama, b.arama], ['', '']);
    esit('ONCESI: history.length DEGISMEDI', b.uzunluk - a.uzunluk, 0);
    await sf.goBack().catch(() => {});
    const c = await durum(sf).catch(() => b);
    esit('ONCESI: geri tusu DOM`u cevirmedi (kopuk)', c.step, '2');
    esit('ONCESI: hic AG istegi yok', dis.length, 0);
    await ctx.close();
  }

  /* ---------- B2: SONRASI — adim URL'i ---------- */
  console.log('\n  B2 · SONRASI (adim URL`i, geri/ileri)');
  {
    const { ctx, sf, dis } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    const a = await durum(sf);
    esit('giris URL`i parametresiz kaldi (acilista history`ye dokunulmadi)', a.arama, '');

    await sf.click('.vco-step[data-go="2"]');
    const b = await durum(sf);
    esit('1 -> 2 : ?adim=teslimat', b.arama, '?adim=teslimat');
    esit('1 -> 2 : data-step 2', b.step, '2');
    esit('1 -> 2 : history.length +1', b.uzunluk - a.uzunluk, 1);
    esit('1 -> 2 : stepper sinif (1 is-done, 2 is-active)',
      [b.aktif[0].includes('is-done'), b.aktif[1].includes('is-active')], [true, true]);

    await sf.click('.vco-step[data-go="1"]');
    const c = await durum(sf);
    esit('2 -> 1 : ?adim=sepet', c.arama, '?adim=sepet');
    esit('2 -> 1 : history.length +1', c.uzunluk - b.uzunluk, 1);

    await sf.goBack();
    const d = await durum(sf);
    esit('GERI : ?adim=teslimat ve data-step 2', [d.arama, d.step], ['?adim=teslimat', '2']);
    esit('GERI : yeni history kaydi EKLENMEDI', d.uzunluk - c.uzunluk, 0);

    await sf.goForward();
    const e = await durum(sf);
    esit('ILERI : ?adim=sepet ve data-step 1', [e.arama, e.step], ['?adim=sepet', '1']);
    esit('ILERI : yeni kayit EKLENMEDI', e.uzunluk - d.uzunluk, 0);

    await sf.goBack(); await sf.goBack();
    const f = await durum(sf);
    esit('iki kez GERI : baslangic URL`i ve adim 1', [f.arama, f.step], ['', '1']);

    esit('hic AG istegi yok', dis.length, 0);
    await ctx.close();
  }

  /* ---------- B3: birikme yok ---------- */
  console.log('\n  B3 · history birikmesi');
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    const a = await durum(sf);
    for (let i = 0; i < 10; i++) await sf.click('.vco-step[data-go="' + (i % 2 === 0 ? 2 : 1) + '"]');
    const b = await durum(sf);
    esit('10 gecis = +10 kayit', b.uzunluk - a.uzunluk, 10);
    for (let i = 0; i < 10; i++) await sf.goBack();
    const c = await durum(sf);
    esit('10 GERI = +0 kayit (birikme YOK)', c.uzunluk - b.uzunluk, 0);
    esit('10 GERI sonunda baslangic durumu', [c.arama, c.step], ['', '1']);
    await ctx.close();
  }

  /* ---------- B4: parametre ve hash korunur ---------- */
  console.log('\n  B4 · ?halkode ve #hash korunur');
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme?halkode=1&utm_source=meta#kargo', { waitUntil: 'load' });
    await sf.click('.vco-step[data-go="2"]');
    const b = await durum(sf);
    esit('?halkode=1 DUSMEDI', new URLSearchParams(b.arama).get('halkode'), '1');
    esit('?utm_source korundu', new URLSearchParams(b.arama).get('utm_source'), 'meta');
    esit('?adim=teslimat eklendi', new URLSearchParams(b.arama).get('adim'), 'teslimat');
    esit('#hash korundu', b.hash, '#kargo');
    esit('yol (pathname) degismedi', await sf.evaluate(() => location.pathname), '/pages/odeme');
    await ctx.close();
  }

  /* ---------- B5: F5 / dogrudan link ---------- */
  console.log('\n  B5 · F5 ve dogrudan ?adim=teslimat linki');
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme?adim=teslimat', { waitUntil: 'load' });
    const a0 = await durum(sf);
    esit('init ONCESI adim 1 (JS daha cagrilmadi)', a0.step, '1');
    await sf.evaluate(() => window.__init({ items: [{ quantity: 1 }] }));   // DOLU sepet
    const a = await durum(sf);
    esit('dolu sepet + ?adim=teslimat -> adim 2', a.step, '2');
    esit('acilista URL`e YAZILMADI (kayit eklenmedi)', [a.arama, a.uzunluk - a0.uzunluk], ['?adim=teslimat', 0]);
    esit('loadCarriers cagrildi (adim 2 girisi)', await sf.evaluate(() => window.__c.loadCarriers >= 1), true);
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme?adim=teslimat', { waitUntil: 'load' });
    const a0 = await durum(sf);
    await sf.evaluate(() => window.__init({ items: [] }));                   // BOS sepet
    const a = await durum(sf);
    esit('bos sepet + ?adim=teslimat -> adim 1', a.step, '1');
    esit('bos sepet : URL adim 1`e esitlendi', a.arama, '?adim=sepet');
    esit('bos sepet : replaceState -> yeni kayit YOK', a.uzunluk - a0.uzunluk, 0);
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('ONCESI');
    await sf.goto(ORJ + '/pages/odeme?adim=teslimat', { waitUntil: 'load' });
    await sf.evaluate(() => window.__init({ items: [{ quantity: 1 }] }));
    const a = await durum(sf);
    esit('ONCESI: ?adim=teslimat ile F5 adim 1`de kaliyor (bugunku ariza)', a.step, '1');
    await ctx.close();
  }

  /* ---------- B6: autoTrigger kapisi ---------- */
  console.log('\n  B6 · dogrudan linkte kart formu kendiliginden ACILMAZ');
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme?adim=teslimat', { waitUntil: 'load' });
    await sf.evaluate(() => window.__init({ items: [{ quantity: 1 }] }));
    await sf.evaluate(() => window.__autoTrigger());
    await sf.waitForTimeout(1100);
    esit('dogrudan link : startKart cagrilmadi', await sf.evaluate(() => window.__c.startKart), 0);
    await sf.mouse.click(640, 30);                         // ilk dokunus (sayfa icinde, .vco disinda degil)
    await sf.evaluate(() => { document.querySelector('.vco').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await sf.evaluate(() => window.__autoTrigger());
    await sf.waitForTimeout(1100);
    esit('ilk dokunustan SONRA startKart serbest', await sf.evaluate(() => window.__c.startKart), 1);
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });   // adim parametresi YOK
    await sf.evaluate(() => window.__init({ items: [{ quantity: 1 }] }));
    await sf.click('.vco-step[data-go="2"]');
    await sf.evaluate(() => window.__autoTrigger());
    await sf.waitForTimeout(1100);
    esit('normal akis : startKart ENGELLENMEDI', await sf.evaluate(() => window.__c.startKart), 1);
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('ONCESI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    await sf.click('.vco-step[data-go="2"]');
    await sf.evaluate(() => window.__autoTrigger());
    await sf.waitForTimeout(1100);
    esit('ONCESI : normal akis startKart 1 (gerileme yok)', await sf.evaluate(() => window.__c.startKart), 1);
    await ctx.close();
  }

  /* ---------- B7: 3. adim ve dayaniklilik ---------- */
  console.log('\n  B7 · 3. adim ve dayaniklilik');
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    await sf.click('.vco-step[data-go="2"]');
    const once = await sf.evaluate(() => window.__c.goStep);
    await sf.evaluate(() => { window.__state.step = 3; });
    await sf.goBack();
    await sf.waitForTimeout(300);
    const d = await durum(sf);
    esit('3. adimda GERI : data-step degismedi', d.step, '2');
    esit('3. adimda GERI : goStep cagrilmadi', await sf.evaluate(() => window.__c.goStep), once);
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    await sf.evaluate(() => { history.pushState = function(){ throw new Error('tarayici reddetti'); }; });
    await sf.click('.vco-step[data-go="2"]');
    const d = await durum(sf);
    esit('pushState patlasa bile adim gecisi CALISIR', d.step, '2');
    esit('pushState patlasa bile URL bozulmadi', d.arama, '');
    await ctx.close();
  }
  {
    const { ctx, sf } = await baglam('SONRASI');
    await sf.goto(ORJ + '/pages/odeme', { waitUntil: 'load' });
    await sf.evaluate(() => { window.__state.cart = { items: [] }; });
    await sf.click('.vco-step[data-go="2"]');
    const d = await durum(sf);
    esit('BOS sepette stepper 2`ye gecmiyor (eski kural korundu)', [d.step, d.arama], ['1', '']);
    await ctx.close();
  }
} finally {
  await tarayici.close();
}

console.log('\n' + '='.repeat(56));
console.log('SONUC: ' + gecen + '/' + (gecen + kalan) + ' yesil' + (kalan ? '  — ' + kalan + ' HATA' : ''));
process.exit(kalan ? 1 : 0);
