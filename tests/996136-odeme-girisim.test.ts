/**
 * #996136 · 9.4 (9B) — ÖDEME GİRİŞİMİ KAYDI ÇİVİSİ.
 *
 * Yunus'un istediği iki kapı burada:
 *   ① «Kayıt yazılıyor ve yasak alan yok»
 *   ② «Kayıt yazılamazsa ödeme SÜRÜYOR»
 *
 * ②'yi kaynak okuyarak kanıtlamak YETMEZ: 29 Kas 2026'da para tam da akış
 * durmadığı için çekildi. Bu yüzden üç rotanın POST'u GERÇEKTEN çağrılıyor,
 * `girisimYaz` yapay olarak throw ediyor / takılıyor ve yanıtın hâlâ 200 olduğu
 * + sağlayıcıya çağrı gittiği ÖLÇÜLÜYOR.
 *
 * ⚠ GERÇEK DB'YE, GERÇEK SAĞLAYICIYA, GERÇEK KARTA DOKUNULMAZ: hepsi sahte.
 * Her kuralın NEGATİF bacağı var — kural kalkarsa test KIRILMALI.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/* ── ortak sahteler (996135-422-kapisi.test.ts kalıbı) ────────────────────── */
vi.mock('@/lib/env', () => ({
  env: {
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'test-token',
    SHOPIFY_STORE_DOMAIN: 'test.myshopify.com',
    SHOPIFY_API_VERSION: '2025-01',
    STOREFRONT_URL: 'https://magaza.test',
    IYZICO_CALLBACK_BASE: 'https://api.test',
  },
}));
vi.mock('@/lib/cors', () => ({ getAllowedOrigins: () => ['https://magaza.test'] }));
vi.mock('@/lib/shopify/adres', () => ({
  shopifyAdresiKur: (b: Record<string, unknown>) => ({ il: b.province, zip: b.zip ?? '34000' }),
}));
vi.mock('@/lib/shopify/tr-format', () => ({ normalizeTrPhone: (p: string) => p }));
vi.mock('@/lib/shopify/customer-address', () => ({ upsertCustomerAddress: vi.fn(async () => {}) }));
vi.mock('@/lib/shopify/customer-locale', () => ({ ensureTrCustomer: vi.fn(async () => {}) }));
vi.mock('@/lib/shopify/discount-resolve', () => ({
  trustedDiscountDetailed: async () => ({ rejected: null, amountTl: 0 }),
}));
vi.mock('@/lib/kaynak/kaynak-izi', () => ({
  taslakKaynakAlanlari: () => ({}),
  metinSuz: (s: string) => s,
}));
vi.mock('@/lib/store', () => ({ getStore: async () => ({ backend: 'shopify' }) }));
vi.mock('@/lib/store/native-create-order', () => ({
  createNativeCardPendingOrder: vi.fn(async () => null),
}));
vi.mock('@/db/client', () => ({ db: {} }));

/** Taslak AÇILIR — bu dosya başarı yolunu ölçüyor (9.1 kapısı ayrı dosyada). */
vi.mock('@/lib/odeme/taslak-ac', async (asil) => {
  const g = await asil<typeof import('@/lib/odeme/taslak-ac')>();
  return { ...g, shopifyTaslakAc: async () => ({ draftId: 7788 }) };
});

/* ── ÇAĞRI SIRASI ÖLÇÜLÜYOR: kayıt sağlayıcıdan ÖNCE mi? ─────────────────── */
const sira: string[] = [];
const girisimYaz = vi.fn(async () => {
  sira.push('girisimYaz');
  return true;
});
const girisimFormAcildi = vi.fn(async () => {
  sira.push('girisimFormAcildi');
  return true;
});
vi.mock('@/lib/odeme/girisim', async (asil) => {
  const g = await asil<typeof import('@/lib/odeme/girisim')>();
  return {
    ...g,
    girisimYaz: (...a: unknown[]) => girisimYaz(...(a as [])),
    girisimFormAcildi: (...a: unknown[]) => girisimFormAcildi(...(a as [])),
  };
});

/* ── sağlayıcı uçları ─────────────────────────────────────────────────────── */
const paytrToken = vi.fn(async () => {
  sira.push('paytr');
  return { ok: true as const, token: 'tkn' };
});
vi.mock('@/lib/paytr/client', () => ({
  getPaytrToken: (...a: unknown[]) => paytrToken(...(a as [])),
  buildMerchantOid: (d: unknown, u: string) => `vm${d}t${u}`,
  paytrConfigured: async () => true,
}));

const hkToken = vi.fn(async () => {
  sira.push('halkode');
  return { ok: true as const, token: 'hk-token' };
});
const hk3D = vi.fn(async () => ({ ok: true as const, html: '<form></form>' }));
vi.mock('@/lib/halkode/client', async (asil) => {
  const g = await asil<Record<string, unknown>>();
  return {
    ...g,
    getToken: (...a: unknown[]) => hkToken(...(a as [])),
    paySmart3D: (...a: unknown[]) => hk3D(...(a as [])),
    halkodeEnabled: async () => true,
    halkodeConfigured: async () => true,
    odemeOrtami: async () => 'test',
  };
});
vi.mock('@/lib/halkode/preview', () => ({ halkodeOnizlemeOrtami: async () => 'test' }));

const iyzInit = vi.fn(async () => {
  sira.push('iyzico');
  return { status: 'success', token: 'iyz-tkn', checkoutFormContent: '<div></div>' };
});
vi.mock('@/lib/iyzico/client', () => ({ initializeCheckoutForm: (...a: unknown[]) => iyzInit(...(a as [])) }));

/* ─────────────────────────────────────────────────────────────────────────── */
const GOVDE = {
  first_name: 'Ayşe',
  last_name: 'Yılmaz',
  phone: '5551112233',
  email: 'ayse@ornek.test',
  address1: 'Bağdat Cad. 1',
  city: 'İstanbul',
  province: 'İstanbul',
  zip: '34000',
  line_items: [{ variant_id: 111, quantity: 2, price: 95000, title: 'Elbise' }],
  shipping_cost: 0,
};
/* Halköde ucu kart alanlarını ZORUNLU tutuyor; değer sağlayıcının KENDİ yayımlanmış
   deneme kartı (`src/lib/halkode/test-page.ts:101` — depoda zaten duruyor), kimsenin
   gerçek kartı değil ve hiçbir yere gitmiyor (`paySmart3D` sahtelendi). */
const KART = { cc_holder_name: 'AYSE YILMAZ', cc_no: '4531444531442283', expiry_month: '12', expiry_year: '2026', cvv: '001' };

function istek(govde: Record<string, unknown>): Request {
  return new Request('https://api.test/x', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://magaza.test' },
    body: JSON.stringify(govde),
  });
}

const OKU = (y: string) => readFileSync(y, 'utf8');

/**
 * Metni KOD'a indirger: blok yorumları, `//` ve SQL `--` satırları atılır.
 * ⚠ Dosyalar kendi yasaklarını YAZIYOR («ASLA kart no, CVV…»), bu yüzden yasak
 * desenleri ham metinde aramak dosyanın kendi belgesini yakalar — 10 Ara'da 8
 * yanlış kırmızıya sebep oldu. Modül düzeyinde: birden çok blok kullanıyor.
 */
const kodu = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .filter((l) => {
      const t = l.trim();
      return !t.startsWith('//') && !t.startsWith('--');
    })
    .join('\n');
const SEMA = OKU('src/db/schema/odeme-girisimleri.ts');
const GIRISIM = OKU('src/lib/odeme/girisim.ts');
const GOC = OKU('drizzle/0036_odeme_girisimleri.sql');
const EPOSTA = OKU('src/lib/email/odeme-mutabakat-eposta.ts');

beforeEach(() => {
  sira.length = 0;
  vi.clearAllMocks();
  girisimYaz.mockImplementation(async () => {
    sira.push('girisimYaz');
    return true;
  });
});

/* ══ 1) YASAK ALAN YOK — kart/sır/kimlik hiçbir katmanda geçmiyor ══════════ */
describe('① yasak alanlar — hiçbiri yok', () => {
  // `durum`/`son_hata` gibi meşru kelimeler yanlış pozitif vermesin diye desen DAR.
  const YASAK: Array<[string, RegExp]> = [
    ['kart numarası', /\bcc_?no\b|\bcard_?number\b|\bkart_?no\b/i],
    ['CVV', /\bcvv\b|\bcvc\b/i],
    ['son kullanma', /\bexpiry|\bexp_?month\b|\bexp_?year\b|son_kullanma/i],
    ['kart sahibi', /cc_?holder|kart_?sahibi/i],
    ['BIN', /\bbin_?(no|number)\b/i],
    ['hash anahtarı', /hash_?key/i],
    ['merchant anahtarı', /merchant_?key/i],
    ['app secret', /app_?secret/i],
    ['merchant salt', /merchant_?salt/i],
    ['TC kimlik', /\btc_?no\b|identity_?number|\btckn\b/i],
    ['vergi no', /vergi_?no/i],
    ['3D şifresi', /3d_?sifre|3d_?password/i],
  ];
  // ⚠ YORUM SATIRLARI ÇIKARILIR: dosyaların başlıklarında «ASLA kart no, CVV,
  // hash_key…» yazıyor; o satırlar yasağın KANITI, ihlali değil. Ölçüm KOD metni
  // üzerinde yapılır — TS yorumları (`/* */`, `//`) VE SQL yorumları (`--`).
  // (10 Ara: ilk sürüm `--` satırlarını atlıyordu ve göç dosyası kendi
  // «ASLA CVV yazılmaz» notu yüzünden kırmızı düşüyordu.)

  for (const [ad, dosya] of [
    ['şema', SEMA],
    ['göç SQL', GOC],
    ['girisim.ts', GIRISIM],
    ['uyarı e-postası', EPOSTA],
  ] as Array<[string, string]>) {
    for (const [etiket, desen] of YASAK) {
      it(`${ad}: ${etiket} geçmiyor`, () => {
        expect(kodu(dosya)).not.toMatch(desen);
      });
    }
  }

  it('teslimat adresi kolonu YOK (Yunus, 10 Ara) — ama draft_id VAR', () => {
    // Negatif bacak: adres kolonu eklenirse bu kırılır. (Başlıklardaki «adres
    // tabloya yazılmayacak» gerekçesi yorumda, o yüzden kod metni ölçülüyor.)
    expect(kodu(SEMA)).not.toMatch(/adres|address1|shipping_address/i);
    expect(kodu(GOC)).not.toMatch(/adres|address1/i);
    // Pozitif bacak: elle kurtarmanın anahtarı yerinde durmalı.
    expect(SEMA).toMatch(/draftId: text\('draft_id'\)/);
  });

  it('uyarı e-postası satır nesnesini TOPTAN basmıyor (JSON.stringify yok)', () => {
    expect(kodu(EPOSTA)).not.toMatch(/JSON\.stringify/);
  });

  it('uyarı e-postası sağlayıcı JETONUNU basmıyor', () => {
    // `saglayiciToken` ne arayüz alanı ne gövde parçası olarak geçmemeli.
    expect(kodu(EPOSTA)).not.toMatch(/saglayiciToken/);
  });

  it('uyarı gövdesinde metinSuz KULLANILMIYOR (telefon/e-posta korunmalı)', () => {
    // Ters kapı: `metinSuz` burada operatörün ihtiyacı olan iki alanı yok ederdi.
    expect(EPOSTA).not.toMatch(/^import.*metinSuz/m);
  });
});

/* ══ 2) GÖÇ — idempotent, enum'suz, mevcut tabloya dokunmuyor ══════════════ */
describe('② göç dosyası', () => {
  it('CREATE TABLE IF NOT EXISTS + her indeks IF NOT EXISTS', () => {
    expect(GOC).toMatch(/CREATE TABLE IF NOT EXISTS "odeme_girisimleri"/);
    const indeksler = GOC.match(/CREATE (UNIQUE )?INDEX[^;]*/g) ?? [];
    expect(indeksler.length).toBeGreaterThanOrEqual(4);
    for (const i of indeksler) expect(i).toMatch(/IF NOT EXISTS/);
  });

  it('CREATE TYPE YOK (0007_shipping_rates dersi — deploy kilitlenirdi)', () => {
    const kod = GOC.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(kod).not.toMatch(/CREATE TYPE/i);
  });

  it('mevcut tablolara DOKUNMUYOR: ALTER/DROP/UPDATE/DELETE yok', () => {
    const kod = GOC.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(kod).not.toMatch(/\bALTER\b|\bDROP\b|\bUPDATE\b|\bDELETE\b|\bTRUNCATE\b/i);
  });

  it('GERİ ALMA yorum içinde — ayrı .sql dosyası YOK (her deploy koşardı)', () => {
    expect(GOC).toMatch(/--\s*DROP TABLE IF EXISTS "odeme_girisimleri";/);
  });

  it('barrel (schema/index.ts) kirletilmedi — mail-log.ts:15 deseni', () => {
    expect(OKU('src/db/schema/index.ts')).not.toMatch(/odeme-girisimleri/);
  });
});

/* ══ 3) KAYIT SAĞLAYICIDAN **ÖNCE** — hem kaynakta hem koşuda ══════════════ */
describe('③ kayıt sağlayıcı çağrısından ÖNCE', () => {
  const ONCE_SONRA: Array<[string, string, string, string]> = [
    ['halkode', 'src/app/api/v1/payment/halkode/initialize/route.ts', 'girisimYaz({', 'await getToken(ortam)'],
    ['paytr', 'src/app/api/v1/payment/paytr/initialize/route.ts', 'girisimYaz({', 'await getPaytrToken({'],
    ['iyzico', 'src/app/api/v1/payment/iyzico/initialize/route.ts', 'girisimYaz({', 'await initializeCheckoutForm({'],
  ];
  for (const [ad, yol, kayit, saglayici] of ONCE_SONRA) {
    it(`${ad}: kaynakta kayıt, sağlayıcı çağrısının ÜSTÜNDE`, () => {
      const s = OKU(yol);
      const i = s.indexOf(kayit);
      const j = s.indexOf(saglayici);
      expect(i).toBeGreaterThan(-1);
      expect(j).toBeGreaterThan(-1);
      expect(i).toBeLessThan(j);
    });
  }

  it('halkode: KOŞUDA kayıt sağlayıcıdan önce çağrılıyor', async () => {
    const { POST } = await import('@/app/api/v1/payment/halkode/initialize/route');
    const r = await POST(istek({ ...GOVDE, ...KART }) as never);
    expect(r.status).toBe(200);
    expect(sira.indexOf('girisimYaz')).toBe(0);
    expect(sira.indexOf('girisimYaz')).toBeLessThan(sira.indexOf('halkode'));
  });

  it('paytr: KOŞUDA kayıt sağlayıcıdan önce çağrılıyor', async () => {
    const { POST } = await import('@/app/api/v1/payment/paytr/initialize/route');
    const r = await POST(istek(GOVDE) as never);
    expect(r.status).toBe(200);
    expect(sira.indexOf('girisimYaz')).toBeLessThan(sira.indexOf('paytr'));
  });

  it('iyzico: KOŞUDA kayıt sağlayıcıdan önce çağrılıyor', async () => {
    const { POST } = await import('@/app/api/v1/payment/iyzico/initialize/route');
    const r = await POST(istek(GOVDE) as never);
    expect(r.status).toBe(200);
    expect(sira.indexOf('girisimYaz')).toBeLessThan(sira.indexOf('iyzico'));
  });

  it('yazılan alanlar: kimlik + tutar var, KART/TC YOK', async () => {
    const { POST } = await import('@/app/api/v1/payment/halkode/initialize/route');
    await POST(istek({ ...GOVDE, ...KART, tc_no: '11111111111', installments_number: 3 }) as never);
    const g = girisimYaz.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(g.saglayici).toBe('halkode');
    expect(g.draftId).toBe(7788);
    expect(g.storeBackend).toBe('shopify');
    expect(g.tutarKurus).toBe(190000n); // 2 × 95000 kuruş
    expect(g.taksit).toBe(3);
    expect(g.ad).toBe('Ayşe Yılmaz');
    expect(g.telefon).toBe('5551112233');
    expect(g.sepetOzeti).toBe('2× Elbise');
    // NEGATİF BACAK: gövdede TC gönderildi ama kayda GEÇMEDİ.
    // ⚠ `JSON.stringify` BigInt'i serileştiremez (tutarKurus) → açık dönüştürücü.
    const dok = JSON.stringify(g, (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    expect(JSON.stringify(Object.keys(g))).not.toMatch(/tc_?no|cc|cvv|expiry|identity/i);
    expect(dok).not.toContain('11111111111');
    expect(dok).not.toContain(KART.cc_no);
  });

  it('form-acildi SAĞLAYICIDAN SONRA damgalanıyor (para hareket edebilir anı)', async () => {
    const { POST } = await import('@/app/api/v1/payment/halkode/initialize/route');
    await POST(istek({ ...GOVDE, ...KART }) as never);
    expect(sira).toEqual(['girisimYaz', 'halkode', 'girisimFormAcildi']);
  });

  it('iyzico: form-acildi JETONLA çağrılıyor (callback eşlemesinin tek yolu)', async () => {
    const { POST } = await import('@/app/api/v1/payment/iyzico/initialize/route');
    await POST(istek(GOVDE) as never);
    expect(girisimFormAcildi).toHaveBeenCalledWith('iyzico', expect.any(String), { token: 'iyz-tkn' });
  });
});

/* ══ 4) KAYIT YAZILAMAZSA ÖDEME SÜRÜYOR — Yunus'un ikinci kapısı ═══════════ */
describe('④ kayıt yazılamazsa ödeme SÜRÜYOR', () => {
  for (const [ad, yol, saglayici] of [
    ['halkode', '@/app/api/v1/payment/halkode/initialize/route', 'halkode'],
    ['paytr', '@/app/api/v1/payment/paytr/initialize/route', 'paytr'],
    ['iyzico', '@/app/api/v1/payment/iyzico/initialize/route', 'iyzico'],
  ] as Array<[string, string, string]>) {
    it(`${ad}: girisimYaz THROW etse bile 200 ve sağlayıcı ÇAĞRILDI`, async () => {
      girisimYaz.mockImplementation(async () => {
        throw new Error('db yok');
      });
      const { POST } = await import(yol);
      const r = await POST(istek({ ...GOVDE, ...KART }) as never);
      expect(r.status).toBe(200);
      expect(sira).toContain(saglayici);
    });
  }

  it('gerçek girisimYaz: DB erişilemezken throw ETMEZ, false döner', async () => {
    // Sahte DEĞİL gerçek uygulama: `@/db/client` sahtesi `{db:{}}` olduğu için
    // `db.insert` yok → iç hata → yakalanır → false. Ödeme yolu bunu okumuyor.
    const { girisimYaz: gercek } = await vi.importActual<typeof import('@/lib/odeme/girisim')>(
      '@/lib/odeme/girisim',
    );
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sonuc = await gercek({
      saglayici: 'halkode',
      referans: 'vm1t2',
      draftId: 1,
      storeBackend: 'shopify',
      tutarKurus: 100n,
      ad: 'Ayşe Yılmaz',
      telefon: '5551112233',
      eposta: 'ayse@ornek.test',
    });
    expect(sonuc).toBe(false);
    expect(kayit).toHaveBeenCalledTimes(1);
    // LOGDA KİŞİSEL VERİ YOK — tek tek ölçülüyor.
    const basilan = JSON.stringify(kayit.mock.calls[0]);
    expect(basilan).not.toContain('Ayşe');
    expect(basilan).not.toContain('5551112233');
    expect(basilan).not.toContain('ayse@ornek.test');
    expect(basilan).toContain('vm1t2'); // takma adlı referans VAR (pozitif bacak)
    kayit.mockRestore();
  });

  it('girisimYaz DB takılırsa AZAMI_MS içinde döner (ödeme formu beklemez)', async () => {
    const { AZAMI_MS } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    expect(AZAMI_MS).toBeLessThanOrEqual(2000);
    // Kaynak kapısı: tavan `Promise.race` ile uygulanıyor, umut değil.
    expect(GIRISIM).toMatch(/Promise\.race/);
    expect(GIRISIM).toMatch(/setTimeout\(\(\) => red\(/);
  });

  it('kaynak kapısı: girisim.ts @/db/client\'ı ÜST SEVİYEDE import etmiyor', () => {
    // `src/db/client.ts:7-9` DATABASE_URL yoksa IMPORT ANINDA throw ediyor.
    expect(GIRISIM).not.toMatch(/^import .*@\/db\/client/m);
    expect(GIRISIM).toMatch(/await import\('@\/db\/client'\)/);
  });
});

/* ══ 5) SAF YARDIMCILAR ════════════════════════════════════════════════════ */
describe('④b BULGU 3 — callback KUŞKULUYU KAPATMIYOR', () => {
  // ⚠ BAĞIMSIZ İNCELEME BULGUSU 3 (10 Ara). `halkode/callback`'in `!st.ok` dalı
  // koşulsuz `odendi:false` yazıp satırı KAPATIYORDU. Oysa `st.ok` yalnız
  // `status_code===100 && transaction_status==='completed'` iken true; false
  // olmasının ödemeyle ilgisi olmayan sebepleri var — en tehlikelisi
  // `postJson`'ın HTML gövdeli 502'de ürettiği `status_code:-1`.
  // Somut arıza: para ÇEKİLİR, checkstatus o an 502 verir, satır «ödeme olmadı»
  // diye kapanır ve mutabakat ona BİR DAHA BAKMAZ. 29 Kas vakasının aynısı,
  // üstelik izi silinmiş hâliyle.
  const kod = kodu(OKU('src/app/api/v1/payment/halkode/callback/route.ts'));

  it('kapatma YALNIZ bilinen ret kanıtıyla yapılıyor', () => {
    expect(kod).toContain('const bilinenRet =');
    expect(kod).toContain('HALKODE_STATUS.ORDER_OR_PAYMENT_FAILED');
    expect(kod).toContain("'failed', 'declined', 'cancelled', 'canceled', 'error', 'refused'");
    expect(kod).toContain('if (bilinenRet) {');
  });

  it('belirsiz durumda satır KAPATILMIYOR, yalnız iz bırakılıyor', () => {
    expect(kod).toContain('satır KAPATILMADI, mutabakata bırakıldı');
    // İz PII taşımıyor: yalnız referans (takma ad) + kod.
    const i = kod.indexOf('satır KAPATILMADI');
    const blok = kod.slice(i, i + 400);
    for (const yasak of ['musteri', 'telefon', 'first_name', 'phone', 'email']) {
      expect(blok, `iz bloğunda kişisel alan: ${yasak}`).not.toContain(yasak);
    }
  });

  it('GERİLEME KAPISI: koşulsuz `odendi: false` yazımı geri gelmesin', () => {
    // `!st.ok` dalında `girisimCallbackSonuc` artık `if (bilinenRet)` İÇİNDE.
    const i = kod.indexOf('const bilinenRet =');
    const j = kod.indexOf('return failPage(reason, invoiceId);');
    expect(i).toBeGreaterThan(-1);
    expect(j).toBeGreaterThan(i);
    const dal = kod.slice(i, j);
    expect((dal.match(/girisimCallbackSonuc\(/g) ?? []).length).toBe(1);
    expect(dal.indexOf('if (bilinenRet) {')).toBeLessThan(dal.indexOf('girisimCallbackSonuc('));
  });
});

describe('⑤ saf yardımcılar', () => {
  it('sepetOzetiKur: adet × ad, ayraç « · »', async () => {
    const { sepetOzetiKur } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    expect(sepetOzetiKur([{ title: 'Çorap', quantity: 2 }, { title: 'Atkı', quantity: 1 }])).toBe('2× Çorap · 1× Atkı');
  });

  it('sepetOzetiKur: başlık yoksa varyant id ile anlamlı kalır', async () => {
    const { sepetOzetiKur } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    expect(sepetOzetiKur([{ variant_id: 42, quantity: 1 }])).toBe('1× Ürün 42');
  });

  it('sepetOzetiKur: uzun sepet KIRPILIR (kolon şişmesin)', async () => {
    const { sepetOzetiKur } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    const uzun = Array.from({ length: 60 }, (_, i) => ({ title: `Ürün ${i} uzun başlık`, quantity: 1 }));
    expect(sepetOzetiKur(uzun).length).toBeLessThanOrEqual(500);
  });

  it('kurus / tlKurus: NaN ve negatif tabloya GİRMEZ', async () => {
    const { kurus, tlKurus } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    expect(kurus(1999)).toBe(1999n);
    expect(kurus('2500')).toBe(2500n);
    expect(kurus(NaN)).toBe(0n);
    expect(kurus(undefined)).toBe(0n);
    expect(kurus(-5)).toBe(0n);
    // İyzico TL float'la çalışıyor → açık dönüşüm ŞART.
    expect(tlKurus(26.99)).toBe(2699n);
    expect(tlKurus('1234.50')).toBe(123450n);
    expect(tlKurus(0.1 + 0.2)).toBe(30n); // float tuzağı: 0.30000000000000004
  });

  it('SONLU: tahsil-siparis-yok KAPANMAZ (mutabakatın hedefi o)', async () => {
    const { SONLU, DURUM } = await vi.importActual<typeof import('@/lib/odeme/girisim')>('@/lib/odeme/girisim');
    expect(SONLU.has(DURUM.TAHSIL_SIPARIS_YOK)).toBe(false);
    expect(SONLU.has(DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK)).toBe(false);
    expect(SONLU.has(DURUM.MUTABAKAT_OKUNAMADI)).toBe(false);
    // Pozitif bacak
    expect(SONLU.has(DURUM.TAHSIL_SIPARIS_VAR)).toBe(true);
    expect(SONLU.has(DURUM.BASARISIZ)).toBe(true);
    expect(SONLU.has(DURUM.MUTABAKAT_IADE)).toBe(true);
  });
});

/* ══ 6) 9A GERİLEMESİ YOK — yönlendirme satırları BİREBİR ══════════════════ */
describe('⑥ 9A yönlendirmesi bayt bayt aynı', () => {
  it('halkode/callback: order / siparis-bekliyor satırları değişmedi', () => {
    const s = OKU('src/app/api/v1/payment/halkode/callback/route.ts');
    expect(s).toContain("if (siparisHazir && draftId) q.set('order', draftId);");
    expect(s).toContain("else q.set('durum', 'siparis-bekliyor');");
    // Kayıt yönlendirmeden ÖNCE yazılıyor.
    expect(s.indexOf('girisimCallbackSonuc({')).toBeLessThan(s.indexOf("const q = new URLSearchParams({ ref: invoiceId })"));
  });

  it('iyzico/callback: order / siparis-bekliyor üçlemesi değişmedi', () => {
    const s = OKU('src/app/api/v1/payment/iyzico/callback/route.ts');
    expect(s).toContain("(siparisHazir && draftId ? `&order=${encodeURIComponent(draftId)}` : '&durum=siparis-bekliyor')");
  });

  it('paytr: paymentAmountKurus <= 0 koruması YERİNDE', () => {
    expect(OKU('src/app/api/v1/payment/paytr/initialize/route.ts')).toMatch(/if \(paymentAmountKurus <= 0\)/);
  });

  it('üç callback de «PARA ÇEKİLDİ ama SİPARİŞ OLUŞMADI» logunu KORUYOR', () => {
    for (const y of ['halkode', 'paytr', 'iyzico']) {
      expect(OKU(`src/app/api/v1/payment/${y}/callback/route.ts`)).toMatch(/PARA ÇEKİLDİ ama/);
    }
  });
});
