/**
 * #996135 · 9.1 — KAPIYI GERÇEKTEN ÇALIŞTIRAN ÇİVİ.
 *
 * `996135-odeme-taslaksiz.test.ts` kapının KAYNAKTA doğru yerde durduğunu
 * kanıtlıyor. Bu dosya bir adım öteye gidiyor: üç rotanın POST'unu GERÇEKTEN
 * çağırıp, taslak açılışı yapay olarak `null` döndürüldüğünde
 *   ① yanıtın 422 ve `order_create_failed` olduğunu,
 *   ② SAĞLAYICIYA (PayTR get-token, Halköde getToken/paySmart3D, İyzico
 *     initializeCheckoutForm) TEK BİR ÇAĞRI BİLE gitmediğini
 * ölçüyor. ② olmadan ① bir şey kanıtlamaz: 29 Kas 2026'da para tam da
 * sağlayıcı çağrısı yapıldığı için çekildi.
 *
 * Ayrıca BAŞARI YOLU da burada çalıştırılıyor: taslak açılınca sağlayıcı
 * çağrısı YAPILIYOR ve yanıt eskisi gibi dönüyor (kapı iyi yolu kesmiyor).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- ortak sahteler -------------------------------------------------------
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

// ---- TASLAK KAPISI: yapay tetikleme ---------------------------------------
// `TASLAK_ACILAMADI` GERÇEK kalır (müşteri metni sahtelenmemeli), yalnız
// `shopifyTaslakAc` yönlendirilir.
const taslakSonuc = vi.fn();
vi.mock('@/lib/odeme/taslak-ac', async (asil) => {
  const g = await asil<typeof import('@/lib/odeme/taslak-ac')>();
  return { ...g, shopifyTaslakAc: (...a: unknown[]) => taslakSonuc(...a) };
});

// ---- SAĞLAYICI uçları: çağrılıp çağrılmadıkları ÖLÇÜLÜYOR -----------------
const paytrToken = vi.fn(async () => ({ ok: true, token: 'tkn' }));
vi.mock('@/lib/paytr/client', () => ({
  getPaytrToken: (...a: unknown[]) => paytrToken(...a),
  buildMerchantOid: (d: unknown, u: string) => `vm${d}t${u}`,
  paytrConfigured: async () => true,
}));

const hkToken = vi.fn(async () => ({ ok: true, token: 'hk-token' }));
const hk3D = vi.fn(async () => ({ ok: true, html: '<form></form>' }));
vi.mock('@/lib/halkode/client', async (asil) => {
  const g = await asil<Record<string, unknown>>();
  return {
    ...g,
    getToken: (...a: unknown[]) => hkToken(...a),
    paySmart3D: (...a: unknown[]) => hk3D(...a),
    halkodeEnabled: async () => true,
    halkodeConfigured: async () => true,
    odemeOrtami: async () => 'test',
  };
});
// Deneme oturumu kapısı ayrı modülde — 'canli' dönerse rota 403'e düşerdi.
vi.mock('@/lib/halkode/preview', () => ({ halkodeOnizlemeOrtami: async () => 'test' }));

const iyzInit = vi.fn(async () => ({ status: 'success', checkoutFormContent: '<div></div>' }));
vi.mock('@/lib/iyzico/client', () => ({ initializeCheckoutForm: (...a: unknown[]) => iyzInit(...a) }));

// ---------------------------------------------------------------------------
const GOVDE = {
  first_name: 'Ayşe', last_name: 'Yılmaz', phone: '5551112233', email: 'ayse@ornek.test',
  address1: 'Bağdat Cad. 1', city: 'İstanbul', province: 'İstanbul', zip: '34000',
  line_items: [{ variant_id: 111, quantity: 1, price: 95000, title: 'Elbise' }],
  shipping_cost: 0,
};

/* Halköde ucu kart ALANLARINI zorunlu tutuyor (`:224-227`) ve taslaktan ÖNCE
   `kartDenetle` ile şekil denetimi yapıyor; o yüzden bu üç alan olmadan rota
   kapıya hiç ulaşmaz. Değer, SAĞLAYICININ KENDİ YAYIMLANMIŞ DENEME KARTI —
   zaten depoda duruyor (`src/lib/halkode/test-page.ts:101`), kimsenin gerçek
   kartı değil ve hiçbir yere gönderilmiyor (paySmart3D sahtelendi). */
// CVV olarak '000' DEĞİL ayırt edici bir değer kullanılıyor: '000' tutarların
// içinde (95000 gibi) geçtiği için sızıntı kapısı yanlış alarm verirdi.
const KART = { cc_no: '4155650100416111', cvv: '731', expiry_month: '12', expiry_year: '2030' };

function istek(yol: string): Request {
  const govde = yol.includes('halkode') ? { ...GOVDE, ...KART } : GOVDE;
  return new Request(`https://api.test${yol}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://magaza.test' },
    body: JSON.stringify(govde),
  });
}

const SAGLAYICILAR = [
  {
    ad: 'paytr',
    yol: '/api/v1/payment/paytr/initialize',
    yukle: () => import('@/app/api/v1/payment/paytr/initialize/route'),
    uclar: () => [paytrToken],
  },
  {
    ad: 'halkode',
    yol: '/api/v1/payment/halkode/initialize',
    yukle: () => import('@/app/api/v1/payment/halkode/initialize/route'),
    uclar: () => [hkToken, hk3D],
  },
  {
    ad: 'iyzico',
    yol: '/api/v1/payment/iyzico/initialize',
    yukle: () => import('@/app/api/v1/payment/iyzico/initialize/route'),
    uclar: () => [iyzInit],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('9.1 · taslak açılamayınca ÖDEME HİÇ BAŞLAMIYOR (rota gerçekten çalıştırılıyor)', () => {
  for (const s of SAGLAYICILAR) {
    it(`${s.ad}: 422 + order_create_failed VE sağlayıcıya tek çağrı bile gitmiyor`, async () => {
      taslakSonuc.mockResolvedValue({
        draftId: null, sinif: 'sunucu', denemeler: [], toplamMs: 12, govde: null,
      });
      const { POST } = await s.yukle();
      const r = await POST(istek(s.yol) as never);
      expect(r.status).toBe(422);
      const j = (await r.json()) as { ok: boolean; error: string; message: string };
      expect(j.ok).toBe(false);
      expect(j.error).toBe('order_create_failed');
      // Müşteri metni: para çekilmediğini AÇIKÇA söylemeli.
      expect(j.message).toMatch(/para çekilmedi/i);
      // ⛔ ASIL KAPI — 29 Kas'ta para tam da burada çekilmişti.
      for (const uc of s.uclar()) expect(uc).not.toHaveBeenCalled();
    });

    it(`${s.ad}: her hata sınıfında aynı davranış (zaman aşımı dahil)`, async () => {
      for (const sinif of ['ag', 'oran-siniri', 'sunucu', 'istemci', 'zaman-asimi', 'bicim', 'yapilandirma']) {
        vi.clearAllMocks();
        taslakSonuc.mockResolvedValue({ draftId: null, sinif, denemeler: [], toplamMs: 5, govde: null });
        const { POST } = await s.yukle();
        const r = await POST(istek(s.yol) as never);
        expect(r.status, `sınıf=${sinif}`).toBe(422);
        for (const uc of s.uclar()) expect(uc, `sınıf=${sinif}`).not.toHaveBeenCalled();
      }
    });

    it(`${s.ad}: SIZINTI YOK — yanıt sınıf/Shopify gövdesi/jeton taşımıyor`, async () => {
      taslakSonuc.mockResolvedValue({
        draftId: null, sinif: 'sunucu',
        denemeler: [{ no: 1, ms: 9, sinif: 'sunucu', http: 503, detay: 'Shopify: internal error' }],
        toplamMs: 9, govde: null,
      });
      const { POST } = await s.yukle();
      const metin = await (await POST(istek(s.yol) as never)).text();
      expect(metin).not.toMatch(/Shopify|503|sunucu|draft_error|test-token/);
    });
  }

  it('halkode: hata dalında KART NUMARASI ne yanıta ne LOGA düşüyor', async () => {
    taslakSonuc.mockResolvedValue({
      draftId: null, sinif: 'sunucu', denemeler: [], toplamMs: 7, govde: null,
    });
    const { POST } = await import('@/app/api/v1/payment/halkode/initialize/route');
    const r = await POST(istek('/api/v1/payment/halkode/initialize') as never);
    const metin = await r.text();
    const loglar = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls
      .concat((console.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls)
      .concat((console.log as unknown as { mock: { calls: unknown[][] } }).mock.calls)
      .map((c) => c.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
      .join(String.fromCharCode(10));
    for (const yasak of [KART.cc_no, KART.cvv, '4155', GOVDE.email, GOVDE.phone, GOVDE.address1]) {
      expect(metin, `yanıtta: ${yasak}`).not.toContain(yasak);
      expect(loglar, `logda: ${yasak}`).not.toContain(yasak);
    }
    // Log GERÇEKTEN yazıldı (boş olduğu için geçmiyor olmasın).
    expect(loglar).toMatch(/taslak açılamadı/);
  });
});

describe('9.1 · KAPI ATLATILAMIYOR — istemciden gelen draft_order_id (bağımsız inceleme)', () => {
  /* Bulgu 2: `body.draft_order_id` doğrulanmadan kabul ediliyordu.
     `0` gönderen biri `0 == null` yanlış olduğu için kapıdan GEÇİYOR, İyzico
     formu açılıyor ve KART ÇEKİLİYORDU. Aşağıdaki değerlerin HİÇBİRİ taslak
     yerine geçmemeli: rota kendi taslağını açmaya çalışmalı, açamazsa 422. */
  for (const kotu of [0, -1, 1.5, '1318136643716', null, true, {}] as unknown[]) {
    it(`iyzico: draft_order_id=${JSON.stringify(kotu)} kapıyı GEÇEMEZ`, async () => {
      taslakSonuc.mockResolvedValue({
        draftId: null, sinif: 'sunucu', denemeler: [], toplamMs: 3, govde: null,
      });
      const { POST } = await import('@/app/api/v1/payment/iyzico/initialize/route');
      const r = await POST(new Request('https://api.test/api/v1/payment/iyzico/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'https://magaza.test' },
        body: JSON.stringify({ ...GOVDE, draft_order_id: kotu }),
      }) as never);
      expect(r.status).toBe(422);
      expect(iyzInit, 'İyzico formu açıldı — kart çekilebilirdi').not.toHaveBeenCalled();
      // Rota kendi taslağını açmayı DENEMİŞ olmalı (alanı yok saydı).
      expect(taslakSonuc).toHaveBeenCalled();
    });
  }

  it('iyzico: GEÇERLİ bir draft_order_id hâlâ kabul ediliyor (davranış korundu)', async () => {
    taslakSonuc.mockResolvedValue({ draftId: null, sinif: 'sunucu', denemeler: [], toplamMs: 3, govde: null });
    const { POST } = await import('@/app/api/v1/payment/iyzico/initialize/route');
    const r = await POST(new Request('https://api.test/api/v1/payment/iyzico/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://magaza.test' },
      body: JSON.stringify({ ...GOVDE, draft_order_id: 1318136643716 }),
    }) as never);
    const j = (await r.json()) as { ok?: boolean };
    expect(j.ok).toBe(true);
    expect(iyzInit).toHaveBeenCalled();
    // Taslak zaten elde olduğu için YENİDEN açılmaya çalışılmadı.
    expect(taslakSonuc).not.toHaveBeenCalled();
  });
});

describe('9.1 · BAŞARI YOLU kapıdan ETKİLENMİYOR (aynı rota, taslak açılıyor)', () => {
  for (const s of SAGLAYICILAR) {
    it(`${s.ad}: taslak açılınca sağlayıcı ÇAĞRILIYOR ve yanıt ok`, async () => {
      taslakSonuc.mockResolvedValue({
        draftId: 1318136643716, sinif: 'yok', denemeler: [{ no: 1, ms: 40, sinif: 'yok', detay: '' }],
        toplamMs: 40, govde: { draft_order: { id: 1318136643716 } },
      });
      const { POST } = await s.yukle();
      const r = await POST(istek(s.yol) as never);
      const j = (await r.json()) as { ok?: boolean };
      expect(j.ok).toBe(true);
      // En az bir sağlayıcı ucu çağrılmış olmalı — kapı iyi yolu kesmiyor.
      expect(s.uclar().some((uc) => uc.mock.calls.length > 0)).toBe(true);
    });
  }
});
