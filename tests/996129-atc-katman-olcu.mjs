// #996129 — «SEPETE EKLE» DÜĞMESİNİN ORTASINDAKİ GÖRÜNMEZ KATMAN
//          `.add-to-cart__added { pointer-events: none; }`
//
// YAMA VE REFERANS DOSYALARI DOĞRULUK KAYNAĞIDIR; CSS ve markup SÖKÜLÜR, elle
// kopyalanmaz (bu depoda «kopya = sessiz kayma» ölçülmüş arıza sınıfı):
//   tema-yamalari/996129-atc-katman/{ONCESI,SONRASI}/assets__via-product-overrides.css
//   tema-yamalari/996129-atc-katman/REFERANS/base-css-alinti.css              (canlı GET)
//   tema-yamalari/996129-atc-katman/REFERANS/snippets__add-to-cart-button.liquid (canlı GET)
//
// NİÇİN ÖLÇÜM, NİÇİN «kural yazıyor mu» DEĞİL: şikâyet, Meta Event Setup Tool'un
// «Sepete ekle»yi ALGILAMAMASI. Araç, tıklanan noktadaki öğeyi `elementFromPoint`
// ile bulup ONA seçici üretiyor; eline düğme değil, metinsiz/href'siz 32×32 bir
// katman geçiyor (canlı ölçüm, 29 Kas: `span.add-to-cart__added`). Çivi bu yüzden
// gerçek bir tarayıcıda VURUŞ SINAMASI (hit-testing) yapar: düğmenin merkezine
// `elementFromPoint` atar ve dönen öğenin NE olduğunu ölçer.
//
// ÖNEMLİ AYRIM: katman düğmenin İÇİNDE. Bu yüzden ÖNCESİ'nde de tıklama
// baloncuklanıp düğmeye ULAŞIYOR — site bu sayede çalışıyor. Bozuk olan akış
// değil, VURUŞ HEDEFİ: araç anlamsız bir `<span>` görüyor. Çivi ikisini ayrı ayrı
// ölçer (`dugmeyeAit` = baloncuklanma, `katmandaMi` = hedefin katmanda olması).
//
// NİÇİN `!important` GEREKMİYOR — ÖLÇÜLDÜ: base.css bu seçiciye `pointer-events`
// ATAMIYOR (2. bölüm) ve canlı taramada (500 varlık; 362 js/liquid/css dosyası)
// seçici başka HİÇBİR dosyada geçmiyor. Yani çakışacak rakip bildirim yok — 6.
// bölüm kuralın sıra TERS çevrilse bile uygulandığını gösterir. Canlı sıra ayrıca
// lehimize: snippets/stylesheets.liquid:2 → base.css, layout/theme.liquid:56 →
// via-product-overrides.css (canlı GET ile doğrulandı, 1 Ara).
//
// GÖRSEL ETKİ SIFIR İDDİASININ SINANMASI: katmanın ve çocuğunun TÜM ilgili
// hesaplanmış değerleri iki durumda karşılaştırılır; fark kümesi TAM OLARAK
// {pointer-events} olmalı. Animasyon (`[data-added='true']` → atc-slide) iki
// durumda da aynı çalışmalı.
//
// NEGATİF KANIT: aynı ölçümler ONCESI dosyasıyla da koşar. ONCESI'de vuruş hedefi
// KATMAN ALT AĞACINDA olmalı; olmuyorsa çivinin kendisi bozuktur.
//
// FİKSTÜR SINIRI (dürüstlük notu): düğme GEOMETRİSİ fikstürden gelir (3 ayrı düğme
// boyu × 2 görünüm genişliği), tema sayfasının tamamı değil. Gerçek sayfa ölçümü
// ayrı adımdır: canlıda (ÖNCESİ) ve önizlemede (SONRASI) `elementFromPoint` +
// AddToCart sayımı. Çivi mekanizmayı (kaskad, miras, vuruş sınaması) kanıtlar.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const KOK = '../tema-yamalari/996129-atc-katman/';
const oku = (p) => readFileSync(new URL(KOK + p, import.meta.url), 'utf8');

const DOSYA = 'assets__via-product-overrides.css';
const ONC = oku('ONCESI/' + DOSYA);
const SON = oku('SONRASI/' + DOSYA);
const BASE = oku('REFERANS/base-css-alinti.css');
const MARKUP = oku('REFERANS/snippets__add-to-cart-button.liquid');
const MD5 = JSON.parse(oku('md5.json'));

const iddia = [];
const ekle = (ad, ok, not = '') => iddia.push({ ad, ok, not });
const say = (t, x) => t.split(x).length - 1;
// Sayım kapıları YORUMSUZ metinde ölçülür: eklenen blok, seçici adını ve
// `pointer-events` sözcüğünü AÇIKLAMA olarak da içeriyor (yama.py'de aynı kural —
// ilk koşuda tam bu yüzden kırmızı yandı).
const yorumsuz = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const md5 = (t) => createHash('md5').update(Buffer.from(t, 'utf8')).digest('hex');

// ───────────── 1) METİN KAPILARI — blok yalnızca SONA eklendi ─────────────
ekle('SONRASI = ONCESI + blok (önek bayt bayt aynı)', SON.startsWith(ONC));
const BLOK = SON.slice(ONC.length);
ekle('ONCESI hiç değişmedi (uzunluk farkı = blok uzunluğu)',
     SON.length - ONC.length === BLOK.length, `+${BLOK.length} bayt`);
ekle('satır farkı = blok satır sayısı',
     SON.split('\n').length - ONC.split('\n').length === say(BLOK, '\n'),
     `+${say(BLOK, '\n')} satır`);
ekle('CR yok (LF)', !ONC.includes('\r') && !SON.includes('\r'));
ekle('ONCESI satır sonuyla bitiyordu (ekleme güvenli)', ONC.endsWith('\n'));
ekle('blokta yorum + TEK kuraldan başka hiçbir şey yok',
     yorumsuz(BLOK).trim() === '.add-to-cart__added { pointer-events: none; }');
ekle('seçici ONCESI\'de 0, SONRASI\'nda 1 kez (yorumsuz)',
     !yorumsuz(ONC).includes('.add-to-cart__added')
     && say(yorumsuz(SON), '.add-to-cart__added') === 1);
ekle('pointer-events yalnız 1 arttı',
     say(yorumsuz(SON), 'pointer-events') === say(yorumsuz(ONC), 'pointer-events') + 1,
     `${say(yorumsuz(ONC), 'pointer-events')} → ${say(yorumsuz(SON), 'pointer-events')}`);
for (const [imza, bek] of [['{', 1], ['}', 1], ['@media', 0], ['!important', 0]]) {
  ekle(`${imza} sayısı ${bek ? 'yalnız 1 arttı' : 'değişmedi'}`,
       say(yorumsuz(SON), imza) === say(yorumsuz(ONC), imza) + bek,
       `${say(yorumsuz(ONC), imza)} → ${say(yorumsuz(SON), imza)}`);
}
ekle('kuralda !important YOK', !yorumsuz(BLOK).includes('!important'));
const renk = (t) => [...new Set((yorumsuz(t).match(/#[0-9a-fA-F]{3,6}/g) || [])
  .map((x) => x.toLowerCase()))].sort();
ekle('renk kümesi değişmedi (yorumdaki #996129 renk sanılmadı)',
     renk(ONC).join() === renk(SON).join(), `${renk(SON).length} renk`);
ekle('ONCESI md5 = md5.json.once', md5(ONC) === MD5['assets/via-product-overrides.css'].once,
     md5(ONC));
ekle('SONRASI md5 = md5.json.sonra', md5(SON) === MD5['assets/via-product-overrides.css'].sonra,
     md5(SON));

// ───────────── 2) REFERANS kapıları ─────────────
ekle('base.css alıntısı katman kurallarını içeriyor',
     BASE.includes('.add-to-cart__added {') && BASE.includes('.add-to-cart__added-icon {')
     && BASE.includes("[data-added='true'] .add-to-cart__added {")
     && BASE.includes('@keyframes atc-slide'));
ekle('KÖK SEBEP: base.css katmana `pointer-events` ATAMIYOR',
     !yorumsuz(BASE).includes('pointer-events'));
ekle('base.css alıntısında parantezler dengeli',
     say(BASE, '{') === say(BASE, '}'), `${say(BASE, '{')}/${say(BASE, '}')}`);
ekle('katman konumu base.css\'te: absolute + %50/%50 + translate -50% -50%',
     /position:\s*absolute/.test(BASE) && /top:\s*50%/.test(BASE)
     && /left:\s*50%/.test(BASE) && /translate:\s*-50%\s*-50%/.test(BASE));
ekle('markup referansı katmanı ve çocuğunu içeriyor',
     MARKUP.includes('class="add-to-cart__added"')
     && MARKUP.includes('add-to-cart__added-icon'));
ekle('markup\'ta katmana bağlı olay YOK; `on:click` DÜĞMEDE',
     /name="add"[\s\S]{0,400}?on:click|on:click[\s\S]{0,400}?name="add"/.test(MARKUP)
     && !/add-to-cart__added"[^>]*on:/.test(MARKUP));

// ───────────── Liquid → ölçülebilir HTML ─────────────
// {% %} etiketleri atılır, İÇLERİ kalır (dallar birden görünür; ölçtüğümüz katman
// her dalda aynı). {{ }} çıktıları atılır. `{%- doc -%}` bloğu TAMAMEN atılır.
const liquidsiz = (t) => t
  .replace(/\{%-?\s*doc\s*-?%\}[\s\S]*?\{%-?\s*enddoc\s*-?%\}/g, '')
  .replace(/\{%-?\s*liquid[\s\S]*?-?%\}/g, '')
  .replace(/\{%-?[\s\S]*?-?%\}/g, '')
  .replace(/\{\{[\s\S]*?\}\}/g, '')
  // `{% unless can_add_to_cart %} disabled {% endunless %}`: etiketler atılınca
  // `disabled` ÖZNİTELİĞİ kalıyor ve düğme devre dışı ölçülüyor. Yalnız bu
  // öznitelik sökülür (996128'deki ` hidden` sökmesinin aynısı).
  .replace(/\sdisabled(?=[\s>])/g, '');

const DUGME = liquidsiz(MARKUP).trim();

// Fikstür: yalnız düğme geometrisi. base.css'in `.add-to-cart-button` bloğu
// BİLEREK alınmadı (iç içe CSS kırpılırsa geçersiz CSS olur; ayrıca
// `add-to-cart-component{display:none}` fikstürü görünmez yapar). Geometri burada
// AÇIKÇA kurulur ve ÜÇ AYRI BOYDA ölçülür — sonuç boydan bağımsız olmalı.
const FIKSTUR = `
  *{box-sizing:border-box}
  body{margin:0;font:16px system-ui}
  add-to-cart-component{display:block}
  button[name="add"]{position:relative;display:inline-flex;align-items:center;
    justify-content:center;border:0;padding:0;background:#1f7a4d;color:#fff;
    cursor:pointer;width:var(--w);height:var(--h)}
`;

const kur = (ters) => (css, w, h) => `<!doctype html><html><head><meta charset="utf-8">
<style>${FIKSTUR}</style>
${ters
    ? `<style>/* KONTROL: via-product-overrides.css ÖNCE */\n${css}</style>\n`
      + `<style>/* base.css SONRA */\n${BASE}</style>`
    : `<style>/* GERÇEK SIRA — 1) base.css */\n${BASE}</style>\n`
      + `<style>/* 2) via-product-overrides.css */\n${css}</style>`}
</head><body style="--w:${w}px;--h:${h}px">${DUGME}</body></html>`;

const OZELLIK = ['position', 'top', 'left', 'translate', 'display', 'alignItems',
  'justifyContent', 'gap', 'opacity', 'visibility', 'zIndex', 'animationName',
  'width', 'height', 'transform', 'pointerEvents'];

const BOYLAR = [[200, 48], [320, 56], [140, 40]];
const GENISLIKLER = [1280, 390];

const tarayici = await chromium.launch({ channel: 'chrome' });
const olcum = {};
try {
  for (const g of GENISLIKLER) {
    const ctx = await tarayici.newContext({ viewport: { width: g, height: 900 } });
    const sf = await ctx.newPage();
    olcum[g] = { ONCESI: {}, SONRASI: {}, TERS: {} };
    for (const [durum, css, kurucu] of [['ONCESI', ONC, kur(false)],
                                        ['SONRASI', SON, kur(false)],
                                        ['TERS', SON, kur(true)]]) {
      for (const [w, h] of BOYLAR) {
        await sf.setContent(kurucu(css, w, h), { waitUntil: 'load' });
        olcum[g][durum][`${w}x${h}`] = await sf.evaluate((ozellik) => {
          const btn = document.querySelector('button[name="add"]');
          const kat = document.querySelector('.add-to-cart__added');
          const ikon = document.querySelector('.add-to-cart__added-icon');
          const r = btn.getBoundingClientRect();
          const kr = kat.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const hesap = (n) => {
            const c = getComputedStyle(n);
            return Object.fromEntries(ozellik.map((p) => [p, c[p]]));
          };
          const bilesen = document.querySelector('add-to-cart-component');
          bilesen.setAttribute('data-added', 'true');
          const animAcik = getComputedStyle(kat).animationName;
          bilesen.removeAttribute('data-added');
          return {
            vurus: el ? el.tagName.toLowerCase()
              + (el.className ? '.' + el.className.toString().trim().replace(/\s+/g, '.') : '')
              : null,
            // hedef KATMAN ALT AĞACINDA mı (katmanın kendisi ya da çocuğu)?
            katmandaMi: !!(el && el.closest('.add-to-cart__added')),
            dugmeninKendisi: el === btn,
            // tıklama düğmeye ULAŞIR mı (baloncuklanma) — ikisinde de true olmalı
            dugmeyeAit: !!(el && el.closest('button[name="add"]') === btn),
            kutu: { w: Math.round(r.width), h: Math.round(r.height) },
            katmanKutu: { w: Math.round(kr.width), h: Math.round(kr.height),
                          sapmaX: Math.round(kr.left + kr.width / 2 - (r.left + r.width / 2)),
                          sapmaY: Math.round(kr.top + kr.height / 2 - (r.top + r.height / 2)) },
            katman: hesap(kat), ikonSt: hesap(ikon), animAcik,
          };
        }, OZELLIK);
      }
    }
    await ctx.close();
  }
} finally {
  await tarayici.close();
}

// ───────────── 3) VURUŞ SINAMASI — asıl kanıt ─────────────
for (const g of GENISLIKLER) {
  for (const b of Object.keys(olcum[g].ONCESI)) {
    const o = olcum[g].ONCESI[b], s = olcum[g].SONRASI[b];
    ekle(`${g}px · ${b} · ÖNCESİ: vuruş hedefi KATMAN ALT AĞACINDA (anlamsız span)`,
         o.katmandaMi && !o.dugmeninKendisi, o.vurus);
    ekle(`${g}px · ${b} · SONRASI: vuruş hedefi DÜĞMENİN KENDİSİ`,
         s.dugmeninKendisi && !s.katmandaMi, s.vurus);
    ekle(`${g}px · ${b} · tıklama iki durumda da düğmeye ULAŞIYOR (site çalışıyordu)`,
         o.dugmeyeAit && s.dugmeyeAit);
    ekle(`${g}px · ${b} · katman düğmenin TAM ORTASINDA (±1 px)`,
         Math.abs(o.katmanKutu.sapmaX) <= 1 && Math.abs(o.katmanKutu.sapmaY) <= 1,
         `sapma ${o.katmanKutu.sapmaX},${o.katmanKutu.sapmaY} px · katman ${o.katmanKutu.w}×${o.katmanKutu.h} · düğme ${o.kutu.w}×${o.kutu.h}`);
  }
}

// ───────────── 4) MİRAS — çocuk ikon da saydam ─────────────
for (const g of GENISLIKLER) {
  const o = olcum[g].ONCESI['320x56'], s = olcum[g].SONRASI['320x56'];
  ekle(`${g}px · katman pointer-events: auto → none`,
       o.katman.pointerEvents === 'auto' && s.katman.pointerEvents === 'none',
       `${o.katman.pointerEvents} → ${s.katman.pointerEvents}`);
  ekle(`${g}px · çocuk .add-to-cart__added-icon MİRAS aldı (kendi değeri yok)`,
       o.ikonSt.pointerEvents === 'auto' && s.ikonSt.pointerEvents === 'none',
       `${o.ikonSt.pointerEvents} → ${s.ikonSt.pointerEvents}`);
  ekle(`${g}px · ikon 32×32 (base.css:4099 uygulanıyor)`,
       s.ikonSt.width === '32px' && s.ikonSt.height === '32px',
       `${s.ikonSt.width}×${s.ikonSt.height}`);
}

// ───────────── 5) GÖRSEL ETKİ SIFIR — fark kümesi tam {pointer-events} ─────────────
for (const g of GENISLIKLER) {
  for (const b of Object.keys(olcum[g].ONCESI)) {
    const o = olcum[g].ONCESI[b], s = olcum[g].SONRASI[b];
    for (const [ad, a, z] of [['katman', o.katman, s.katman], ['ikon', o.ikonSt, s.ikonSt]]) {
      const fark = OZELLIK.filter((p) => a[p] !== z[p]);
      ekle(`${g}px · ${b} · ${ad}: değişen TEK özellik pointer-events`,
           fark.length === 1 && fark[0] === 'pointerEvents',
           fark.length === 1 ? 'yalnız pointer-events' : 'FARKLAR: ' + fark.join(','));
    }
    ekle(`${g}px · ${b} · katman kutusu birebir aynı`,
         o.katmanKutu.w === s.katmanKutu.w && o.katmanKutu.h === s.katmanKutu.h,
         `${o.katmanKutu.w}×${o.katmanKutu.h} → ${s.katmanKutu.w}×${s.katmanKutu.h}`);
    ekle(`${g}px · ${b} · onay animasyonu iki durumda da çalışıyor (atc-slide)`,
         o.animAcik === 'atc-slide' && s.animAcik === 'atc-slide',
         `${o.animAcik} / ${s.animAcik}`);
  }
}

// ───────────── 6) NİÇİN `!important` GEREKMİYOR — RAKİP BİLDİRİM YOK ─────────────
// İlk koşuda bu bölüm «sıra ters çevrilince kural kaybeder» diye kurulmuştu ve
// KIRMIZI yandı: base.css bu seçiciye pointer-events hiç atamadığı için çakışacak
// bir bildirim yok. Doğru iddia bu: kural sıradan BAĞIMSIZ olarak uygulanıyor.
for (const g of GENISLIKLER) {
  const d = olcum[g].SONRASI['320x56'], t = olcum[g].TERS['320x56'];
  ekle(`${g}px · gerçek sırada (base.css ÖNCE) kural uygulanıyor`,
       d.katman.pointerEvents === 'none');
  ekle(`${g}px · sıra TERS çevrilse de uygulanıyor → rakip bildirim yok, !important gereksiz`,
       t.katman.pointerEvents === 'none',
       `ters sırada da ${t.katman.pointerEvents}`);
}

const kirmizi = iddia.filter((x) => !x.ok);
for (const x of iddia) console.log(`${x.ok ? 'YESIL' : 'KIRMIZI'}  ${x.ad}${x.not ? '  —  ' + x.not : ''}`);
console.log(`\n${iddia.length - kirmizi.length}/${iddia.length} yesil`);
process.exit(kirmizi.length ? 1 : 0);
