/**
 * #996136 · 9B.4 — SAKLAMA SÜRESİ (anonimleştirme) ÇİVİSİ.
 *
 * Yunus'un kapısı: «saklama süresi». Üç şey ölçülüyor:
 *   ① SINIR TABLOSU — 30/90 gün tam sınırda ne olur (saf yüklem)
 *   ② KAYMA KAPISI — saf yüklem ile SQL koşulu aynı sabitleri/maddeleri kullanıyor
 *   ③ PII KOLON KAPSAMI — şemadaki `KISISEL_ALANLAR` ile temizlik `SET`'i BİREBİR
 *      aynı küme. Yarın yeni bir kişisel kolon eklenip temizliğe yazılmazsa KIRILIR.
 *
 * ⚠ GERÇEK DB YOK. ③ bu dosyanın en değerli kapısı: KVKK yükümlülüğünün sessizce
 * dar kalmasını engelleyen tek mekanizma.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ env: {} }));
vi.mock('@/db/client', () => ({ db: {} }));

import { KISISEL_ALANLAR, odemeGirisimleri } from '@/db/schema/odeme-girisimleri';
import {
  AZAMI_SATIR,
  EMNIYET_GUN,
  GUN_MS,
  KISISEL_ESLEME,
  MADDELER,
  MADDE_GUN,
  MUTABAKATLI_GUN,
  SIPARISLI_GUN,
  kosul,
  temizlenecekMi,
  temizlikSeti,
  temizlikTuru,
  uyumAcigi,
} from '@/lib/odeme/mutabakat-temizlik';

const T0 = new Date('2026-12-10T09:00:00Z');
const gunOnce = (g: number, ms = 0) => new Date(T0.getTime() - g * GUN_MS + ms);

const TEMIZ = {
  siparisOlustuAt: null as Date | null,
  kapandiAt: null as Date | null,
  createdAt: T0,
  kisiselVeriSilindiAt: null as Date | null,
};

function zincir(sonuc: unknown) {
  let s = sonuc;
  const p: any = {};
  for (const k of ['where', 'orderBy']) p[k] = () => p;
  p.limit = (n: number) => {
    if (Array.isArray(s)) s = s.slice(0, n);
    return p;
  };
  p.then = (res: any, rej: any) => Promise.resolve(s).then(res, rej);
  return p;
}
function sahteDb(v: { idler?: string[]; sayi?: number }) {
  const yazmalar: Array<Record<string, unknown>> = [];
  const db: any = {
    select: (alanlar: any) => ({
      from: () =>
        alanlar && 'n' in alanlar
          ? zincir([{ n: v.sayi ?? 0 }])
          : zincir((v.idler ?? []).map((id) => ({ id }))),
    }),
    update: () => ({
      set: (d: Record<string, unknown>) => {
        yazmalar.push(d);
        return zincir([]);
      },
    }),
  };
  return { db, yazmalar };
}

const TEM = readFileSync('src/lib/odeme/mutabakat-temizlik.ts', 'utf8');

/* ══ ① SINIR TABLOSU ══════════════════════════════════════════════════════ */
describe('① sınır tablosu — saf yüklem', () => {
  it('(a) sipariş oluştu + TAM 30 gün → temizlenir', () => {
    expect(temizlenecekMi({ ...TEMIZ, siparisOlustuAt: gunOnce(SIPARISLI_GUN) }, T0)).toBe('siparisli');
  });

  it('(a) 30 gün − 1 ms → TEMİZLENMEZ', () => {
    expect(temizlenecekMi({ ...TEMIZ, siparisOlustuAt: gunOnce(SIPARISLI_GUN, 1) }, T0)).toBeNull();
  });

  it('(a) 29 gün → temizlenmez · 31 gün → temizlenir', () => {
    expect(temizlenecekMi({ ...TEMIZ, siparisOlustuAt: gunOnce(29) }, T0)).toBeNull();
    expect(temizlenecekMi({ ...TEMIZ, siparisOlustuAt: gunOnce(31) }, T0)).toBe('siparisli');
  });

  it('(b) sipariş YOK + kapandı 89 gün → temizlenmez · 91 gün → temizlenir', () => {
    expect(temizlenecekMi({ ...TEMIZ, kapandiAt: gunOnce(89) }, T0)).toBeNull();
    expect(temizlenecekMi({ ...TEMIZ, kapandiAt: gunOnce(91) }, T0)).toBe('mutabakatli');
  });

  it('(b) TAM 90 gün → temizlenir', () => {
    expect(temizlenecekMi({ ...TEMIZ, kapandiAt: gunOnce(MUTABAKATLI_GUN) }, T0)).toBe('mutabakatli');
  });

  it('(c) EMNİYET: ne sipariş ne kapanma, 91 gün → temizlenir', () => {
    // ⚠ Bu madde olmadan kural UYGULANAMAZ: bankada terk edilmiş, sağlayıcısı
    // kalıcı okunamaz satır (a) ve (b)'yi HİÇ damgalamaz ve müşterinin adını
    // süresiz tutardı (9B.9/1).
    expect(temizlenecekMi({ ...TEMIZ, createdAt: gunOnce(91) }, T0)).toBe('emniyet');
  });

  it('(c) 89 gün → henüz temizlenmez', () => {
    expect(temizlenecekMi({ ...TEMIZ, createdAt: gunOnce(89) }, T0)).toBeNull();
  });

  it('sipariş VARSA (b)/(c) hiç bakılmaz — madde önceliği (a)', () => {
    // Sipariş 3 gün önce oluşmuş ama satır 200 gün önce açılmış: (c) 200 günü
    // görüp temizlemeye KALKMAMALI, çünkü (a) 30 günlük saat henüz dolmadı.
    expect(temizlenecekMi({ ...TEMIZ, createdAt: gunOnce(200), siparisOlustuAt: gunOnce(3) }, T0)).toBeNull();
  });

  it('İDEMPOTANS: kisisel_veri_silindi_at dolu → bir daha işlenmez', () => {
    expect(
      temizlenecekMi({ ...TEMIZ, siparisOlustuAt: gunOnce(400), kisiselVeriSilindiAt: gunOnce(300) }, T0),
    ).toBeNull();
  });

  it('taze satır (bugün) → hiçbir madde', () => {
    expect(temizlenecekMi(TEMIZ, T0)).toBeNull();
  });
});

/* ══ ② KAYMA KAPISI ═══════════════════════════════════════════════════════ */
describe('② yüklem ↔ SQL kayması yok', () => {
  it('üç madde var ve MADDE_GUN tam olarak onları kapsıyor', () => {
    expect([...MADDELER]).toEqual(['siparisli', 'mutabakatli', 'emniyet']);
    expect(Object.keys(MADDE_GUN).sort()).toEqual([...MADDELER].sort());
  });

  it('sabitler: 30 / 90 / 90', () => {
    expect(MADDE_GUN.siparisli).toBe(30);
    expect(MADDE_GUN.mutabakatli).toBe(90);
    expect(MADDE_GUN.emniyet).toBe(90);
  });

  it('her madde için kosul() üretiliyor (eksik dal yok)', () => {
    for (const m of MADDELER) expect(kosul(m, T0)).toBeTruthy();
  });

  it('KURU KOŞU ile GERÇEK KOŞU AYNI kosul()\'u kullanıyor — tek çağrı', () => {
    // Kaynak kapısı: `kosul(madde, simdi)` döngü başında BİR kez çağrılıp hem
    // sayma hem UPDATE dalında kullanılıyor. İki ayrı çağrı olsaydı biri
    // değişip öteki kalabilirdi (e-posta akışında ölçülmüş arıza).
    expect((TEM.match(/kosul\(madde, simdi\)/g) ?? []).length).toBe(1);
    expect(TEM).toMatch(/const k = kosul\(madde, simdi\);/);
    expect(TEM).toMatch(/\.from\(t\)\.where\(k\)/);
  });

  it('SQL tarafı `lte` kullanıyor (yüklem `<=` ile birebir)', () => {
    // `lt` olsaydı «tam 30 gün» noktasında yüklem true, SQL false derdi.
    expect(TEM).toMatch(/lte\(t\.siparisOlustuAt, esik\)/);
    expect(TEM).toMatch(/lte\(t\.kapandiAt, esik\)/);
    expect(TEM).toMatch(/lte\(t\.createdAt, esik\)/);
    expect(TEM).not.toMatch(/\blt\(/);
  });

  it('`durum` metni ASLA ayrıştırılmıyor — sonluluk tek kolondan', () => {
    const kod = TEM.replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(kod).not.toMatch(/t\.durum|DURUM\./);
    expect(kod).toMatch(/isNotNull\(t\.kapandiAt\)/);
  });
});

/* ══ ③ PII KOLON KAPSAMI — en değerli kapı ════════════════════════════════ */
describe('③ kişisel kolon kapsamı', () => {
  it('KISISEL_ALANLAR ile temizlik SET\'i BİREBİR aynı küme', () => {
    const set = temizlikSeti(T0);
    const nullanan = Object.entries(set)
      .filter(([, v]) => v === null)
      .map(([k]) => k)
      .sort();
    const beklenen = KISISEL_ALANLAR.map((a) => KISISEL_ESLEME[a]).sort();
    expect(nullanan).toEqual(beklenen);
    // Negatif bacak: dayanak kolonları NULL'lanmıyor.
    expect(set).not.toHaveProperty('draftId');
    expect(set).not.toHaveProperty('referans');
    expect(set).not.toHaveProperty('tutarKurus');
    expect(set).not.toHaveProperty('durum');
  });

  it('eşlemedeki her TS adı şemada GERÇEKTEN var', () => {
    const kolonlar = Object.keys(odemeGirisimleri as unknown as Record<string, unknown>);
    for (const alan of KISISEL_ALANLAR) {
      expect(kolonlar).toContain(KISISEL_ESLEME[alan]);
    }
  });

  it('şemadaki her kişisel görünen kolon KISISEL_ALANLAR\'da', () => {
    // Yarın `musteri_adres` eklenip listeye yazılmazsa BU kırılır.
    const sema = readFileSync('src/db/schema/odeme-girisimleri.ts', 'utf8');
    const musteriKolonlari = [...sema.matchAll(/text\('(musteri_[a-z_]+|sepet_ozeti|saglayici_token|son_hata)'\)/g)].map(
      (m) => m[1],
    );
    expect(musteriKolonlari.sort()).toEqual([...KISISEL_ALANLAR].sort());
  });

  it('kanıt kolonu damgalanıyor + updated_at tazeleniyor', () => {
    const set = temizlikSeti(T0);
    expect(set.kisiselVeriSilindiAt).toBe(T0);
    expect(set.updatedAt).toBe(T0);
  });

  it('sentinel değil NULL yazılıyor («silindi» uydurma veri olurdu)', () => {
    const set = temizlikSeti(T0);
    for (const alan of KISISEL_ALANLAR) {
      expect(set[KISISEL_ESLEME[alan]]).toBeNull();
    }
    expect(JSON.stringify(set)).not.toMatch(/silindi"|anonim/);
  });
});

/* ══ ④ TUR: kuru koşu yazmaz, gerçek koşu küme bazlı ══════════════════════ */
describe('④ temizlikTuru', () => {
  it('?prova=1 → HİÇBİR ŞEY yazmaz, sayılar döner', async () => {
    const { db, yazmalar } = sahteDb({ sayi: 7 });
    const o = await temizlikTuru(db, { simdi: T0, prova: true });
    expect(o.prova).toBe(true);
    expect(o.siparisli).toBe(7);
    expect(o.mutabakatli).toBe(7);
    expect(o.emniyet).toBe(7);
    expect(yazmalar).toHaveLength(0);
  });

  it('gerçek koşu: madde başına tek UPDATE, üç madde → üç yazma', async () => {
    const { db, yazmalar } = sahteDb({ idler: ['a', 'b'] });
    const o = await temizlikTuru(db, { simdi: T0 });
    expect(o).toMatchObject({ siparisli: 2, mutabakatli: 2, emniyet: 2 });
    expect(yazmalar).toHaveLength(3);
    for (const y of yazmalar) expect(y.kisiselVeriSilindiAt).toBe(T0);
  });

  it('hedef yoksa UPDATE HİÇ çağrılmaz', async () => {
    const { db, yazmalar } = sahteDb({ idler: [] });
    const o = await temizlikTuru(db, { simdi: T0 });
    expect(o).toMatchObject({ siparisli: 0, mutabakatli: 0, emniyet: 0 });
    expect(yazmalar).toHaveLength(0);
  });

  it('500 satır tavanı: limit aşılamaz', async () => {
    const { db } = sahteDb({ idler: Array.from({ length: 900 }, (_, i) => `id${i}`) });
    const o = await temizlikTuru(db, { simdi: T0, limit: 9999 });
    expect(o.siparisli).toBe(AZAMI_SATIR);
    expect(AZAMI_SATIR).toBe(500);
  });

  it('KİŞİSEL KOLONLAR Node\'a HİÇ ÇEKİLMİYOR (yalnız id ve count seçiliyor)', () => {
    // Yapısal güvence: hiçbir temizlik kod yolu kişisel veriyi loglayamaz.
    const secmeler = [...TEM.matchAll(/\.select\(\{([^}]*)\}\)/g)].map((m) => m[1].trim());
    expect(secmeler.length).toBeGreaterThan(0);
    for (const s of secmeler) {
      expect(s).toMatch(/^(id: t\.id|n: sql<number>`count\(\*\)::int`)$/);
    }
  });

  it('uyumAcigi: «sonsuza kadar 0» sorgusu çalışıyor', async () => {
    const { db } = sahteDb({ sayi: 0 });
    expect(await uyumAcigi(db, T0)).toBe(0);
    const dolu = sahteDb({ sayi: 3 });
    expect(await uyumAcigi(dolu.db, T0)).toBe(3);
    expect(EMNIYET_GUN).toBe(90);
  });
});
