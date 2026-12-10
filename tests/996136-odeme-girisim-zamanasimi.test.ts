/**
 * #996136 · 9.4 (9B) — ZAMAN AŞIMI + ASILI PROMISE ÇİVİSİ.
 *
 * ⚠ NİÇİN AYRI DOSYA: burada `@/db/client` ASILI KALACAK ve SONRA REDDEDECEK şekilde
 * taklit ediliyor; kardeş çivi (`996136-odeme-girisim.test.ts`) aynı modülü başka
 * türlü taklit ediyor, modül taklitleri dosya başınadır.
 *
 * ⚠ NİÇİN ÖNEMLİ: `girisimYaz` DB'yi `Promise.race` ile 2000 ms'e kıskaçlıyor.
 * Kaybeden promise sonradan REDDEDERSE ve o reddi kimse dinlemiyorsa Node
 * `unhandledRejection` üretir — Node 15+ varsayılanında bu SÜRECİ DÜŞÜRÜR, yani
 * yavaş bir veritabanı bütün ödeme ucunu pm2 yeniden başlatmasına sokardı. Tam
 * olarak kaçınmaya çalıştığımız şeyin tersi. Bu çivi onu KOD OKUYARAK değil
 * ÖLÇEREK doğruluyor: gerçek bir geç red üretilip süreç dinleniyor.
 * (10 Ara ölçümü: dönüş false, süre 2012 ms, unhandledRejection 0.)
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/env', () => ({ env: {} }));
vi.mock('@/lib/kaynak/kaynak-izi', () => ({ metinSuz: (s: string) => s }));
// DB: once ASILI KALIR (zaman asimi), sonra GEC REDDEDER.
vi.mock('@/db/client', () => ({
  db: {
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () =>
          new Promise((_r, rej) => setTimeout(() => rej(new Error('DB gec reddetti')), 2600)),
      }),
    }),
  },
}));
vi.mock('@/db/schema/odeme-girisimleri', () => ({ odemeGirisimleri: {} }));

describe('unhandled', () => {
  it('zaman asimindan SONRA gelen red, surecte unhandledRejection URETMIYOR', async () => {
    const yakalanan: unknown[] = [];
    const dinle = (e: unknown) => yakalanan.push(e);
    process.on('unhandledRejection', dinle);
    const kayit = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { girisimYaz } = await import('@/lib/odeme/girisim');

    const t0 = Date.now();
    const sonuc = await girisimYaz({
      saglayici: 'halkode', referans: 'vm1tzaman', draftId: 1, storeBackend: 'shopify', tutarKurus: 1n,
    });
    const gecen = Date.now() - t0;
    console.log(`@@OLCUM@@ donus=${sonuc} sure=${gecen}ms`);
    expect(sonuc).toBe(false);
    expect(gecen).toBeLessThan(2500); // 2000 ms tavan calisti

    // Gec gelen reddi bekle + mikro gorev kuyrugunu bosalt.
    await new Promise((r) => setTimeout(r, 1200));
    await new Promise((r) => setImmediate(r));
    console.log(`@@OLCUM@@ unhandledRejection sayisi=${yakalanan.length}`);
    expect(yakalanan).toHaveLength(0);
    process.off('unhandledRejection', dinle);
    kayit.mockRestore();
  }, 15000);
});
