/**
 * #996136 · 9B — GERÇEK POSTGRES BÜTÜNLEŞME ÇİVİSİ.
 *
 * ⚠️ NİÇİN BU DOSYA ZORUNLU: 9B'nin öteki üç çivisi SAHTE db kullanıyor. Sahte db
 * drizzle çağrılarını taklit ettiği için BOZUK BİR SORGU testi geçer, canlıda
 * patlar — ve patlayan şey «para çekildi ama sipariş yok» uyarı sisteminin
 * kendisi olur. Buradaki iddialar GERÇEK SQL üretip gerçek Postgres'e koşuyor.
 *
 * CI bunu otomatik koşar: `.github/workflows/viamood-ci.yml:44-57` bütün
 * `drizzle/*.sql`'i (0036 dahil) gerçek bir Postgres'e uyguluyor, sonra
 * `npx vitest run` çağırıyor. Yerelde DATABASE_URL yoksa bu dosya — kardeşi
 * `full-flow.test.ts` gibi — atlanır/kırmızı düşer; o bilinen yerel sınıftır.
 *
 * Test verisi `referans` alanında `t<runId>` önekiyle yaratılır ve sonunda SİLİNİR.
 *
 * ⚠ ÖLÇÜLMÜŞ YAN ETKİ (10 Ara) — ASSERT'LER BİLEREK `toBeGreaterThanOrEqual`:
 * 9B'den sonra `tests/996135-422-kapisi.test.ts` ve `996135-odeme-taslaksiz.test.ts`
 * ödeme rotalarını GERÇEKTEN çağırıyor, rotalar da artık `girisimYaz`'ı çağırıyor.
 * `DATABASE_URL` tanımlıysa (CI'da tanımlı) o çiviler de bu tabloya satır yazar.
 * Dolayısıyla `mutabakatTuru`/`temizlikTuru` burada YALNIZ bizim satırlarımızı
 * değil, o satırları da tarar. Bu yüzden sayı iddiaları ALT SINIR olarak yazıldı ve
 * durum iddiaları kendi `referans`ımız üzerinden okunuyor — çivi koşu sırasından
 * BAĞIMSIZ. Sayıyı `toBe(1)` yapan biri çiviyi kırılgan hâle getirir.
 * CI'da veritabanı her koşuda sıfırdan kuruluyor, üretimde böyle bir yol yok.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, like, sql } from 'drizzle-orm';

// vitest NODE_ENV'i 'test' yapıyor — DB env'ini kendimiz veriyoruz (full-flow:12 deseni).
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/viamood_vendor';
process.env.AUTH_SECRET ??= 'test-secret-at-least-32-characters-long-padding';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.SHOPIFY_STORE_DOMAIN ??= 'via-mood.myshopify.com';

const { db } = await import('../../src/db/client');
const { odemeGirisimleri, KISISEL_ALANLAR } = await import('../../src/db/schema/odeme-girisimleri');
const { girisimYaz, girisimFormAcildi, girisimCallbackSonuc, DURUM, KAPANMA } = await import(
  '../../src/lib/odeme/girisim'
);
const { mutabakatTuru } = await import('../../src/lib/odeme/mutabakat');
const { temizlikTuru, uyumAcigi, GUN_MS } = await import('../../src/lib/odeme/mutabakat-temizlik');

const RUN = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ref = (n: string) => `${RUN}${n}`;

async function oku(referans: string) {
  const [r] = await db.select().from(odemeGirisimleri).where(eq(odemeGirisimleri.referans, referans)).limit(1);
  return r;
}

beforeAll(async () => {
  // Tablo gerçekten var mı — göç uygulanmadıysa anlamlı hata verelim.
  const [v] = await db.execute(
    sql`select count(*)::int as n from information_schema.tables where table_name = 'odeme_girisimleri'`,
  );
  expect(Number((v as { n: number }).n)).toBe(1);
});

afterAll(async () => {
  await db.delete(odemeGirisimleri).where(like(odemeGirisimleri.referans, `${RUN}%`));
});

/* ══ 1) ŞEMA — yasak kolonlar GERÇEKTEN yok ════════════════════════════════ */
describe('① tablo şeması (information_schema)', () => {
  it('yasak kolonlardan HİÇBİRİ tabloda yok', async () => {
    const satirlar = (await db.execute(
      sql`select column_name from information_schema.columns where table_name = 'odeme_girisimleri'`,
    )) as unknown as Array<{ column_name: string }>;
    const kolonlar = satirlar.map((s) => s.column_name);
    for (const yasak of [
      'cc_no', 'card_number', 'kart_no', 'cvv', 'cvc', 'expiry_month', 'expiry_year',
      'cc_holder_name', 'hash_key', 'merchant_key', 'app_secret', 'tc_no', 'vergi_no',
      'adres', 'musteri_adres', 'address1', 'shipping_address', 'raw',
    ]) {
      expect(kolonlar).not.toContain(yasak);
    }
    // POZİTİF BACAK: dayanak ve kişisel kümeler tam.
    for (const olmali of ['saglayici', 'referans', 'draft_id', 'tutar_kurus', 'tahsil_kurus', 'durum', 'kapandi_at']) {
      expect(kolonlar).toContain(olmali);
    }
    for (const k of KISISEL_ALANLAR) expect(kolonlar).toContain(k);
  });

  it('para kolonları bigint (float YOK)', async () => {
    const satirlar = (await db.execute(
      sql`select column_name, data_type from information_schema.columns
          where table_name = 'odeme_girisimleri' and column_name in ('tutar_kurus','tahsil_kurus')`,
    )) as unknown as Array<{ column_name: string; data_type: string }>;
    expect(satirlar).toHaveLength(2);
    for (const s of satirlar) expect(s.data_type).toBe('bigint');
  });

  it('durum düz text — ENUM TİPİ YOK (0007_shipping_rates dersi)', async () => {
    const [d] = (await db.execute(
      sql`select data_type from information_schema.columns
          where table_name = 'odeme_girisimleri' and column_name = 'durum'`,
    )) as unknown as Array<{ data_type: string }>;
    expect(d.data_type).toBe('text');
  });

  it('dört indeks kurulu (tekillik dahil)', async () => {
    const satirlar = (await db.execute(
      sql`select indexname from pg_indexes where tablename = 'odeme_girisimleri'`,
    )) as unknown as Array<{ indexname: string }>;
    const adlar = satirlar.map((s) => s.indexname);
    for (const i of [
      'odeme_girisimleri_saglayici_referans_uniq',
      'odeme_girisimleri_saglayici_draft_idx',
      'odeme_girisimleri_acik_idx',
      'odeme_girisimleri_temizlik_idx',
    ]) {
      expect(adlar).toContain(i);
    }
  });
});

/* ══ 2) YAZMA YOLU — gerçek INSERT/UPDATE ══════════════════════════════════ */
describe('② girisim.ts gerçek SQL üretiyor', () => {
  it('girisimYaz: satır yazılıyor, alanlar doğru', async () => {
    const r = ref('a');
    expect(
      await girisimYaz({
        saglayici: 'halkode', referans: r, draftId: 7788, storeBackend: 'shopify',
        tutarKurus: 49000n, taksit: 3, ad: 'Ayşe Yılmaz', telefon: '05551112233',
        eposta: 'ayse@ornek.test', sepetOzeti: '1× Elbise',
      }),
    ).toBe(true);
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.BASLATILDI);
    expect(s.tutarKurus).toBe(49000n);
    expect(s.draftId).toBe('7788');
    expect(s.taksit).toBe(3);
    expect(s.musteriTelefon).toBe('05551112233');
    expect(s.uyariSayisi).toBe(0);
    expect(s.kapandiAt).toBeNull();
  });

  it('TEKİLLİK: aynı (saglayici, referans) ikinci kez THROW etmez (onConflictDoNothing)', async () => {
    const r = ref('b');
    const g = {
      saglayici: 'paytr' as const, referans: r, draftId: 1, storeBackend: 'shopify' as const,
      tutarKurus: 100n,
    };
    expect(await girisimYaz(g)).toBe(true);
    expect(await girisimYaz({ ...g, tutarKurus: 999n })).toBe(true); // çakışma yutuldu
    const satirlar = await db.select().from(odemeGirisimleri).where(eq(odemeGirisimleri.referans, r));
    expect(satirlar).toHaveLength(1);
    expect(satirlar[0].tutarKurus).toBe(100n); // ilk kazandı, ikincisi EZMEDİ
  });

  it('girisimFormAcildi: durum + jeton yazılıyor', async () => {
    const r = ref('c');
    await girisimYaz({ saglayici: 'iyzico', referans: r, draftId: 55, storeBackend: 'shopify', tutarKurus: 100n });
    expect(await girisimFormAcildi('iyzico', r, { token: 'iyz-jeton-1' })).toBe(true);
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.FORM_ACILDI);
    expect(s.saglayiciToken).toBe('iyz-jeton-1');
  });

  it('callback REFERANSLA eşliyor: ödendi + sipariş var → kapanır', async () => {
    const r = ref('d');
    await girisimYaz({ saglayici: 'halkode', referans: r, draftId: 99, storeBackend: 'shopify', tutarKurus: 49000n });
    expect(
      await girisimCallbackSonuc({
        saglayici: 'halkode', referans: r, draftId: 99, odendi: true, siparisVar: true,
        tahsilKurus: 49000n,
      }),
    ).toBe(true);
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.TAHSIL_SIPARIS_VAR);
    expect(s.tahsilKurus).toBe(49000n);
    expect(s.tahsilAt).not.toBeNull();
    expect(s.siparisOlustuAt).not.toBeNull();
    expect(s.kapandiAt).not.toBeNull();
    expect(s.kapanmaSebebi).toBe(KAPANMA.SIPARIS_ACILDI);
  });

  it('callback: ödendi + sipariş YOK → KAPANMAZ (mutabakatın hedefi)', async () => {
    const r = ref('e');
    await girisimYaz({ saglayici: 'halkode', referans: r, draftId: 98, storeBackend: 'shopify', tutarKurus: 49000n });
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: r, draftId: 98, odendi: true, siparisVar: false,
      tahsilKurus: 49000n, sonHata: 'siparis-olusmadi',
    });
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.TAHSIL_SIPARIS_YOK);
    expect(s.kapandiAt).toBeNull();
    expect(s.sonHata).toBe('siparis-olusmadi');
  });

  it('callback JETONLA eşliyor (İyzico: referans geri gelmiyor)', async () => {
    const r = ref('f');
    await girisimYaz({ saglayici: 'iyzico', referans: r, draftId: 77, storeBackend: 'shopify', tutarKurus: 2699n });
    await girisimFormAcildi('iyzico', r, { token: 'jeton-f' });
    expect(
      await girisimCallbackSonuc({
        saglayici: 'iyzico', token: 'jeton-f', draftId: 77, odendi: true, siparisVar: true, tahsilKurus: 2699n,
      }),
    ).toBe(true);
    expect((await oku(r)).durum).toBe(DURUM.TAHSIL_SIPARIS_VAR);
  });

  it('callback DRAFT_ID ile EN YENİ satıra düşüyor (jeton yokken)', async () => {
    const eski = ref('g1');
    const yeni = ref('g2');
    await girisimYaz({ saglayici: 'iyzico', referans: eski, draftId: 4242, storeBackend: 'shopify', tutarKurus: 1n });
    // `created_at` farkı garanti olsun diye eski satırı geriye çekiyoruz.
    await db
      .update(odemeGirisimleri)
      .set({ createdAt: new Date(Date.now() - 60_000) })
      .where(eq(odemeGirisimleri.referans, eski));
    await girisimYaz({ saglayici: 'iyzico', referans: yeni, draftId: 4242, storeBackend: 'shopify', tutarKurus: 2n });
    await girisimCallbackSonuc({ saglayici: 'iyzico', draftId: 4242, odendi: true, siparisVar: true });
    expect((await oku(yeni)).durum).toBe(DURUM.TAHSIL_SIPARIS_VAR);
    // NEGATİF BACAK: eski satıra DOKUNULMADI.
    expect((await oku(eski)).durum).toBe(DURUM.BASLATILDI);
  });

  it('eşleme anahtarı yoksa false döner ve THROW ETMEZ', async () => {
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await girisimCallbackSonuc({ saglayici: 'halkode', odendi: true, siparisVar: false })).toBe(false);
    // Sessiz geçmek yanlış olurdu: tek satır iz bırakıldı, kişisel veri yok.
    expect(kayit).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(kayit.mock.calls[0])).not.toMatch(/Ayşe|ornek\.test/);
    kayit.mockRestore();
  });
});

/* ══ 3) MUTABAKAT — gerçek SELECT/UPDATE zinciri ═══════════════════════════ */
describe('③ mutabakatTuru gerçek SQL', () => {
  it('iki kaynaklı sorgu koşuyor ve uyarı üretiyor (e-posta enjekte)', async () => {
    const r = ref('h');
    await girisimYaz({
      saglayici: 'halkode', referans: r, draftId: 31337, storeBackend: 'shopify',
      tutarKurus: 49000n, ad: 'Veli Kaya', telefon: '05550001122', eposta: 'veli@ornek.test',
      sepetOzeti: '1× Mont',
    });
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: r, draftId: 31337, odendi: true, siparisVar: false, tahsilKurus: 49000n,
    });
    const gonderilen: unknown[] = [];
    const o = await mutabakatTuru(db as never, {
      limit: 200,
      alicilar: ['ic@viamood.test'],
      gonder: async (p) => {
        gonderilen.push(p);
        return { ok: true };
      },
      saglayiciSorgu: async () => ({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.tarandi).toBeGreaterThanOrEqual(1);
    expect(gonderilen).toHaveLength(1);
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK);
    expect(s.sonYoklamaAt).not.toBeNull();
    // Uyarı damgası ve sayaç GERÇEK SQL ile yazıldı (coalesce + artırma).
    expect(s.uyariGonderildiAt).not.toBeNull();
    expect(s.uyariSayisi).toBe(1);
  });

  it('⛔ BULGU 1: 48 SAATTEN ESKİ form-acildi satırı GERÇEK SORGUDAN DÖNÜYOR', async () => {
    // ⚠ BU ÇİVİ GERÇEK SQL OLMADAN YAZILAMAZ — ve yazılmadığı için bulgu kaçtı.
    // Sahte db `where()`'i yok sayıp satırı her hâlükârda döndürüyordu, bu yüzden
    // kardeş çivi (`996136-odeme-mutabakat.test.ts`) «eski form-acildi sayılıyor»
    // diye YANLIŞ YEŞİL veriyordu. Gerçekte `form-acildi` sorgunun `inArray`
    // listesinde YOKTU: 48 saatten eski satır HİÇ seçilmiyor, `eskiFormAcildi`
    // dalı ulaşılamaz ölü koddu ve PayTR kör noktası b1'in tek savunması
    // (kesinti = kümelenme) hiç çalışmıyordu.
    const r = ref('o');
    await girisimYaz({ saglayici: 'paytr', referans: r, draftId: 777, storeBackend: 'shopify', tutarKurus: 1n });
    await girisimFormAcildi('paytr', r);
    // Satırı 72 saat geriye çek — 48 saatlik pencerenin DIŞINA.
    await db
      .update(odemeGirisimleri)
      .set({ createdAt: new Date(Date.now() - 72 * 3600_000) })
      .where(eq(odemeGirisimleri.referans, r));

    const o = await mutabakatTuru(db as never, {
      limit: 200, alicilar: ['ic@viamood.test'],
      gonder: async () => ({ ok: true }),
      saglayiciSorgu: async () => {
        throw new Error('ESKİ form-acildi için sağlayıcıya SORULMAMALI');
      },
    });
    expect(o.eskiFormAcildi).toBeGreaterThanOrEqual(1);
    expect(o.sonuc['eski-form-acildi']).toBeGreaterThanOrEqual(1);
    // Satır KAPANMADI ve durumu değişmedi: yargılanmadı, yalnız sayıldı.
    const s = await oku(r);
    expect(s.durum).toBe(DURUM.FORM_ACILDI);
    expect(s.kapandiAt).toBeNull();
  });

  it('⛔ BULGU 5: uyaran satır, e-posta GİTMEDEN kapanmıyor', async () => {
    // `karar()` dalı (5): sipariş VAR ama tutar uyuşmuyor → hem `kapanir` hem
    // `uyari`. Eskiden satır e-postadan ÖNCE kapanıyordu; gönderim düşerse damga
    // atılmıyor ama satır zaten kapandığı için ertesi gün `isNull(kapandi_at)`
    // kapısından geçmiyordu → uyarı KİMSEYE ULAŞMADAN kayboluyordu.
    const r = ref('p');
    await girisimYaz({ saglayici: 'halkode', referans: r, draftId: 888, storeBackend: 'shopify', tutarKurus: 10000n });
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: r, draftId: 888, odendi: true, siparisVar: false, tahsilKurus: 10000n,
    });
    const o = await mutabakatTuru(db as never, {
      limit: 200, alicilar: ['ic@viamood.test'],
      gonder: async () => ({ ok: false, error: 'smtp düştü' }), // GÖNDERİM BAŞARISIZ
      saglayiciSorgu: async () => ({ tahsil: 'var', tahsilKurus: 99000n }), // TUTAR UYUŞMAZ
      taslakSorgu: async () => 'tamam', // sipariş VAR → kapanir + uyari
    });
    expect(o.eposta).toBe('hata');
    const s = await oku(r);
    expect(s.kapandiAt, 'uyarı gitmeden satır kapandı — uyarı kayboldu').toBeNull();
    expect(s.uyariGonderildiAt).toBeNull();
  });

  it('BULGU 5 pozitif bacak: e-posta GİDERSE satır kapanıyor', async () => {
    const r = ref('q');
    await girisimYaz({ saglayici: 'halkode', referans: r, draftId: 889, storeBackend: 'shopify', tutarKurus: 10000n });
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: r, draftId: 889, odendi: true, siparisVar: false, tahsilKurus: 10000n,
    });
    const o = await mutabakatTuru(db as never, {
      limit: 200, alicilar: ['ic@viamood.test'],
      gonder: async () => ({ ok: true }),
      saglayiciSorgu: async () => ({ tahsil: 'var', tahsilKurus: 99000n }),
      taslakSorgu: async () => 'tamam',
    });
    expect(o.eposta).toBe('gonderildi');
    const s = await oku(r);
    expect(s.kapandiAt).not.toBeNull();
    expect(s.uyariGonderildiAt).not.toBeNull();
  });

  it('⛔ BULGU 4: callback eşleşecek satır bulamazsa SESSİZ GEÇMİYOR', async () => {
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Tabloda böyle bir referans YOK — initialize'daki INSERT düşmüş hâli.
    const sonuc = await girisimCallbackSonuc({
      saglayici: 'halkode', referans: ref('yok-boyle-bir-satir'), odendi: true, siparisVar: false,
    });
    expect(sonuc, '0 satır güncellendi ama true döndü').toBe(false);
    expect(kayit).toHaveBeenCalled();
    kayit.mockRestore();
  });

  it('BULGU 4: jeton tutmazsa draft_id kademesine DÜŞÜYOR (ölü kod değil)', async () => {
    const r = ref('s');
    await girisimYaz({ saglayici: 'iyzico', referans: r, draftId: 9090, storeBackend: 'shopify', tutarKurus: 500n });
    // `girisimFormAcildi` HİÇ çağrılmadı → saglayici_token NULL kaldı.
    const sonuc = await girisimCallbackSonuc({
      saglayici: 'iyzico', token: 'hic-yazilmamis-jeton', draftId: 9090,
      odendi: true, siparisVar: true, tahsilKurus: 500n,
    });
    expect(sonuc).toBe(true);
    // 3. kademe çalıştı: satır draft_id ile bulundu.
    expect((await oku(r)).durum).toBe(DURUM.TAHSIL_SIPARIS_VAR);
  });

  it('kuru koşu gerçek DB\'ye TEK SATIR yazmıyor', async () => {
    const r = ref('i');
    await girisimYaz({ saglayici: 'halkode', referans: r, draftId: 31338, storeBackend: 'shopify', tutarKurus: 100n });
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: r, draftId: 31338, odendi: true, siparisVar: false, tahsilKurus: 100n,
    });
    const once = await oku(r);
    const o = await mutabakatTuru(db as never, {
      prova: true, limit: 200, alicilar: ['ic@viamood.test'],
      gonder: async () => ({ ok: true }),
      saglayiciSorgu: async () => ({ tahsil: 'var', tahsilKurus: 100n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.prova).toBe(true);
    const sonra = await oku(r);
    expect(sonra.durum).toBe(once.durum);
    expect(sonra.updatedAt.getTime()).toBe(once.updatedAt.getTime());
    expect(sonra.uyariGonderildiAt).toBeNull();
  });
});

/* ══ 4) SAKLAMA — gerçek küme bazlı UPDATE ═════════════════════════════════ */
describe('④ temizlikTuru gerçek SQL', () => {
  it('30 günü geçmiş siparişli satırın KİŞİSEL alanları NULL, dayanak KALIR', async () => {
    const r = ref('j');
    await girisimYaz({
      saglayici: 'halkode', referans: r, draftId: 500, storeBackend: 'shopify', tutarKurus: 12345n,
      ad: 'Zeynep Ak', telefon: '05559998877', eposta: 'zeynep@ornek.test', sepetOzeti: '2× Şal',
    });
    // Satırı 40 gün önce sipariş olmuş hâle getir.
    const eski = new Date(Date.now() - 40 * GUN_MS);
    await db
      .update(odemeGirisimleri)
      .set({ siparisOlustuAt: eski, kapandiAt: eski, durum: DURUM.TAHSIL_SIPARIS_VAR })
      .where(eq(odemeGirisimleri.referans, r));

    const o = await temizlikTuru(db as never, {});
    expect(o.siparisli).toBeGreaterThanOrEqual(1);

    const s = await oku(r);
    // KİŞİSEL küme NULL.
    expect(s.musteriAd).toBeNull();
    expect(s.musteriTelefon).toBeNull();
    expect(s.musteriEposta).toBeNull();
    expect(s.sepetOzeti).toBeNull();
    expect(s.saglayiciToken).toBeNull();
    expect(s.sonHata).toBeNull();
    expect(s.kisiselVeriSilindiAt).not.toBeNull();
    // DAYANAK küme DURUYOR — denetim kaydı işe yaramaz hâle gelmedi.
    expect(s.referans).toBe(r);
    expect(s.draftId).toBe('500');
    expect(s.tutarKurus).toBe(12345n);
    expect(s.durum).toBe(DURUM.TAHSIL_SIPARIS_VAR);
  });

  it('İDEMPOTANS: ikinci koşu aynı satırı TEKRAR saymıyor', async () => {
    const r = ref('k');
    await girisimYaz({
      saglayici: 'paytr', referans: r, draftId: 501, storeBackend: 'shopify', tutarKurus: 1n, ad: 'Ali',
    });
    const eski = new Date(Date.now() - 200 * GUN_MS);
    await db.update(odemeGirisimleri).set({ createdAt: eski }).where(eq(odemeGirisimleri.referans, r));
    await temizlikTuru(db as never, {});
    const ilk = await oku(r);
    expect(ilk.kisiselVeriSilindiAt).not.toBeNull();
    const damga = ilk.kisiselVeriSilindiAt!.getTime();
    await temizlikTuru(db as never, {});
    // Damga DEĞİŞMEDİ → satır ikinci kez işlenmedi.
    expect((await oku(r)).kisiselVeriSilindiAt!.getTime()).toBe(damga);
  });

  it('kuru koşu sayar ama YAZMAZ', async () => {
    const r = ref('l');
    await girisimYaz({
      saglayici: 'halkode', referans: r, draftId: 502, storeBackend: 'shopify', tutarKurus: 1n, ad: 'Mehmet Demir',
    });
    await db
      .update(odemeGirisimleri)
      .set({ createdAt: new Date(Date.now() - 400 * GUN_MS) })
      .where(eq(odemeGirisimleri.referans, r));
    const o = await temizlikTuru(db as never, { prova: true });
    expect(o.prova).toBe(true);
    expect(o.emniyet).toBeGreaterThanOrEqual(1);
    expect((await oku(r)).musteriAd).toBe('Mehmet Demir'); // hâlâ yerinde
    // Temizle ki sonraki koşular etkilenmesin.
    await temizlikTuru(db as never, {});
  });

  it('uyumAcigi sorgusu geçerli SQL (sayı döner)', async () => {
    expect(typeof (await uyumAcigi(db as never))).toBe('number');
  });

  it('EMNİYET maddesi olmadan kalacak satır kalmıyor (90 gün + 1)', async () => {
    // Bu, 9B.8 adım 6'nın «sonsuza kadar 0» uyum kanıtının yerel karşılığı.
    const r = ref('m');
    await girisimYaz({
      saglayici: 'iyzico', referans: r, draftId: null, storeBackend: 'shopify', tutarKurus: 1n, ad: 'Terk Edilmiş',
    });
    await db
      .update(odemeGirisimleri)
      .set({ createdAt: new Date(Date.now() - 95 * GUN_MS), durum: DURUM.MUTABAKAT_OKUNAMADI })
      .where(eq(odemeGirisimleri.referans, r));
    await temizlikTuru(db as never, {});
    const s = await oku(r);
    expect(s.musteriAd).toBeNull();
    expect(s.kisiselVeriSilindiAt).not.toBeNull();
  });

  it('kapanmamış TAZE satıra DOKUNULMUYOR (negatif bacak)', async () => {
    const r = ref('n');
    await girisimYaz({
      saglayici: 'halkode', referans: r, draftId: 503, storeBackend: 'shopify', tutarKurus: 1n, ad: 'Taze Kayıt',
    });
    await temizlikTuru(db as never, {});
    const s = await oku(r);
    expect(s.musteriAd).toBe('Taze Kayıt');
    expect(s.kisiselVeriSilindiAt).toBeNull();
  });
});

/* ══ 5) MEVCUT TABLOLAR BOZULMADI ══════════════════════════════════════════ */
describe('⑤ göç mevcut tablolara dokunmadı', () => {
  it('payment_refunds ve mail_log hâlâ okunabiliyor', async () => {
    const [a] = (await db.execute(sql`select count(*)::int as n from payment_refunds`)) as unknown as Array<{ n: number }>;
    const [b] = (await db.execute(sql`select count(*)::int as n from mail_log`)) as unknown as Array<{ n: number }>;
    expect(Number(a.n)).toBeGreaterThanOrEqual(0);
    expect(Number(b.n)).toBeGreaterThanOrEqual(0);
  });

  it('odeme_girisimleri hiçbir yabancı anahtar taşımıyor (tek komutla düşer)', async () => {
    const satirlar = (await db.execute(
      sql`select conname from pg_constraint c
          join pg_class t on t.oid = c.conrelid
          where t.relname = 'odeme_girisimleri' and c.contype = 'f'`,
    )) as unknown as Array<{ conname: string }>;
    expect(satirlar).toHaveLength(0);
  });
});

