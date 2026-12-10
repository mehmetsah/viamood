/**
 * GET|POST /api/v1/payment/halkode/callback   (Halköde return_url / cancel_url)
 *
 * Halköde 3D bitince TARAYICIYI buraya yönlendirir (query string ile; ölçüldü:
 * son adım `window.location.href = "<return_url>?order_no=…&hash_key=…"`).
 *
 * GÜVENLİK — üç kat, sırayla:
 *   1) hash_key ÇÖZÜLÜR (app_secret ile AES). Çözülmüyorsa → sahte/kurcalanmış, RED.
 *   2) hash içindeki invoice_id URL'deki invoice_id ile AYNI olmalı.
 *   3) SONUCA URL'DEKİ status_code'a BAKARAK KARAR VERİLMEZ — sunucu-sunucu
 *      /api/checkstatus çağrılır. Sipariş yalnız ORADAN "Completed" gelirse ödendi
 *      sayılır. (URL parametreleri istemciden geçtiği için tek başına delil değildir;
 *      hash da tutarı taşıdığı için tutar ayrıca checkstatus ile karşılaştırılır.)
 *
 * Başarılıysa: invoice_id'ye gömülü draft/pending sipariş complete edilir
 * (native → RDS paid+komisyon, aksi → Shopify draft complete) — PayTR callback'iyle
 * aynı davranış, aynı idempotanlık.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';
import { getStore } from '@/lib/store';
import { completeNativeCardOrder } from '@/lib/store/native-create-order';
import { taslakTamamlanincaIlDenetle } from '@/lib/shopify/adres-uyusmaz';
import { istemciBilgisi, metaPurchaseArkaPlanda, taslaktanGirdi, type Istemci } from '@/lib/meta/capi-bagla';
import { shopifyTaslakTamamMi } from '@/lib/odeme/taslak-ac';
import { girisimCallbackSonuc, girisimYutuldu, kurus } from '@/lib/odeme/girisim';
import {
  getToken,
  checkStatus,
  decodeHashKey,
  parseDraftIdFromInvoiceId,
  halkodeConfigured,
  halkodeAppSecret,
  odemeOrtami,
  HALKODE_STATUS,
} from '@/lib/halkode/client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STOREFRONT = env.STOREFRONT_URL;

/**
 * Sonuç sayfasına çıkış.
 *
 * 3D adımı artık SİTE İÇİ ÇERÇEVEDE açılıyor (Yunus kararı, 25 Eyl 2026). Banka bu uca
 * döndüğünde istek çerçevenin İÇİNDE olur; düz 303 verilirse müşteri sonuç sayfasını
 * çerçevenin içinde görür, yani çerçevede hapis kalır. Bu yüzden düz yönlendirme yerine
 * üç ayaklı bir çıkış sayfası dönülür — biri tutmazsa öteki tutar:
 *   1) window.top.location.replace  → üst pencereyi sonuç sayfasına taşır
 *   2) postMessage                  → ana sayfa (Halkode3DCerceve) yönlendirir
 *   3) <meta refresh> + görünür bağlantı → script çalışmazsa bile çıkış var
 * Çerçeve DIŞINDA da aynı sayfa çalışır: window.top === window.self olduğu için
 * doğrudan yönlendirir. Davranış değişmez, yalnız çerçeve durumu eklenir.
 */
function redirect(url: string): NextResponse {
  const guvenli = url.replace(/[<>"']/g, '');
  const js = JSON.stringify(guvenli);
  return new NextResponse(
    `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">` +
      `<meta http-equiv="refresh" content="0;url=${guvenli}">` +
      `<title>Yönlendiriliyor…</title></head>` +
      `<body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;color:#10263D">` +
      `<p>Ödeme sonucuna yönlendiriliyorsunuz…</p>` +
      `<p><a href="${guvenli}" target="_top">Devam etmek için tıklayın</a></p>` +
      `<script>(function(){var u=${js};` +
      `try{if(window.top&&window.top!==window.self){` +
      `try{window.parent.postMessage({vmHalkode:"sonuc",url:u},"*");}catch(e){}` +
      `window.top.location.replace(u);return;}}catch(e){` +
      `try{window.parent.postMessage({vmHalkode:"sonuc",url:u},"*");}catch(e2){}}` +
      `window.location.replace(u);})();</script></body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
function failPage(reason: string, invoiceId?: string): NextResponse {
  const q = new URLSearchParams({ reason: `halkode:${reason}` });
  if (invoiceId) q.set('ref', invoiceId);
  return redirect(`${STOREFRONT}/pages/odeme-hata?${q.toString()}`);
}

async function completeDraftOrder(draftId: string, istemci: Istemci = {}): Promise<boolean> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return false;
  try {
    const resp = await fetch(
      `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${draftId}/complete.json`,
      {
        method: 'PUT',
        headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_pending: false }), // ödendi
      },
    );
    // Tamamlanırken Shopify ili posta kodundan yeniden yazabiliyor (#1164/#1169) — değiştiyse
    // logla + 'adres-uyusmaz' etiketi. Beklenmez, hata fırlatmaz: geri dönüşü geciktirmez.
    if (resp.ok) {
      resp
        .json()
        .then((j) => {
          // #994827 Meta CAPI Purchase — event_id 'via-pur-'+draftId (temanın `order`ı). Jeton yoksa NO-OP.
          metaPurchaseArkaPlanda(taslaktanGirdi(j, draftId, istemci));
          return taslakTamamlanincaIlDenetle(j, 'halkode');
        })
        .catch(() => {});
    }
    return resp.ok;
  } catch {
    return false;
  }
}

/** Halköde hem GET (query) hem POST (form) ile dönebilir — ikisini de aynı yerde topla. */
async function collectParams(req: NextRequest): Promise<Record<string, string>> {
  const p: Record<string, string> = {};
  for (const [k, v] of new URL(req.url).searchParams) p[k] = v;
  if (req.method === 'POST') {
    try {
      const form = await req.formData();
      for (const [k, v] of form.entries()) p[k] = String(v);
    } catch {
      /* gövde yoksa query yeterli */
    }
  }
  return p;
}

async function handle(req: NextRequest): Promise<NextResponse> {
  // ⚠️ PARAMETRELER ÖNCE OKUNUR, yapılandırma kontrolü SONRA.
  //
  // Eskiden sıra tersti: `halkodeConfigured()` false olduğunda uç, invoice_id'yi
  // OKUMADAN çıkıyordu. 17 Eyl 2026'da tam bu dal yüzünden bir ödeme sessizce
  // kayboldu (deneme akışında): banka 10 TL çekip `status_code=100` ile döndü,
  // yapılandırma okunamadı, uç erken çıktı ve geriye TEK SATIR iz kalmadı —
  // işlem ancak nginx erişim kaydından bulunabildi.
  //
  // Artık hangi dala girilirse girilsin invoice_id ve bankanın status_code'u
  // günlüğe düşer. KART ALANI LOGLANMAZ (`credit_card_no` vb. bilerek yok).
  const p = await collectParams(req);
  const invoiceId = p.invoice_id || '';
  const hashKey = p.hash_key || '';

  // ÖLÇÜLDÜ (25 Eyl 2026, nginx access · 12:44:58 UTC): Halköde dönüşünde gelen alanlar
  //   invoice_id · status_code · error_code · status_description · transaction_type
  //   payment_status · payment_method · pos_bank · hash_key
  // `original_bank_error_code` DİYE BİR ALAN GELMİYOR. Kod onu okuduğu için günlükte
  // 60 satırda 2 kez `bankError: undefined` doğuyordu; sağlayıcının gerçek hatası
  // (status_code=13 · "The total of your items price … is not equal to …") hiç
  // görünmüyor, teşhis eden kişi eli boş kalıyordu.
  const saglayiciHata =
    p.original_bank_error_code || p.error_code || p.error || p.status_description || '';

  console.info('[halkode/callback-giris] dönüş alındı', {
    invoiceId: invoiceId || '(yok)',
    statusCode: p.status_code ?? '-',
    mdStatus: p.md_status ?? '-',
    orderNo: p.order_no ?? '-',
    bankaHata: saglayiciHata || '-',
    yontem: req.method,
  });

  // ⚠️ Ortam ÇEREZDEN DEĞİL ayar/kimlikten belirlenir: banka dönüşü farklı
  // origin'den geldiği için çerez taşınmaz (17 Eyl kök sebebi).
  const ortam = await odemeOrtami();

  if (!(await halkodeConfigured(ortam))) {
    // ⛔ EN TEHLİKELİ DAL: banka "ödendi" demiş olabilir ama doğrulayamıyoruz.
    console.error(
      '[halkode/callback] DOĞRULANAMADI · sebep=not_configured · ÖDEME ÇEKİLMİŞ OLABİLİR — ' +
        'bu invoice_id checkstatus ile ELLE sorgulanmalı',
      { invoiceId: invoiceId || '(yok)', statusCode: p.status_code ?? '-', mdStatus: p.md_status ?? '-' },
    );
    return failPage('not_configured', invoiceId);
  }

  if (!invoiceId || !hashKey) {
    console.error('[halkode/callback] eksik parametre', { hasInvoice: !!invoiceId, hasHash: !!hashKey });
    return failPage('missing_params', invoiceId);
  }

  // 1+2) İMZA — çözülüyor mu, invoice tutuyor mu
  // app_secret ayarlardan (yoksa env) — initialize ile AYNI kaynak olmalı, yoksa
  // imza hiçbir zaman tutmaz ve her ödeme 'bad_signature' ile düşer.
  const parts = decodeHashKey(hashKey, await halkodeAppSecret(ortam));
  if (!parts) {
    console.error('[halkode/callback] hash ÇÖZÜLEMEDİ — işlenmedi', { invoiceId });
    return failPage('bad_signature', invoiceId);
  }
  if (parts.invoiceId !== invoiceId) {
    console.error('[halkode/callback] hash invoice_id uyuşmuyor — işlenmedi', {
      invoiceId,
      hashInvoiceId: parts.invoiceId,
    });
    return failPage('invoice_mismatch', invoiceId);
  }

  // 3) SUNUCU-SUNUCU doğrulama — tek güven kaynağı
  const t = await getToken(ortam);
  if (!t.ok) {
    console.error('[halkode/callback] token alınamadı, sipariş TAMAMLANMADI', { invoiceId, error: t.error });
    return failPage('token_failed', invoiceId);
  }
  const st = await checkStatus(invoiceId, t.token, ortam);

  if (!st.ok) {
    console.log('[halkode/callback] ödeme başarısız', {
      invoiceId,
      statusCode: st.statusCode,
      description: st.description,
      urlStatusCode: p.status_code, // teşhis: URL ne diyordu
      mdStatus: p.md_status,
      bankError: saglayiciHata || '(sağlayıcı hata alanı boş geldi)',
    });
    // Müşteriye giden metin ayırt edici olmalı: durum kodu + invoice referansı.
    // "bilinmeyen hata" gören müşteri ne yapacağını bilmiyor, biz de sonraki vakayı
    // koda göre bulamıyoruz (25 Eyl şikâyetinin kaynağı tam buydu).
    const reason = st.statusCode === HALKODE_STATUS.ORDER_OR_PAYMENT_FAILED ? 'declined' : `status_${st.statusCode}`;
    // 📝 9.4 (9B) — ⚠ DÜZELTİLDİ 10 Ara, BAĞIMSIZ İNCELEME BULGUSU 3.
    // Burası eskiden KOŞULSUZ `odendi:false` yazıyordu ve yorumu «sunucu-sunucu
    // doğrulandı: ödeme olmamış» diyordu. DOĞRU DEĞİLDİ: bu dala `!st.ok` ile
    // gelinir ve `st.ok` YALNIZ `status_code===100 && transaction_status==='completed'`
    // iken true. `!st.ok`'un sebepleri arasında ödemeyle ilgisi olmayanlar var:
    //   · `postJson` JSON ayrıştıramazsa `status_code:-1` üretiyor
    //     (`halkode/client.ts:460-464`) → Halköde'nin HTML gövdeli 502/503'ü
    //   · 30 INVALID_CREDENTIALS · 31 TRANSACTION_NOT_FOUND · 32 INVALID_INVOICE
    //     · 68 HASH_MISMATCH  (hepsi pozitif kod)
    //   · 100 + `transaction_status='pending'`
    // Somut arıza: banka 3D'yi onaylar, PARA ÇEKİLİR, müşteri callback'e döner,
    // tam o anda checkstatus 502 verir → satır «ödeme olmadı» diye KAPANIR,
    // mutabakat `isNull(kapandi_at)` yüzünden ona bir daha BAKMAZ. Para gitti,
    // sipariş yok, uyarı yok — 29 Kas vakasının aynısı, üstelik iz silinmiş olarak.
    // Ayrıca tutarsızdı: mutabakat `statusCode<0`'ı bilerek `bilinmiyor` sayarken
    // callback aynı durumda satırı kapatıyordu, yani callback daha saldırgandı.
    // Artık KAPATMA yalnız BİLİNEN RET kanıtıyla; geri kalan her şeyde satır
    // `form-acildi`'de açık kalır ve mutabakat sağlayıcıdan sorar.
    const islemDurumu = String(
      (st.data as Record<string, unknown> | undefined)?.transaction_status ?? '',
    ).toLowerCase();
    const bilinenRet =
      st.statusCode === HALKODE_STATUS.ORDER_OR_PAYMENT_FAILED ||
      ['failed', 'declined', 'cancelled', 'canceled', 'error', 'refused'].includes(islemDurumu);
    if (bilinenRet) {
      await girisimCallbackSonuc({
        saglayici: 'halkode', referans: invoiceId, odendi: false, siparisVar: false,
        sonHata: `halkode:${reason}`,
      }).catch(girisimYutuldu);
    } else {
      // ⚠ KAPATMA YOK. Yalnız iz: satır açık kalır, mutabakat yargılar.
      console.error('[halkode/callback] durum BELİRSİZ — satır KAPATILMADI, mutabakata bırakıldı', {
        invoiceId, statusCode: st.statusCode, islemDurumu: islemDurumu || '(boş)',
      });
    }
    return failPage(reason, invoiceId);
  }

  // Tutar tutarlılığı: hash'teki tutar ile checkstatus'un tutarı aynı mı (kuruş bazında)
  const hashKurus = Math.round(parseFloat(parts.total) * 100);
  const apiKurus = Math.round(parseFloat(String(st.data.transaction_amount ?? st.data.product_price ?? '0')) * 100);
  if (Number.isFinite(hashKurus) && Number.isFinite(apiKurus) && apiKurus > 0 && hashKurus !== apiKurus) {
    console.error('[halkode/callback] TUTAR UYUŞMAZLIĞI — sipariş tamamlanmadı', { invoiceId, hashKurus, apiKurus });
    // 📝 9.4 (9B) — EN KÖTÜ SINIF: checkstatus «ödendi» dedi (bu kapıya yalnız
    // `st.ok` iken gelinir) ama tutar tutmadığı için sipariş TAMAMLANMADI.
    // Yani para çekilmiş, sipariş yok → satır `tahsil-siparis-yok`, KAPANMAZ,
    // mutabakat bunu uyarı listesine alır.
    await girisimCallbackSonuc({
      saglayici: 'halkode', referans: invoiceId, odendi: true, siparisVar: false,
      tahsilKurus: kurus(apiKurus), sonHata: 'tutar-uyusmaz',
    }).catch(girisimYutuldu);
    return failPage('amount_mismatch', invoiceId);
  }

  // Ödeme kesin → siparişi tamamla (idempotent)
  //
  // #996135 · 9.5 — SONUCU ARTIK TAKİP EDİYORUZ. Eskiden `done` yalnız loglanıyor,
  // akış her hâlükârda başarı sayfasına gidiyordu: para çekilmiş, sipariş yok,
  // müşteri «Siparişiniz Alındı» görüyordu (29 Kas 2026, 490,00 TL).
  const draftId = parseDraftIdFromInvoiceId(invoiceId);
  let siparisHazir = false;
  if (draftId) {
    try {
      if ((await getStore()).backend === 'native') {
        // Yerli depo zaten idempotent: sipariş `paid` ise `true` döner.
        siparisHazir = await completeNativeCardOrder(draftId);
        if (siparisHazir) console.log('[halkode/callback] native sipariş tamamlandı', { invoiceId, draftId });
        else console.error('[halkode/callback] native tamamlama BAŞARISIZ', { invoiceId, draftId });
      } else {
        siparisHazir = await completeDraftOrder(draftId, istemciBilgisi(req.headers));
        if (siparisHazir) {
          console.log('[halkode/callback] Shopify draft complete', { invoiceId, draftId });
        } else {
          // İKİNCİ GÖRÜŞ: taslak ZATEN tamamlanmış olabilir (sayfa yenilendi, callback
          // iki kez geldi) — o hâlde sipariş VARDIR ve «bekliyor» demek gerçek bir
          // satışı kaybettirirdi. Hata metnine değil taslağın kendisine bakılır.
          siparisHazir = await shopifyTaslakTamamMi('halkode', draftId);
          if (siparisHazir) {
            console.warn('[halkode/callback] complete hata döndü ama taslak ZATEN tamamlanmış', {
              invoiceId,
              draftId,
            });
          } else {
            console.error(
              '[halkode/callback] ⛔ PARA ÇEKİLDİ ama SİPARİŞ OLUŞMADI — elle kurtarılmalı',
              { invoiceId, draftId, cekilenKurus: apiKurus > 0 ? apiKurus : hashKurus },
            );
          }
        }
      }
    } catch (e) {
      siparisHazir = false;
      console.error('[halkode/callback] ⛔ PARA ÇEKİLDİ ama tamamlama HATA verdi — elle kurtarılmalı', {
        invoiceId,
        draftId,
        e: String(e).slice(0, 200),
      });
    }
  } else {
    // 9.1 sonrası bu dala GERÇEK ödeme düşemez (taslak yoksa 3D hiç başlamıyor).
    // Deneme akışı kendi ucunu kullanır (`halkode/test-callback`), buraya gelmez.
    // Yine de savunma: düşerse müşteriye «alındı» DENMEZ.
    console.error('[halkode/callback] ⛔ ödeme başarılı ama draftId YOK — elle kurtarılmalı', {
      invoiceId,
      cekilenKurus: apiKurus > 0 ? apiKurus : hashKurus,
    });
  }

  // 📝 9.4 (9B) — SONUÇ KAYDI, `siparisHazir` kararının YANINDA ve YÖNLENDİRMEDEN
  // ÖNCE. ⚠ Aşağıdaki yönlendirme bloğuna (9A) TEK BAYT dokunulmadı: `q.set('order')`
  // ve `durum=siparis-bekliyor` satırları bugünküyle birebir aynı.
  // Buraya yalnız ödeme DOĞRULANMIŞKEN gelinir (`st.ok` kapısı yukarıda), bu yüzden
  // `odendi: true`. `siparisVar` false ise satır KAPANMAZ → mutabakatın hedefi olur.
  await girisimCallbackSonuc({
    saglayici: 'halkode',
    referans: invoiceId,
    draftId,
    odendi: true,
    siparisVar: siparisHazir,
    tahsilKurus: kurus(apiKurus > 0 ? apiKurus : hashKurus),
    sonHata: siparisHazir ? null : 'siparis-olusmadi',
  }).catch(girisimYutuldu);

  const q = new URLSearchParams({ ref: invoiceId });
  // ⛔ 9.5 — `order` YALNIZ sipariş gerçekten oluştuysa eklenir.
  // Tema Meta Purchase'ı da GA4 purchase'ı da YALNIZ `order` varken atıyor
  // (`via-order-success.liquid`: GA4 `:268`, Meta `:346`), yani bu tek satır
  // «sipariş yokken ciro sinyali gitmesin» kuralının TAMAMINI sağlıyor.
  // BAŞARI YOLU DEĞİŞMEDİ: sipariş oluştuğunda parametre bugünküyle aynı.
  if (siparisHazir && draftId) q.set('order', draftId);
  else q.set('durum', 'siparis-bekliyor');
  // #996130-A (madde 2): Meta Purchase ve GA4 purchase DEĞERİ bu iki parametreden
  // okunuyor (sections/via-order-success.liquid). Kart yolunda ikisi de GELMİYORDU:
  // tema tutarı sipariş özeti ucundan beklemek zorunda kalıyordu ve o zincir
  // koptuğunda ciro sinyali hiç gitmiyordu — Meta'nın «value alanları tespit
  // edilemiyor» uyarısının ölçülen sebebi bu.
  // `total` = checkstatus'un döndürdüğü GERÇEKTEN ÇEKİLEN tutar (kuruş → TL, 2 hane);
  // yoksa hash'teki tutara düşülür. 0/geçersizse parametre HİÇ eklenmez; tema
  // geçersiz değerle Purchase atmaz (viaMetaPurchase'ın v <= 0 kapısı).
  q.set('yontem', 'kart');
  const cekilenKurus = apiKurus > 0 ? apiKurus : hashKurus;
  if (Number.isFinite(cekilenKurus) && cekilenKurus > 0) {
    q.set('total', (cekilenKurus / 100).toFixed(2));
  }
  return redirect(`${STOREFRONT}/pages/siparis-alindi?${q.toString()}`);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
