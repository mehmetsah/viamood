/**
 * #996135 · ÖDEME ÖNCESİ TASLAK/BEKLEYEN SİPARİŞ — tek kapı.
 *
 * 🔴 ÖLÇÜLMÜŞ ARIZA (29 Kas 2026, `vm0tmx21t1ud`): Halköde'den 490,00 TL GERÇEKTEN
 * tahsil edildi (`checkstatus: Completed`, iade 0) ama ortada SİPARİŞ YOKTU ve
 * müşteri «Siparişiniz Alındı» gördü. Sebep: üç initialize route'unda da
 * `createDraftOrder` başarısız olunca `null` dönüyor, akış DURMUYOR ve 3D/iframe
 * yine de başlıyordu. `buildInvoiceId(null, …)` → `vm0t…` üretiyor; callback
 * `parseDraftIdFromInvoiceId` ile `'0'`ı null sayıp tek satır log bırakıp
 * başarı sayfasına yönlendiriyordu. Loglarda 2 vaka vardı (11 Kas 450 TL, 29 Kas 490 TL).
 *
 * Bu dosya iki işi yapar:
 *   1) Shopify draft_orders POST'unu TEK yerden, SINIFLANDIRILMIŞ hatayla koşturur
 *      (üç route'ta üç kopya fetch vardı — açık yan bulgu #8).
 *   2) Yalnız KESİN BAŞARISIZ sınıflarda tekrar dener.
 *
 * ⚠️ ÇİFT TASLAK RİSKİ — niçin bu sınıflar (Yunus'un şartı, 3 Ara):
 *   Tekrar YALNIZ şu üç durumda yapılır; üçünde de Shopify isteği ya hiç ALMADI
 *   ya da işlemeden REDDETTİ, dolayısıyla ortada oluşmuş bir taslak OLAMAZ:
 *     · `ag`          — bağlantı hiç kurulamadı (DNS/ECONNREFUSED/ECONNRESET): bayt gitmedi
 *     · `oran-siniri` — HTTP 429: Shopify isteği kuyruğa bile almadan reddetti
 *     · `sunucu`      — HTTP 5xx YANITI: Shopify hata döndürdü
 *   ⛔ ZAMAN AŞIMI (`zaman-asimi`) TEKRAR EDİLMEZ. Belirsiz tek durum budur:
 *   istek Shopify'a ulaşmış ve taslak GERÇEKTEN açılmış olabilir. Tekrar edilseydi
 *   İKİNCİ taslak doğardı. Bunun yerine akış 422 ile durur: geriye kalan tek şey
 *   ödemesiz, zararsız, elle kapatılabilir ÖKSÜZ bir taslaktır. «Para çekildi,
 *   sipariş yok»un tersi: «sipariş taslağı var, para çekilmedi».
 *   ⛔ 4xx (429 hariç) tekrar edilmez: gövde/izin hatası tekrarla düzelmez.
 *
 *   KALAN RİSK, AÇIKÇA: 5xx'i bir ara katman (CDN/proxy) Shopify işlemi
 *   TAMAMLADIKTAN sonra da üretebilir. Teorik; yine de sıfır değil. Yapısal
 *   çözümü madde 9.4'ün `odeme_girisimleri` tablosudur (9B).
 *
 * 🔒 KİŞİSEL VERİ: taslak gövdesi ad/adres/e-posta taşır — ASLA loglanmaz.
 * Shopify'ın hata gövdesi `metinSuz` ile süzülür (e-posta → `[e-posta]`,
 * uzun numara → `[numara]`) ve kırpılır. Kart verisi bu dosyaya hiç uğramaz.
 */
import { env } from '@/lib/env';
import { metinSuz } from '@/lib/kaynak/kaynak-izi';

export type Saglayici = 'halkode' | 'paytr' | 'iyzico';

export type HataSinifi =
  | 'yok'          // başarılı
  | 'yapilandirma' // SHOPIFY_ADMIN_ACCESS_TOKEN yok
  | 'ag'           // bağlantı kurulamadı — TEKRARLANIR
  | 'oran-siniri'  // 429 — TEKRARLANIR
  | 'sunucu'       // 5xx — TEKRARLANIR
  | 'istemci'      // 4xx (429 hariç) — tekrarlanmaz
  | 'zaman-asimi'  // süre doldu — BELİRSİZ, tekrarlanmaz
  | 'bicim';       // 200 ama gövde/ id okunamadı — tekrarlanmaz

/** Bu sınıflarda Shopify ya isteği almadı ya da işlemeden reddetti → tekrar GÜVENLİ. */
const TEKRARLANIR: ReadonlySet<HataSinifi> = new Set<HataSinifi>(['ag', 'oran-siniri', 'sunucu']);

export interface Deneme {
  no: number;
  ms: number;
  sinif: HataSinifi;
  http?: number;
  detay: string;
}

export interface TaslakSonucu {
  draftId: number | null;
  /** Son denemenin sınıfı ('yok' = başarılı). */
  sinif: HataSinifi;
  denemeler: Deneme[];
  toplamMs: number;
  /** Başarılıysa Shopify'ın döndürdüğü draft_order gövdesi (upsert/etiket için). */
  govde: { draft_order?: { id?: number; invoice_url?: string } } | null;
}

export const AZAMI_DENEME = 3;
/** Tek denemenin süre sınırı. Shopify taslak açılışı normalde <1 sn sürer. */
export const DENEME_SURE_MS = 8000;
/** Tüm adımın tavanı — müşteri ödeme formunu beklerken sonsuza kadar asılı kalmasın. */
export const TOPLAM_SURE_MS = 20000;
const BEKLEME_MS = [300, 900] as const;

function uyku(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Yakalanan istisnayı sınıflandırır. AbortError → zaman aşımı (BELİRSİZ). */
function istisnaSinifi(e: unknown): { sinif: HataSinifi; detay: string } {
  const ad = (e as { name?: string } | null)?.name ?? '';
  if (ad === 'AbortError' || ad === 'TimeoutError') return { sinif: 'zaman-asimi', detay: 'süre doldu' };
  const kod =
    (e as { cause?: { code?: string } } | null)?.cause?.code ??
    (e as { code?: string } | null)?.code ??
    '';
  const mesaj = e instanceof Error ? e.message : String(e);
  // undici: ECONNREFUSED / ENOTFOUND / EAI_AGAIN / ECONNRESET / EPIPE → bağlantı kurulamadı
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|EPIPE|ETIMEDOUT|UND_ERR_SOCKET)$/.test(String(kod))) {
    // ⚠ ETIMEDOUT bir SOKET zaman aşımıdır: TCP el sıkışması tamamlanmadı, HTTP
    // isteği karşıya hiç GİTMEDİ. Uygulama düzeyindeki `zaman-asimi`nden farklı
    // ve tekrarı güvenli. Yanlış sınıflandırmamak için ayrı tutuldu.
    return { sinif: 'ag', detay: `${kod}` };
  }
  if (/fetch failed|network|socket hang up/i.test(mesaj)) return { sinif: 'ag', detay: metinSuz(mesaj, 120) };
  return { sinif: 'bicim', detay: metinSuz(mesaj, 120) };
}

function httpSinifi(durum: number): HataSinifi {
  if (durum === 429) return 'oran-siniri';
  if (durum >= 500) return 'sunucu';
  return 'istemci';
}

/**
 * Shopify'da "open" draft order açar. Başarısızsa `draftId: null` döner ve
 * ÇAĞIRAN AKIŞI DURDURMAK ZORUNDADIR (9.1) — ödeme başlatılmaz.
 *
 * `payload` ÇAĞIRANDAN gelir ve DEĞİŞTİRİLMEZ: başarı yolunda Shopify'a giden
 * gövde bugünküyle bayt bayt aynıdır (davranış değişmedi, yalnız hata dalı eklendi).
 */
export async function shopifyTaslakAc(
  saglayici: Saglayici,
  payload: Record<string, unknown>,
): Promise<TaslakSonucu> {
  const basladi = Date.now();
  const denemeler: Deneme[] = [];
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) {
    denemeler.push({ no: 1, ms: 0, sinif: 'yapilandirma', detay: 'SHOPIFY_ADMIN_ACCESS_TOKEN yok' });
    console.error(`[${saglayici}/taslak] TASLAK AÇILAMADI · sınıf=yapilandirma · ödeme BAŞLATILMAYACAK`, {
      saglayici,
      detay: 'SHOPIFY_ADMIN_ACCESS_TOKEN yok',
    });
    return { draftId: null, sinif: 'yapilandirma', denemeler, toplamMs: 0, govde: null };
  }

  const url = `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders.json`;
  const govdeMetni = JSON.stringify(payload);
  let son: HataSinifi = 'bicim';

  for (let no = 1; no <= AZAMI_DENEME; no++) {
    const t0 = Date.now();
    const kalanSure = TOPLAM_SURE_MS - (t0 - basladi);
    if (kalanSure <= 0) {
      denemeler.push({ no, ms: 0, sinif: 'zaman-asimi', detay: 'toplam süre tavanı doldu' });
      son = 'zaman-asimi';
      break;
    }
    const kontrol = new AbortController();
    const sayac = setTimeout(() => kontrol.abort(), Math.min(DENEME_SURE_MS, kalanSure));
    let sinif: HataSinifi = 'yok';
    let http: number | undefined;
    let detay = '';
    let govde: TaslakSonucu['govde'] = null;
    let draftId: number | null = null;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
        body: govdeMetni,
        signal: kontrol.signal,
      });
      http = resp.status;
      if (!resp.ok) {
        sinif = httpSinifi(resp.status);
        // Shopify hata gövdesi (`{"errors":{...}}`) teşhis için ŞART — 29 Kas'ta
        // tam da bu okunmadığı için sebep hiç bilinemedi. Süzülür ve kırpılır.
        detay = metinSuz(await resp.text().catch(() => ''), 300) || '(gövde yok)';
      } else {
        const j = (await resp.json()) as NonNullable<TaslakSonucu['govde']>;
        const id = j?.draft_order?.id;
        if (typeof id === 'number' && Number.isFinite(id) && id > 0) {
          draftId = id;
          govde = j;
          sinif = 'yok';
        } else {
          // 200 ama id yok → taslak var sayılamaz. Tekrar EDİLMEZ (istek işlendi).
          sinif = 'bicim';
          detay = 'yanıt 200 ama draft_order.id yok';
        }
      }
    } catch (e) {
      const s = istisnaSinifi(e);
      sinif = s.sinif;
      detay = s.detay;
    } finally {
      clearTimeout(sayac);
    }

    const ms = Date.now() - t0;
    denemeler.push({ no, ms, sinif, ...(http != null ? { http } : {}), detay });
    son = sinif;

    if (sinif === 'yok' && draftId != null) {
      if (no > 1) {
        console.warn(`[${saglayici}/taslak] taslak ${no}. denemede açıldı`, {
          saglayici,
          draftId,
          denemeler: denemeler.map((d) => `${d.no}:${d.sinif}${d.http ? '/' + d.http : ''}/${d.ms}ms`),
          toplamMs: Date.now() - basladi,
        });
      }
      return { draftId, sinif: 'yok', denemeler, toplamMs: Date.now() - basladi, govde };
    }

    const tekrarEdilebilir = TEKRARLANIR.has(sinif);
    const sonDeneme = no >= AZAMI_DENEME;
    const sureVar = Date.now() - basladi + (BEKLEME_MS[no - 1] ?? 0) < TOPLAM_SURE_MS;
    if (!tekrarEdilebilir || sonDeneme || !sureVar) break;
    await uyku(BEKLEME_MS[no - 1] ?? 0);
  }

  // 9.3 — TEK satırda: sağlayıcı, sınıf, HTTP kodu, Shopify gövdesi, deneme sayısı, süre.
  // Kişisel veri YOK: gövde `metinSuz`den geçti, taslak içeriği hiç basılmadı.
  console.error(`[${saglayici}/taslak] TASLAK AÇILAMADI · sınıf=${son} · ödeme BAŞLATILMAYACAK`, {
    saglayici,
    sinif: son,
    tekrarlandi: denemeler.length > 1,
    denemeler: denemeler.map((d) => ({ no: d.no, sinif: d.sinif, http: d.http ?? null, ms: d.ms, detay: d.detay })),
    toplamMs: Date.now() - basladi,
  });
  return { draftId: null, sinif: son, denemeler, toplamMs: Date.now() - basladi, govde: null };
}

/**
 * #996135 · 9.5 — «sipariş GERÇEKTEN var mı» ikinci görüş.
 *
 * Niçin gerekli: callback'te `complete.json` BAŞARISIZ dönünce müşteriye «sipariş
 * bekliyor» demek doğru görünür, ama bir durumda YANLIŞTIR: taslak ZATEN
 * tamamlanmışsa (müşteri sonuç sayfasını yeniledi, banka callback'i iki kez attı)
 * Shopify ikinci `complete` isteğine hata döner. O hâlde sipariş VARDIR ve müşteriye
 * «bekliyor» demek, Purchase'ı da düşürerek gerçek bir satışı kaybettirirdi.
 *
 * Hata metnine BAKMIYORUZ (sağlayıcı metinleri değişir): taslağın kendisi okunur.
 * `status === 'completed'` ya da `order_id` doluysa sipariş var sayılır.
 * Okunamazsa `false` döner — yani KUŞKULU durumda «bekliyor» denir; müşteriye
 * olmayan bir siparişi var göstermektense var olanı bir kez fazla doğrulamak yeğdir.
 */
export async function shopifyTaslakTamamMi(saglayici: Saglayici, draftId: string): Promise<boolean> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return false;
  const kontrol = new AbortController();
  const sayac = setTimeout(() => kontrol.abort(), DENEME_SURE_MS);
  try {
    const resp = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${encodeURIComponent(draftId)}.json`,
      { headers: { 'X-Shopify-Access-Token': token }, signal: kontrol.signal },
    );
    if (!resp.ok) return false;
    const j = (await resp.json()) as { draft_order?: { status?: string; order_id?: number | null } };
    const t = j?.draft_order;
    return t?.status === 'completed' || (t?.order_id != null && t.order_id !== 0);
  } catch {
    return false;
  } finally {
    clearTimeout(sayac);
  }
}

/**
 * 9.1 — taslak/bekleyen sipariş açılamadıysa dönülecek TEK gövde.
 * Tema bu metni olduğu gibi gösterir (`via-checkout.liquid`: PayTR 1177-1183,
 * Halköde 1391-1393, İyzico 1423-1429 — `data.message` önce okunur), bu yüzden
 * müşteriye dönük dil burada yazılır ve üç yolda da AYNIDIR.
 */
export const TASLAK_ACILAMADI = {
  error: 'order_create_failed' as const,
  message:
    'Siparişiniz oluşturulamadı; bu yüzden ödeme BAŞLATILMADI ve kartınızdan para çekilmedi. ' +
    'Lütfen birkaç saniye sonra tekrar deneyin — sorun sürerse bize yazın.',
};
