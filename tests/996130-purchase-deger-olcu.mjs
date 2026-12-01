// #996130 — PURCHASE DEĞERİ VE KALEMLERİ (madde 2 · C + D)
//
// YAMA DOSYALARI DOĞRULUK KAYNAĞIDIR; markup ve script SÖKÜLÜR, elle kopyalanmaz
// (bu depoda «kopya = sessiz kayma» ölçülmüş arıza sınıfı):
//   tema-yamalari/996130-purchase-deger/{ONCESI,SONRASI}/sections__via-order-success.liquid
//
// NİÇİN DAVRANIŞ ÖLÇÜMÜ, NİÇİN «kod şu satırı içeriyor mu» DEĞİL: şikâyet Meta'nın
// «value alanları tespit edilemiyor» uyarısı. Ölçülecek şey, sayfanın GERÇEKTEN
// `fbq('track','Purchase', …)` çağrısını hangi koşullarda ve hangi gövdeyle yaptığı.
// Çivi bu yüzden sayfayı gerçek bir tarayıcıda, gerçek query string'le açar; `fbq`,
// `gtag` ve `fetch` SAHTEdir (ağa çıkılmaz, Meta'ya hiçbir şey gitmez) ve çağrı
// gövdeleri okunur.
//
// ÖLÇÜLEN DÖRT İDDİA
//   C) Yedek tetikleyici DOM'dan BAĞIMSIZ: `[data-order-items]` yuvası yoksa ya da
//      kalem listesi boşsa ÖNCESİ'nde Purchase HİÇ gitmiyor, SONRASI'nda gidiyor.
//   D) Purchase'a `content_type:'product'` + `content_ids`/`contents` (VARYANT id,
//      Yunus 30 Kas) + `num_items` ekleniyor; ÖNCESİ'nde bu alanlar YOK.
//   ⛔ ÇİFT SAYIM YOK: aynı sipariş ikinci kez açılınca olay gitmiyor (localStorage
//      damgası) ve tek sayfa ömründe tam 1 kez gidiyor.
//   ⛔ KALEM BEKLEME OLAYI KAYBETMİYOR: /cart.js hata verse ya da fbq geç gelse de
//      Purchase yine TAM 1 kez, DEĞERLİ gidiyor.
//
// FİKSTÜR SINIRI (dürüstlük notu): `fetch` sahte olduğu için Shopify'ın gerçek sepet
// yanıtı değil, ölçüm için kurulmuş sepet kullanılıyor; alan adları canlı /cart.js
// ile birebir (variant_id, quantity, price=kuruş). Gerçek sayfa ölçümü ayrı adımdır
// (önizlemede `window.__viaMetaPur` okunur).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const KOK = '../tema-yamalari/996130-purchase-deger/';
const oku = (p) => readFileSync(new URL(KOK + p, import.meta.url), 'utf8');
const DOSYA = 'sections__via-order-success.liquid';
const ONC = oku('ONCESI/' + DOSYA);
const SON = oku('SONRASI/' + DOSYA);
const MD5 = JSON.parse(oku('md5.json'))['sections/via-order-success.liquid'];

const iddia = [];
const ekle = (ad, ok, not = '') => iddia.push({ ad, ok, not });
const say = (t, x) => t.split(x).length - 1;
const yorumsuz = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const md5 = (t) => createHash('md5').update(Buffer.from(t, 'utf8')).digest('hex');
const dilim = (t, a, z) => t.slice(t.indexOf(a), t.indexOf(z) + z.length);

// ───────────── 1) METİN KAPILARI ─────────────
ekle('ONCESI md5 = md5.json.once', md5(ONC) === MD5.once, md5(ONC));
ekle('SONRASI md5 = md5.json.sonra', md5(SON) === MD5.sonra, md5(SON));
ekle('CR yok (LF)', !ONC.includes('\r') && !SON.includes('\r'));
ekle('<style> bloğu bayt bayt aynı (CSS'.concat(' hiç değişmedi)'),
     dilim(ONC, '<style>', '</style>') === dilim(SON, '<style>', '</style>'));
ekle('{% schema %} bayt bayt aynı',
     dilim(ONC, '{% schema %}', '{% endschema %}') === dilim(SON, '{% schema %}', '{% endschema %}'));
ekle('<script> öncesi (markup) bayt bayt aynı',
     ONC.slice(0, ONC.indexOf('<script>')) === SON.slice(0, SON.indexOf('<script>')));
ekle('</script> sonrası bayt bayt aynı',
     ONC.slice(ONC.indexOf('</script>')) === SON.slice(SON.indexOf('</script>')));
for (const [imza, bek] of [["fbq('track', 'Purchase'", 1], ['window.fbq(', 1],
                           ["gtag('event', 'purchase'", 1], ['/cart/clear.js', 1]]) {
  ekle(`${imza} sayısı değişmedi (${bek})`,
       say(yorumsuz(ONC), imza) === bek && say(yorumsuz(SON), imza) === bek,
       `${say(yorumsuz(ONC), imza)} → ${say(yorumsuz(SON), imza)}`);
}
ekle("KODDA 'product_group' yok (katalog VARYANT id — Yunus 30 Kas)",
     !yorumsuz(SON).includes('product_group'));
ekle("content_type değeri 'product'", SON.includes("gov.content_type = 'product';"));
ekle('yeni: /cart.js anlık görüntüsü tek GET',
     say(yorumsuz(SON), "fetch('/cart.js'") === 1 && say(yorumsuz(ONC), "fetch('/cart.js'") === 0);
ekle('/cart.js GET, /cart/clear.js çağrısından ÖNCE yazılmış',
     yorumsuz(SON).indexOf("fetch('/cart.js'") < yorumsuz(SON).indexOf('/cart/clear.js'));
for (const imza of ["'via_fb_pur_'", "eventID: 'via-pur-'", "'vm_ga4_purchase_'"]) {
  ekle(`tekilleştirme imzası korundu: ${imza}`,
       say(yorumsuz(ONC), imza) === say(yorumsuz(SON), imza));
}
const boxDilim = (t) => dilim(t, 'var box = document.querySelector(', "box.style.display = 'block';");
ekle('C: yedek tetikleyici artık if(box) içinde DEĞİL',
     boxDilim(ONC).includes('__viaMetaPurBekle') && !boxDilim(SON).includes('__viaMetaPurBekle'));

// ── «1 saat kuralı» metin kapıları ──
ekle('SAAT: sınır TEK sabitte (3600 sn)',
     SON.includes('var _VIA_SAAT_SN = 3600;') && say(yorumsuz(SON), '_VIA_SAAT_SN') === 2);
ekle('SAAT: yaş BİLİNMİYORSA olay gönderilir (kural)',
     SON.includes('yas === null || yas <= _VIA_SAAT_SN'));
ekle('SAAT: iki olay da kapıda — _viaYas/_viaTazeMi üçer kez (tanım + GA4 + Purchase)',
     say(yorumsuz(SON), '_viaYas(') === 3 && say(yorumsuz(SON), '_viaTazeMi(') === 3);
ekle('SAAT: yaş MÜŞTERİNİN SAATİNDEN hesaplanmıyor (yaş bloğunda Date.now/new Date/getTime yok)',
     !/Date\.now|new Date|getTime/.test(
       yorumsuz(dilim(SON, 'var _viaYasSozu = null;', 'function _viaTazeMi'))));
ekle('SAAT: havale/kapıda için ?siparis= kipi, kart için ?draft=',
     say(yorumsuz(SON), 'order-name?') === 2 && say(yorumsuz(SON), 'siparis=') === 1
     && say(yorumsuz(SON), 'yas_sn') === 1);
ekle('SAAT: API tabanı kopyalanmadı (ham URL tek yerde)',
     say(yorumsuz(SON), 'https://mctpt0va3m.execute-api.eu-north-1.amazonaws.com/prod') === 1);
ekle('SAAT: ONCESI\'de böyle bir kapı YOK (negatif kanıt)',
     !ONC.includes('_viaTazeMi') && !ONC.includes('yas_sn'));

// ───────────── Liquid → ölçülebilir HTML ─────────────
const liquidsiz = (t) => t
  .replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')
  .replace(/\{%-?\s*schema\s*-?%\}[\s\S]*?\{%-?\s*endschema\s*-?%\}/g, '')
  .replace(/\{\{[\s\S]*?\}\}/g, 'X')
  .replace(/\{%-?[\s\S]*?-?%\}/g, '');

const sayfaKur = (kaynak, { boxVar = true } = {}) => {
  let g = liquidsiz(kaynak);
  if (!boxVar) g = g.replace(/<div data-order-items[\s\S]*?><\/div>/, '');
  return `<!doctype html><html><head><meta charset="utf-8"><title>test</title></head><body>${g}</body></html>`;
};

// Ölçüm için sahte sepet — alan adları canlı /cart.js ile birebir
const SEPET2 = { item_count: 3, items: [
  { variant_id: 51835342291076, quantity: 1, price: 49000 },
  { variant_id: 67880394588292, quantity: 2, price: 31500 }] };
const SEPET1 = { item_count: 1, items: [{ variant_id: 51835342291076, quantity: 1, price: 95000 }] };
const SEPET0 = { item_count: 0, items: [] };

const ORDER_NAME_OK = { ok: true, completed: true, name: '#1032', total: '950.00',
                        status_url: 'https://x/y', items: [{ title: 'Ürün', qty: 1, price: '950.00' }] };
const ORDER_NAME_KALEMSIZ = { ...ORDER_NAME_OK, items: [] };

const STUB = () => {
  window.__fbq = []; window.__gtag = []; window.__istek = [];
  window.fbq = function () { window.__fbq.push([...arguments]); };
  window.gtag = function () { window.__gtag.push([...arguments]); };
};

// #996130-SAAT: `yasSn` = sunucunun döndürdüğü `yas_sn` (saniye).
//   sayı  → o yaş · null → alan HİÇ yok (BİLİNMİYOR) · 'hata' → uç 500 döner
async function kos(sayfaHtml, sorgu, { sepet = SEPET2, sepetHata = false,
                                       orderName = null, fbqGec = 0, yasSn = null, ctx } = {}) {
  const sf = await ctx.newPage();
  const istek = [];
  await sf.route('**/*', async (route) => {
    const u = route.request().url();
    istek.push(u.replace('https://vm-test.local', ''));
    if (u.includes('/cart.js')) {
      if (sepetHata) return route.fulfill({ status: 500, body: 'hata' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sepet) });
    }
    if (u.includes('/cart/clear.js')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
    if (u.includes('order-name')) {
      if (yasSn === 'hata') return route.fulfill({ status: 500, body: 'hata' });
      // `?siparis=` kipi (havale/kapıda) YALNIZ yaş döner — sunucuda da öyle.
      const yas = yasSn === null ? {} : { yas_sn: yasSn };
      if (u.includes('siparis=')) {
        return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ok: true, ...yas }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ ...(orderName || { ok: true, completed: false }), ...yas }) });
    }
    if (u.startsWith('https://vm-test.local/sayfa')) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: sayfaHtml });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  // fbq GEÇ gelsin senaryosu: sayfa açılırken fbq YOK, sonra tanımlanır
  await sf.addInitScript(fbqGec
    ? () => { window.__fbq = []; window.__gtag = []; window.gtag = function () { window.__gtag.push([...arguments]); }; }
    : STUB);
  await sf.goto('https://vm-test.local/sayfa' + sorgu, { waitUntil: 'domcontentloaded' });
  if (fbqGec) {
    await sf.waitForTimeout(fbqGec);
    await sf.evaluate(() => { window.fbq = function () { window.__fbq.push([...arguments]); }; });
  }
  try {
    await sf.waitForFunction(() => (window.__fbq || []).length > 0, { timeout: 5000 });
  } catch { /* olay hiç gitmemiş olabilir — ölçümün kendisi bu */ }
  await sf.waitForTimeout(600);
  const o = await sf.evaluate(() => ({
    fbq: window.__fbq || [], gtag: window.__gtag || [], pur: window.__viaMetaPur || null,
    tasinan: (function () {
      const t = document.querySelector('[data-vm-tasinan-sonuc]');
      return t ? t.innerHTML.slice(0, 80) : null;
    })(),
    siparisNo: (document.querySelector('[data-order-no-val]') || {}).textContent || '',
  }));
  await sf.close();
  return { ...o, istek };
}

const purchase = (r) => r.fbq.filter((a) => a[0] === 'track' && a[1] === 'Purchase');
const govde = (r) => { const p = purchase(r)[0]; return p ? p[2] : null; };
const kimlik = (r) => { const p = purchase(r)[0]; return p ? p[3] : null; };

const tarayici = await chromium.launch({ channel: 'chrome' });
try {
  const yeniCtx = () => tarayici.newContext({ viewport: { width: 1280, height: 900 } });
  const SAYFA = { ONCESI: sayfaKur(ONC), SONRASI: sayfaKur(SON) };
  const SAYFA_BOXSUZ = { ONCESI: sayfaKur(ONC, { boxVar: false }),
                         SONRASI: sayfaKur(SON, { boxVar: false }) };

  // ── Senaryo 1: havale — tutar URL'de (bugünkü yol) ──
  for (const d of ['ONCESI', 'SONRASI']) {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA[d], '?order=1298&yontem=havale&total=1750', { ctx, sepet: SEPET2 });
    await ctx.close();
    const g = govde(r);
    ekle(`S1 ${d}: Purchase TAM 1 kez gitti`, purchase(r).length === 1, `${purchase(r).length} olay`);
    ekle(`S1 ${d}: value 1750 · currency TRY · order_id 1298`,
         !!g && g.value === 1750 && g.currency === 'TRY' && g.order_id === '1298',
         g ? `value=${g.value} ${g.currency} order=${g.order_id}` : 'olay yok');
    ekle(`S1 ${d}: eventID via-pur-1298 (CAPI ile aynı biçim)`,
         !!kimlik(r) && kimlik(r).eventID === 'via-pur-1298');
    if (d === 'ONCESI') {
      ekle('S1 ONCESI: kalem alanları YOK (negatif kanıt)',
           !!g && !g.content_type && !g.content_ids && !g.contents && !g.num_items);
    } else {
      ekle("S1 SONRASI: content_type 'product'", !!g && g.content_type === 'product', g && g.content_type);
      ekle('S1 SONRASI: content_ids = VARYANT id listesi',
           !!g && Array.isArray(g.content_ids) && g.content_ids.length === 2
           && g.content_ids[0] === '51835342291076' && g.content_ids[1] === '67880394588292',
           g && JSON.stringify(g.content_ids));
      ekle('S1 SONRASI: contents id+quantity+item_price (TL)',
           !!g && g.contents.length === 2 && g.contents[0].item_price === 490
           && g.contents[1].quantity === 2 && g.contents[1].item_price === 315,
           g && JSON.stringify(g.contents));
      ekle('S1 SONRASI: num_items = toplam adet (3)', !!g && g.num_items === 3, g && String(g.num_items));
      ekle('S1 SONRASI: /cart.js GET, /cart/clear.js çağrısından ÖNCE gitti',
           r.istek.findIndex((u) => u.includes('/cart.js'))
           < r.istek.findIndex((u) => u.includes('/cart/clear.js')),
           r.istek.filter((u) => u.includes('cart')).join(' → '));
    }
    ekle(`S1 ${d}: GA4 purchase da 1 kez (bozulmadı)`,
         r.gtag.filter((a) => a[0] === 'event' && a[1] === 'purchase').length === 1);
    ekle(`S1 ${d}: havale/IBAN taşınan bloğu yok (sessionStorage boş)`, r.tasinan === null);
  }

  // ── Senaryo 2: kart + madde 2-A (yontem=kart&total=…) ──
  for (const d of ['ONCESI', 'SONRASI']) {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA[d], '?ref=vm1318136643716tmvrv6scb&order=1318136643716&yontem=kart&total=950',
                        { ctx, sepet: SEPET1, orderName: ORDER_NAME_OK });
    await ctx.close();
    const g = govde(r);
    ekle(`S2 ${d}: Purchase TAM 1 kez · value 950`,
         purchase(r).length === 1 && !!g && g.value === 950, `${purchase(r).length} olay`);
    ekle(`S2 ${d}: yontem=kart iken IBAN/havale içeriği BASILMADI`, r.tasinan === null);
    if (d === 'SONRASI') {
      ekle('S2 SONRASI: kalemler var (kart yolunda sepet temizlenmemiş)',
           !!g && g.content_type === 'product' && g.content_ids.length === 1
           && g.content_ids[0] === '51835342291076', g && JSON.stringify(g.content_ids));
    } else {
      ekle('S2 ONCESI: kalem alanları YOK', !!g && !g.content_ids);
    }
    ekle(`S2 ${d}: sipariş no API'den geldi (#1032)`, r.siparisNo === '#1032', r.siparisNo);
  }

  // ── Senaryo 3: C'nin ta kendisi — tutar URL'de YOK, [data-order-items] YUVASI YOK ──
  for (const d of ['ONCESI', 'SONRASI']) {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA_BOXSUZ[d], '?ref=vm1318136643716tmvrv6scb&order=1318136643716',
                        { ctx, sepet: SEPET1, orderName: ORDER_NAME_OK });
    await ctx.close();
    const g = govde(r);
    if (d === 'ONCESI') {
      ekle('S3 ONCESI: Purchase HİÇ gitmedi — ÖLÇÜLEN HATA (yuva yok → ciro sinyali yok)',
           purchase(r).length === 0, `${purchase(r).length} olay`);
    } else {
      ekle('S3 SONRASI: Purchase TAM 1 kez gitti (yedek DOM\'dan bağımsız)',
           purchase(r).length === 1, `${purchase(r).length} olay`);
      ekle('S3 SONRASI: değer sipariş özeti API\'sinden (950)', !!g && g.value === 950, g && String(g.value));
      ekle('S3 SONRASI: kalemler de eklendi', !!g && g.content_type === 'product');
    }
  }

  // ── Senaryo 4: tutar URL'de yok, yuva VAR ama kalem listesi BOŞ ──
  for (const d of ['ONCESI', 'SONRASI']) {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA[d], '?ref=vm1318136643716tmvrv6scb&order=1318136643716',
                        { ctx, sepet: SEPET1, orderName: ORDER_NAME_KALEMSIZ });
    await ctx.close();
    ekle(`S4 ${d}: API kalem listesi boşken Purchase ${d === 'ONCESI' ? 'GİTMEDİ' : 'GİTTİ'}`,
         purchase(r).length === (d === 'ONCESI' ? 0 : 1), `${purchase(r).length} olay`);
  }

  // ── Senaryo 5: ÇİFT SAYIM — aynı bağlamda sayfa İKİNCİ kez açılır ──
  {
    const ctx = await yeniCtx();
    const r1 = await kos(SAYFA.SONRASI, '?order=1298&yontem=havale&total=1750', { ctx });
    const r2 = await kos(SAYFA.SONRASI, '?order=1298&yontem=havale&total=1750', { ctx });
    await ctx.close();
    ekle('S5: ilk açılışta 1, İKİNCİ açılışta 0 Purchase (localStorage damgası)',
         purchase(r1).length === 1 && purchase(r2).length === 0,
         `${purchase(r1).length} / ${purchase(r2).length}`);
  }

  // ── Senaryo 6: geçersiz tutar → olay GİTMEZ ──
  for (const t of ['0', 'abc', '-5']) {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.SONRASI, `?order=1299&yontem=havale&total=${t}`, { ctx });
    await ctx.close();
    ekle(`S6 SONRASI: total=${t} iken Purchase gitmedi`, purchase(r).length === 0,
         `${purchase(r).length} olay`);
  }

  // ── Senaryo 7: /cart.js HATA → olay kalemsiz ama DEĞERLİ gider (olay kaybolmaz) ──
  {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.SONRASI, '?order=1301&yontem=havale&total=1234', { ctx, sepetHata: true });
    await ctx.close();
    const g = govde(r);
    ekle('S7 SONRASI: sepet GET hata verse de Purchase TAM 1 ve value 1234',
         purchase(r).length === 1 && !!g && g.value === 1234, `${purchase(r).length} olay`);
    ekle('S7 SONRASI: kalem alanları eklenmedi (uydurulmadı)', !!g && !g.content_ids);
  }

  // ── Senaryo 8: sepet BOŞ (havale/kapıda yolu) → değerli, kalemsiz ──
  {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.SONRASI, '?order=1302&yontem=havale&total=500', { ctx, sepet: SEPET0 });
    await ctx.close();
    const g = govde(r);
    ekle('S8 SONRASI: sepet boşken Purchase 1 kez, value 500, kalemsiz',
         purchase(r).length === 1 && !!g && g.value === 500 && !g.content_ids);
  }

  // ── Senaryo 9: fbq GEÇ gelir (canlıda async) → yine TAM 1 ──
  {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.SONRASI, '?order=1303&yontem=havale&total=777', { ctx, fbqGec: 1200 });
    await ctx.close();
    const g = govde(r);
    ekle('S9 SONRASI: fbq 1,2 sn geç gelse de Purchase TAM 1 (250 ms yeniden deneme)',
         purchase(r).length === 1 && !!g && g.value === 777, `${purchase(r).length} olay`);
    ekle('S9 SONRASI: geç gelen fbq\'da kalemler de var', !!g && g.content_type === 'product');
  }

  // ── Senaryo 10: teşhis alanı (__viaMetaPur) önizleme ölçümü için dolu ──
  {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.SONRASI, '?order=1304&yontem=havale&total=640', { ctx, sepet: SEPET2 });
    await ctx.close();
    ekle('S10 SONRASI: window.__viaMetaPur teşhis alanı dolu (önizlemede okunacak)',
         !!r.pur && r.pur.content_type === 'product' && r.pur.num_items === 3
         && r.pur.eventID === 'via-pur-1304',
         r.pur ? JSON.stringify(r.pur).slice(0, 120) : 'yok');
  }
  // ── Senaryo 11: «1 SAAT KURALI» — yaş SUNUCUDAN, eşik 3600 sn ──
  // Yaş her yolda aynı kapıdan geçiyor: havale (?siparis=) ve kart (?draft=).
  const SAAT = [
    ['5 dk önce', 300, 1],
    ['59 dk önce', 3540, 1],
    ['61 dk önce', 3660, 0],
    ['2 gün önce', 172800, 0],
    ['yaş ALINAMADI (uç 500)', 'hata', 1],
    ['yaş alanı YOK (eski sunucu)', null, 1],
  ];
  let sip = 1400;
  for (const [ad, yas, bek] of SAAT) {
    for (const yol of ['havale', 'kart']) {
      const ctx = await yeniCtx();
      const no = yol === 'havale' ? String(++sip) : '131813664' + (++sip);
      const sorgu = yol === 'havale'
        ? `?order=${no}&yontem=havale&total=1750`
        : `?ref=vm${no}t1&order=${no}&yontem=kart&total=950`;
      const r = await kos(SAYFA.SONRASI, sorgu, { ctx, yasSn: yas, sepet: SEPET1,
                                                 orderName: yol === 'kart' ? ORDER_NAME_OK : null });
      await ctx.close();
      ekle(`S11 ${yol} · ${ad} → Purchase ${bek}`, purchase(r).length === bek,
           `${purchase(r).length} olay`);
      ekle(`S11 ${yol} · ${ad} → GA4 purchase ${bek}`,
           r.gtag.filter((a) => a[0] === 'event' && a[1] === 'purchase').length === bek);
      // Sayfa her durumda AYNEN görünür — olay kapansa bile sipariş no yazılı
      ekle(`S11 ${yol} · ${ad} → sayfa aynen görünüyor (sipariş no dolu)`,
           r.siparisNo.length > 0, r.siparisNo);
    }
  }

  // ── Senaryo 12: 1 saatten eski sipariş ÖNCESİ'nde olay GÖNDERİYOR (kural yeni) ──
  {
    const ctx = await yeniCtx();
    const r = await kos(SAYFA.ONCESI, '?order=1398&yontem=havale&total=1750',
                        { ctx, yasSn: 172800 });
    await ctx.close();
    ekle('S12 ONCESI: 2 gün önceki sipariş için olay YİNE gidiyor (kuralın yokluğu)',
         purchase(r).length === 1, `${purchase(r).length} olay`);
  }

  // ── Senaryo 13: taze sipariş + aynı tarayıcıda İKİNCİ açılış → 0 ──
  {
    const ctx = await yeniCtx();
    const r1 = await kos(SAYFA.SONRASI, '?order=1399&yontem=havale&total=1750', { ctx, yasSn: 300 });
    const r2 = await kos(SAYFA.SONRASI, '?order=1399&yontem=havale&total=1750', { ctx, yasSn: 300 });
    await ctx.close();
    ekle('S13: taze sipariş — ilk açılış 1, ikinci açılış 0 (damga kuralla birlikte çalışıyor)',
         purchase(r1).length === 1 && purchase(r2).length === 0,
         `${purchase(r1).length} / ${purchase(r2).length}`);
    // GA4 damgası sessionStorage (Meta'nın localStorage'ı DEĞİL) — yeni SEKMEDE boş
    // gelir ve olay yeniden gider. Bu MEVCUT davranış: temanın kendi notu bunu
    // açıkça yazıyor («sessionStorage DEĞİL — yeni sekmede boş gelir ve olayı İKİNCİ
    // KEZ yayar», #994753). Yama bunu değiştirmiyor; çivi ONCESI ile BİREBİR aynı
    // olduğunu ölçüyor (gerileme yok). Not: 1 saat kuralı bu açığı büyük ölçüde
    // kapatıyor — eski siparişte GA4 de artık gitmiyor (S11: 61 dk → 0).
    const ctxO = await yeniCtx();
    const o1 = await kos(SAYFA.ONCESI, '?order=1399&yontem=havale&total=1750', { ctx: ctxO, yasSn: 300 });
    const o2 = await kos(SAYFA.ONCESI, '?order=1399&yontem=havale&total=1750', { ctx: ctxO, yasSn: 300 });
    await ctxO.close();
    const ga = (r) => r.gtag.filter((a) => a[1] === 'purchase').length;
    ekle('S13: GA4 damgası sekme kapsamlı — SONRASI ile ONCESI birebir aynı (gerileme yok)',
         ga(r1) === ga(o1) && ga(r2) === ga(o2),
         `SONRASI ${ga(r1)}/${ga(r2)} · ONCESI ${ga(o1)}/${ga(o2)}`);
    ekle('S13: Meta Purchase ise ikinci açılışta GİTMİYOR (localStorage damgası)',
         purchase(r2).length === 0);
  }

  // ── Senaryo 14: eski sipariş damgayı TÜKETMEZ (kapı yüzünden atlanan olay) ──
  {
    const ctx = await yeniCtx();
    const r1 = await kos(SAYFA.SONRASI, '?order=1401&yontem=havale&total=1750', { ctx, yasSn: 7200 });
    // Aynı tarayıcıda yaş artık taze dönerse olay gidebilmeli (damga yazılmamış olmalı)
    const r2 = await kos(SAYFA.SONRASI, '?order=1401&yontem=havale&total=1750', { ctx, yasSn: 300 });
    await ctx.close();
    ekle('S14: eski siparişte olay yok ve damga YAZILMADI → taze dönünce olay gidiyor',
         purchase(r1).length === 0 && purchase(r2).length === 1,
         `${purchase(r1).length} / ${purchase(r2).length}`);
  }
} finally {
  await tarayici.close();
}

const kirmizi = iddia.filter((x) => !x.ok);
for (const x of iddia) console.log(`${x.ok ? 'YESIL' : 'KIRMIZI'}  ${x.ad}${x.not ? '  —  ' + x.not : ''}`);
console.log(`\n${iddia.length - kirmizi.length}/${iddia.length} yesil`);
process.exit(kirmizi.length ? 1 : 0);
