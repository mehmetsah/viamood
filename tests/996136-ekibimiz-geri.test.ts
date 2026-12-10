/**
 * #996136 · 9B.6 — «ekibimiz bilgilendirildi ve siparişinizi elle oluşturacak» ÇİVİSİ.
 *
 * 9.5 (4 Ara) bu cümleyi BİLEREK çıkardı: uyarı e-postası yoktu, cümle o gün yanlış
 * bilgi olurdu. 9B e-postayı kuruyor → cümle doğru hâle geliyor.
 *
 * ⚠ 996135'e DOKUNULMUYOR (canlıda, md5 kapılı, `KIP=GERI` hedefi). Bu yüzden iki
 * yönlü kapı var: 996136'nın SONRASI'sı cümleyi ZORUNLU kılar, 996135'in SONRASI'sı
 * DEĞİŞMEMİŞ olmalı — ikincisi `tests/996135-odeme-taslaksiz.test.ts`'te ölçülüyor.
 *
 * ⚠ Bu tema değişikliği uyarı e-postası CANLIDA çalıştıktan SONRA basılır. O yüzden
 * dördüncü kapı (`996135-ekran-CANLI/olcum-CANLI.mjs`) basıma kadar KIRMIZI kalır:
 * bilinçli «henüz canlıda değil» sinyali.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const KOK = process.cwd();
const P = 'tema-yamalari/996136-ekibimiz-bilgilendirildi';
const LIQ = 'sections__via-order-success.liquid';
const ham = (y: string) => readFileSync(path.join(KOK, y));
const oku = (y: string) => ham(y).toString('utf8');
const md5 = (y: string) => createHash('md5').update(ham(y)).digest('hex');

/* ⚠ 3. ve 4. kapının ölçüm betikleri KOMŞU not deposunda duruyor
   (`C:\Projeler\viamood-notlar`), bu depoda DEĞİL. CI'ın `actions/checkout`'u yalnız
   `viamood`'u alıyor → orada bu iki yol yok ve korumasız `readFileSync` ENOENT atıp
   tüm takımı kırmızıya çeviriyordu. Kapı yerelde (notlar diskteyken) ölçmeye devam
   eder, CI'da ATLANIR — sessizce yeşile boyanmaz, vitest «skipped» sayar.
   Ev deseni: `tests/ezme-kancasi.test.ts:105`, `tests/eposta-akis-islak.test.ts:49`. */
const NOTLAR = ['viamood-notlar/996135-ekran-ONIZLEME/olcum-betigi.mjs',
                'viamood-notlar/996135-ekran-CANLI/olcum-CANLI.mjs'];
const NOTLAR_VAR = NOTLAR.every((y) => existsSync(path.resolve(KOK, '..', y)));

const ONCE = oku(`${P}/ONCESI/${LIQ}`);
const SONRA = oku(`${P}/SONRASI/${LIQ}`);
const lead = (s: string, isaret: 'bekliyor' | 'basarili') => {
  const i = s.indexOf(`class="via-success__lead" data-vm-${isaret}`);
  expect(i, `lead bulunamadı: ${isaret}`).toBeGreaterThan(-1);
  return s.slice(i, s.indexOf('</p>', i));
};

/* ══ ① PAKET BÜTÜNLÜĞÜ ════════════════════════════════════════════════════ */
describe('① paket', () => {
  it('ONCESI = 996135 SONRASI = bugünkü canlı dosya (bayt bayt)', () => {
    const canli = oku('tema-yamalari/996135-siparis-bekliyor/SONRASI/' + LIQ);
    expect(ONCE).toBe(canli);
    expect(md5(`${P}/ONCESI/${LIQ}`)).toBe('bd0112e72965cd2d761051ac91d9797e');
    expect(ham(`${P}/ONCESI/${LIQ}`)).toHaveLength(25_555);
  });

  it('md5.json her iki dosyayla uyuşuyor', () => {
    const j = JSON.parse(oku(`${P}/md5.json`)) as Record<string, { once: string; sonra: string }>;
    const k = j['sections/via-order-success.liquid'];
    expect(k.once).toBe(md5(`${P}/ONCESI/${LIQ}`));
    expect(k.sonra).toBe(md5(`${P}/SONRASI/${LIQ}`));
  });

  it('CR YOK (CRLF md5\'i kaydırır)', () => {
    for (const y of [`${P}/ONCESI/${LIQ}`, `${P}/SONRASI/${LIQ}`, `${P}/md5.json`]) {
      expect(ham(y).includes(0x0d), `${y} içinde CR var`).toBe(false);
    }
  });

  it('paket TEK dosyaya dokunuyor', () => {
    const y = oku(`${P}/yama.py`);
    expect(y).toContain("LIQ = 'sections/via-order-success.liquid'");
    expect(y).toContain('SIRA = [LIQ]'); // basim sirasi TEK dosya
    expect(y).toContain("raise AssertionError('DUR: beklenmeyen dosya: %s' % ad)");
  });

  it('büyüme TEK paragraf kadar (52 bayt)', () => {
    const d = Buffer.byteLength(SONRA, 'utf8') - Buffer.byteLength(ONCE, 'utf8');
    expect(d).toBe(52);
    expect(d).toBeLessThan(200); // yama.py'nin kendi kapısıyla aynı tavan
  });
});

/* ══ ② MÜŞTERİNİN GÖRECEĞİ METİN — TAM hâli ═══════════════════════════════ */
describe('② metin', () => {
  // ⬇ Yunus'un 9B.6'da onayladığı metnin BİREBİR kendisi. Tek bayt saparsa kırmızı.
  const TAM_BASLIK = 'Ödemeniz alındı — sipariş kaydınız tamamlanamadı';
  const TAM_LEAD =
    'Ödemeniz bankadan başarıyla alındı. Sipariş kaydınız teknik bir aksaklık yüzünden ' +
    'tamamlanamadı; <strong>ekibimiz bilgilendirildi ve siparişinizi elle oluşturacak.</strong> ' +
    "Dilerseniz aşağıdaki ödeme referansıyla WhatsApp'tan da yazabilirsiniz. " +
    '<strong>Tekrar ödeme yapmayın.</strong>';

  it('lead BİREBİR onaylanan metin', () => {
    expect(lead(SONRA, 'bekliyor')).toBe(
      `class="via-success__lead" data-vm-bekliyor>${TAM_LEAD}`,
    );
  });

  it('başlık DEĞİŞMEDİ', () => {
    expect(SONRA).toContain(`<h1 data-vm-bekliyor>${TAM_BASLIK}</h1>`);
    const i = SONRA.indexOf('<h1 data-vm-bekliyor');
    const h1 = SONRA.slice(i, SONRA.indexOf('</h1>', i));
    expect(h1).not.toContain('hazırlanıyor');
    expect(h1).toContain('tamamlanamadı');
  });

  it('üç kelime ZORUNLU (996135\'te yasaktı — kapı yönü döndü)', () => {
    const l = lead(SONRA, 'bekliyor');
    for (const t of ['bilgilendirild', 'ekibimiz', 'elle oluştur']) {
      expect(l, `9B cümlesi eksik: ${t}`).toContain(t);
    }
    // NEGATİF KANIT: ONCESI'nde yoktu.
    for (const t of ['bilgilendirild', 'ekibimiz', 'elle oluştur']) {
      expect(lead(ONCE, 'bekliyor')).not.toContain(t);
    }
  });

  it('9.5\'in kazanımları DÜŞMEDİ (ikisi birlikte — Yunus, 9 Ara)', () => {
    const l = lead(SONRA, 'bekliyor');
    expect(l).toContain('WhatsApp');
    expect(l).toContain('ödeme referans');
    expect(l, 'çift ödeme uyarısı düşmüş').toContain('Tekrar ödeme yapmayın');
  });

  it('iş BİZE geçti: «Lütfen … yazın» → «Dilerseniz … da yazabilirsiniz»', () => {
    const l = lead(SONRA, 'bekliyor');
    expect(l).not.toContain('Lütfen aşağıdaki');
    expect(l).not.toContain('bize yazın');
    expect(l).toContain('Dilerseniz');
    expect(l).toContain('da yazabilirsiniz');
    // ONCESI'nde emir kipi VARDI (negatif kanıt).
    expect(lead(ONCE, 'bekliyor')).toContain('Lütfen aşağıdaki');
  });

  it('cümle BAŞARI metnine SIZMADI', () => {
    const b = lead(SONRA, 'basarili');
    for (const t of ['bilgilendirild', 'ekibimiz', 'elle oluştur']) {
      expect(b, `cümle başarı metnine sızdı: ${t}`).not.toContain(t);
    }
    expect(b).toContain('siparişiniz hazırlanıyor');
  });
});

/* ══ ③ KAPSAM — başka hiçbir şey değişmedi ════════════════════════════════ */
describe('③ kapsam', () => {
  it('ölçüm/Purchase betiği BAYT BAYT aynı (en sert kapı)', () => {
    const betik = (s: string) => {
      const i = s.indexOf('<script>\n(function(){\n  var params = new URLSearchParams');
      expect(i).toBeGreaterThan(-1);
      return s.slice(i, s.indexOf('</script>', i));
    };
    expect(betik(SONRA)).toBe(betik(ONCE));
  });

  it('CSS (iki <style> bloğu) BAYT BAYT aynı', () => {
    const stiller = (s: string) => {
      const p: string[] = [];
      let i = 0;
      for (;;) {
        i = s.indexOf('<style>', i);
        if (i < 0) return p;
        const j = s.indexOf('</style>', i);
        p.push(s.slice(i, j));
        i = j;
      }
    };
    expect(stiller(SONRA)).toHaveLength(2);
    expect(stiller(SONRA)).toEqual(stiller(ONCE));
  });

  it('schema BAYT BAYT aynı', () => {
    expect(SONRA.slice(SONRA.indexOf('{% schema %}'))).toBe(ONCE.slice(ONCE.indexOf('{% schema %}')));
  });

  it('işaret sayıları DEĞİŞMEDİ (ölü seçici / unutulmuş işaret yok)', () => {
    const say = (s: string, p: string) => s.split(p).length - 1;
    for (const i of ['data-vm-basarili', 'data-vm-bekliyor', 'data-vm-ikon-basarili',
                     'data-vm-ikon-bekliyor', '<h1', '</h1>', 'data-vm-odeme-durum',
                     'wa.me', 'href=']) {
      expect(say(SONRA, i), `${i} sayısı değişmiş`).toBe(say(ONCE, i));
    }
    // TEK artış: eklenen vurgu.
    expect(say(SONRA, '<strong>')).toBe(say(ONCE, '<strong>') + 1);
    expect(say(SONRA, '</strong>')).toBe(say(ONCE, '</strong>') + 1);
  });

  it('başarı yolundan parça DÜŞMEDİ', () => {
    for (const t of ['Siparişiniz Alındı', 'Sipariş onayı e-postanıza gönderildi',
                     '1-3 iş günü içinde kargoya verilir', 'Siparişini Takip Et →',
                     'data-order-no-val', 'data-status-link', 'data-order-items', 'data-pid']) {
      expect(SONRA, `başarı yolundan parça düşmüş: ${t}`).toContain(t);
    }
  });

  it('ölçüm/olay çağrısı EKLENMEDİ', () => {
    const say = (s: string, p: string) => s.split(p).length - 1;
    for (const t of ['fbq(', 'gtag(', 'viaPurchaseGonder', 'localStorage', 'sessionStorage',
                     'cart/clear', '!important']) {
      expect(say(SONRA, t), `${t} sayısı değişmiş`).toBe(say(ONCE, t));
    }
  });
});

/* ══ ④ DÖRT KAPI gerçekten güncellendi mi ═════════════════════════════════ */
describe('④ dört kapı', () => {
  it('1. kapı — yama.py cümleyi ZORUNLU kılıyor, yasaklamıyor', () => {
    const y = oku(`${P}/yama.py`);
    expect(y).toContain("ZORUNLU_YENI = ('ekibimiz bilgilendirildi', 'elle oluşturacak')");
    expect(y).toContain("assert t in lead, 'DUR: 9B cumlesi eksik: ' + t");
    expect(y).toContain("assert t in lead, 'DUR: 9.5 kazanimi dusmus: ' + t");
    // BAŞARI metnine sızma kapısı da var.
    expect(y).toContain("'DUR: cumle BASARI metnine sizdi: '");
  });

  it('2. kapı — 996135 çivisi artık DONMA kapısı (md5 ile)', () => {
    const t = oku('tests/996135-odeme-taslaksiz.test.ts');
    expect(t).toContain("996135 SONRASI DONMUŞ");
    expect(t).toContain('bd0112e72965cd2d761051ac91d9797e');
    expect(t).toContain('996136-ekibimiz-bilgilendirildi');
  });

  // skipIf: betikler komşu not deposunda, CI onları checkout etmiyor (yukarıdaki not).
  it.skipIf(!NOTLAR_VAR)('3. ve 4. kapı — ölçüm betikleri 996136\'yı ZORUNLU kılıyor', () => {
    for (const y of NOTLAR) {
      const s = readFileSync(path.resolve(KOK, '..', y), 'utf8');
      expect(s, `${y} hâlâ cümleyi yasaklıyor`).toContain('996136');
      expect(s).toContain('ekibimiz bilgilendirildi');
    }
  });
});
