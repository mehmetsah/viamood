/**
 * #996135 · ÇİVİ — «para çekildi ama sipariş yok» bir daha olmasın.
 *
 * ÖLÇÜLMÜŞ ARIZA (29 Kas 2026, `vm0tmx21t1ud`): Halköde'den 490,00 TL tahsil edildi
 * (`checkstatus: Completed`, iade 0), ortada sipariş YOKTU, müşteri «Siparişiniz
 * Alındı» gördü. Kök sebep iki yerdeydi:
 *   ① initialize: `createDraftOrder` null dönse de 3D/iframe başlıyordu
 *   ② callback:   sipariş yokken yine başarı sayfasına yönlendiriliyordu
 *
 * Bu dosya üç kattan ölçer:
 *   A) ORTAK KAPIYI GERÇEKTEN KOŞTURUR (`shopifyTaslakAc`) — sahte `fetch` ile:
 *      kaç istek gitti, hangi sınıfta tekrar edildi, hangisinde EDİLMEDİ.
 *   B) Üç initialize route'unun KAYNAĞINI okur: 422 kapısı sağlayıcı çağrısından
 *      ÖNCE mi? (sıra yanlışsa para çekilir — iddia indeks karşılaştırmasıyla.)
 *   C) Üç callback'in KAYNAĞINI okur: `order` parametresi siparişin gerçekten
 *      oluşmasına bağlı mı? (tema Purchase'ı yalnız `order` varken atıyor.)
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({
  env: {
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'test-token',
    SHOPIFY_STORE_DOMAIN: 'test.myshopify.com',
    SHOPIFY_API_VERSION: '2025-01',
  },
}));

const { shopifyTaslakAc, shopifyTaslakTamamMi, TASLAK_ACILAMADI, AZAMI_DENEME, DENEME_SURE_MS } =
  await import('@/lib/odeme/taslak-ac');

const KOK = path.resolve(__dirname, '..');
const oku = (y: string) => readFileSync(path.join(KOK, y), 'utf8');
const INIT = {
  halkode: oku('src/app/api/v1/payment/halkode/initialize/route.ts'),
  paytr: oku('src/app/api/v1/payment/paytr/initialize/route.ts'),
  iyzico: oku('src/app/api/v1/payment/iyzico/initialize/route.ts'),
} as const;
const CB = {
  halkode: oku('src/app/api/v1/payment/halkode/callback/route.ts'),
  paytr: oku('src/app/api/v1/payment/paytr/callback/route.ts'),
  iyzico: oku('src/app/api/v1/payment/iyzico/callback/route.ts'),
} as const;
const KAPI = oku('src/lib/odeme/taslak-ac.ts');

/** Çapanın tam 1 kez geçtiğini iddia ederek konumunu verir. */
function tekIndex(s: string, capa: string, ad: string): number {
  const i = s.indexOf(capa);
  expect(i, `çapa yok (${ad}): ${capa}`).toBeGreaterThan(-1);
  expect(s.indexOf(capa, i + 1), `çapa birden çok (${ad}): ${capa}`).toBe(-1);
  return i;
}

const PAYLOAD = { draft_order: { line_items: [{ variant_id: 1, quantity: 1 }] } };
function yanit(durum: number, govde: unknown): Response {
  return {
    ok: durum >= 200 && durum < 300,
    status: durum,
    json: async () => govde,
    text: async () => (typeof govde === 'string' ? govde : JSON.stringify(govde)),
  } as unknown as Response;
}
function agHatasi(kod: string): Error {
  return Object.assign(new Error('fetch failed'), { cause: { code: kod } });
}

let fetchSahte: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSahte = vi.fn();
  vi.stubGlobal('fetch', fetchSahte);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

// ─────────────────────────── A · ORTAK KAPI KOŞTURULUR ───────────────────────────
describe('A · shopifyTaslakAc — BAŞARI YOLU bugünküyle aynı', () => {
  it('tek istek atar; URL, metot, başlık ve gövde eski koddaki ile BİREBİR', async () => {
    fetchSahte.mockResolvedValue(yanit(201, { draft_order: { id: 1234567890 } }));
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    expect(s.draftId).toBe(1234567890);
    expect(s.sinif).toBe('yok');
    expect(fetchSahte).toHaveBeenCalledTimes(1); // ⛔ başarıda FAZLADAN istek YOK
    const [url, se] = fetchSahte.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://test.myshopify.com/admin/api/2025-01/draft_orders.json');
    expect(se.method).toBe('POST');
    expect(se.headers).toMatchObject({
      'X-Shopify-Access-Token': 'test-token',
      'Content-Type': 'application/json',
    });
    expect(se.body).toBe(JSON.stringify(PAYLOAD)); // gövde DEĞİŞTİRİLMEDİ
  });

  it('gövdeye hiçbir alan EKLEMEZ (etiket/idempotans damgası yok → sipariş görünümü değişmez)', async () => {
    fetchSahte.mockResolvedValue(yanit(201, { draft_order: { id: 7 } }));
    await shopifyTaslakAc('paytr', PAYLOAD);
    const gonderilen = JSON.parse((fetchSahte.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(gonderilen).toEqual(PAYLOAD);
  });

  it('200 ama draft_order.id yoksa taslak VAR sayılmaz ve TEKRAR EDİLMEZ', async () => {
    fetchSahte.mockResolvedValue(yanit(200, { draft_order: {} }));
    const s = await shopifyTaslakAc('iyzico', PAYLOAD);
    expect(s.draftId).toBeNull();
    expect(s.sinif).toBe('bicim');
    expect(fetchSahte).toHaveBeenCalledTimes(1);
  });

  it('jeton yoksa Shopify\'a İSTEK HİÇ GİTMEZ', async () => {
    vi.resetModules();
    vi.doMock('@/lib/env', () => ({ env: { SHOPIFY_ADMIN_ACCESS_TOKEN: '', SHOPIFY_STORE_DOMAIN: 'x', SHOPIFY_API_VERSION: 'v' } }));
    const m = await import('@/lib/odeme/taslak-ac');
    const s = await m.shopifyTaslakAc('halkode', PAYLOAD);
    expect(s.draftId).toBeNull();
    expect(s.sinif).toBe('yapilandirma');
    expect(fetchSahte).not.toHaveBeenCalled();
    vi.doUnmock('@/lib/env');
    vi.resetModules();
  });
});

describe('A · TEKRAR — yalnız KESİN BAŞARISIZ sınıflarda', () => {
  it('5xx: 3 denemeye kadar tekrar eder, sonra null döner', async () => {
    fetchSahte.mockResolvedValue(yanit(503, { errors: 'Service Unavailable' }));
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    expect(fetchSahte).toHaveBeenCalledTimes(AZAMI_DENEME);
    expect(s.denemeler).toHaveLength(AZAMI_DENEME);
    expect(s.denemeler.every((d) => d.sinif === 'sunucu')).toBe(true);
    expect(s.draftId).toBeNull();
  });

  it('5xx sonra 201: İKİNCİ denemede taslak açılır (geçici hata yutulmaz, kurtarılır)', async () => {
    fetchSahte
      .mockResolvedValueOnce(yanit(502, 'bad gateway'))
      .mockResolvedValueOnce(yanit(201, { draft_order: { id: 42 } }));
    const s = await shopifyTaslakAc('paytr', PAYLOAD);
    expect(s.draftId).toBe(42);
    expect(fetchSahte).toHaveBeenCalledTimes(2);
  });

  it('429 (oran sınırı) tekrar edilir', async () => {
    fetchSahte
      .mockResolvedValueOnce(yanit(429, 'rate limited'))
      .mockResolvedValueOnce(yanit(201, { draft_order: { id: 9 } }));
    const s = await shopifyTaslakAc('iyzico', PAYLOAD);
    expect(s.draftId).toBe(9);
    expect(s.denemeler[0]?.sinif).toBe('oran-siniri');
    expect(fetchSahte).toHaveBeenCalledTimes(2);
  });

  // SOKET HİÇ KURULMADI → tek bayt gitmedi → taslak OLAMAZ → tekrar GÜVENLİ.
  for (const kod of ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']) {
    it(`soket kurulamadı (${kod}) tekrar edilir — istek karşıya GİTMEDİ`, async () => {
      fetchSahte
        .mockRejectedValueOnce(agHatasi(kod))
        .mockResolvedValueOnce(yanit(201, { draft_order: { id: 5 } }));
      const s = await shopifyTaslakAc('halkode', PAYLOAD);
      expect(s.denemeler[0]?.sinif).toBe('ag');
      expect(s.draftId).toBe(5);
    });
  }

  /* ⛔ BAĞIMSIZ İNCELEMENİN BULDUĞU AÇIK (3 Ara 2026) — ÇİFT TASLAK.
     Bu dört kod eskiden «bağlantı kurulamadı» sayılıp TEKRAR ediliyordu.
     Yanlıştı: dördü de istek GİTTİKTEN sonra, hatta Shopify taslağı
     YAZDIKTAN sonra yanıt okunurken doğabilir (`await resp.json()` →
     `TypeError: terminated`, `cause.code = UND_ERR_SOCKET`). Tekrar
     edilseydi tek ödeme için İKİ taslak açılırdı. */
  for (const kod of ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'UND_ERR_SOCKET']) {
    it(`${kod} soket KURULDUKTAN sonra doğabilir → BELİRSİZ, tekrar YOK`, async () => {
      fetchSahte.mockRejectedValue(agHatasi(kod));
      const s = await shopifyTaslakAc('halkode', PAYLOAD);
      expect(s.denemeler[0]?.sinif).toBe('zaman-asimi');
      expect(fetchSahte, `${kod} için İKİNCİ istek atıldı — çift taslak riski`).toHaveBeenCalledTimes(1);
      expect(s.draftId).toBeNull();
    });
  }

  it('201 ALINDIKTAN SONRA gövde koparsa İKİNCİ istek ATILMAZ (gerçek çift taslak senaryosu)', async () => {
    // Shopify taslağı YAZDI (201) ama gövde aktarımı kesildi.
    const kopuk = Object.assign(new TypeError('terminated'), {
      cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
    });
    fetchSahte.mockResolvedValue({
      ok: true, status: 201,
      json: () => Promise.reject(kopuk),
      text: () => Promise.reject(kopuk),
    });
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    expect(fetchSahte, 'İKİNCİ POST atıldı — Shopify tarafında İKİ taslak olurdu').toHaveBeenCalledTimes(1);
    expect(s.draftId).toBeNull();
    expect(s.sinif).toBe('zaman-asimi');
  });

  it('TANIMADIĞIMIZ taşıma hatası da BELİRSİZ sayılır (çöp tenekesi kuralı)', async () => {
    fetchSahte.mockRejectedValue(new TypeError('fetch failed'));
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    expect(fetchSahte).toHaveBeenCalledTimes(1);
    expect(s.sinif).toBe('zaman-asimi');
  });

  it('4xx (429 hariç) TEKRAR EDİLMEZ — gövde/izin hatası tekrarla düzelmez', async () => {
    fetchSahte.mockResolvedValue(yanit(422, { errors: { line_items: ['not found'] } }));
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    expect(fetchSahte).toHaveBeenCalledTimes(1);
    expect(s.sinif).toBe('istemci');
    expect(s.draftId).toBeNull();
  });
});

describe('A · ÇİFT TASLAK — zaman aşımında İKİNCİ istek ATILMAZ', () => {
  it('AbortError sınıfı «zaman-asimi» ve tekrar YOK (taslak oluşmuş OLABİLİR)', async () => {
    fetchSahte.mockRejectedValue(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
    const s = await shopifyTaslakAc('paytr', PAYLOAD);
    expect(s.sinif).toBe('zaman-asimi');
    expect(fetchSahte).toHaveBeenCalledTimes(1); // ⛔ İKİNCİ POST = İKİNCİ TASLAK
    expect(s.draftId).toBeNull();
  });

  it('GERÇEK zaman aşımı: istek asılı kalırsa AbortSignal kesiyor ve tekrar edilmiyor', async () => {
    fetchSahte.mockImplementation(
      (_u: string, se: RequestInit) =>
        new Promise((_c, red) => {
          se.signal?.addEventListener('abort', () =>
            red(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        }),
    );
    const t0 = Date.now();
    const s = await shopifyTaslakAc('iyzico', PAYLOAD);
    const gecen = Date.now() - t0;
    expect(s.sinif).toBe('zaman-asimi');
    expect(fetchSahte).toHaveBeenCalledTimes(1);
    expect(gecen).toBeGreaterThanOrEqual(DENEME_SURE_MS - 500);
    expect(gecen).toBeLessThan(DENEME_SURE_MS + 4000);
  });

  it('her istek AbortSignal ile gidiyor (sonsuza kadar asılı kalma yok)', async () => {
    fetchSahte.mockResolvedValue(yanit(201, { draft_order: { id: 1 } }));
    await shopifyTaslakAc('halkode', PAYLOAD);
    const se = (fetchSahte.mock.calls[0] as [string, RequestInit])[1];
    expect(se.signal).toBeTruthy();
  });
});

describe('A · LOG — kart/jeton/kişisel veri sızmaz', () => {
  it('Shopify hata gövdesindeki e-posta ve telefon MASKELENİR', async () => {
    fetchSahte.mockResolvedValue(
      yanit(422, '{"errors":{"email":["musteri@ornek.com gecersiz"],"phone":["+90 532 111 22 33"]}}'),
    );
    const s = await shopifyTaslakAc('halkode', PAYLOAD);
    const detay = s.denemeler[0]?.detay ?? '';
    expect(detay).toContain('[e-posta]');
    expect(detay).not.toContain('musteri@ornek.com');
    expect(detay).toContain('[numara]');
    expect(detay).not.toContain('532 111 22 33');
  });

  it('log çağrılarının hiçbiri taslak GÖVDESİNİ (ad/adres/e-posta) basmaz', async () => {
    const govdeli = {
      draft_order: {
        email: 'gizli@ornek.com',
        shipping_address: { address1: 'Gizli Mah. 5', first_name: 'Ayşe' },
        line_items: [{ variant_id: 1, quantity: 1 }],
      },
    };
    fetchSahte.mockResolvedValue(yanit(500, 'bos'));
    await shopifyTaslakAc('halkode', govdeli);
    const basilan = JSON.stringify([
      ...(console.error as unknown as { mock: { calls: unknown[] } }).mock.calls,
      ...(console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls,
    ]);
    for (const sir of ['gizli@ornek.com', 'Gizli Mah', 'Ayşe']) {
      expect(basilan, `logda kişisel veri: ${sir}`).not.toContain(sir);
    }
  });

  it('kaynakta kart alanı adı HİÇ geçmiyor (kart bu dosyaya uğramaz)', () => {
    for (const alan of ['cc_no', 'ccNo', 'cvv', 'expiry_month', 'cc_holder_name', 'card']) {
      expect(KAPI, `taslak-ac.ts kart alanına dokunuyor: ${alan}`).not.toContain(alan);
    }
  });
});

describe('A · shopifyTaslakTamamMi — «zaten tamamlanmış» ikinci görüşü', () => {
  it('status=completed → true', async () => {
    fetchSahte.mockResolvedValue(yanit(200, { draft_order: { status: 'completed', order_id: null } }));
    expect(await shopifyTaslakTamamMi('halkode', '123')).toBe(true);
  });
  it('order_id dolu → true', async () => {
    fetchSahte.mockResolvedValue(yanit(200, { draft_order: { status: 'open', order_id: 555 } }));
    expect(await shopifyTaslakTamamMi('paytr', '123')).toBe(true);
  });
  it('open ve order_id yok → false (kuşkuluda «bekliyor» denir)', async () => {
    fetchSahte.mockResolvedValue(yanit(200, { draft_order: { status: 'open', order_id: null } }));
    expect(await shopifyTaslakTamamMi('iyzico', '123')).toBe(false);
  });
  it('okunamazsa false (uydurmaz)', async () => {
    fetchSahte.mockRejectedValue(agHatasi('ECONNREFUSED'));
    expect(await shopifyTaslakTamamMi('halkode', '123')).toBe(false);
  });
});

// ──────────────────── B · 9.1 KAPISI SAĞLAYICI ÇAĞRISINDAN ÖNCE ────────────────────
describe('B · initialize — taslak yoksa ÖDEME BAŞLAMAZ (üç sağlayıcı ayrı ayrı)', () => {
  /** Kapının TEK çapası — değişken adı sağlayıcıya göre değişiyor (draftId / draftOrderId). */
  const KAPI_CAPA = '9.1 — TASLAK YOKSA ÖDEME BAŞLAMAZ';
  const SAGLAYICI_CAGRISI = {
    halkode: ['const t = await getToken(ortam);', 'const pay = await paySmart3D('],
    paytr: ['const result = await getPaytrToken({'],
    iyzico: ['const result = await initializeCheckoutForm({'],
  } as const;

  for (const ad of ['halkode', 'paytr', 'iyzico'] as const) {
    const k = INIT[ad];

    it(`${ad}: taslak yoksa 422 + TASLAK_ACILAMADI`, () => {
      const i = tekIndex(k, KAPI_CAPA, ad);
      const blok = k.slice(i, i + 1600);
      expect(blok, `${ad}: kapının koşulu «== null» değil`).toMatch(/if \((draftId|draftOrderId) == null\) \{/);
      expect(blok).toContain('...TASLAK_ACILAMADI');
      expect(blok).toContain('status: 422');
      expect(blok).toContain('headers'); // CORS'suz 422 tarayıcıda okunamaz
      expect(blok).toContain('ÖDEME BAŞLATILMADI');
    });

    it(`${ad}: 422 kapısı SAĞLAYICI çağrısından ÖNCE geliyor (sıra yanlışsa para çekilir)`, () => {
      const kapi = tekIndex(k, KAPI_CAPA, ad);
      for (const cagri of SAGLAYICI_CAGRISI[ad]) {
        const c = tekIndex(k, cagri, ad);
        expect(c, `${ad}: «${cagri}» kapıdan ÖNCE koşuyor`).toBeGreaterThan(kapi);
      }
    });

    it(`${ad}: referans üretimi (invoice/oid/callback) de kapıdan SONRA`, () => {
      const kapi = tekIndex(k, KAPI_CAPA, ad);
      const ref = {
        halkode: 'const invoiceId = buildInvoiceId(',
        paytr: 'const merchantOid = buildMerchantOid(',
        iyzico: 'const callbackUrl =',
      }[ad];
      expect(tekIndex(k, ref, ad)).toBeGreaterThan(kapi);
    });

    it(`${ad}: ham draft_orders.json fetch'i KALMADI (üç kopya tek kapıya indi)`, () => {
      expect(k).not.toContain('/draft_orders.json');
      expect(k).toContain("from '@/lib/odeme/taslak-ac'");
    });

    it(`${ad}: yerli depo yolunda da kapı çalışır (tek koşul draftId == null)`, () => {
      expect(k).toContain('createNativeCardPendingOrder');
      const kapi = tekIndex(k, KAPI_CAPA, ad);
      const yerli = k.indexOf('createNativeCardPendingOrder(body');
      expect(yerli).toBeGreaterThan(-1);
      expect(yerli, `${ad}: yerli depo çağrısı kapıdan SONRA`).toBeLessThan(kapi);
    });
  }

  it('iyzico: draftOrderId null ise `?draft=` ASLA eksik kalmaz (kapı yukarıda durduruyor)', () => {
    const k = INIT.iyzico;
    expect(k).not.toContain("(draftOrderId ? `?draft=${draftOrderId}` : '')");
    expect(k).toContain('`?draft=${draftOrderId}`');
  });

  it('iyzico: `_lastDraftError` modül değişkeni KALDIRILDI (müşteriler arası sızıntı)', () => {
    // Yorumlarda geçmesi serbest (düzeltmeyi anlatıyor); KODDA kalmamalı.
    const kodsuz = INIT.iyzico
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(kodsuz, 'modül kapsamlı hata değişkeni geri gelmiş').not.toContain('_lastDraftError');
    expect(kodsuz, 'Shopify hata metni hâlâ istemciye dönüyor').not.toContain('draft_error');
    // Hata artık istek-yerel: fonksiyon nesne döndürüyor.
    expect(INIT.iyzico).toContain('Promise<{ id: number | null; hata: string }>');
  });

  it('müşteri metni para çekilmediğini AÇIKÇA söylüyor ve teknik terim içermiyor', () => {
    expect(TASLAK_ACILAMADI.error).toBe('order_create_failed');
    expect(TASLAK_ACILAMADI.message).toContain('para çekilmedi');
    expect(TASLAK_ACILAMADI.message).toContain('tekrar deneyin');
    for (const t of ['null', 'undefined', 'HTTP', '500', 'draft', 'Shopify']) {
      expect(TASLAK_ACILAMADI.message, `müşteri metninde teknik terim: ${t}`).not.toContain(t);
    }
  });

  it('KORUNAN KAPILAR: indirim sepeti sıfırlarsa ödeme yine başlamıyor', () => {
    expect(INIT.paytr).toContain('if (paymentAmountKurus <= 0)');
    expect(INIT.halkode).toContain('if (totalKurus <= 0)');
    expect(INIT.iyzico).toContain('if (paidTotal <= 0)');
  });

  it('KORUNAN KAPILAR: taslak gövdesi (not, etiket, kargo, indirim) dokunulmadı', () => {
    for (const ad of ['halkode', 'paytr', 'iyzico'] as const) {
      expect(INIT[ad]).toContain('taslakKaynakAlanlari(');
      expect(INIT[ad]).toContain('shipping_line');
      expect(INIT[ad]).toContain('applied_discount');
      expect(INIT[ad]).toContain('use_customer_default_address: false');
      expect(INIT[ad]).toContain('upsertCustomerAddress({');
      expect(INIT[ad]).toContain("saved_address !== '1'");
    }
  });
});

// ─────────────── C · 9.5 · SİPARİŞ YOKSA «ALINDI» DENMEZ, PURCHASE ATILMAZ ───────────────
describe('C · callback — `order` yalnız sipariş GERÇEKTEN oluştuysa eklenir', () => {
  it('halkode: `order` siparisHazir koşuluna bağlı, aksi hâlde durum=siparis-bekliyor', () => {
    const k = CB.halkode;
    expect(k).toContain("if (siparisHazir && draftId) q.set('order', draftId);");
    expect(k).toContain("else q.set('durum', 'siparis-bekliyor');");
    expect(k, 'koşulsuz order hâlâ var').not.toContain("if (draftId) q.set('order', draftId);");
  });

  it('iyzico: `order` siparisHazir koşuluna bağlı, aksi hâlde durum=siparis-bekliyor', () => {
    const k = CB.iyzico;
    expect(k).toContain('siparisHazir && draftId ?');
    expect(k).toContain('&durum=siparis-bekliyor');
    expect(k, 'koşulsuz order hâlâ var').not.toContain("(draftId ? `&order=${encodeURIComponent(draftId)}` : '')");
  });

  it('halkode + iyzico: complete sonucu ARTIK okunuyor (eskiden yutuluyordu)', () => {
    for (const ad of ['halkode', 'iyzico'] as const) {
      expect(CB[ad]).toContain('let siparisHazir = false;');
      expect(CB[ad]).toContain('siparisHazir = await completeNativeCardOrder(');
      expect(CB[ad]).toContain('siparisHazir = await completeDraftOrder(');
    }
    // Eski kalıp: sonucu atmak.
    expect(CB.iyzico).not.toContain('else await completeDraftOrder(draftId, istemciBilgisi(req.headers));');
  });

  it('üç callback de «zaten tamamlanmış» ikinci görüşünü soruyor (yenilemede yanlış alarm yok)', () => {
    for (const ad of ['halkode', 'paytr', 'iyzico'] as const) {
      expect(CB[ad], `${ad} ikinci görüşü sormuyor`).toContain(`shopifyTaslakTamamMi('${ad}'`);
    }
  });

  it('üç callback de sipariş oluşmadığında SESLİ log bırakıyor (9.6 mutabakatının dayanağı)', () => {
    for (const ad of ['halkode', 'paytr', 'iyzico'] as const) {
      expect(CB[ad], `${ad} sessiz kalıyor`).toContain('PARA ÇEKİLDİ ama');
      expect(CB[ad]).toContain('elle kurtarılmalı');
    }
  });

  it('paytr: tarayıcı yönlendirmesini değiştiremediği AÇIKÇA yazılı (sessiz boşluk değil)', () => {
    expect(CB.paytr).toContain('TARAYICIYI YÖNLENDİREMEZ');
    expect(CB.paytr).toContain('merchant_ok_url');
  });

  it('KORUNAN: doğrulama zinciri (hash · checkstatus · tutar) ve Purchase çağrısı duruyor', () => {
    expect(CB.halkode).toContain('decodeHashKey(');
    expect(CB.halkode).toContain('await checkStatus(');
    expect(CB.halkode).toContain("failPage('amount_mismatch'");
    expect(CB.paytr).toContain('await verifyPaytrCallback(');
    expect(CB.iyzico).toContain('await retrieveCheckoutForm(');
    for (const ad of ['halkode', 'paytr', 'iyzico'] as const) {
      expect(CB[ad], `${ad}: CAPI Purchase çağrısı kayboldu`).toContain('metaPurchaseArkaPlanda(');
    }
  });

  it('KORUNAN: başarı yolunda `yontem=kart` ve `total` parametreleri aynı', () => {
    expect(CB.halkode).toContain("q.set('yontem', 'kart');");
    expect(CB.halkode).toContain("q.set('total', (cekilenKurus / 100).toFixed(2));");
    expect(CB.iyzico).toContain('`&yontem=kart`');
    expect(CB.iyzico).toContain('`&total=${cekilen.toFixed(2)}`');
  });
});

describe('C · TEMA — bağımsız incelemenin bulduğu iki kusur kapandı', () => {
  it('varsayılan-gizle kuralı markuptan ÖNCE geliyor (başarı yolunda FOUC yok)', () => {
    const s = oku('tema-yamalari/996135-siparis-bekliyor/SONRASI/sections__via-order-success.liquid');
    const erkenStil = s.indexOf('<style>');
    const ilkBekliyorMarkup = s.indexOf('<h1 data-vm-bekliyor');
    expect(erkenStil).toBeGreaterThan(-1);
    expect(erkenStil, 'gizleme kuralı markuptan SONRA — ödemesi BAŞARILI müşteri bir kare «tamamlanamadı» görebilir')
      .toBeLessThan(ilkBekliyorMarkup);
    // Erken blok YALNIZ gizler: görünüm kuralı taşımaz.
    const blok = s.slice(erkenStil, s.indexOf('</style>', erkenStil));
    expect(blok).toContain('display: none');
    for (const t2 of ['color', 'font', 'margin', 'padding', 'background', '!important']) {
      expect(blok, `erken blokta görünüm kuralı: ${t2}`).not.toContain(t2);
    }
  });

  it('bekleyen başlık, gövdeyle ÇELİŞMİYOR (29 Kas şikâyetinin tam konusu)', () => {
    const s = oku('tema-yamalari/996135-siparis-bekliyor/SONRASI/sections__via-order-success.liquid');
    const h1 = s.slice(s.indexOf('<h1 data-vm-bekliyor'), s.indexOf('</h1>', s.indexOf('<h1 data-vm-bekliyor')));
    expect(h1, 'başlık «hazırlanıyor» diyor ama gövde «tamamlanamadı» diyor').not.toContain('hazırlanıyor');
    expect(h1).toContain('tamamlanamadı');
  });

  it('996135 SONRASI DONMUŞ — canlının ve KIP=GERI\'nin hedefi (9B.6)', () => {
    // ⚠ KAPININ ANLAMI DEĞİŞTİ (10 Ara, 9B.6). Eskiden bu iddia «ekibimiz
    // bilgilendirildi» cümlesini PROJE GENELİNDE yasak sayıyormuş gibi okunuyordu.
    // Doğrusu: 996135 CANLIDA, md5 kapılı ve `KIP=GERI`nin hedefi → SONRASI'sı
    // bir daha DEĞİŞMEZ. Cümle 9B'de yeni paketle geliyor
    // (`tema-yamalari/996136-ekibimiz-bilgilendirildi/`), bu dosyaya dokunmadan;
    // onun ZORUNLU kapısı `tests/996136-ekibimiz-geri.test.ts`'te.
    const y = 'tema-yamalari/996135-siparis-bekliyor/SONRASI/sections__via-order-success.liquid';
    const ham = readFileSync(path.join(KOK, y));
    expect(createHash('md5').update(ham).digest('hex'),
      '996135 SONRASI değişmiş — canlı tema ve geri alma yolu bozuldu').toBe('bd0112e72965cd2d761051ac91d9797e');
    const s = oku(y);
    const i = s.indexOf('class="via-success__lead" data-vm-bekliyor');
    const lead = s.slice(i, s.indexOf('</p>', i));
    // 4 Ara'daki hâli: uyarı e-postası yoktu, cümle o gün YANLIŞ BİLGİ olurdu.
    for (const t2 of ['bilgilendirild', 'ekibimiz', 'elle oluştur']) {
      expect(lead, `996135'in donmuş metni değişmiş: ${t2}`).not.toContain(t2);
    }
    // Müşteriye ne yapacağı söyleniyor — 996136 bunların hiçbirini DÜŞÜRMÜYOR.
    expect(lead).toContain('WhatsApp');
    expect(lead).toContain('ödeme referans');
    expect(lead, 'çift ödeme uyarısı düşmüş').toContain('Tekrar ödeme yapmayın');
  });
});

describe('C · TEMA SÖZLEŞMESİ — Purchase yalnız `order` ile atılıyor', () => {
  const TEMA = oku('tema-yamalari/996130-purchase-deger/SONRASI/sections__via-order-success.liquid');
  it('Meta Purchase `order` olmadan ÇAĞRILMIYOR', () => {
    expect(TEMA).toContain('if (order && _metaTutar) viaPurchaseGonder(order, _metaTutar);');
    expect(TEMA).toContain('else if (order) {');
    // `viaPurchaseGonder` yalnız bu iki dalda çağrılıyor; ikisi de `order`a bağlı.
    // 3 geçiş: 1 tanım + 2 çağrı. İkisi de `order`a bağlı dalların içinde.
    const gecis = TEMA.split('viaPurchaseGonder(').length - 1;
    expect(gecis, 'viaPurchaseGonder geçiş sayısı değişmiş — kapı yeniden ölçülmeli').toBe(3);
    expect(TEMA).toContain('function viaPurchaseGonder(no, deger){');
  });
  it('GA4 purchase `order` olmadan ÇAĞRILMIYOR', () => {
    expect(TEMA).toContain("if (order && typeof gtag === 'function') {");
  });
});
