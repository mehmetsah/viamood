/**
 * #996137 · ÖN BİLGİLENDİRME FORMU ONAYI — ÇİVİ.
 *
 * Yunus'un istediği kanıt iki katmanlı:
 *   ① SUNUCU KAPISI — onaysız istekte rota 422 döner ve SAĞLAYICIYA / SHOPIFY'A tek
 *     çağrı bile gitmez. Yalnız yanıt kodunu ölçmek yetmez: 29 Kas 2026'da para tam da
 *     akış durmadığı için çekildi. Bu yüzden beş rotanın POST'u GERÇEKTEN çağrılıyor ve
 *     sağlayıcı uçlarının çağrılmadığı ÖLÇÜLÜYOR.
 *   ② METİN — iade ve mesafeli sayfaları ÇELİŞMİYOR (aynı snippet'in aynı bölümleri),
 *     «10 gün» gitti, «Beyoğlu» gitti, yasak kelimeler yok, uydurma iletişim bilgisi yok.
 *
 * Her kuralın NEGATİF bacağı var: kural kalkarsa test KIRILMALI.
 * ⚠ GERÇEK DB'YE, GERÇEK SAĞLAYICIYA, GERÇEK KARTA DOKUNULMAZ; hepsi sahte.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';

/* ── ortak sahteler (996135-422-kapisi.test.ts kalıbı) ────────────────────── */
vi.mock('@/lib/env', () => ({
  env: {
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'test-token',
    SHOPIFY_STORE_DOMAIN: 'test.myshopify.com',
    SHOPIFY_API_VERSION: '2025-01',
    STOREFRONT_URL: 'https://magaza.test',
    IYZICO_CALLBACK_BASE: 'https://api.test',
    COD_ENABLED: true,
  },
}));
vi.mock('@/lib/cors', () => ({ getAllowedOrigins: () => ['https://magaza.test'] }));
vi.mock('@/lib/shopify/adres', () => ({
  shopifyAdresiKur: (b: Record<string, unknown>) => ({ il: b.province, zip: b.zip ?? '34000' }),
}));
vi.mock('@/lib/shopify/tr-format', () => ({ normalizeTrPhone: (p: string) => p }));
vi.mock('@/lib/shopify/customer-address', () => ({ upsertCustomerAddress: vi.fn(async () => {}) }));
vi.mock('@/lib/shopify/customer-locale', () => ({ ensureTrCustomer: vi.fn(async () => {}) }));
vi.mock('@/lib/kaynak/kaynak-izi', () => ({
  taslakKaynakAlanlari: () => ({ tags: 'kaynak-test', note_attributes: [{ name: 'kaynak_ilk', value: 'google' }] }),
  metinSuz: (s: string) => s,
}));
vi.mock('@/db/client', () => ({ db: {} }));
// 9B KISMİ sahtelenir: yalnız DB'ye yazan iki işlev yönlendirilir, tutar/özet
// yardımcıları (kurus, tlKurus, sepetOzetiKur) GERÇEK kalır — sahte bir yardımcı
// 9B'nin hesabını gizler, bu çivi 9B'yi bozmadığımızı da ölçmeli.
vi.mock('@/lib/odeme/girisim', async (asil) => {
  const g = await asil<Record<string, unknown>>();
  return {
    ...g,
    girisimYaz: vi.fn(async () => true),
    girisimFormAcildi: vi.fn(async () => {}),
  };
});

/* ── KUPON + TASLAK + SAĞLAYICI uçları: çağrıldılar mı? ───────────────────── */
const kupon = vi.fn(async () => ({ rejected: null, amountTl: 0 }));
vi.mock('@/lib/shopify/discount-resolve', () => ({
  trustedDiscountDetailed: (...a: unknown[]) => kupon(...(a as [])),
}));

// Argümanlar `unknown[]` olarak bildirilir: çivi yükü (2. argüman) OKUYOR.
const taslakAc = vi.fn(async (..._a: unknown[]) => ({ draftId: 7788 }));
vi.mock('@/lib/odeme/taslak-ac', async (asil) => {
  const g = await asil<typeof import('@/lib/odeme/taslak-ac')>();
  return { ...g, shopifyTaslakAc: (...a: unknown[]) => taslakAc(...a) };
});

const paytrToken = vi.fn(async () => ({ ok: true, token: 'tkn' }));
vi.mock('@/lib/paytr/client', () => ({
  getPaytrToken: (...a: unknown[]) => paytrToken(...(a as [])),
  buildMerchantOid: (d: unknown, u: string) => `vm${d}t${u}`,
  paytrConfigured: async () => true,
}));

const hkToken = vi.fn(async () => ({ ok: true, token: 'hk-token' }));
const hk3D = vi.fn(async () => ({ ok: true, html: '<form></form>' }));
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

const iyzInit = vi.fn(async () => ({ status: 'success', checkoutFormContent: '<div></div>' }));
vi.mock('@/lib/iyzico/client', () => ({ initializeCheckoutForm: (...a: unknown[]) => iyzInit(...(a as [])) }));

/** Havale/COD yolunda GERÇEK sipariş açılır — o çağrı da ölçülüyor. */
const siparisAc = vi.fn(async (..._a: unknown[]) => ({ ok: true, orderId: 1, orderName: '#1001', total: 950 }));
vi.mock('@/lib/store', () => ({
  getStore: async () => ({ backend: 'shopify', createStorefrontOrder: (...a: unknown[]) => siparisAc(...a) }),
}));
vi.mock('@/lib/store/native-create-order', () => ({
  createNativeCardPendingOrder: vi.fn(async () => null),
}));
vi.mock('@/lib/shopify/vendor-ibans', () => ({ resolveVendorIbans: async () => [] }));
vi.mock('@/lib/meta/capi-bagla', () => ({
  govdedenGirdi: () => ({}),
  istemciBilgisi: () => ({}),
  metaPurchaseArkaPlanda: () => {},
}));

/* ───────────────────────── 1) obf.ts — birim kapılar ─────────────────────── */
import {
  OBF_SURUM,
  obfDenetle,
  obfNitelikleri,
  obfNotSatiri,
  obfZorunluMu,
  taslakOnayAlanlari,
  zamanTr,
  ZAMAN_TOLERANS_MS,
} from '@/lib/odeme/obf';

describe('#996137 · obfZorunluMu — bayrak YALNIZ açık değerlerde açılır', () => {
  it("'1' ve 'true' açar", () => {
    expect(obfZorunluMu('1')).toBe(true);
    expect(obfZorunluMu('true')).toBe(true);
    expect(obfZorunluMu(' 1 ')).toBe(true);
  });
  // NEGATİF BACAK: z.coerce.boolean()/Boolean() kullanılsaydı 'false' ve '0' TRUE olurdu.
  it("'false', '0', boş, tanımsız ve tanınmayan KAPATIR", () => {
    for (const v of ['false', '0', '', ' ', 'evet', 'yes', 'on', undefined]) {
      expect(obfZorunluMu(v)).toBe(false);
    }
  });
});

describe('#996137 · obfDenetle — altı hâl (bayrak × alan)', () => {
  const T = new Date('2026-12-13T19:04:11.000Z');

  it('alan VAR + onaylı → GEÇER (bayrak kapalı da olsa açık da olsa)', () => {
    for (const zorunlu of [false, true]) {
      const s = obfDenetle({ obf_onay: '1', obf_surum: OBF_SURUM, obf_zaman: T.toISOString() }, T, zorunlu);
      expect(s.ok).toBe(true);
      if (s.ok) expect(s.onay).toEqual({ surum: OBF_SURUM, zaman: T.toISOString(), zamanTr: '13.12.2026 22:04' });
    }
  });

  // ⚠ EN ÖNEMLİ BACAK: müşteri kutuyu açıkça işaretlemediyse BAYRAK KAPALI OLSA DA geçmez.
  it('alan VAR + onaysız → bayraktan BAĞIMSIZ reddedilir', () => {
    for (const zorunlu of [false, true]) {
      for (const deger of ['0', 'false', false, 0, 'hayir', 'evet']) {
        const s = obfDenetle({ obf_onay: deger }, T, zorunlu);
        expect(s.ok).toBe(false);
        if (!s.ok) expect(s.sebep).toBe('onaylanmadi');
      }
    }
  });

  it('alan YOK + bayrak AÇIK → reddedilir', () => {
    for (const g of [{}, { obf_onay: undefined }, { obf_onay: null }, { obf_onay: '' }]) {
      const s = obfDenetle(g, T, true);
      expect(s.ok).toBe(false);
      if (!s.ok) expect(s.sebep).toBe('alan-yok');
    }
  });

  it('alan YOK + bayrak KAPALI → geçer ama KANIT YAZILMAZ (onay: null)', () => {
    const s = obfDenetle({}, T, false);
    expect(s.ok).toBe(true);
    if (s.ok) expect(s.onay).toBeNull();
    expect(obfNitelikleri(null)).toEqual([]);   // olmayan onay siparişe YAZILMAZ
    expect(obfNotSatiri(null)).toBe('');
  });
});

describe('#996137 · zaman ve sürüm süzgeci', () => {
  const T = new Date('2026-12-13T19:04:11.000Z');

  it('istemci damgası ±24 saat içindeyse KORUNUR', () => {
    const yakin = new Date(T.getTime() - ZAMAN_TOLERANS_MS + 60_000).toISOString();
    const s = obfDenetle({ obf_onay: '1', obf_zaman: yakin }, T);
    expect(s.ok && s.onay?.zaman).toBe(yakin);
  });

  // NEGATİF BACAK: kelepçe kalkarsa 2019 tarihli damga siparişe yazılırdı.
  it('±24 saati aşan / bozuk damga SUNUCU saatine düşer', () => {
    for (const v of ['2019-01-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z', 'dün', '', 42, null]) {
      const s = obfDenetle({ obf_onay: '1', obf_zaman: v }, T);
      expect(s.ok && s.onay?.zaman).toBe(T.toISOString());
    }
  });

  it('sürüm etiketi süzülür; tanınmayan değerde sunucu sürümüne düşer', () => {
    expect(obfDenetle({ obf_onay: '1', obf_surum: 'OBF-20270101' }, T).ok && true).toBe(true);
    const a = obfDenetle({ obf_onay: '1', obf_surum: 'OBF-20270101' }, T);
    expect(a.ok && a.onay?.surum).toBe('OBF-20270101');
    for (const kotu of ['<script>', 'a'.repeat(40), '', 7, null, { x: 1 }]) {
      const s = obfDenetle({ obf_onay: '1', obf_surum: kotu }, T);
      expect(s.ok && s.onay?.surum).toBe(OBF_SURUM);
    }
  });

  // Yunus'un 5. düzeltmesi: e-postada ISO/UTC DEĞİL, İstanbul saati görünecek.
  it('zamanTr — Europe/Istanbul, gg.aa.yyyy ss:dd', () => {
    expect(zamanTr(new Date('2026-12-13T19:04:11.000Z'))).toBe('13.12.2026 22:04');  // kış: UTC+3
    expect(zamanTr(new Date('2026-07-01T10:00:00.000Z'))).toBe('01.07.2026 13:00');  // yaz: yine UTC+3
    expect(zamanTr(new Date('2026-12-13T21:00:00.000Z'))).toBe('14.12.2026 00:00');  // gece yarısı 00, 24 DEĞİL
    expect(zamanTr(new Date('2026-12-13T19:04:11.000Z'))).not.toMatch(/T|Z/);        // ISO sızmıyor
  });
});

describe('#996137 · kanıt satırları', () => {
  const T = new Date('2026-12-13T19:04:11.000Z');

  it('beş satır, beklenen adlar ve değerler', () => {
    const s = obfDenetle({ obf_onay: '1', obf_zaman: T.toISOString() }, T);
    const nit = s.ok ? obfNitelikleri(s.onay) : [];
    expect(nit.map((x) => x.name)).toEqual(['_obf_onay', '_obf_surum', '_obf_zaman', '_obf_zaman_tr', '_obf_baglanti']);
    expect(nit.find((x) => x.name === '_obf_onay')?.value).toBe('1');
    expect(nit.find((x) => x.name === '_obf_zaman_tr')?.value).toBe('13.12.2026 22:04');
    expect(nit.find((x) => x.name === '_obf_baglanti')?.value).toBe('https://magaza.test/pages/on-bilgilendirme-formu');
    // Kişisel veri YAZILMAZ: ad, e-posta, telefon, kart hiçbir satırda geçmez.
    expect(JSON.stringify(nit)).not.toMatch(/@|\d{10}|cc_no|cvv/);
  });

  it('native yol: notun sonuna TEK satır, İstanbul saatiyle', () => {
    const s = obfDenetle({ obf_onay: '1', obf_zaman: T.toISOString() }, T);
    const satir = s.ok ? obfNotSatiri(s.onay) : '';
    expect(satir).toContain('13.12.2026 22:04');
    expect(satir.split('\n').filter(Boolean)).toHaveLength(1);
    expect(satir).not.toMatch(/T\d\d:|Z\b/);
  });

  // ⚠ NEGATİF BACAK: taslak gövdesine ikinci bir `...obfNitelikleri()` yayılımı konsaydı
  // #994887'nin kaynak satırları SESSİZCE düşerdi. Birleştirme bunu engelliyor.
  it('taslakOnayAlanlari — kaynak satırları EZİLMEZ', () => {
    const kaynakAlan = { tags: 'kaynak-google', note_attributes: [{ name: 'kaynak_ilk', value: 'google' }] };
    const ciktı = taslakOnayAlanlari(kaynakAlan, { obf_onay: '1', obf_zaman: T.toISOString() });
    const adlar = (ciktı.note_attributes ?? []).map((x) => x.name);
    expect(adlar).toContain('kaynak_ilk');
    expect(adlar).toContain('_obf_onay');
    expect(ciktı.tags).toBe('kaynak-google');
  });

  it('onay yoksa taslakOnayAlanlari kaynak satırlarını AYNEN bırakır', () => {
    const kaynakAlan = { tags: 'k', note_attributes: [{ name: 'kaynak_ilk', value: 'google' }] };
    expect(taslakOnayAlanlari(kaynakAlan, {})).toEqual(kaynakAlan);
  });
});

/* ───────── 2) BEŞ ROTA — onaysız istekte sağlayıcıya/Shopify'a çağrı YOK ──── */

const GOVDE = {
  first_name: 'Ayşe', last_name: 'Yılmaz', phone: '5551112233', email: 'ayse@ornek.test',
  address1: 'Bağdat Cad. 1', city: 'İstanbul', province: 'İstanbul', zip: '34000',
  line_items: [{ variant_id: 111, quantity: 1, price: 95000, title: 'Elbise' }],
  shipping_cost: 0,
};

/* Halköde ucu kart ALANLARINI zorunlu tutuyor ve ÖBF kapısından sonra `kartDenetle`
   ile şekil denetimi yapıyor. Değer SAĞLAYICININ KENDİ YAYIMLANMIŞ DENEME KARTI —
   zaten depoda duruyor (`src/lib/halkode/test-page.ts:101`), kimsenin gerçek kartı
   değil ve hiçbir yere gönderilmiyor (paySmart3D sahtelendi). */
const KART = { cc_no: '4155650100416111', cvv: '731', expiry_month: '12', expiry_year: '2030' };

const YOLLAR = [
  {
    ad: 'halkode', yol: '/api/v1/payment/halkode/initialize', kart: true,
    yukle: () => import('@/app/api/v1/payment/halkode/initialize/route'),
    uclar: () => [hkToken, hk3D, taslakAc, kupon],
  },
  {
    ad: 'iyzico', yol: '/api/v1/payment/iyzico/initialize', kart: false,
    yukle: () => import('@/app/api/v1/payment/iyzico/initialize/route'),
    uclar: () => [iyzInit, kupon],
  },
  {
    ad: 'paytr', yol: '/api/v1/payment/paytr/initialize', kart: false,
    yukle: () => import('@/app/api/v1/payment/paytr/initialize/route'),
    uclar: () => [paytrToken, kupon],
  },
  {
    ad: 'havale', yol: '/api/v1/payment/havale/create', kart: false,
    yukle: () => import('@/app/api/v1/payment/havale/create/route'),
    uclar: () => [siparisAc, kupon],
  },
  {
    ad: 'cod', yol: '/api/v1/payment/cod/create', kart: false,
    yukle: () => import('@/app/api/v1/payment/cod/create/route'),
    uclar: () => [siparisAc, kupon],
  },
] as const;

function istek(y: (typeof YOLLAR)[number], ek: Record<string, unknown>): Request {
  return new Request(`https://api.test${y.yol}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://magaza.test' },
    body: JSON.stringify({ ...GOVDE, ...(y.kart ? KART : {}), ...ek }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  taslakAc.mockResolvedValue({ draftId: 7788 });
  kupon.mockResolvedValue({ rejected: null, amountTl: 0 });
  siparisAc.mockResolvedValue({ ok: true, orderId: 1, orderName: '#1001', total: 950 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  delete process.env.ODEME_OBF_ZORUNLU;
});

describe.each(YOLLAR)('#996137 · $ad — ÖBF kapısı', (y) => {
  it('onay alanı VAR ama onaysız → 422 + hiçbir uç çağrılmadı (bayrak KAPALI)', async () => {
    const { POST } = await y.yukle();
    const r = await POST(istek(y, { obf_onay: '0' }) as never);
    expect(r.status).toBe(422);
    const j = (await r.json()) as { error?: string; message?: string };
    expect(j.error).toBe('obf_onay_yok');
    expect(j.message).toContain('Ön Bilgilendirme Formu');
    // ⚠ ASIL KANIT: tek bayt bile gitmedi — taslak yok, sağlayıcı yok, kupon sorgusu yok.
    for (const uc of y.uclar()) expect(uc).not.toHaveBeenCalled();
  });

  it('onay alanı YOK + bayrak AÇIK → 422 + hiçbir uç çağrılmadı', async () => {
    process.env.ODEME_OBF_ZORUNLU = '1';
    const { POST } = await y.yukle();
    const r = await POST(istek(y, {}) as never);
    expect(r.status).toBe(422);
    expect(((await r.json()) as { error?: string }).error).toBe('obf_onay_yok');
    for (const uc of y.uclar()) expect(uc).not.toHaveBeenCalled();
  });

  // ⚠ CORS BACAĞI: başlıksız 422 tarayıcıda okunamıyor; müşteri açık metin yerine
  // «Bağlantı hatası» görür (bu hata halkode/initialize:319-321'de ölçülmüştü).
  it('422 yanıtı CORS başlıklarıyla döner', async () => {
    const { POST } = await y.yukle();
    const r = await POST(istek(y, { obf_onay: '0' }) as never);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://magaza.test');
  });

  // İYİ YOL KESİLMİYOR: onay verilince akış eskisi gibi ilerliyor.
  it('onaylı istek akışı DURDURMAZ (kupon sorgusu yapılır)', async () => {
    const { POST } = await y.yukle();
    const r = await POST(istek(y, { obf_onay: '1', obf_surum: OBF_SURUM, obf_zaman: new Date().toISOString() }) as never);
    expect(r.status).not.toBe(422);
    expect(kupon).toHaveBeenCalled();
  });
});

describe('#996137 · onay kanıtı siparişe yazılıyor', () => {
  it('havale yolunda gövde, sipariş yazıcısına ÖBF alanlarıyla geçer', async () => {
    const { POST } = await import('@/app/api/v1/payment/havale/create/route');
    const zaman = new Date().toISOString();
    await POST(istek(YOLLAR[3], { obf_onay: '1', obf_surum: OBF_SURUM, obf_zaman: zaman }) as never);
    expect(siparisAc).toHaveBeenCalled();
    const govde = siparisAc.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(govde.obf_onay).toBe('1');
    expect(govde.obf_zaman).toBe(zaman);
  });

  it('halkode yolunda taslak yükü ÖBF nitelikleriyle açılır', async () => {
    const { POST } = await import('@/app/api/v1/payment/halkode/initialize/route');
    await POST(istek(YOLLAR[0], { obf_onay: '1', obf_surum: OBF_SURUM, obf_zaman: new Date().toISOString() }) as never);
    expect(taslakAc).toHaveBeenCalled();
    // shopifyTaslakAc(saglayici, payload) — yük İKİNCİ argüman.
    const yuk = JSON.stringify(taslakAc.mock.calls[0]?.[1] ?? {});
    expect(yuk).toContain('_obf_onay');
    expect(yuk).toContain('_obf_zaman_tr');
    expect(yuk).toContain('kaynak_ilk');     // #994887 satırı EZİLMEDİ
  });
});

/* ───────────────── 3) METİN — tema paketinin SONRASI dosyaları ────────────── */

const P = 'tema-yamalari/996137-obf-iade-sureleri/SONRASI/';
const oku = (ad: string) => readFileSync(P + ad, 'utf8');
const LEGAL = oku('sections__via-legal-page.liquid');
const CHECKOUT = oku('sections__via-checkout.liquid');
const KURALLAR = oku('snippets__via-iade-kurallari.liquid');
const OBF = oku('snippets__via-obf-metin.liquid');

/** `{%- when 'x' -%}` dalının gövdesini çıkarır (bir sonraki `when`e kadar). */
function dal(ad: string): string {
  const bas = LEGAL.indexOf(`{%- when '${ad}' -%}`);
  expect(bas).toBeGreaterThan(0);
  const son = LEGAL.indexOf('{%- when ', bas + 10);
  return LEGAL.slice(bas, son > 0 ? son : undefined);
}

describe('#996137 · iade süreleri', () => {
  it('«10 gün içinde malı» GİTTİ, 14 gün geldi', () => {
    expect(LEGAL).not.toContain('10 gün içinde malı');
    expect(LEGAL).not.toContain('10 (on) gün');
    expect(KURALLAR).toContain('14 gün');
  });

  // Yunus'un 1. ve 2. şartı: geri ödeme süresinin ÜÇ başlangıç hâli.
  it('geri ödeme süresinin üç başlangıcı da yazılı', () => {
    expect(KURALLAR).toContain('PTT');
    expect(KURALLAR).toMatch(/taşıyıcıya/);
    expect(KURALLAR).toMatch(/başka bir kargo/);
    expect(KURALLAR).toMatch(/henüz teslim edilmemişse/);
    expect(KURALLAR).not.toContain('malın iadesinin ardından');  // eski/yanlış kural gitti
    expect(LEGAL).not.toContain('malın iadesinin ardından');
  });

  it('iade kargosu: PTT + ücretsiz + iade kodu (depodaki gerçek akış)', () => {
    expect(KURALLAR).toContain('İADE-');
    expect(KURALLAR).toMatch(/ücretsiz/i);
    expect(KURALLAR).toContain('hesap.viamood.com.tr/hesabim');
  });
});

describe('#996137 · iki sayfa ÇELİŞMİYOR (yapısal garanti)', () => {
  // Metin iki yerde ayrı ayrı yazılmaz: ikisi de AYNI snippet'in AYNI bölümlerini
  // render eder. NEGATİF BACAK: biri elle yeniden yazılsa bu test kırılır.
  it('iade ve mesafeli dalları aynı üç bölümü render ediyor', () => {
    for (const bolum of ['geri-gonderme', 'geri-odeme', 'tasiyici']) {
      const cagri = `{% render 'via-iade-kurallari', bolum: '${bolum}' %}`;
      expect(dal('iade')).toContain(cagri);
      expect(dal('mesafeli')).toContain(cagri);
    }
  });

  it('ortak cümleler hiçbir dalda ELLE tekrarlanmıyor', () => {
    const cumle = 'malı satıcıya geri göndermek zorundadır';
    expect(KURALLAR).toContain(cumle);
    expect(LEGAL).not.toContain(cumle);   // yalnız snippet'te duruyor
  });
});

describe('#996137 · Yunus düzeltmeleri', () => {
  // ⚠ TARAMA DALLARLA SINIRLI: `hakkimizda` dalında «WhatsApp, e-posta ve telefonla
  // hızlı dönüş» cümlesi var ve bu işin konusu değil — bütün dosyayı taramak o masum
  // cümleyi yanlışlıkla yasaklardı.
  it('cayma bildirimi YALNIZ yazılı/kalıcı veri saklayıcısı — telefonla değil', () => {
    for (const m of [dal('iade'), dal('mesafeli'), dal('onbilgi'), KURALLAR, OBF]) {
      expect(m).not.toContain('telefonla');
      expect(m).not.toContain('numarasına iletilir');
    }
    expect(LEGAL).toContain('kalıcı veri saklayıcısı');
    expect(OBF).toContain('kalıcı veri saklayıcısı');
  });

  it('vergi dairesi Beylikdüzü — «Beyoğlu» hiç geçmiyor', () => {
    for (const m of [LEGAL, OBF]) expect(m).not.toContain('Beyoğlu');
    expect((LEGAL.match(/Beylikdüzü Vergi Dairesi|Vergi Dairesi:<\/strong> Beylikdüzü/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('kargo: eşik/kampanya dili yok, «ücretsiz» var', () => {
    expect(OBF).not.toMatch(/kampanya koşul|eşik/i);
    expect(OBF).toContain('Kargo ücretsizdir');
  });

  it('kapıda KART hiçbir metinde geçmiyor; açık üç yöntem yazılı', () => {
    for (const m of [OBF, CHECKOUT.slice(CHECKOUT.indexOf('vobf'))]) {
      expect(m).not.toMatch(/kapıda kart|nakit-kart|kart komisyon/i);
    }
    expect(OBF).toMatch(/kapıda nakit/i);
    expect(OBF).toMatch(/havale/i);
    expect(OBF).toMatch(/3D Secure/);
  });

  it('uydurma iletişim bilgisi yok — hepsi settings.company_*', () => {
    for (const m of [LEGAL, KURALLAR, OBF]) {
      expect(m).not.toContain('info@');
      expect(m).not.toContain('viahomedecor');
      expect(m).not.toMatch(/[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}/i);  // sabit e-posta YOK
    }
    expect(OBF).toContain('{{ settings.company_email }}');
    expect(OBF).toContain('{{ settings.company_title }}');
    expect(OBF).toContain('{{ settings.company_vkn }}');
  });

  it('hakem heyeti parasal sınırı RAKAMLA yazılmamış (yıllık değişiyor)', () => {
    expect(OBF).toMatch(/her yıl ilan edilen parasal sınır/);
    expect(OBF).not.toMatch(/\d{2}\.\d{3}\s*TL/);
  });

  it('teslim süreleri AYNEN korundu', () => {
    expect(OBF).toContain('1-3 iş günü');
    expect(OBF).toContain('1-4 iş günü');
    expect(OBF).toContain('30 gün');
  });
});

describe('#996137 · ödeme sayfası onay kapısı (tema kaynağı)', () => {
  it('onay kutusu, yöntem gövdelerinden ÖNCE duruyor', () => {
    const kutu = CHECKOUT.indexOf('data-vco-obf-chk');
    const govde = CHECKOUT.indexOf('vco-pm__body');
    expect(kutu).toBeGreaterThan(0);
    expect(kutu).toBeLessThan(govde);
    expect(CHECKOUT).toContain("okudum, onaylıyorum");
    expect(CHECKOUT).toContain('/pages/mesafeli-satis-sozlesmesi');
  });

  it('BEŞ ödeme yolunun hepsinde kapı var + ana düğme kilidi', () => {
    expect((CHECKOUT.match(/if\(!obfOnayli\(\)\)/g) ?? []).length).toBe(5);
    expect(CHECKOUT).toContain("Ön Bilgilendirme Formu\\'nu onaylayın");
  });

  // ⚠ SIRA KAPISI: kapı, o yoldaki ilk ağ çağrısından ÖNCE olmalı.
  it.each([
    ['hkOde', 'halkode/initialize'],
    ['startPayment', 'iyzico/initialize'],
    ['startPaymentPaytr', 'paytr/initialize'],
    ['submitHavale', 'havale/create'],
    ['submitCod', 'cod/create'],
  ])('%s: kapı, %s çağrısından önce', (fn, uc) => {
    const bas = CHECKOUT.indexOf('function ' + fn);
    expect(bas).toBeGreaterThan(0);
    const kapi = CHECKOUT.indexOf('if(!obfOnayli())', bas);
    const cagri = CHECKOUT.indexOf(uc, bas);
    expect(kapi).toBeGreaterThan(0);
    expect(cagri).toBeGreaterThan(0);
    expect(kapi).toBeLessThan(cagri);
  });

  it('yükte ve sepet niteliklerinde onay alanları var', () => {
    for (const alan of ['obf_onay', 'obf_surum', 'obf_zaman']) expect(CHECKOUT).toContain(alan + ':');
    for (const alan of ['_tr_obf_onay', '_tr_obf_surum', '_tr_obf_zaman']) expect(CHECKOUT).toContain(alan);
  });

  it('sürüm etiketi tema ile sunucuda AYNI', () => {
    expect(CHECKOUT).toContain("OBF_SURUM = '" + OBF_SURUM + "'");
    expect(OBF).toContain('data-obf-surum="' + OBF_SURUM + '"');
  });

  it('ÖBF penceresi toplamı, Sipariş Özeti ile AYNI ifadeden geliyor', () => {
    // Aynı formül iki yerde: özet ve ÖBF. Biri değişirse öbürü de değişmeli.
    // Boşluk ve yerel değişken adı (codFee / fee) ayrı; ÖLÇÜLEN İFADENİN KENDİSİ.
    const sik = (CHECKOUT.match(/money\(Math\.max\(0,\s*sub\s*-\s*disc\)\s*\+\s*ship\s*\*\s*100\s*\+\s*\w+\)/g) ?? []).length;
    expect(sik).toBeGreaterThanOrEqual(2);
  });
});

describe('#996137 · ÖBF metni ve kalıcı sayfa', () => {
  it('dokuz bölümün hepsi var', () => {
    for (const b of ['1. Satıcı', '2. Sözleşme konusu', '3. Vergiler dahil', '4. Ödeme şekli',
                     '5. Teslimat', '6. Cayma hakkı', '7. Cayma hakkının kullanılamayacağı',
                     '8. Şikâyet', '9. Onay']) {
      expect(OBF).toContain(b);
    }
  });

  it('ÖBF, iade kurallarının AYNI snippet\'ini render ediyor', () => {
    expect(OBF).toContain("{% render 'via-iade-kurallari', bolum: 'hepsi' %}");
  });

  it('kalıcı sayfa dalı ve şablonu hazır', () => {
    expect(dal('onbilgi')).toContain("{% render 'via-obf-metin', sepet: 'genel' %}");
    const sablon = JSON.parse(oku('templates__page.on-bilgilendirme-formu.json')) as {
      sections: Record<string, { type: string; settings: { doc_handle: string } }>;
    };
    expect(Object.values(sablon.sections)[0]?.type).toBe('via-legal-page');
    expect(Object.values(sablon.sections)[0]?.settings.doc_handle).toBe('onbilgi');
  });

  it('CR yok (tema dosyaları LF)', () => {
    for (const m of [LEGAL, CHECKOUT, KURALLAR, OBF]) expect(m).not.toContain('\r');
  });
});
