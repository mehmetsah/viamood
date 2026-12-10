/**
 * #996135 · 9.4 (9B) — ÖDEME GİRİŞİMİ KAYDI: yazma katmanı.
 *
 * 🔴 ÖLÇÜLMÜŞ ARIZA (29 Kas 2026, `vm0tmx21t1ud`): 490,00 TL tahsil edildi, sipariş
 * oluşmadı, müşterinin adı/telefonu/e-postası hiçbir yerde durmuyordu — sipariş elle
 * bile kurtarılamadı. 9A ödeme BAŞLATMA ucunu kapattı; bu dosya kalan izi kalıcı yapar
 * ve 9.6 mutabakatının okuyacağı kaynağı üretir.
 *
 * ⚠️ SÖZLEŞME — BU DOSYA ÖDEME YOLUNU ASLA KESMEZ (Yunus'un şartı, 9 Ara):
 * «Kayıt yazılamazsa ödeme bugünkü gibi devam etsin, hata loglansın.» Üç yapısal
 * güvence:
 *   1) HİÇBİR FONKSİYON `throw` ETMEZ. Her yol `try/catch` içinde; dönen değer
 *      `boolean` (yazıldı mı) — çağıran onu okumak ZORUNDA DEĞİL.
 *   2) `await import('@/db/client')` ile TEMBEL IMPORT. `src/db/client.ts:7-9`
 *      `DATABASE_URL` yoksa IMPORT ANINDA throw ediyor; üst seviyede import
 *      edilirse ödeme ucu ortam eksikse topyekûn düşerdi. Desen: `sender.ts:175`.
 *   3) `AZAMI_MS` tavanı: DB takılırsa ödeme formu o kadar bekler, fazlasını değil.
 *
 * 🔎 BİLİNÇLİ RET: INSERT başarısızsa ödemeyi 422 ile durdurmak 9.4'ün kapsamını
 * olasılıksal yerine yapısal yapardı. Reddedildi — 9.1 zaten siparişin var olduğunu
 * garantiliyor; denetim tablosu çalışmıyor diye satış reddetmek daha kötü bir
 * alışveriş. (Tersi karar da savunulabilirdi; seçim bu ve kaydı burada duruyor.)
 *
 * 🔒 KİŞİSEL VERİ LOGLANMAZ: hata günlüğüne yalnız `{saglayici, referans, draftId}`
 * ve `metinSuz`'den geçmiş kısa hata metni basılır. `metinSuz` burada DOĞRU araç
 * (log süzgeci); uyarı E-POSTASINDA kullanılmaz — orada operatörün ihtiyaç duyduğu
 * telefon/e-postayı yok ederdi (bkz. mutabakat-eposta.ts).
 */
import { metinSuz } from '@/lib/kaynak/kaynak-izi';
import type { Saglayici } from '@/lib/odeme/taslak-ac';

/** DB yazımı ödeme formunu en çok bu kadar bekletir. */
export const AZAMI_MS = 2000;

/**
 * DURUM SÖZLÜĞÜ — düz metin, enum YOK.
 * `CREATE TYPE` yasak: `0007_shipping_rates` guard'sız enum yüzünden otomatik
 * göçten çıkarılmak zorunda kaldı (`deploy.sh:82-88`).
 */
export const DURUM = {
  /** initialize, sağlayıcıya TEK BAYT gitmeden. */
  BASLATILDI: 'baslatildi',
  /** Sağlayıcı formu/3D/jetonu kabul etti — PARA BURADAN SONRA HAREKET EDEBİLİR. */
  FORM_ACILDI: 'form-acildi',
  /** callback: ödeme olmamış. ⟂ */
  BASARISIZ: 'basarisiz',
  /** callback: ödendi + sipariş var. ⟂ */
  TAHSIL_SIPARIS_VAR: 'tahsil-siparis-var',
  /** callback: ödendi + sipariş YOK — bilinen kötü sınıf. */
  TAHSIL_SIPARIS_YOK: 'tahsil-siparis-yok',
  /** mutabakat: tahsil var, sipariş yok → UYARI DURUMU. */
  MUTABAKAT_TAHSIL_SIPARIS_YOK: 'mutabakat-tahsil-siparis-yok',
  /** mutabakat: sipariş artık var. ⟂ */
  MUTABAKAT_SIPARIS_VAR: 'mutabakat-siparis-var',
  /** mutabakat: tahsil hiç olmamış. ⟂ */
  MUTABAKAT_TAHSIL_YOK: 'mutabakat-tahsil-yok',
  /** mutabakat: iade edilmiş. ⟂ */
  MUTABAKAT_IADE: 'mutabakat-iade',
  /**
   * mutabakat: KARAR VERİLEMEDİ — kapanmaz, UYARMAZ, yarın tekrar denenir.
   * ⚠ Bu durum olmazsa her sağlayıcı kesintisi «para kayıp» e-postasına dönüşür;
   * yanlış alarm bir uyarı kanalını öldürür. Taşıyıcı durum bilerek var.
   */
  MUTABAKAT_OKUNAMADI: 'mutabakat-okunamadi',
} as const;

export type Durum = (typeof DURUM)[keyof typeof DURUM];

/**
 * SONLU durumlar — `kapandi_at` bunlarda damgalanır.
 * ⚠ Saklama SQL'i bu kümeyi DE okumaz; yalnız `kapandi_at IS NOT NULL`'a bakar.
 * Böylece yarın yeni bir durum eklenirse saklama kuralının anlamı sessizce değişmez.
 */
export const SONLU: ReadonlySet<string> = new Set<string>([
  DURUM.BASARISIZ,
  DURUM.TAHSIL_SIPARIS_VAR,
  DURUM.MUTABAKAT_SIPARIS_VAR,
  DURUM.MUTABAKAT_TAHSIL_YOK,
  DURUM.MUTABAKAT_IADE,
]);

export const KAPANMA = {
  ODENMEDI: 'odenmedi',
  SIPARIS_ACILDI: 'siparis-acildi',
  IADE: 'iade',
  TAHSIL_YOK: 'tahsil-yok',
  /**
   * 30 gün boyunca KARAR VERİLEMEDİ → takip kuyruğundan düşürülür (bulgu 7).
   * ⚠ «Para yok» DEMEK DEĞİL: hâlâ bilmiyoruz. Satır ve bütün dayanak kolonları
   * duruyor; elle inceleme yolu `kapanma_sebebi` üzerinden açık kalıyor.
   */
  OKUNAMADI_ZAMAN_ASIMI: 'okunamadi-zaman-asimi',
  ELLE: 'elle',
} as const;

/* ────────────────────────────────────────────────────────────────────────────
   SAF YARDIMCILAR — DB'siz, testte doğrudan çağrılır
   ──────────────────────────────────────────────────────────────────────────── */

/**
 * Sepet satırlarından kısa özet: «2× Çorap · 1× Atkı».
 * Kart verisi taşımaz; ürün adı müşteri girdisi DEĞİL (katalogdan gelir) ama yine de
 * kırpılır — uyarı e-postasında HTML kaçışı ayrıca uygulanır.
 */
export function sepetOzetiKur(
  satirlar: ReadonlyArray<{ title?: string; quantity?: number; variant_id?: number | string }>,
  azamiUzunluk = 500,
): string {
  const parcalar = satirlar.map((s) => {
    const ad = (s.title || `Ürün ${s.variant_id ?? '?'}`).replace(/\s+/g, ' ').trim().slice(0, 80);
    return `${s.quantity ?? 1}× ${ad}`;
  });
  const metin = parcalar.join(' · ');
  return metin.length > azamiUzunluk ? `${metin.slice(0, azamiUzunluk - 1)}…` : metin;
}

/** Kuruşa çevirir; geçersiz/negatif girdide 0 döner (NaN tabloya girmez). */
export function kurus(deger: number | string | null | undefined): bigint {
  const n = typeof deger === 'string' ? Number(deger) : deger;
  if (n == null || !Number.isFinite(n)) return 0n;
  return BigInt(Math.max(0, Math.round(n)));
}

/** TL (float) → kuruş. İyzico yolu için: o sağlayıcı TL float'la çalışıyor. */
export function tlKurus(tl: number | string | null | undefined): bigint {
  const n = typeof tl === 'string' ? Number(tl) : tl;
  if (n == null || !Number.isFinite(n)) return 0n;
  return BigInt(Math.max(0, Math.round(n * 100)));
}

/* ────────────────────────────────────────────────────────────────────────────
   YAZMA — hepsi sessiz başarısız olur
   ──────────────────────────────────────────────────────────────────────────── */

interface Iz {
  saglayici: Saglayici;
  referans?: string;
  draftId?: string | number | null;
}

/**
 * Tek sarmalayıcı: zaman tavanı + asla throw etme + kişisel verisiz log.
 *
 * ⚠ `Promise.race` DB sorgusunu İPTAL ETMEZ; tavan yalnız ÇAĞIRANI serbest bırakır.
 * Bu bilinçli: amaç ödeme formunu bekletmemek, veritabanını yönetmek değil.
 * Yarışa giren söze `.then` bağlandığı için geç gelen red «ele alınmış» sayılır →
 * `unhandledRejection` doğmaz.
 */
async function guvenli<T>(isim: string, iz: Iz, is: () => Promise<T>): Promise<T | null> {
  let sayac: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      is(),
      new Promise<never>((_, red) => {
        sayac = setTimeout(() => red(new Error(`zaman aşımı (${AZAMI_MS} ms)`)), AZAMI_MS);
      }),
    ]);
  } catch (e) {
    // KİŞİSEL VERİ YOK: yalnız takma adlı referans + sağlayıcı + taslak id.
    // Hata metni `metinSuz`'den geçer (e-posta → [e-posta], uzun numara → [numara]):
    // Postgres kısıt ihlali gövdesinde değer basabiliyor, o kapı burada kapanır.
    console.error(`[odeme/girisim] ${isim} YAZILAMADI — ÖDEME AKIŞI ETKİLENMEDİ`, {
      saglayici: iz.saglayici,
      referans: iz.referans ?? '(yok)',
      draftId: iz.draftId == null ? '(yok)' : String(iz.draftId),
      hata: metinSuz(e instanceof Error ? e.message : String(e)).slice(0, 200),
    });
    return null;
  } finally {
    clearTimeout(sayac);
  }
}

/** Şemayı ve db'yi TEMBEL yükler — ortam eksikse ödeme ucu düşmesin. */
async function katman() {
  const [{ db }, sema, drizzle] = await Promise.all([
    import('@/db/client'),
    import('@/db/schema/odeme-girisimleri'),
    import('drizzle-orm'),
  ]);
  return { db, t: sema.odemeGirisimleri, ...drizzle };
}

export interface GirisimGirdisi {
  saglayici: Saglayici;
  referans: string;
  draftId: string | number | null;
  storeBackend: 'shopify' | 'native';
  tutarKurus: bigint;
  taksit?: number | null;
  ad?: string | null;
  telefon?: string | null;
  eposta?: string | null;
  sepetOzeti?: string | null;
}

/**
 * 9.4 — ÖDEME ÖNCESİ KAYIT. Sağlayıcıya tek bayt gitmeden çağrılır.
 *
 * `onConflictDoNothing`: İyzico'nun `conversationId`'si
 * (`vm-${Date.now()}-${Math.floor(itemsTotal)}`) çakışmaya kapalı DEĞİL. Çakışma
 * ödeme yolunu düşürmemeli → throw yerine sessiz geçiş.
 * ⚠ `conversationId`'nin KENDİSİ bu dalda DÜZELTİLMEZ: İyzico'ya `basketId` olarak
 * da gidiyor, ödeme yolu bayt bayt aynı kalmalı (açık yan bulgu #8).
 *
 * @returns true = satır yazıldı (ya da zaten vardı); false = yazılamadı, loglandı.
 */
export async function girisimYaz(g: GirisimGirdisi): Promise<boolean> {
  const sonuc = await guvenli('girisimYaz', { saglayici: g.saglayici, referans: g.referans, draftId: g.draftId }, async () => {
    const { db, t } = await katman();
    await db
      .insert(t)
      .values({
        saglayici: g.saglayici,
        referans: g.referans,
        draftId: g.draftId == null ? null : String(g.draftId),
        storeBackend: g.storeBackend,
        tutarKurus: g.tutarKurus,
        taksit: g.taksit ?? null,
        durum: DURUM.BASLATILDI,
        musteriAd: kirp(g.ad, 160),
        musteriTelefon: kirp(g.telefon, 32),
        musteriEposta: kirp(g.eposta, 320),
        sepetOzeti: kirp(g.sepetOzeti, 500),
      })
      .onConflictDoNothing();
    return true;
  });
  return sonuc === true;
}

/**
 * Sağlayıcı formu/jetonu kabul etti → PARA BURADAN SONRA HAREKET EDEBİLİR.
 *
 * Niçin ayrı adım: PayTR'ın kör noktası (b1) tam burada ölçülüyor. Callback hiç
 * gelmezse satır `form-acildi`'de kalır; 48 saatten eski bu satırlar mutabakat
 * özetinde SAYILIR → sağlayıcı kesintisi sessizlik değil KÜMELENME olarak görünür.
 * `baslatildi`'da kalan satır ise «sağlayıcı reddetti, para hareket etmedi» demektir.
 */
export async function girisimFormAcildi(
  saglayici: Saglayici,
  referans: string,
  ek: { token?: string | null } = {},
): Promise<boolean> {
  const sonuc = await guvenli('girisimFormAcildi', { saglayici, referans }, async () => {
    const { db, t, and, eq } = await katman();
    await db
      .update(t)
      .set({
        durum: DURUM.FORM_ACILDI,
        updatedAt: new Date(),
        ...(ek.token ? { saglayiciToken: kirp(ek.token, 512) } : {}),
      })
      .where(and(eq(t.saglayici, saglayici), eq(t.referans, referans)));
    return true;
  });
  return sonuc === true;
}

export interface CallbackSonucu {
  saglayici: Saglayici;
  /** halkode/paytr'da her zaman var; iyzico callback'i GERİ GETİRMİYOR. */
  referans?: string | null;
  /** İyzico'nun tek taşıyıcısı: `?draft=` + oturum jetonu. */
  token?: string | null;
  draftId?: string | number | null;
  /** Sağlayıcı ödemeyi onayladı mı (sunucu-sunucu doğrulanmış). */
  odendi: boolean;
  /** Sipariş GERÇEKTEN oluştu mu (callback'in `siparisHazir` kararı). */
  siparisVar: boolean;
  tahsilKurus?: bigint | null;
  sonHata?: string | null;
}

/**
 * 9.4 — CALLBACK GÜNCELLEMESİ. `siparisHazir` kararının YANINDA, yönlendirmeden
 * ÖNCE çağrılır. ⚠ Yönlendirme ve Purchase mantığına DOKUNULMAZ: 9A'nın
 * `q.set('order'…)` / `durum=siparis-bekliyor` satırları bayt bayt aynı kalır.
 */
export async function girisimCallbackSonuc(c: CallbackSonucu): Promise<boolean> {
  const iz: Iz = { saglayici: c.saglayici, referans: c.referans ?? undefined, draftId: c.draftId };
  const sonuc = await guvenli('girisimCallbackSonuc', iz, async () => {
    const { db, t, and, eq, desc, sql } = await katman();
    const simdi = new Date();

    const durum = !c.odendi
      ? DURUM.BASARISIZ
      : c.siparisVar
        ? DURUM.TAHSIL_SIPARIS_VAR
        : DURUM.TAHSIL_SIPARIS_YOK;

    const deger = {
      durum,
      updatedAt: simdi,
      ...(c.odendi ? { tahsilAt: simdi } : {}),
      ...(c.tahsilKurus != null ? { tahsilKurus: c.tahsilKurus } : {}),
      ...(c.siparisVar ? { siparisOlustuAt: simdi } : {}),
      // SONLU durumlarda kapanır. `tahsil-siparis-yok` KAPANMAZ: mutabakatın
      // yakalaması gereken satır tam olarak o.
      ...(SONLU.has(durum)
        ? {
            kapandiAt: simdi,
            kapanmaSebebi: c.siparisVar ? KAPANMA.SIPARIS_ACILDI : KAPANMA.ODENMEDI,
          }
        : {}),
      ...(c.draftId != null ? { draftId: String(c.draftId) } : {}),
      ...(c.sonHata ? { sonHata: metinSuz(c.sonHata).slice(0, 500) } : {}),
    };

    // Satır eşlemesi — üç kademe, en kesinden en gevşeğe:
    //   1) (saglayici, referans)  → halkode/paytr; UNIQUE indeksin kendisi
    //   2) saglayici_token        → iyzico, jeton elimizdeyse
    //   3) (saglayici, draft_id)  → iyzico son çare; EN YENİ satır
    // (3) bir alt sorgu ile tek UPDATE'te yapılır: Node'a satır çekilmez, yani
    // hiçbir kod yolu kişisel kolonları loglayamaz.
    // ⚠ DÜZELTİLDİ 10 Ara, BAĞIMSIZ İNCELEME BULGUSU 4. Eskiden her kademe
    // koşulu tutar tutmaz `return true` diyordu; UPDATE'in KAÇ SATIR ETKİLEDİĞİ
    // hiç okunmuyordu. İki sonucu vardı:
    //   (a) İyzico callback'inde `token` HER ZAMAN dolu (`iyzico/callback:84` boş
    //       jetonda erken dönüyor) → 3. kademe ULAŞILAMAZ ölü koddu, yani
    //       `odeme_girisimleri_saglayici_draft_idx` indeksinin varlık gerekçesi
    //       hiç karşılanmıyordu.
    //   (b) `girisimFormAcildi` düşmüşse `saglayici_token` NULL kalır → jeton
    //       UPDATE'i 0 satır eder → satır `baslatildi`da kalır, `tahsil_at`
    //       yazılmaz, mutabakat `token-yok` → `okunamadi` der ve ASLA UYARMAZ.
    //       Üstelik bu HİÇBİR YERE iz bırakmıyordu.
    // Artık etkilenen satır sayısı okunuyor; 0 ise SONRAKİ kademeye düşülüyor.
    const etkilenen = (r: unknown): number => {
      if (typeof r === 'number') return r;
      const o = r as { rowCount?: number; count?: number; length?: number } | null;
      if (o == null) return 0;
      if (typeof o.rowCount === 'number') return o.rowCount;
      if (typeof o.count === 'number') return o.count;
      if (typeof o.length === 'number') return o.length;
      // Sürücü sayıyı vermiyorsa BAŞARI VARSAYILIR (eski davranış) — yanlış
      // negatif üretip sonraki kademeyi boşuna çalıştırmaktansa eskisi gibi dur.
      return 1;
    };
    const denenen: string[] = [];

    if (c.referans) {
      denenen.push('referans');
      const r = await db
        .update(t)
        .set(deger)
        .where(and(eq(t.saglayici, c.saglayici), eq(t.referans, c.referans)));
      if (etkilenen(r) > 0) return true;
    }
    if (c.token) {
      denenen.push('token');
      const r = await db
        .update(t)
        .set(deger)
        .where(and(eq(t.saglayici, c.saglayici), eq(t.saglayiciToken, c.token)));
      if (etkilenen(r) > 0) return true;
    }
    if (c.draftId != null) {
      denenen.push('draftId');
      const r = await db
        .update(t)
        .set(deger)
        .where(
          sql`${t.id} = (select ${t.id} from ${t} where ${t.saglayici} = ${c.saglayici}
                and ${t.draftId} = ${String(c.draftId)} order by ${desc(t.createdAt)} limit 1)`,
        );
      if (etkilenen(r) > 0) return true;
    }

    if (denenen.length === 0) {
      // Eşleşecek anahtar YOK — sessizce geçmek yanlış olur, iz bırakılır.
      throw new Error('eşleme anahtarı yok (referans/token/draftId üçü de boş)');
    }
    // ⚠ EN ÖNEMLİ İZ: initialize'daki INSERT düşmüş olabilir — yani tablo tam da
    // DB'nin kötü olduğu anda boş. 9.4'ün amacı «kalıcı iz» olduğu için bu hâl
    // SESSİZ GEÇEMEZ; `console.error` kişisel veri taşımaz (referans takma addır).
    throw new Error(
      `callback satırı bulunamadı (saglayici=${c.saglayici}, denenen=${denenen.join('+')})`,
    );
  });
  return sonuc === true;
}

/**
 * ÇAĞRI YERİNDEKİ SON KALKAN — `await girisimYaz(...).catch(girisimYutuldu)`.
 *
 * ⚠ NİÇİN GEREKLİ (çivi 10 Ara'da yakaladı): yukarıdaki fonksiyonların hepsi
 * `guvenli()` sayesinde throw etmiyor, ama bu güvence TAMAMEN BU DOSYANIN İÇİNDE
 * duruyordu. Ödeme rotaları `await girisimYaz(...)` diyor; bu dosyaya ileride
 * `try`'dan ÖNCE tek bir satır eklenmesi (ya da argüman değerlendirmesinde bir
 * hata) ÖDEME UCUNU 500'e düşürürdü — yani 9.4'ün bütün amacı olan «denetim
 * tablosu ödemeyi engellemesin» kuralı tek bir düzenlemeyle kırılabilirdi.
 *
 * Sözleşme artık İKİ TARAFLI ve yapısal: modül throw etmemeye çalışır, çağrı yeri
 * throw'u yutar. `tests/996136-odeme-girisim.test.ts` bunu `girisimYaz`'ı ZORLA
 * throw ettirip rotanın hâlâ 200 döndüğünü ölçerek sınıyor.
 */
export function girisimYutuldu(e: unknown): false {
  console.error('[odeme/girisim] BEKLENMEDİK hata çağrı yerinde yutuldu — ÖDEME AKIŞI ETKİLENMEDİ', {
    hata: metinSuz(e instanceof Error ? e.message : String(e)).slice(0, 200),
  });
  return false;
}

function kirp(d: string | null | undefined, n: number): string | null {
  const s = (d ?? '').trim();
  return s ? s.slice(0, n) : null;
}
