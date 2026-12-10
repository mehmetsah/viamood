/**
 * #996136 · 9.6 (9B) — GÜNLÜK MUTABAKAT ÇİVİSİ.
 *
 * Yunus'un istediği kapılar:
 *   · mutabakat sahte sağlayıcı yanıtlarıyla: FARK VAR / FARK YOK / TEKRAR UYARI YOK
 *   · e-posta YALNIZ fark varken
 * Artı bu değişikliğin kendi riskleri:
 *   · `shopifyTaslakTamamMi` EŞDEĞERLİK kapısı (9A davranışı bayt bayt korunmalı)
 *   · «okunamadı» uyarıya DÖNMEZ (yanlış alarm uyarı kanalını öldürür)
 *   · kuru koşu HİÇBİR ŞEY yazmaz · bayrak kapalıyken SIFIR sağlayıcı çağrısı
 *   · sızıntı: gövdede kart/jeton yok, XSS kaçırılmış, TELEFON BOZULMADAN var
 *
 * ⚠ GERÇEK DB YOK, GERÇEK AĞ YOK, GERÇEK MAİL YOK: db sahte, sağlayıcı ve
 * gönderici ENJEKTE edilmiş. Her kuralın negatif bacağı var.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({
  env: {
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'test-token',
    SHOPIFY_STORE_DOMAIN: 'test.myshopify.com',
    SHOPIFY_API_VERSION: '2025-01',
    INTERNAL_API_KEY: 'test-key',
  },
}));
vi.mock('@/db/client', () => ({ db: {} }));
vi.mock('@/lib/email/sender', () => ({
  sendEmail: async () => ({ ok: false, error: 'çivi: gerçek mail yok' }),
  mailKanaliHazir: () => false,
}));
vi.mock('@/lib/kaynak/kaynak-izi', () => ({ metinSuz: (s: string) => s, taslakKaynakAlanlari: () => ({}) }));

import { odemeGirisimleri } from '@/db/schema/odeme-girisimleri';
import { paymentRefunds } from '@/db/schema/payment-refunds';
import { mailLog } from '@/db/schema/mail-log';
import { DURUM, KAPANMA } from '@/lib/odeme/girisim';
import {
  AZAMI_YENI,
  DIRDIR_TAVANI,
  karar,
  mutabakatTuru,
  uyariAlicilari,
  type MutabakatSatiri,
  type SaglayiciSorgu,
} from '@/lib/odeme/mutabakat';
import { shopifyTaslakDurumu, shopifyTaslakTamamMi } from '@/lib/odeme/taslak-ac';
import { mutabakatUyariMaili, UYARI_SABLON } from '@/lib/email/odeme-mutabakat-eposta';

const T0 = new Date('2026-12-10T09:00:00Z');
const SAAT = 3600_000;

/* ── sahte db: TABLO KİMLİĞİNE göre ayırt eder (konum sırasına güvenmez) ──── */
function zincir(sonuc: unknown) {
  // ⚠ `limit` GERÇEKTEN uygulanır: sahte db tavanı yok sayarsa çivi, gerçek
  // veritabanının asla üretmeyeceği bir dünyayı ölçer (10 Ara'da yakalandı —
  // 500 satır dönüyordu, oysa SQL `LIMIT 200` ile kesiyor).
  let s = sonuc;
  const p: any = {};
  for (const k of ['where', 'orderBy', 'innerJoin']) p[k] = () => p;
  p.limit = (n: number) => {
    if (Array.isArray(s)) s = s.slice(0, n);
    return p;
  };
  p.then = (res: any, rej: any) => Promise.resolve(s).then(res, rej);
  return p;
}
function sahteDb(v: {
  satirlar?: unknown[];
  iade?: boolean;
  mailVar?: boolean;
  sayi?: number;
}) {
  const yazmalar: Array<Record<string, unknown>> = [];
  const db: any = {
    select: (alanlar: any) => ({
      from: (tablo: any) => {
        // count(*) sorgusu — alan adı `n`.
        if (alanlar && typeof alanlar === 'object' && 'n' in alanlar) {
          return zincir([{ n: v.sayi ?? 0 }]);
        }
        if (tablo === odemeGirisimleri) return zincir(v.satirlar ?? []);
        if (tablo === paymentRefunds) return zincir(v.iade ? [{ id: 'iade-1' }] : []);
        if (tablo === mailLog) return zincir(v.mailVar ? [{ id: 'mail-1' }] : []);
        return zincir([]);
      },
    }),
    update: () => ({
      set: (deger: Record<string, unknown>) => {
        yazmalar.push(deger);
        return zincir([]);
      },
    }),
  };
  return { db, yazmalar };
}

const SATIR = (ek: Partial<MutabakatSatiri> = {}): MutabakatSatiri => ({
  id: 'r1',
  saglayici: 'halkode',
  referans: 'vm7788tabc',
  draftId: '7788',
  storeBackend: 'shopify',
  tutarKurus: 49000n,
  tahsilKurus: null,
  taksit: 1,
  durum: DURUM.TAHSIL_SIPARIS_YOK,
  musteriAd: 'Ayşe Yılmaz',
  musteriTelefon: '05551112233',
  musteriEposta: 'ayse@ornek.test',
  sepetOzeti: '1× Elbise',
  saglayiciToken: null,
  createdAt: new Date(T0.getTime() - 2 * SAAT),
  tahsilAt: new Date(T0.getTime() - 2 * SAAT),
  uyariGonderildiAt: null,
  uyariSayisi: 0,
  ...ek,
});

const SOR = (s: Partial<{ tahsil: 'var' | 'yok' | 'bilinmiyor'; tahsilKurus: bigint | null; hata: string }>): SaglayiciSorgu =>
  (async () => ({ tahsil: 'var', tahsilKurus: null, ...s })) as SaglayiciSorgu;

const OKU = (y: string) => readFileSync(y, 'utf8');
const MUT = OKU('src/lib/odeme/mutabakat.ts');

let gonder: ReturnType<typeof vi.fn>;
beforeEach(() => {
  gonder = vi.fn(async () => ({ ok: true }));
});

/* ══ 1) SAF KARAR — bütün dallar, hiç ağ yok ═══════════════════════════════ */
describe('① karar() — saf', () => {
  const TABAN = {
    storeBackend: 'shopify',
    draftId: '7788',
    tutarKurus: 49000n,
    saglayiciTahsilKurus: 49000n,
    iade: false,
  } as const;

  it('tahsil var + taslak AÇIK → UYARI, kapanmaz', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', taslak: 'acik' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK);
    expect(k.uyari).toBe(true);
    expect(k.kapanir).toBe(false);
  });

  it('tahsil var + sipariş VAR → kapanır, uyarı YOK', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', taslak: 'tamam' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_SIPARIS_VAR);
    expect(k.kapanir).toBe(true);
    expect(k.kapanmaSebebi).toBe(KAPANMA.SIPARIS_ACILDI);
    expect(k.uyari).toBe(false);
  });

  it('tahsil YOK → kapanır, uyarı YOK (terk edilmiş girişim)', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'yok', taslak: 'sorulmadi' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_TAHSIL_YOK);
    expect(k.kapanir).toBe(true);
    expect(k.uyari).toBe(false);
  });

  it('İADE edilmiş → kapanır, uyarı YOK (yoksa her gün dırdır ederdi)', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', iade: true, taslak: 'sorulmadi' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_IADE);
    expect(k.kapanir).toBe(true);
    expect(k.uyari).toBe(false);
  });

  it('⛔ sağlayıcı OKUNAMADI → uyarı YOK, kapanmaz, incelenmeli', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'bilinmiyor', taslak: 'sorulmadi' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_OKUNAMADI);
    expect(k.uyari).toBe(false);
    expect(k.kapanir).toBe(false);
    expect(k.incelenmeli).toBe(true);
  });

  it('⛔ Shopify OKUNAMADI → uyarı YOK (5xx «para kayıp» maili üretmemeli)', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', taslak: 'okunamadi' });
    expect(k.durum).toBe(DURUM.MUTABAKAT_OKUNAMADI);
    expect(k.uyari).toBe(false);
    expect(k.kapanir).toBe(false);
  });

  it('taslak SİLİNMİŞ (404) + para çekilmiş → UYARI, sebep taslak-silinmis', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', taslak: 'yok' });
    expect(k.uyari).toBe(true);
    expect(k.sebep).toContain('taslak-silinmis');
    expect(k.kapanir).toBe(false);
  });

  it('draft_id HİÇ YOK + para çekilmiş → UYARI (en ağır sınıf)', () => {
    const k = karar({ ...TABAN, draftId: null, saglayiciTahsil: 'var', taslak: 'sorulmadi' });
    expect(k.uyari).toBe(true);
    expect(k.sebep).toContain('taslak-yok');
  });

  it('TUTAR UYUŞMAZLIĞI sipariş VARKEN de uyarır (eşitlik varsayılmıyor)', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', saglayiciTahsilKurus: 99000n, taslak: 'tamam' });
    expect(k.uyari).toBe(true);
    expect(k.sebep).toBe('tutar-uyusmaz');
    expect(k.kapanir).toBe(true); // sipariş var, satır kapanır; fark yine bildirilir
  });

  it('tutar eşitse uyarı YOK (gürültü üretmez)', () => {
    const k = karar({ ...TABAN, saglayiciTahsil: 'var', saglayiciTahsilKurus: 49000n, taslak: 'tamam' });
    expect(k.uyari).toBe(false);
  });

  it('⛔ BULGU 7: 30 GÜNDEN eski «okunamadi» KAPANIR ama yine UYARMAZ', () => {
    // Terk edilmiş PayTR oturumları (iframe açılıp vazgeçilen her ödeme) kalıcı
    // açık satır üretiyordu: `limit` ve 90 sn bütçe bu çöple dolunca sıralama
    // `desc(created_at)` olduğu için KIRPILANLAR en eski açık satırlar — yani
    // gerçek «para kayıp» takip satırları — oluyordu.
    const k = karar({ ...TABAN, saglayiciTahsil: 'bilinmiyor', taslak: 'sorulmadi', yasGun: 31 });
    expect(k.kapanir).toBe(true);
    expect(k.kapanmaSebebi).toBe(KAPANMA.OKUNAMADI_ZAMAN_ASIMI);
    expect(k.uyari, 'bilmediğimiz değişmedi — uyarı ÜRETİLEMEZ').toBe(false);
    expect(k.incelenmeli).toBe(true);
  });

  it('BULGU 7 sınırı: 30 gün ve altı KAPANMAZ (takip sürer)', () => {
    for (const yas of [0, 1, 29, 30]) {
      const k = karar({ ...TABAN, saglayiciTahsil: 'bilinmiyor', taslak: 'sorulmadi', yasGun: yas });
      expect(k.kapanir, `yas=${yas}`).toBe(false);
    }
    // Yaş bilinmiyorsa da kapanmaz — eksik veri kapatma sebebi değildir.
    expect(karar({ ...TABAN, saglayiciTahsil: 'bilinmiyor', taslak: 'sorulmadi' }).kapanir).toBe(false);
  });

  it('YERLİ DEPO → satır bazında ASLA uyarmaz, incelenmeli sayılır', () => {
    const k = karar({ ...TABAN, storeBackend: 'native', saglayiciTahsil: 'var', taslak: 'acik' });
    expect(k.uyari).toBe(false);
    expect(k.incelenmeli).toBe(true);
    expect(k.sebep).toBe('yerli-depo-desteklenmiyor');
  });
});

/* ══ 2) EŞDEĞERLİK — 9A davranışı bayt bayt korundu ════════════════════════ */
describe('② shopifyTaslakTamamMi eşdeğerliği (9A gerilemesi yok)', () => {
  const DURUMLAR: Array<[string, number, unknown, 'tamam' | 'acik' | 'yok' | 'okunamadi', boolean]> = [
    ['completed', 200, { draft_order: { status: 'completed' } }, 'tamam', true],
    ['order_id dolu', 200, { draft_order: { status: 'open', order_id: 42 } }, 'tamam', true],
    ['açık taslak', 200, { draft_order: { status: 'open', order_id: null } }, 'acik', false],
    ['order_id 0', 200, { draft_order: { status: 'open', order_id: 0 } }, 'acik', false],
    ['404 silinmiş', 404, {}, 'yok', false],
    ['500 sunucu', 500, {}, 'okunamadi', false],
    ['401 yetki', 401, {}, 'okunamadi', false],
    ['gövde bozuk', 200, {}, 'okunamadi', false],
  ];
  for (const [ad, kod, govde, beklenenDurum, beklenenBool] of DURUMLAR) {
    it(`${ad}: durum='${beklenenDurum}' ve tamamMi===${beklenenBool}`, async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: kod >= 200 && kod < 300, status: kod, json: async () => govde })),
      );
      expect(await shopifyTaslakDurumu('halkode', '7788')).toBe(beklenenDurum);
      expect(await shopifyTaslakTamamMi('halkode', '7788')).toBe(beklenenBool);
      vi.unstubAllGlobals();
    });
  }

  it('ağ hatası → okunamadi / false', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ag'); }));
    expect(await shopifyTaslakDurumu('halkode', '7788')).toBe('okunamadi');
    expect(await shopifyTaslakTamamMi('halkode', '7788')).toBe(false);
    vi.unstubAllGlobals();
  });

  it('tamamMi tek satırda devrediyor — üçüncü kopya fetch YOK', () => {
    const s = OKU('src/lib/odeme/taslak-ac.ts');
    expect(s).toContain("return (await shopifyTaslakDurumu(saglayici, draftId)) === 'tamam';");
    // Taslak OKUMA fetch'i tek yerde: `draft_orders/${...}.json` bir kez geçer.
    expect((s.match(/draft_orders\/\$\{encodeURIComponent\(draftId\)\}\.json/g) ?? []).length).toBe(1);
  });
});

/* ══ 3) TUR — fark var / fark yok / tekrar uyarı yok ═══════════════════════ */
describe('③ tur: fark var / yok / tekrar yok', () => {
  it('FARK VAR → tam BİR e-posta, alıcı ortam değişkeninden, tip islemsel', async () => {
    const { db, yazmalar } = sahteDb({ satirlar: [SATIR()] });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['info@viamood.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.uyariYeni).toBe(1);
    expect(o.eposta).toBe('gonderildi');
    expect(gonder).toHaveBeenCalledTimes(1);
    const p = gonder.mock.calls[0][0] as any;
    // ⚠ DİZİ olmalı, virgüllü DİZE değil (bulgu 6): `sender.ts:63` Resend dalında
    // tek dizeyi `[dize]` yapıyor, Resend de virgüllü dizeyi geçerli adres
    // saymıyor → ikinci alıcı eklendiği gün uyarı kanalı SESSİZCE ölürdü.
    expect(Array.isArray(p.to)).toBe(true);
    expect(p.to).toEqual(['info@viamood.test']);
    expect(p.tip).toBe('islemsel');
    expect(p.sablon).toBe(UYARI_SABLON);
    // Satır güncellendi + uyarı damgası basıldı (iki ayrı update).
    expect(yazmalar.some((y) => y.durum === DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK)).toBe(true);
    expect(yazmalar.some((y) => 'uyariGonderildiAt' in y)).toBe(true);
  });

  it('FARK YOK (sipariş var) → e-posta GİTMEZ', async () => {
    const { db } = sahteDb({ satirlar: [SATIR()] });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['info@viamood.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'tamam',
    });
    expect(o.eposta).toBe('gerek-yok');
    expect(gonder).not.toHaveBeenCalled();
  });

  it('HİÇ SATIR YOK → e-posta GİTMEZ', async () => {
    const { db } = sahteDb({ satirlar: [] });
    const o = await mutabakatTuru(db, { simdi: T0, gonder, alicilar: ['a@b.test'] });
    expect(o.tarandi).toBe(0);
    expect(gonder).not.toHaveBeenCalled();
  });

  it('sağlayıcı THROW etse bile TUR DEVAM EDER, mail GİTMEZ', async () => {
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db } = sahteDb({ satirlar: [SATIR()] });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: async () => { throw new Error('halkode düştü'); },
    });
    expect(o.sonuc['satir-hatasi']).toBe(1);
    expect(o.incelenmeli).toBe(1);
    expect(gonder).not.toHaveBeenCalled();
    kayit.mockRestore();
  });

  it('BİR satır düşse bile DİĞERLERİ yargılanır (iş topyekûn ölmez)', async () => {
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    let n = 0;
    const { db } = sahteDb({ satirlar: [SATIR({ id: 'bozuk' }), SATIR({ id: 'saglam' })] });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: async () => {
        if (n++ === 0) throw new Error('ilk satır düştü');
        return { tahsil: 'var', tahsilKurus: 49000n };
      },
      taslakSorgu: async () => 'acik',
    });
    expect(o.tarandi).toBe(2);
    expect(o.sonuc['satir-hatasi']).toBe(1);
    // İkinci satır UYARI üretti → kayıp para ilk satırın hatası yüzünden
    // sessizce kaybolmadı.
    expect(o.uyariYeni).toBe(1);
    expect(gonder).toHaveBeenCalledTimes(1);
    kayit.mockRestore();
  });

  it('TEKRAR UYARI YOK: uyarılmış satır «YENİ» değil «SÜREN» olur', async () => {
    const { db } = sahteDb({
      satirlar: [SATIR({ uyariGonderildiAt: new Date(T0.getTime() - 26 * SAAT), uyariSayisi: 1 })],
      mailVar: false,
    });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.uyariYeni).toBe(0);
    expect(o.uyariSuren).toBe(1);
    expect(o.eposta).toBe('gonderildi'); // 20 saat geçmiş → özet yine gider
  });

  it('ÖZET FRENİ: yeni satır yok + 20 saat içinde mail gitmiş → BASTIRILIR', async () => {
    const { db } = sahteDb({
      satirlar: [SATIR({ uyariGonderildiAt: new Date(T0.getTime() - 2 * SAAT), uyariSayisi: 1 })],
      mailVar: true,
    });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.eposta).toBe('bastirildi');
    expect(gonder).not.toHaveBeenCalled();
  });

  it('YENİ satır varsa özet freni UYGULANMAZ (yeni kayıp para yarını beklemez)', async () => {
    const { db } = sahteDb({
      satirlar: [SATIR({ id: 'yeni' }), SATIR({ id: 'eski', uyariGonderildiAt: new Date(T0.getTime() - SAAT), uyariSayisi: 1 })],
      mailVar: true, // 2 saat önce mail gitmiş olsa BİLE
    });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.uyariYeni).toBe(1);
    expect(o.eposta).toBe('gonderildi');
  });

  it('GÖNDERİM BAŞARISIZ → damga YOK (satır yarın yine YENİ)', async () => {
    const { db, yazmalar } = sahteDb({ satirlar: [SATIR()] });
    const o = await mutabakatTuru(db, {
      simdi: T0, alicilar: ['a@b.test'],
      gonder: async () => ({ ok: false, error: 'smtp düştü' }),
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.eposta).toBe('hata');
    expect(yazmalar.some((y) => 'uyariGonderildiAt' in y)).toBe(false);
  });

  it('ALICI TANIMSIZ → iş biter, mail yok, {eposta:"alici-yok"}', async () => {
    const { db } = sahteDb({ satirlar: [SATIR()] });
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: [],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.eposta).toBe('alici-yok');
    expect(gonder).not.toHaveBeenCalled();
    kayit.mockRestore();
  });

  it('DIRDIR TAVANI: çok uyarılmış satır özetten çıkar', async () => {
    const { db } = sahteDb({
      satirlar: [SATIR({ uyariGonderildiAt: new Date(T0.getTime() - 40 * 24 * SAAT), uyariSayisi: DIRDIR_TAVANI + 1 })],
    });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.uyariSuren).toBe(0);
    expect(o.sonuc['dirdir-tavani-asti']).toBe(1);
  });

  it('48 SAATTEN ESKİ form-acildi: satır uyarısı YOK, incelenmeli sayılır (PayTR b1)', async () => {
    const saglayiciSorgu = vi.fn(SOR({ tahsil: 'var' }));
    const { db } = sahteDb({
      satirlar: [SATIR({ durum: DURUM.FORM_ACILDI, saglayici: 'paytr', createdAt: new Date(T0.getTime() - 72 * SAAT) })],
    });
    const o = await mutabakatTuru(db, { simdi: T0, gonder, alicilar: ['a@b.test'], saglayiciSorgu });
    expect(o.eskiFormAcildi).toBe(1);
    expect(o.uyariYeni).toBe(0);
    // Sağlayıcıya HİÇ sorulmadı — yargılanamayacak satır için çağrı harcanmaz.
    expect(saglayiciSorgu).not.toHaveBeenCalled();
    // Ama e-posta gider: kümelenme sessiz kalmamalı.
    expect(o.eposta).toBe('gonderildi');
  });

  it('PAYTR: kayıtlı doğrulanmış success + taslak AÇIK → UYARI (API yazmadan)', async () => {
    const { db } = sahteDb({
      satirlar: [
        SATIR({
          saglayici: 'paytr',
          referans: 'vm7788tzz',
          durum: DURUM.TAHSIL_SIPARIS_YOK,
          tahsilAt: new Date(T0.getTime() - 3 * SAAT),
          tahsilKurus: 49000n,
        }),
      ],
    });
    // Varsayılan sorgu kullanılıyor: PayTR dalında SADECE kendi kaydımıza bakar.
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'], taslakSorgu: async () => 'acik',
    });
    expect(o.uyariYeni).toBe(1);
    expect(o.sonuc[DURUM.MUTABAKAT_TAHSIL_SIPARIS_YOK]).toBe(1);
  });

  it('İYZİCO: jeton YOK → token-yok, uyarı YOK', async () => {
    const { db } = sahteDb({ satirlar: [SATIR({ saglayici: 'iyzico', saglayiciToken: null })] });
    const o = await mutabakatTuru(db, { simdi: T0, gonder, alicilar: ['a@b.test'] });
    expect(o.sonuc[DURUM.MUTABAKAT_OKUNAMADI]).toBe(1);
    expect(gonder).not.toHaveBeenCalled();
  });

  it('500 satır → en çok AZAMI_YENİ basılır, gerisi «ve N satır daha»', async () => {
    const satirlar = Array.from({ length: 500 }, (_, i) => SATIR({ id: `r${i}`, referans: `vm${i}t` }));
    const { db } = sahteDb({ satirlar });
    const o = await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test'], limit: 200,
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    // Sorgu tavanı 200 → tarandı 200, uyarı 200; e-postada 50 satır + kalanı.
    expect(o.tarandi).toBe(200);
    const p = gonder.mock.calls[0][0] as any;
    expect(p.html).toContain('ve <strong>150</strong> satır daha');
    expect((p.html.match(/Referans/g) ?? []).length).toBe(AZAMI_YENI);
  });
});

/* ══ 4) KURU KOŞU hiçbir şey yazmaz ════════════════════════════════════════ */
describe('④ ?prova=1', () => {
  it('yazma YOK, mail YOK, sayılar DÖNER', async () => {
    const { db, yazmalar } = sahteDb({ satirlar: [SATIR()] });
    const o = await mutabakatTuru(db, {
      simdi: T0, prova: true, gonder, alicilar: ['a@b.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    expect(o.prova).toBe(true);
    expect(o.uyariYeni).toBe(1); // olası uyarı SAYISI dönüyor
    expect(yazmalar).toHaveLength(0); // ⛔ TEK SATIR bile yazılmadı
    expect(gonder).not.toHaveBeenCalled();
    expect(o.eposta).toBe('prova');
  });

  it('provada sağlayıcı ve Shopify OKUNUR (kuru koşunun amacı bu)', async () => {
    const saglayiciSorgu = vi.fn(SOR({ tahsil: 'var', tahsilKurus: 49000n }));
    const taslakSorgu = vi.fn(async () => 'acik' as const);
    const { db } = sahteDb({ satirlar: [SATIR()] });
    await mutabakatTuru(db, { simdi: T0, prova: true, gonder, saglayiciSorgu, taslakSorgu });
    expect(saglayiciSorgu).toHaveBeenCalledTimes(1);
    expect(taslakSorgu).toHaveBeenCalledTimes(1);
  });
});

/* ══ 5) BAYRAK KAPALI → sıfır sağlayıcı çağrısı, sıfır mail ════════════════ */
describe('⑤ bayraklar', () => {
  it('ikisi de kapalı ve prova yok → {aktif:false}, hiç çağrı yok', async () => {
    const { GET } = await import('@/app/api/cron/odeme-mutabakat/route');
    const r = await GET({
      headers: { get: () => 'Bearer test-key' },
      nextUrl: { searchParams: new URLSearchParams() },
    } as never);
    const j = await r.json();
    expect(j.aktif).toBe(false);
    expect(j.not).toMatch(/sağlayıcıya tek çağrı yapılmadı/);
  });

  it('yetkisiz istek 401 (timingSafeEqual kapısı)', async () => {
    const { GET } = await import('@/app/api/cron/odeme-mutabakat/route');
    const r = await GET({
      headers: { get: () => 'Bearer yanlis' },
      nextUrl: { searchParams: new URLSearchParams() },
    } as never);
    expect(r.status).toBe(401);
  });

  it('bayrak yüklemleri: yalnız «1» açar («false»/«true»/«0» AÇMAZ)', async () => {
    const { mutabakatAktifMi, temizlikAktifMi } = await import('@/app/api/cron/odeme-mutabakat/route');
    for (const f of [mutabakatAktifMi, temizlikAktifMi]) {
      expect(f('1')).toBe(true);
      expect(f(' 1 ')).toBe(true);
      expect(f('0')).toBe(false);
      expect(f('')).toBe(false);
      expect(f(undefined)).toBe(false);
      // ⚠ `Boolean('false') === true` tuzağı (env.ts:10) burada YOK:
      expect(f('false')).toBe(false);
      expect(f('true')).toBe(false);
    }
  });

  it('alıcı listesi: virgüllü, en çok 5, @ olmayan atılır', () => {
    expect(uyariAlicilari('a@b.test, c@d.test')).toEqual(['a@b.test', 'c@d.test']);
    expect(uyariAlicilari('cop, a@b.test')).toEqual(['a@b.test']);
    expect(uyariAlicilari(undefined)).toEqual([]);
    expect(uyariAlicilari(Array.from({ length: 9 }, (_, i) => `a${i}@b.test`).join(','))).toHaveLength(5);
  });
});

/* ══ 5b) BULGU 2 ve 8 — kaynak/davranış kapıları ══════════════════════════ */
describe('⑤b bağımsız inceleme düzeltmeleri', () => {
  it('⛔ BULGU 2: Halköde HATA kodları «tahsil yok» SAYILMIYOR', async () => {
    // 30/31/32/68 POZİTİF kodlar; eski `statusCode < 0` koruması onları
    // yakalamıyordu ve hepsi `tahsil:'yok'` → `kapanir:true` oluyordu. Tek yanlış
    // `merchant_key` gece 03:10'da açık arşivin tamamını geri dönülmez biçimde
    // gömerdi — içindeki gerçek «para çekildi, sipariş yok» satırları dahil.
    const { varsayilanSaglayiciSorgu } = await import('@/lib/odeme/mutabakat');
    for (const [kod, islem, beklenen] of [
      [30, '', 'bilinmiyor'], [31, '', 'bilinmiyor'], [32, '', 'bilinmiyor'],
      [68, '', 'bilinmiyor'], [100, 'pending', 'bilinmiyor'], [100, 'waiting', 'bilinmiyor'],
      [41, '', 'yok'], [100, 'failed', 'yok'], [100, 'declined', 'yok'],
    ] as Array<[number, string, string]>) {
      vi.doMock('@/lib/halkode/client', () => ({
        HALKODE_STATUS: { SUCCESS: 100, INVALID_CREDENTIALS: 30, TRANSACTION_NOT_FOUND: 31,
          INVALID_INVOICE: 32, ORDER_OR_PAYMENT_FAILED: 41, REFUND_FAILED: 49, HASH_MISMATCH: 68 },
        odemeOrtami: () => 'live',
        getToken: async () => ({ ok: true, token: 'jtn' }),
        checkStatus: async () => ({
          ok: kod === 100 && islem === 'completed',
          statusCode: kod, description: 'd', data: { transaction_status: islem },
        }),
      }));
      vi.resetModules();
      const { varsayilanSaglayiciSorgu: taze } = await import('@/lib/odeme/mutabakat');
      const sor = taze();
      const r = await sor(SATIR({ saglayici: 'halkode' }));
      expect(r.tahsil, `kod=${kod} islem=${islem || '(bos)'}`).toBe(beklenen);
      vi.doUnmock('@/lib/halkode/client');
    }
    expect(typeof varsayilanSaglayiciSorgu).toBe('function');
  });

  it('⛔ BULGU 8: kurulum betiği her deploy\'da «--prova» ÇAĞIRMIYOR', () => {
    // `?prova=1` bayrakları geçersiz kılıyor ve sağlayıcı okumalarını YAPIYOR.
    // `deploy.sh` bu betiği her deploy'da koşuyor, auto-deploy 2 dk'da bir
    // origin/main'i izliyor → «bayrak kapalıyken sıfır sağlayıcı çağrısı» şartı
    // pratikte hiç geçerli değildi.
    const k = OKU('scripts/odeme-mutabakat-kur.sh');
    const kod = k.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
    expect(kod, 'kurulum betiği hâlâ kuru koşu çağırıyor').not.toContain('--prova');
    expect(kod).toContain('odeme-mutabakat-yokla.sh');
    // Yoklama betiğinin KENDİSİ --prova desteklemeye devam ediyor (elle adım).
    expect(OKU('scripts/odeme-mutabakat-yokla.sh')).toContain('--prova');
  });

  it('⛔ BULGU 1: sorgu baslatildi/form-acildi durumlarını DA kapsıyor', () => {
    // Gerçek SQL kapısı `tests/integration/odeme-girisimleri.test.ts`'te; bu
    // kaynak kapısı listeden silinmeyi anında yakalar.
    expect(MUT).toContain('DURUM.BASLATILDI,');
    expect(MUT).toContain('DURUM.FORM_ACILDI,');
  });
});

/* ══ 6) YAPISAL SALT OKUMA — kaynak metni kapısı ═══════════════════════════ */
describe('⑥ mutabakat Shopify\'a YAZMIYOR', () => {
  const kod = MUT.replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n');
  const YASAK = [
    'complete.json',
    'completeDraftOrder',
    'completeNativeCardOrder',
    'shopifyTaslakAc',
    'refund(',
    "method: 'PUT'",
    "method: 'POST'",
  ];
  for (const y of YASAK) {
    it(`kodda «${y}» geçmiyor`, () => {
      expect(kod).not.toContain(y);
    });
  }
  it('müşteriye e-posta yok: tek gönderim iç alıcı listesine', () => {
    expect((kod.match(/gonder\(\{/g) ?? []).length).toBe(1);
    expect(kod).toContain('to: alicilar,');
    // GERİLEME KAPISI (bulgu 6): alıcılar bir daha ASLA dizeye katlanmasın.
    expect(kod).not.toContain("alicilar.join(', ')");
  });

  it('ÇOK ALICI: hepsi diziye geçiyor, dizeye katlanmıyor', async () => {
    const { db } = sahteDb({ satirlar: [SATIR()] });
    await mutabakatTuru(db, {
      simdi: T0, gonder, alicilar: ['a@b.test', 'c@d.test', 'e@f.test'],
      saglayiciSorgu: SOR({ tahsil: 'var', tahsilKurus: 49000n }),
      taslakSorgu: async () => 'acik',
    });
    const p = gonder.mock.calls[0][0] as any;
    expect(p.to).toEqual(['a@b.test', 'c@d.test', 'e@f.test']);
    expect(typeof p.to).not.toBe('string');
  });
});

/* ══ 7) SIZINTI — gövdede kart/jeton yok, XSS kaçırılmış, telefon KORUNUR ══ */
describe('⑦ e-posta gövdesi', () => {
  const uyari = (ek: Partial<MutabakatSatiri> = {}) => ({
    satir: { ...SATIR(ek), saglayiciToken: 'GIZLI-JETON-123' } as never,
    sebep: 'siparis-yok',
  });

  it('konu PII taşımaz, kararlı ve süzülebilir', () => {
    const m = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    expect(m.subject).toMatch(/^\[VM-MUTABAKAT\] 1 yeni tahsilat siparişsiz · 1 açık · 490,00 TL$/);
    expect(m.subject).not.toContain('Ayşe');
    expect(m.subject).not.toContain('5551112233');
  });

  it('gövdede kart/jeton/sır YOK', () => {
    const m = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    for (const metin of [m.html, m.text]) {
      expect(metin).not.toContain('GIZLI-JETON-123');
      expect(metin.toLowerCase()).not.toMatch(/\bcvv\b|\bcc_no\b|hash_key|merchant_key/);
    }
  });

  it('POZİTİF BACAK: telefon ve ad BOZULMADAN var (metinSuz yok)', () => {
    const m = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    expect(m.html).toContain('05551112233');
    expect(m.html).toContain('Ayşe Yılmaz');
    expect(m.html).toContain('ayse@ornek.test');
    expect(m.html).not.toContain('[numara]');
    expect(m.html).not.toContain('[e-posta]');
  });

  it('XSS: ürün başlığı KAÇIRILIR', () => {
    const m = mutabakatUyariMaili({
      yeni: [uyari({ sepetOzeti: '1× <script>alert(1)</script>' })],
      suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0,
    });
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;');
  });

  it('taslak YÖNETİCİ BAĞLANTISI olarak basılır (elle açmanın yolu)', () => {
    const m = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    expect(m.html).toContain('https://test.myshopify.com/admin/draft_orders/7788');
  });

  it('«ne yapılacak» üç satırı ve «tekrar ödeme alınmaz» var', () => {
    const m = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    expect(m.text).toContain('TEKRAR ÖDEME ALINMAZ');
    expect((m.html.match(/<li>/g) ?? []).length).toBe(3);
  });

  it('HTML ile DÜZ METİN aynı alanları taşıyor (kayma kapısı)', () => {
    // ⚠ 10 Ara: «ilk uyarı · N. kez» satırı HTML'de VARDI, düz metinde YOKTU.
    // Bazı istemciler yalnız düz metni gösterir → operatör «bu kayıt ne kadardır
    // açık» sorusunu cevaplayamazdı. İki gövde ayrışabilir, bu kapı ayrışmayı ölçer.
    const suren = {
      satir: { ...SATIR({ uyariGonderildiAt: new Date(T0.getTime() - 72 * SAAT), uyariSayisi: 3 }) } as never,
      sebep: 'siparis-yok',
    };
    const m = mutabakatUyariMaili({ yeni: [], suren: [suren], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    for (const govde of [m.html, m.text]) {
      expect(govde).toContain('4. kez'); // uyariSayisi 3 → bu gönderim 4.
      expect(govde).toContain('vm7788tabc');
      expect(govde).toContain('490,00 TL');
      expect(govde).toContain('05551112233');
      expect(govde).toContain('1× Elbise');
      expect(govde).toContain('7788');
    }
  });

  it('tutar uyuşmazlığı gövdede AÇIKÇA işaretli', () => {
    const m = mutabakatUyariMaili({
      yeni: [uyari({ tahsilKurus: 99000n })],
      suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0,
    });
    expect(m.html).toContain('TUTAR UYUŞMUYOR');
    expect(m.html).toContain('990,00 TL');
  });

  it('İNCELENMELİ bloğu yalnız eski form-acildi varken çıkar', () => {
    const yok = mutabakatUyariMaili({ yeni: [uyari()], suren: [], ozet: { eskiFormAcildi: 0, incelenmeli: 0, tarandi: 1 }, simdi: T0 });
    expect(yok.html).not.toContain('İNCELENMELİ');
    const var_ = mutabakatUyariMaili({ yeni: [], suren: [], ozet: { eskiFormAcildi: 3, incelenmeli: 3, tarandi: 3 }, simdi: T0 });
    expect(var_.html).toContain('İNCELENMELİ');
    expect(var_.text).toContain('3 kayıtta form açıldı');
  });
});
