// #996127 — SİPARİŞ ALINDI / ÖDEME HATASI İKONU: 72px → 52px (masaüstü) + 44px (≤749px)
//
// İKİ yama dosyası DOĞRULUK KAYNAĞIDIR; içerik SÖKÜLÜR, elle kopyalanmaz
// (bu depoda "kopya = sessiz kayma" ölçülmüş arıza sınıfı):
//   tema-yamalari/996127-siparis-ikon/{ONCESI,SONRASI}/sections__via-order-success.liquid
//   tema-yamalari/996127-siparis-ikon/{ONCESI,SONRASI}/sections__via-order-error.liquid
//
// NİÇİN ÖLÇÜM, NİÇİN "52 YAZIYOR MU" DEĞİL: şikâyet bir SAYI değil, bir ORAN —
// «ikon çok büyük duruyor». Daire başlığın 2,05 katıydı. Çivi, dairenin h1 punto'suna
// oranını ölçer.
//
// MOBİL NİÇİN AYRI TUR: h1 `clamp(1.6rem,4vw,2.2rem)` ile 390 px'te TABANA (25,6px)
// iniyor. İlk turda yalnız masaüstü küçültülmüştü ve oran 390 px'te 2,03'te kalmıştı
// (bu çivi ölçtü). Artık ≤749 px'te daire 44px / tik 21px, hata dairesi 44px / 23px.
// Tarayıcı eklentisiyle 390 px alınamıyor; Playwright gerçek viewport verir.
//
// NEGATİF KANIT: aynı ölçümler ONCESI dosyalarıyla da koşar. ONCESI'de @media YOK,
// yani 390 px'te de 72px ölçmeli. Ölçmüyorsa çivinin kendisi bozuktur.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const P = (k, f) => new URL(`../tema-yamalari/996127-siparis-ikon/${k}/${f}`, import.meta.url);
const oku = (k, f) => readFileSync(P(k, f), 'utf8');
const BASARI = 'sections__via-order-success.liquid';
const HATA = 'sections__via-order-error.liquid';
const MEDYA_RE = /[ ]{2}@media \(max-width: 749px\) \{[\s\S]*?\n[ ]{2}\}\n/;

// Liquid → HTML. Markup'ta koşul/döngü YOK (ölçüldü), bu yüzden sökme güvenli:
// comment bloğu, <script> ve {% schema %} atılır; {{ ... | default:'X' }} → X.
function html(liq) {
  return liq
    .replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(/\{%\s*schema\s*%\}[\s\S]*?\{%\s*endschema\s*%\}/g, '')
    .replace(/\{\{[^}]*?\|\s*default:\s*'([^']*)'\s*\}\}/g, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .trim();
}

const iddia = [];
const ekle = (ad, ok, not = '') => iddia.push({ ad, ok, not });
const yakin = (a, b, tol = 1) => Math.abs(a - b) <= tol;

const b = await chromium.launch({ channel: 'chrome' });

async function olc(govde, genislik, secici) {
  const ctx = await b.newContext({ viewport: { width: genislik, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.setContent(`<!doctype html><meta charset=utf-8>
    <meta name=viewport content="width=device-width,initial-scale=1">
    <style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif}</style>
    ${govde}`);
  // ⚠ ÖLÇÜLDÜ (ilk koşu): .via-success__icon `animation: viaPop .4s` ile scale(0)→scale(1)
  //   yapıyor ve getBoundingClientRect() TRANSFORM'u sayar. 150 ms'de daire 72 yerine
  //   54,6 px ölçülüyordu — sahte kırmızı. Animasyonun BİTMESİ beklenir; animasyonu
  //   kapatmak yerine beklemek, canlıdaki son durumu ölçmeyi sürdürür.
  await p.evaluate(() => Promise.all(
    document.getAnimations().map((a) => a.finished.catch(() => {}))));
  await p.waitForTimeout(150);
  const o = await p.evaluate((sec) => {
    const ikon = document.querySelector(sec.ikon);
    const ic = sec.ic ? document.querySelector(sec.ic) : null;
    const h1 = document.querySelector('h1');
    const r = (e) => { const x = e.getBoundingClientRect(); return { w: +x.width.toFixed(1), h: +x.height.toFixed(1) }; };
    const cs = getComputedStyle(ikon);
    return {
      daire: r(ikon),
      ic: ic ? r(ic) : null,
      altBosluk: parseFloat(cs.marginBottom),
      fontSize: parseFloat(cs.fontSize),
      lineHeight: cs.lineHeight,
      h1Punto: parseFloat(getComputedStyle(h1).fontSize),
      yatayOrta: Math.abs((ikon.getBoundingClientRect().left + ikon.getBoundingClientRect().right) / 2
                          - document.documentElement.clientWidth / 2) < 2,
    };
  }, secici);
  await ctx.close();
  return o;
}

const SEC_OK = { ikon: '.via-success__icon', ic: '.via-success__icon svg' };
const SEC_ERR = { ikon: '.via-err__icon', ic: null };
const H_OK_ONC = html(oku('ONCESI', BASARI));
const H_OK_SON = html(oku('SONRASI', BASARI));
const H_ERR_ONC = html(oku('ONCESI', HATA));
const H_ERR_SON = html(oku('SONRASI', HATA));

// ───────────── 1) NEGATİF KANIT — ONCESI gerçekten 72px mi, mobilde de öyle mi? ─────────────
const oncOk = await olc(H_OK_ONC, 1280, SEC_OK);
const oncErr = await olc(H_ERR_ONC, 1280, SEC_ERR);
const oncOkM = await olc(H_OK_ONC, 390, SEC_OK);
const oncErrM = await olc(H_ERR_ONC, 390, SEC_ERR);
ekle('NEGATİF: ONCESI başarı dairesi 72×72', yakin(oncOk.daire.w, 72) && yakin(oncOk.daire.h, 72),
     `${oncOk.daire.w}×${oncOk.daire.h}`);
ekle('NEGATİF: ONCESI tik SVG 34×34', yakin(oncOk.ic.w, 34), `${oncOk.ic.w}×${oncOk.ic.h}`);
ekle('NEGATİF: ONCESI hata dairesi 72×72', yakin(oncErr.daire.w, 72), `${oncErr.daire.w}×${oncErr.daire.h}`);
ekle('NEGATİF: ONCESI 390 px\'te de 72px (@media yok)',
     yakin(oncOkM.daire.w, 72) && yakin(oncErrM.daire.w, 72),
     `başarı ${oncOkM.daire.w} · hata ${oncErrM.daire.w}`);
ekle('NEGATİF: ONCESI dosyalarında @media yok',
     !oku('ONCESI', BASARI).includes('@media') && !oku('ONCESI', HATA).includes('@media'));

// ───────────── 2) SONRASI — masaüstü 1280 px ─────────────
const okD = await olc(H_OK_SON, 1280, SEC_OK);
ekle('1280: başarı dairesi 52×52', yakin(okD.daire.w, 52) && yakin(okD.daire.h, 52),
     `${okD.daire.w}×${okD.daire.h}`);
ekle('1280: tik SVG 25×25', yakin(okD.ic.w, 25), `${okD.ic.w}×${okD.ic.h}`);
ekle('1280: alt boşluk 20px', yakin(okD.altBosluk, 20), `${okD.altBosluk}px`);
ekle('1280: daire yatay ortada', okD.yatayOrta);
ekle('1280: ikon/daire oranı korundu', Math.abs(okD.ic.w / okD.daire.w - oncOk.ic.w / oncOk.daire.w) < 0.02,
     `${(oncOk.ic.w / oncOk.daire.w).toFixed(3)} → ${(okD.ic.w / okD.daire.w).toFixed(3)}`);
const katOnce = oncOk.daire.h / oncOk.h1Punto, katSonra = okD.daire.h / okD.h1Punto;
ekle('1280: daire/h1 oranı 2,05 → ~1,48', katSonra < katOnce && yakin(katSonra, 1.48, 0.12),
     `${katOnce.toFixed(2)} kat → ${katSonra.toFixed(2)} kat`);

const errD = await olc(H_ERR_SON, 1280, SEC_ERR);
ekle('1280: hata dairesi 52×52', yakin(errD.daire.w, 52), `${errD.daire.w}×${errD.daire.h}`);
ekle('1280: hata font 27px / line-height 52px',
     yakin(errD.fontSize, 27) && yakin(parseFloat(errD.lineHeight), 52),
     `${errD.fontSize}px / ${errD.lineHeight}`);
ekle('1280: hata punto/daire oranı korundu',
     Math.abs(errD.fontSize / errD.daire.h - oncErr.fontSize / oncErr.daire.h) < 0.02,
     `${(oncErr.fontSize / oncErr.daire.h).toFixed(3)} → ${(errD.fontSize / errD.daire.h).toFixed(3)}`);

// ───────────── 3) SONRASI — mobil 390 px (asıl orantısızlığın göründüğü yer) ─────────────
const okM = await olc(H_OK_SON, 390, SEC_OK);
ekle('390: başarı dairesi 44×44', yakin(okM.daire.w, 44) && yakin(okM.daire.h, 44),
     `${okM.daire.w}×${okM.daire.h}`);
ekle('390: tik SVG 21×21', yakin(okM.ic.w, 21), `${okM.ic.w}×${okM.ic.h}`);
ekle('390: ikon/daire oranı korundu (0,477)',
     Math.abs(okM.ic.w / okM.daire.w - oncOk.ic.w / oncOk.daire.w) < 0.02,
     `${(okM.ic.w / okM.daire.w).toFixed(3)}`);
const katOnceM = oncOkM.daire.h / oncOkM.h1Punto, katSonraM = okM.daire.h / okM.h1Punto;
ekle('390: daire/h1 oranı 2,81 → ~1,72', katSonraM < katOnceM && yakin(katSonraM, 1.72, 0.12),
     `${katOnceM.toFixed(2)} kat → ${katSonraM.toFixed(2)} kat (h1 ${okM.h1Punto}px)`);
ekle('390: masaüstüyle mobil oran farkı kapandı (<0,30)',
     Math.abs(katSonraM - katSonra) < 0.30, `1280 ${katSonra.toFixed(2)} · 390 ${katSonraM.toFixed(2)}`);
ekle('390: daire yatay ortada', okM.yatayOrta);
ekle('390: yatay taşma yok', okM.daire.w <= 390);

const errM = await olc(H_ERR_SON, 390, SEC_ERR);
ekle('390: hata dairesi 44×44', yakin(errM.daire.w, 44) && yakin(errM.daire.h, 44),
     `${errM.daire.w}×${errM.daire.h}`);
ekle('390: hata font 23px (38 × 44/72 = 23,2)', yakin(errM.fontSize, 23), `${errM.fontSize}px`);
ekle('390: hata line-height = daire yüksekliği (⚠ dikey ortalı)',
     yakin(parseFloat(errM.lineHeight), 44), errM.lineHeight);
ekle('390: hata punto/daire oranı korundu',
     Math.abs(errM.fontSize / errM.daire.h - oncErr.fontSize / oncErr.daire.h) < 0.02,
     `${(errM.fontSize / errM.daire.h).toFixed(3)}`);

// ───────────── 4) KIRILIM — 749 mobil, 750 masaüstü; mobil kural sızmıyor ─────────────
const ok749 = await olc(H_OK_SON, 749, SEC_OK);
const ok750 = await olc(H_OK_SON, 750, SEC_OK);
ekle('kırılım: 749 px → 44px', yakin(ok749.daire.w, 44), `${ok749.daire.w}`);
ekle('kırılım: 750 px → 52px (mobil kural sızmıyor)', yakin(ok750.daire.w, 52), `${ok750.daire.w}`);
const err749 = await olc(H_ERR_SON, 749, SEC_ERR);
const err750 = await olc(H_ERR_SON, 750, SEC_ERR);
ekle('kırılım: hata 749 → 44px / 750 → 52px',
     yakin(err749.daire.w, 44) && yakin(err750.daire.w, 52),
     `${err749.daire.w} / ${err750.daire.w}`);

// ───────────── 5) Metin kapıları — yama BAŞKA bir şeye dokunmamalı ─────────────
// Başarı dosyasında İKİ satır değişir (daire + svg), hata dosyasında BİR.
// Bunun ÜSTÜNE her iki dosya tek bir @media bloğu KAZANIR; blok sökülüp karşılaştırılır.
for (const [ad, dosya, beklenenSatir] of [['başarı', BASARI, 2], ['hata', HATA, 1]]) {
  const o = oku('ONCESI', dosya), s = oku('SONRASI', dosya);
  const m = s.match(MEDYA_RE);
  ekle(`${ad}: tam 1 @media bloğu eklendi`, !!m && (s.match(/@media/g) || []).length === 1);
  if (!m) continue;
  const sMedyasiz = s.replace(MEDYA_RE, '');
  ekle(`${ad}: @media dışında uzunluk değişmedi`, sMedyasiz.length === o.length,
       `${o.length} → ${sMedyasiz.length} (+blok ${m[0].length})`);
  const sat = o.split('\n').map((x, i) => x === sMedyasiz.split('\n')[i] ? null : i + 1).filter(Boolean);
  ekle(`${ad}: @media dışında tam ${beklenenSatir} satır değişti`, sat.length === beklenenSatir,
       `satır ${sat.join(',')}`);
  ekle(`${ad}: @media </style> içinde`, s.indexOf(m[0]) < s.indexOf('</style>'));
  ekle(`${ad}: CR yok`, !s.includes('\r'));
  const dilim = (t, a, z) => { const i = t.indexOf(a); return i < 0 ? '' : t.slice(i, t.indexOf(z, i) + z.length); };
  ekle(`${ad}: schema bayt bayt aynı`,
       dilim(o, '{% schema %}', '{% endschema %}') === dilim(s, '{% schema %}', '{% endschema %}'));
  if (dosya === BASARI) {
    ekle('başarı: script bloğu bayt bayt aynı',
         dilim(o, '<script>', '</script>') === dilim(s, '<script>', '</script>'));
    for (const imza of ['via-pur-', 'vm_ga4_purchase_', 'viaMetaPurchase', '@keyframes viaPop']) {
      const say = (t) => t.split(imza).length - 1;
      ekle(`başarı: ${imza} dokunulmadı`, say(o) === say(s), `${say(o)} → ${say(s)}`);
    }
  } else {
    ekle('hata: ⚠ karakteri duruyor', s.includes('⚠'));
    ekle('hata: kenarlık 2px korundu', s.includes('border: 2px solid #ffcdd2'));
  }
}

await b.close();

const kirmizi = iddia.filter((x) => !x.ok);
for (const x of iddia) console.log(`${x.ok ? 'YESIL' : 'KIRMIZI'}  ${x.ad}${x.not ? '  —  ' + x.not : ''}`);
console.log(`\n${iddia.length - kirmizi.length}/${iddia.length} yesil`);
process.exit(kirmizi.length ? 1 : 0);
