/**
 * ÖDEME MUTABAKATI — ZAMANLAYICI UCU (#996135 · 9.6 / 9B).
 *
 * ⚠️ BU DOSYANIN VARLIK SEBEBİ: bu depoda «yargıç var, çağıran yok» en sık arıza
 * sınıfı (`cron/eposta-akis/route.ts:1-6` — karar katmanı 3 Eki'de, koşucu 10 Eki'de
 * yazılmış, ikisini çağıran hiçbir şey yokmuş; sistem kurulu görünüp tek mail
 * göndermemiş). Zincir: crontab → `scripts/odeme-mutabakat-yokla.sh` → BU UÇ →
 * `lib/odeme/mutabakat.ts` + `lib/odeme/mutabakat-temizlik.ts`. Crontab satırını
 * `scripts/odeme-mutabakat-kur.sh` deploy kancası kurar (prod'a SSH kapalı).
 *
 * ⚠️ NİÇİN BETİK DEĞİL, API ROTASI: canlı Halköde kimlik bilgileri `.env`'de
 * DURAMIYOR — `HALKODE_LIVE_MERCHANT_KEY` bcrypt biçiminde (`$2y$10$…`) ve hem bash
 * `source` hem Next'in dotenv-expand'i onu 60 → 22 karaktere SESSİZCE kırpıyor
 * (`src/lib/env.ts:131`). Canlı kimlik yönetici ayarlarında (DB) duruyor ve
 * `lib/halkode/client.ts`'in `cfg()`'si «yönetici ayarı > env» sırasıyla çözüyor.
 * Yani iş Next İÇİNDE koşmak zorunda. Depodaki üç periyodik işin üçü de rota.
 *
 * TETİKLEME:
 *   GET https://hesap.viamood.com.tr/api/cron/odeme-mutabakat?limit=100
 *   Authorization: Bearer <INTERNAL_API_KEY>   (sorgu dizesinde SIR YOK)
 * Önerilen sıklık: günde bir (gece 03:10).
 *
 * ⛔ İKİ BAĞIMSIZ EMNİYET ANAHTARI, ikisi de varsayılan KAPALI:
 *   `ODEME_MUTABAKAT_AKTIF=1`     → 1. evre (sağlayıcı sorgusu + uyarı e-postası)
 *   `ODEME_VERI_TEMIZLE_AKTIF=1`  → 2. evre (saklama süresi / anonimleştirme)
 * Tek ortak bayrak BİLEREK reddedildi: uyarıyı kapatmak (gürültülü hafta, sağlayıcı
 * kesintisi) yasal bir yükümlülüğü SESSİZCE durdurmamalı, tersi de geçerli.
 *
 * ⚠️ Bayraklar `process.env`'den DOĞRUDAN, `=== '1'` ile okunuyor — `akisAktifMi`
 * (`cron/eposta-akis/route.ts:35`) ile birebir aynı desen. `env.ts` şemasına
 * eklenmedi: o şema her rotanın import zincirinde doğrulanıyor, iki açma/kapama
 * bayrağı için oraya dokunmak gereksiz risk. `Boolean('false') === true` tuzağı
 * (env.ts:10) burada da geçerli olduğu için `z.coerce.boolean` benzeri hiçbir
 * dönüşüm KULLANILMIYOR, düz dizge karşılaştırması var.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db/client';
import { env } from '@/lib/env';
import { cronYetkiliMi } from '@/app/api/cron/eposta-akis/route';
import { mailKanaliHazir } from '@/lib/email/sender';
import {
  acikSatirSayisi,
  AZAMI_SATIR,
  mutabakatTuru,
  uyariAlicilari,
  VARSAYILAN_SATIR,
} from '@/lib/odeme/mutabakat';
import { temizlikTuru } from '@/lib/odeme/mutabakat-temizlik';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 1. evre açık mı? Varsayılan KAPALI — yanlışlıkla uyarı maili gitmesin. */
export function mutabakatAktifMi(deger = process.env.ODEME_MUTABAKAT_AKTIF): boolean {
  return (deger ?? '').trim() === '1';
}

/** 2. evre açık mı? Varsayılan KAPALI — yanlışlıkla kişisel veri NULL'lanmasın. */
export function temizlikAktifMi(deger = process.env.ODEME_VERI_TEMIZLE_AKTIF): boolean {
  return (deger ?? '').trim() === '1';
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = env.INTERNAL_API_KEY ?? '';
  if (!cronYetkiliMi(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const prova = req.nextUrl.searchParams.get('prova') === '1';
  const mutabakatAcik = mutabakatAktifMi();
  const temizlikAcik = temizlikAktifMi();

  // KURU KOŞU bayraklar KAPALIYKEN de koşar: «açılmaya hazır mı» sorusunu canlıyı
  // açmadan ölçmenin tek yolu bu. Hiçbir satır yazılmaz, hiç mail gitmez.
  if (!mutabakatAcik && !temizlikAcik && !prova) {
    return NextResponse.json({
      ok: true,
      aktif: false,
      not: 'ODEME_MUTABAKAT_AKTIF=1 / ODEME_VERI_TEMIZLE_AKTIF=1 verilmedi — sağlayıcıya tek çağrı yapılmadı',
    });
  }

  const limit = Math.min(
    Math.max(Number(req.nextUrl.searchParams.get('limit') ?? VARSAYILAN_SATIR), 1),
    AZAMI_SATIR,
  );
  const simdi = new Date();

  try {
    // ── 1. EVRE: mutabakat + uyarı ────────────────────────────────────────
    // Bayrak kapalıyken PROVA dışında koşmaz → tek sağlayıcı çağrısı yok.
    const mutabakat =
      mutabakatAcik || prova
        ? await mutabakatTuru(db as never, { simdi, limit, prova })
        : { atlandi: 'bayrak-kapali' as const };

    // ── 2. EVRE: saklama süresi (anonimleştirme) ──────────────────────────
    const temizlik =
      temizlikAcik || prova
        ? await temizlikTuru(db as never, { simdi, prova })
        : { atlandi: 'bayrak-kapali' as const };

    // Kuru koşuda «açmaya hazır mıyız» cevabı: mail kanalı var mı, alıcı
    // tanımlı mı, açık satır var mı. Sır DÖNMEZ — yalnız boole ve sayı.
    const hazirlik = prova
      ? {
          mailKanaliHazir: mailKanaliHazir(),
          alici: uyariAlicilari().length > 0,
          aliciSayisi: uyariAlicilari().length,
          acikTahsilatliSatir: await acikSatirSayisi(db as never),
        }
      : undefined;

    return NextResponse.json({
      ok: true,
      aktif: { mutabakat: mutabakatAcik, temizlik: temizlikAcik },
      prova,
      mutabakat,
      temizlik,
      ...(hazirlik ? { hazirlik } : {}),
    });
  } catch (e) {
    // ⚠ Kişisel veri HİÇ dönmez. `metinSuz` ŞART (bulgu 13): Postgres kısıt
    // ihlali gövdesinde kolon DEĞERİ basabiliyor (ör. müşteri e-postası benzersiz
    // bir indekse takılırsa) ve bu yanıt cron log'una yazılıyor. `girisim.ts:160`
    // aynı kapıyı kapatmıştı, burası açıktı.
    const { metinSuz } = await import('@/lib/kaynak/kaynak-izi');
    return NextResponse.json(
      { ok: false, error: metinSuz(e instanceof Error ? e.message : String(e)).slice(0, 300) },
      { status: 500 },
    );
  }
}
