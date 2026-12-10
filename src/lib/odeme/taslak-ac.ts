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
 *     · `ag`          — soket HİÇ kurulamadı (ECONNREFUSED / DNS / bağlantı
   *                        evresi zaman aşımı): tek bayt HTTP gitmedi
 *     · `oran-siniri` — HTTP 429: Shopify isteği kuyruğa bile almadan reddetti
 *     · `sunucu`      — HTTP 5xx YANITI: Shopify hata döndürdü
 *   ⛔ ZAMAN AŞIMI (`zaman-asimi`) TEKRAR EDİLMEZ. Bu sınıf, süre dolmasının
 *   yanında SOKET KURULDUKTAN SONRAKİ her taşıma hatasını da kapsar
 *   (ECONNRESET, EPIPE, ETIMEDOUT, UND_ERR_SOCKET ve tanınmayan `fetch failed`):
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
export const DENEME_SURE_MS = 6000;
/**
 * Tüm adımın tavanı. 20 sn'den 15 sn'ye ÇEKİLDİ (bağımsız inceleme, 3 Ara 2026):
 * bu adım `trustedDiscountDetailed` + `ensureTrCustomer` + `getStore` turlarının
 * ÜSTÜNE biniyor. Toplam, ağ geçidinin 29 sn'lik tavanını aşarsa müşteri bizim
 * açık «para çekilmedi» metnimizi DEĞİL, temanın genel «Bağlantı hatası»nı görür —
 * yani bu işin tam da iletmek için yazıldığı mesaj düşerdi.
 */
export const TOPLAM_SURE_MS = 15000;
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
  // ⛔ BAĞIMSIZ İNCELEME DÜZELTMESİ (3 Ara 2026) — ÇİFT TASLAK AÇIĞI KAPATILDI.
  // Önceki sürüm ECONNRESET / EPIPE / ETIMEDOUT / UND_ERR_SOCKET'i «bağlantı
  // kurulamadı, bayt gitmedi» sayıp TEKRAR ediyordu. YANLIŞTI: bu dördü isteğin
  // KARŞIYA GİTMESİNDEN SONRA, hatta Shopify taslağı YAZDIKTAN sonra yanıt
  // gövdesi okunurken de doğar (`await resp.json()` → `TypeError: terminated`,
  // `cause.code = UND_ERR_SOCKET`). Tekrarlansaydı İKİNCİ taslak açılırdı —
  // tam da önlemekle yükümlü olduğumuz şey.
  //
  // TEKRARLANIR yalnız GÖNDERİM ÖNCESİ olduğu KESİN olanlar:
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT)$/.test(String(kod))) {
    // ECONNREFUSED: karşı uç bağlantıyı reddetti · ENOTFOUND/EAI_AGAIN: DNS
    // çözülemedi · UND_ERR_CONNECT_TIMEOUT: BAĞLANTI evresi zaman aşımı.
    // Üçünde de soket hiç kurulmadı → tek bayt HTTP gitmedi → taslak OLAMAZ.
    return { sinif: 'ag', detay: `${kod}` };
  }
  // Geri kalan taşıma hataları BELİRSİZ: istek gitmiş ve işlenmiş olabilir.
  if (/^(ECONNRESET|EPIPE|ETIMEDOUT|UND_ERR_SOCKET|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT)$/.test(String(kod))) {
    return { sinif: 'zaman-asimi', detay: `${kod} (belirsiz — tekrar YOK)` };
  }
  // ⚠ ÇÖP TENEKESİ KURALI: undici her taşıma hatasını `TypeError: fetch failed`
  // diye sarar. Tanımadığımız bir hatayı «tekrarlanabilir» saymak, bilmediğimiz
  // bir durumda ikinci taslak açmak demektir. Tanımadığımız her şey BELİRSİZDİR.
  if (/fetch failed|network|socket hang up|terminated/i.test(mesaj)) {
    return { sinif: 'zaman-asimi', detay: metinSuz(mesaj, 120) + ' (belirsiz — tekrar YOK)' };
  }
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
  // BULGU 7 (bağımsız inceleme): başlıkta YALNIZ son denemenin sınıfı yazıyordu.
  // Son deneme süre tavanına çarpıp anında `zaman-asimi` olabildiği için başlık
  // «taslak gerçekten açılmış OLABİLİR» diye okunuyor ve nöbetçiyi hiç var
  // olmamış bir öksüz taslağı aramaya gönderiyordu. Artık TÜM sınıflar yazılıyor.
  const siniflar = [...new Set(denemeler.map((x) => x.sinif))].join('+');
  console.error(`[${saglayici}/taslak] TASLAK AÇILAMADI · sınıf=${siniflar} · ödeme BAŞLATILMAYACAK`, {
    saglayici,
    sinif: son,
    siniflar,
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
  // ⚠ DAVRANIŞ BİREBİR KORUNDU (9B, 10 Ara 2026). Eskiden gövde buradaydı; artık
  // üç durumlu `shopifyTaslakDurumu`'na devrediyor. Dört durumun hepsi eski
  // boole'ye AYNI şekilde eşleniyor:
  //   'tamam' → true · 'acik' → false · 'yok' (404) → false · 'okunamadi' → false
  // (eski kod `!resp.ok`, ağ hatası, jeton yokluğu ve `status!=='completed'` için
  // zaten `false` dönüyordu.) Üç callback'in davranışı DEĞİŞMEDİ ve
  // `tests/996136-odeme-mutabakat.test.ts` bu eşdeğerliği dört durum için ölçüyor.
  return (await shopifyTaslakDurumu(saglayici, draftId)) === 'tamam';
}

/**
 * #996135 · 9.6 (9B) — MUTABAKATIN ORACLE'I: üç değil DÖRT durum.
 *
 * ⚠ NİÇİN AYRI FONKSİYON — `shopifyTaslakTamamMi`'nin yanlılığı mutabakatta YANLIŞ:
 * o fonksiyon «okunamazsa `false`» der, yani «kuşkuluda müşteriye bekliyor denir».
 * Callback'te bu DOĞRU yanlılık (olmayan siparişi var göstermemek). Mutabakatta ise
 * felaket: `false` = «sipariş yok» = «para çekilmiş, sipariş oluşmamış» sayılır ve
 * HER Shopify 5xx'i bir «para kayıp» e-postasına dönüşür. Yanlış alarm bir uyarı
 * kanalını öldürür — ilk hafta sonra kimse o e-postayı açmaz.
 *
 * Bu yüzden «bilmiyorum» ayrı bir cevap:
 *   'tamam'      → sipariş VAR (status completed ya da order_id dolu)
 *   'acik'       → taslak duruyor, sipariş YOK → uyarıya değer
 *   'yok'        → 404: taslak silinmiş. Para çekilmişse bu da uyarıya DEĞER
 *                  (sebep `taslak-silinmis`) — sessizce kapatılamaz
 *   'okunamadi'  → jeton yok / 5xx / ağ / zaman aşımı → KARAR YOK, uyarı YOK,
 *                  satır kapanmaz, yarın tekrar denenir
 *
 * Üçüncü bir kopya fetch YAZILMADI: üç kopya `createDraftOrder` bu deponun açık
 * yan bulgusu #8'di. Tek okuyucu burada, iki tüketici ona bakıyor.
 */
export type TaslakDurumu = 'tamam' | 'acik' | 'yok' | 'okunamadi';

export async function shopifyTaslakDurumu(
  saglayici: Saglayici,
  draftId: string,
): Promise<TaslakDurumu> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return 'okunamadi';
  const kontrol = new AbortController();
  const sayac = setTimeout(() => kontrol.abort(), DENEME_SURE_MS);
  try {
    const resp = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${encodeURIComponent(draftId)}.json`,
      { headers: { 'X-Shopify-Access-Token': token }, signal: kontrol.signal },
    );
    // 404 = taslak YOK. Diğer her başarısızlık (401/403/429/5xx) «okunamadı»:
    // yetki/kota/sunucu sorunu siparişin yokluğuna KANIT DEĞİLDİR.
    if (resp.status === 404) return 'yok';
    if (!resp.ok) return 'okunamadi';
    const j = (await resp.json()) as { draft_order?: { status?: string; order_id?: number | null } };
    const t = j?.draft_order;
    // Gövde beklenmedik geldiyse «açık» demek de yanlış olur → okunamadı.
    if (!t) return 'okunamadi';
    if (t.status === 'completed' || (t.order_id != null && t.order_id !== 0)) return 'tamam';
    return 'acik';
  } catch {
    return 'okunamadi';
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
