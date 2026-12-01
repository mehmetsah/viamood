// #996128 — ANASAYFA KART GÖRSEL ORANI: 3/4 → 2/3
//
// YAMA DOSYALARI DOĞRULUK KAYNAĞIDIR; CSS ve markup SÖKÜLÜR, elle kopyalanmaz
// (bu depoda "kopya = sessiz kayma" ölçülmüş arıza sınıfı):
//   tema-yamalari/996128-kart-orani/{ONCESI,SONRASI}/sections__via-mood-home-v2.liquid
//
// NİÇİN ÖLÇÜM, NİÇİN "2/3 yazıyor mu" DEĞİL: şikâyet görselin KIRPILMASI. Kırpma,
// kabın oranı ile GÖRSELİN kendi oranı arasındaki farktan doğuyor ve `object-fit:cover`
// ile hesaplanıyor. Çivi bu yüzden gerçek bir tarayıcıda kabı ÖLÇER, görselin doğal
// ölçüsünü okur ve kırpma oranını ikisinden HESAPLAR — CSS metnine bakmaz.
//
// ÜÇ GÖRSEL ORANI ölçülür, çünkü mağaza tek oranda değil (Admin API, 1251 ürün):
//   2:3 (1200×1800) ~%74  ·  1:1 (1200×1200) ~%16  ·  3:4 (1200×1600) ~%10
// Beklenen: 2:3 kırpması %11 → %0 (asıl kazanç), 1:1 %25 → %33 ve 3:4 %0 → %11
// (bilinçli ödünç — Yunus 30 Kas: «Kare görsellerdeki ek kırpma kabul»).
//
// ORAN GENİŞLİKTEN BAĞIMSIZ olmalı: dosyada bu iki seçiciyi ezen @media yok. Çivi
// 1280 · 390 · 1101 · 1100 · 721 · 720 px'te ölçerek bunu KANITLAR (ızgara 4→2
// kolona düşerken kabın oranı değişmemeli).
//
// NEGATİF KANIT: aynı ölçümler ONCESI dosyasıyla da koşar. ONCESI 0,75 ölçmeli —
// 390 px'te de. Ölçmüyorsa çivinin kendisi bozuktur.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const P = (k) => new URL(`../tema-yamalari/996128-kart-orani/${k}/sections__via-mood-home-v2.liquid`,
                         import.meta.url);
const oku = (k) => readFileSync(P(k), 'utf8');
const ONC = oku('ONCESI'), SON = oku('SONRASI');

const iddia = [];
const ekle = (ad, ok, not = '') => iddia.push({ ad, ok, not });
const yakin = (a, b, tol) => Math.abs(a - b) <= tol;

// ───────────── Liquid → ölçülebilir HTML (içerik SÖKÜLÜR) ─────────────
// Markup'ta koşul ve döngü VAR, bu yüzden 996127'deki "düz sökme" yetmez:
// {% %} etiketleri atılır ama İÇLERİ kalır (tüm dallar birden görünür — ölçtüğümüz
// kaplar her dalda aynı), {{ }} çıktıları atılır.
const liquidsiz = (t) => t
  .replace(/\{%-?[\s\S]*?-?%\}/g, '')
  .replace(/\{\{[\s\S]*?\}\}/g, '');

// Kaplar ölçülerini CSS'ten alır (`.vmh2 img{width:100%;height:100%;object-fit:cover}`),
// img ETİKETİNDEN değil. Bu yüzden src/srcset/sizes atılıp yerine DOĞAL ÖLÇÜSÜ BİLİNEN
// bir test görseli konur — kırpma hesabının tek girdisi o doğal ölçü.
const gorsel = (w, h) => 'data:image/svg+xml,'
  + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
    + `<rect width="100%" height="100%" fill="#cbb"/></svg>`);
const imgYaz = (t, src) => t.replace(/<img[^>]*>/g, `<img src="${src}" alt="">`);

const kes = (t, re, ad) => {
  const m = t.match(re);
  if (!m) throw new Error('markup sökülemedi: ' + ad);
  // {% if %} etiketleri atılıp İÇLERİ kaldığı için birbirini dışlayan dalların
  // ÖZNİTELİKLERİ aynı etikette buluşuyor. Kartta bu `hidden`i doğuruyor
  // (canlıda yalnız `rastgele` havuzunun adet'ten SONRAKİ kartlarına düşer) ve
  // 0×0 ölçülüyordu — ölçülen kart GÖRÜNÜR olmalı. Yalnız bu öznitelik sökülür.
  return liquidsiz(m[0]).replace(/\shidden(?=[\s>])/g, '');
};

const stil = (t) => {
  const m = t.match(/\{%\s*style\s*%\}([\s\S]*?)\{%\s*endstyle\s*%\}/);
  if (!m) throw new Error('{% style %} bloğu sökülemedi');
  return m[1];
};

const KART = kes(ONC, /<article class="vmh2-product-card"[\s\S]*?<\/article>/, 'kart');
const VU = kes(ONC, /<a class="vmh2-vitrin-urun"[\s\S]*?<\/a>/, 'vitrin mini ürün');

// Sarmalayıcı sınıf adları UYDURULMAZ; dosyada var oldukları doğrulanır.
for (const c of ['class="vmh2"', 'class="vmh2-section', 'class="vmh2-products',
                 'class="vmh2-vitrin', 'class="vmh2-vitrin-copy"', 'class="vmh2-vitrin-urunler"']) {
  ekle(`markup: ${c} dosyada var`, ONC.includes(c));
}

const ORANLAR = [['2:3', 1200, 1800], ['1:1', 1200, 1200], ['3:4', 1200, 1600]];

function govde(liq) {
  const kartlar = ORANLAR.map(([ad, w, h]) =>
    imgYaz(KART, gorsel(w, h)).replace('<article ', `<article data-oran="${ad}" `)).join('\n');
  const vular = ORANLAR.map(([ad, w, h]) =>
    imgYaz(VU, gorsel(w, h)).replace('<a ', `<a data-oran="${ad}" `)).join('\n');
  return `<style>${stil(liq)}</style>
<div class="vmh2">
  <section class="vmh2-section"><div class="vmh2-products">${kartlar}</div></section>
  <section class="vmh2-section"><div class="vmh2-vitrin"><div class="vmh2-vitrin-copy">
    <div class="vmh2-vitrin-urunler">${vular}</div>
  </div></div></section>
</div>`;
}

const b = await chromium.launch({ channel: 'chrome' });

async function olc(liq, genislik) {
  const ctx = await b.newContext({ viewport: { width: genislik, height: 1200 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(`<!doctype html><meta charset=utf-8>
    <meta name=viewport content="width=device-width,initial-scale=1">
    <style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif}</style>
    ${govde(liq)}`);
  // Görseller yüklenmeden naturalWidth 0'dır → kırpma hesabı sahte çıkar.
  await p.evaluate(() => Promise.all([...document.images].map(
    (i) => (i.complete ? Promise.resolve() : i.decode().catch(() => {})))));
  await p.waitForTimeout(80);
  const o = await p.evaluate(() => {
    const olc1 = (kap) => {
      const r = kap.getBoundingClientRect();
      const img = kap.querySelector('img');
      const nw = img.naturalWidth, nh = img.naturalHeight;
      const s = Math.max(r.width / nw, r.height / nh);       // object-fit:cover
      const gw = nw * s, gh = nh * s;
      return {
        oran: +(r.width / r.height).toFixed(4),
        w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        dogal: `${nw}x${nh}`,
        objectFit: getComputedStyle(img).objectFit,
        kirpY: +((gh - r.height) / gh).toFixed(4),
        kirpX: +((gw - r.width) / gw).toFixed(4),
      };
    };
    const topla = (sec) => Object.fromEntries([...document.querySelectorAll(sec)]
      .map((e) => [e.closest('[data-oran]').dataset.oran, olc1(e)]));   // data-oran KAPTA degil, KARTTA
    return {
      kart: topla('.vmh2-product-card .vmh2-product-image'),
      vu: topla('.vmh2-vitrin-urun .vu-img'),
      izgaraKolon: getComputedStyle(document.querySelector('.vmh2-products')).gridTemplateColumns
        .split(' ').length,
      izgaraY: +document.querySelector('.vmh2-products').getBoundingClientRect().height.toFixed(1),
      tasma: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  await ctx.close();
  return o;
}

const GENISLIKLER = [1280, 390, 1101, 1100, 721, 720];
const O = {}, S = {};
for (const g of GENISLIKLER) { O[g] = await olc(ONC, g); S[g] = await olc(SON, g); }
await b.close();

// ───────────── 1) NEGATİF KANIT — ONCESI gerçekten 3/4 mü, mobilde de öyle mi? ─────────────
ekle('NEGATİF: ONCESI kart kabı 0,75 (1280 px)', yakin(O[1280].kart['2:3'].oran, 0.75, 0.005),
     `${O[1280].kart['2:3'].w}×${O[1280].kart['2:3'].h} → ${O[1280].kart['2:3'].oran}`);
ekle('NEGATİF: ONCESI 390 px\'te de 0,75 (@media yok)',
     yakin(O[390].kart['2:3'].oran, 0.75, 0.005) && yakin(O[390].vu['2:3'].oran, 0.75, 0.005),
     `kart ${O[390].kart['2:3'].oran} · vitrin ${O[390].vu['2:3'].oran}`);
ekle('NEGATİF: ONCESI 2:3 görselde %11 dikey kırpma', yakin(O[1280].kart['2:3'].kirpY, 0.111, 0.004),
     `${(O[1280].kart['2:3'].kirpY * 100).toFixed(1)}%`);
ekle('NEGATİF: ONCESI 1:1 görselde %25 yatay kırpma', yakin(O[1280].kart['1:1'].kirpX, 0.25, 0.004),
     `${(O[1280].kart['1:1'].kirpX * 100).toFixed(1)}%`);
ekle('NEGATİF: ONCESI 3:4 görselde kırpma YOK (kap=görsel)',
     O[1280].kart['3:4'].kirpX < 0.002 && O[1280].kart['3:4'].kirpY < 0.002,
     `X ${(O[1280].kart['3:4'].kirpX * 100).toFixed(1)}% · Y ${(O[1280].kart['3:4'].kirpY * 100).toFixed(1)}%`);
ekle('NEGATİF: ONCESI dosyasında aspect-ratio:2/3 yok', !ONC.includes('aspect-ratio:2/3'));

// ───────────── 2) ASIL KAZANÇ — 2:3 görsellerde kırpma SIFIRLANIYOR ─────────────
for (const g of [1280, 390]) {
  ekle(`${g}: kart kabı 2/3 (0,6667)`, yakin(S[g].kart['2:3'].oran, 2 / 3, 0.005),
       `${S[g].kart['2:3'].w}×${S[g].kart['2:3'].h} → ${S[g].kart['2:3'].oran}`);
  ekle(`${g}: 2:3 görselde kırpma %11 → %0`,
       S[g].kart['2:3'].kirpY < 0.002 && S[g].kart['2:3'].kirpX < 0.002,
       `${(O[g].kart['2:3'].kirpY * 100).toFixed(1)}% → ${(S[g].kart['2:3'].kirpY * 100).toFixed(1)}%`);
  ekle(`${g}: vitrin mini kabı 2/3`, yakin(S[g].vu['2:3'].oran, 2 / 3, 0.005),
       `${S[g].vu['2:3'].w}×${S[g].vu['2:3'].h} → ${S[g].vu['2:3'].oran}`);
  ekle(`${g}: vitrin 2:3 görselde kırpma %0`, S[g].vu['2:3'].kirpY < 0.002,
       `${(O[g].vu['2:3'].kirpY * 100).toFixed(1)}% → ${(S[g].vu['2:3'].kirpY * 100).toFixed(1)}%`);
  ekle(`${g}: object-fit cover (kırpma hesabının dayanağı)`,
       S[g].kart['2:3'].objectFit === 'cover', S[g].kart['2:3'].objectFit);
  ekle(`${g}: yatay taşma yok`, !S[g].tasma);
}

// ───────────── 3) DÜRÜST ÖDÜNÇ — kare ve 3:4 görseller ─────────────
ekle('1280: 1:1 görselde kırpma %25 → %33 (kabul edilen ödünç)',
     yakin(S[1280].kart['1:1'].kirpX, 1 / 3, 0.005) && S[1280].kart['1:1'].kirpY < 0.002,
     `${(O[1280].kart['1:1'].kirpX * 100).toFixed(1)}% → ${(S[1280].kart['1:1'].kirpX * 100).toFixed(1)}%`);
// 3:4 (0,75) görsel 2/3 (0,667) kapta: kap DAHA DAR/UZUN olduğu için kırpma
// DİKEY değil YATAY eksende olur — 1 − 0,667/0,75 = %11,1 (ölçüldü; ilk turda
// yanlış eksen beklendiği için çivi kırmızı yanmıştı).
ekle('1280: 3:4 görselde kırpma %0 → %11 YATAY (kabul edilen ödünç)',
     yakin(S[1280].kart['3:4'].kirpX, 0.111, 0.004) && S[1280].kart['3:4'].kirpY < 0.002
     && O[1280].kart['3:4'].kirpX < 0.002,
     `X ${(O[1280].kart['3:4'].kirpX * 100).toFixed(1)}% → ${(S[1280].kart['3:4'].kirpX * 100).toFixed(1)}%`);
ekle('1280: kırpma HER ZAMAN tek eksende (kap≠görsel oranı olsa bile)',
     ORANLAR.every(([a]) => S[1280].kart[a].kirpX < 0.002 || S[1280].kart[a].kirpY < 0.002));
ekle('1280: hiçbir kapta boşluk/letterbox yok (cover)',
     ORANLAR.every(([a]) => S[1280].kart[a].kirpX >= 0 && S[1280].kart[a].kirpY >= 0));

// ───────────── 4) ORAN GENİŞLİKTEN BAĞIMSIZ — 6 genişlik, 2 kırılım ─────────────
const hepsi23 = GENISLIKLER.every((g) => yakin(S[g].kart['2:3'].oran, 2 / 3, 0.006));
ekle('oran 6 genişlikte de 2/3 (1280·390·1101·1100·721·720)', hepsi23,
     GENISLIKLER.map((g) => `${g}:${S[g].kart['2:3'].oran}`).join(' '));
ekle('kırılım 1101→1100: ızgara 4→2 kolon, oran DEĞİŞMEDİ',
     S[1101].izgaraKolon === 4 && S[1100].izgaraKolon === 2
     && yakin(S[1101].kart['2:3'].oran, S[1100].kart['2:3'].oran, 0.006),
     `kolon ${S[1101].izgaraKolon}→${S[1100].izgaraKolon}`);
ekle('kırılım 721→720: 2 kolon sürüyor, oran DEĞİŞMEDİ',
     S[721].izgaraKolon === 2 && S[720].izgaraKolon === 2
     && yakin(S[721].kart['2:3'].oran, S[720].kart['2:3'].oran, 0.006));
ekle('ONCESI de aynı kırılımlarda 0,75 (kırılım yamadan gelmiyor)',
     GENISLIKLER.every((g) => yakin(O[g].kart['2:3'].oran, 0.75, 0.006)));

// ───────────── 5) KARTLAR UZUYOR — sayfa yüksekliği etkisi (CLS/akış) ─────────────
const buyume = S[1280].kart['2:3'].h / O[1280].kart['2:3'].h;
ekle('1280: kap yüksekliği %12,5 arttı (426→480 beklendi)', yakin(buyume, 1.125, 0.01),
     `${O[1280].kart['2:3'].h}px → ${S[1280].kart['2:3'].h}px (${((buyume - 1) * 100).toFixed(1)}%)`);
ekle('1280: ızgara yüksekliği aynı oranda arttı, satır sayısı sabit',
     S[1280].izgaraY > O[1280].izgaraY && S[1280].izgaraY - O[1280].izgaraY < 120,
     `${O[1280].izgaraY}px → ${S[1280].izgaraY}px`);
ekle('390: kap yüksekliği %12,5 arttı',
     yakin(S[390].kart['2:3'].h / O[390].kart['2:3'].h, 1.125, 0.015),
     `${O[390].kart['2:3'].h}px → ${S[390].kart['2:3'].h}px`);

// ───────────── 6) METİN KAPILARI — yama BAŞKA bir şeye dokunmamalı ─────────────
ekle('uzunluk bayt bayt aynı', ONC.length === SON.length, `${ONC.length} → ${SON.length}`);
ekle('satır sayısı aynı', ONC.split('\n').length === SON.split('\n').length);
const fark = [...ONC].map((c, i) => (c === SON[i] ? null : i)).filter((x) => x !== null);
ekle('tam 4 bayt değişti', fark.length === 4, `${fark.length} bayt`);
ekle('değişen baytlar yalnız 3→2 ve 4→3',
     fark.every((i) => (ONC[i] === '3' && SON[i] === '2') || (ONC[i] === '4' && SON[i] === '3')));
const satirlar = ONC.split('\n').map((x, i) => (x === SON.split('\n')[i] ? null : i + 1))
  .filter(Boolean);
ekle('tam 2 satır değişti', satirlar.length === 2, `satır ${satirlar.join(',')}`);
const dilim = (t, a, z) => { const i = t.indexOf(a); return i < 0 ? '' : t.slice(i, t.indexOf(z, i) + z.length); };
const stilDisi = (t) => t.replace(dilim(t, '{% style %}', '{% endstyle %}'), '');
ekle('{% style %} dışındaki her şey bayt bayt aynı (markup+script+schema)',
     stilDisi(ONC) === stilDisi(SON));
ekle('schema bayt bayt aynı',
     dilim(ONC, '{% schema %}', '{% endschema %}') === dilim(SON, '{% schema %}', '{% endschema %}'));
const say = (t, x) => t.split(x).length - 1;
for (const imza of ['@media', '<script', '{% style %}', 'aspect-ratio', 'object-fit:cover',
                    '.vmh2-product-image', '.vu-img', 'data-vmh2-random', 'vmh2-products--slider']) {
  ekle(`${imza} sayısı değişmedi`, say(ONC, imza) === say(SON, imza),
       `${say(ONC, imza)} → ${say(SON, imza)}`);
}
const oran = (t) => (t.match(/aspect-ratio:\s*[^;}!]+/g) || []).map((x) => x.split(':')[1].trim());
ekle('diğer aspect-ratio değerleri aynen kaldı',
     oran(ONC).length === oran(SON).length
     && oran(ONC).every((v, i) => v === oran(SON)[i] || (v === '3/4' && oran(SON)[i] === '2/3')),
     `${oran(SON).filter((v) => v === '2/3').length} adet 2/3 · diğerleri: `
     + [...new Set(oran(SON).filter((v) => v !== '2/3'))].join(' '));
ekle('3/4 hiç kalmadı', say(SON, 'aspect-ratio:3/4') === 0 && say(ONC, 'aspect-ratio:3/4') === 2);
ekle('CR yok', !SON.includes('\r') && !ONC.includes('\r'));

const kirmizi = iddia.filter((x) => !x.ok);
for (const x of iddia) console.log(`${x.ok ? 'YESIL' : 'KIRMIZI'}  ${x.ad}${x.not ? '  —  ' + x.not : ''}`);
console.log(`\n${iddia.length - kirmizi.length}/${iddia.length} yesil`);
process.exit(kirmizi.length ? 1 : 0);
