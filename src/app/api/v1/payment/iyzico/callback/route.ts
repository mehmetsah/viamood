/**
 * POST /api/v1/payment/iyzico/callback
 *
 * İyzico ödeme tamamlanınca buraya POST eder (token form-encoded).
 * Biz token ile ödeme durumunu retrieve eder:
 *   - SUCCESS → Shopify draft order'ı complete et (sipariş "ödendi") → teşekkür sayfası
 *   - FAILURE → hata sayfası
 *
 * Query: ?draft=<draft_order_id>
 */
import { NextResponse, type NextRequest } from 'next/server';
import { retrieveCheckoutForm } from '@/lib/iyzico/client';
import { env } from '@/lib/env';
import { getStore } from '@/lib/store';
import { taslakTamamlanincaIlDenetle } from '@/lib/shopify/adres-uyusmaz';
import { istemciBilgisi, metaPurchaseArkaPlanda, taslaktanGirdi, type Istemci } from '@/lib/meta/capi-bagla';
import { completeNativeCardOrder } from '@/lib/store/native-create-order';
import { shopifyTaslakTamamMi } from '@/lib/odeme/taslak-ac';
import { girisimCallbackSonuc, girisimYutuldu, tlKurus } from '@/lib/odeme/girisim';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STOREFRONT = env.STOREFRONT_URL;

async function completeDraftOrder(draftId: string, istemci: Istemci = {}): Promise<boolean> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return false;
  try {
    const url = `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${draftId}/complete.json`;
    const resp = await fetch(url, {
      method: 'PUT',
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json',
      },
      // payment_pending=false → sipariş "ödendi (paid)" olarak işaretlenir
      body: JSON.stringify({ payment_pending: false }),
    });
    // Tamamlanırken Shopify ili posta kodundan yeniden yazabiliyor (#1164/#1169) — değiştiyse
    // logla + 'adres-uyusmaz' etiketi. Beklenmez, hata fırlatmaz: geri dönüşü geciktirmez.
    if (resp.ok) {
      resp
        .json()
        .then((j) => {
          // #994827 Meta CAPI Purchase — event_id 'via-pur-'+draftId (temanın `order`ı). Jeton yoksa NO-OP.
          metaPurchaseArkaPlanda(taslaktanGirdi(j, draftId, istemci));
          return taslakTamamlanincaIlDenetle(j, 'iyzico');
        })
        .catch(() => {});
    }
    return resp.ok;
  } catch {
    return false;
  }
}

function redirectHtml(url: string): NextResponse {
  // İyzico iframe içinden POST geldiği için top-level redirect JS ile yapılır
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Yönlendiriliyor…</title></head>
<body style="font-family:sans-serif;text-align:center;padding:60px">
<p>Ödeme sonucu işleniyor, yönlendiriliyorsunuz…</p>
<script>window.top.location.href = ${JSON.stringify(url)};</script>
</body></html>`;
  return new NextResponse(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

export async function POST(req: NextRequest) {
  const draftId = req.nextUrl.searchParams.get('draft') || '';

  let token = '';
  try {
    const form = await req.formData();
    token = String(form.get('token') || '');
  } catch {
    // bazı durumlarda JSON gelebilir
    try {
      const j = (await req.json()) as { token?: string };
      token = j.token || '';
    } catch {
      /* ignore */
    }
  }

  if (!token) {
    return redirectHtml(`${STOREFRONT}/pages/odeme-hata?reason=no_token`);
  }

  try {
    const result = await retrieveCheckoutForm(token);

    if (result.paymentStatus === 'SUCCESS') {
      // Pending order'ı complete et (native → RDS paid+komisyon; aksi → Shopify draft complete)
      //
      // #996135 · 9.5 — SONUÇ ARTIK TAKİP EDİLİYOR. Eskiden dönüş değeri hiç
      // okunmuyordu (`:93-94`): complete başarısız olsa da müşteri «Siparişiniz
      // Alındı» görüyor, Purchase atılıyor, ortada sipariş olmuyordu.
      let siparisHazir = false;
      if (draftId) {
        try {
          if ((await getStore()).backend === 'native') {
            siparisHazir = await completeNativeCardOrder(draftId); // idempotent
          } else {
            siparisHazir = await completeDraftOrder(draftId, istemciBilgisi(req.headers));
            if (!siparisHazir) {
              // İKİNCİ GÖRÜŞ: taslak ZATEN tamamlanmış olabilir (İyzico callback'i iki
              // kez gelebilir / sayfa yenilendi). O hâlde sipariş VARDIR.
              siparisHazir = await shopifyTaslakTamamMi('iyzico', draftId);
              if (siparisHazir) {
                console.warn('[iyzico/callback] complete hata döndü ama taslak ZATEN tamamlanmış', { draftId });
              }
            }
          }
        } catch (e) {
          siparisHazir = false;
          console.error('[iyzico/callback] tamamlama HATA verdi', { draftId, e: String(e).slice(0, 200) });
        }
      }
      if (!siparisHazir) {
        console.error('[iyzico/callback] ⛔ PARA ÇEKİLDİ ama SİPARİŞ OLUŞMADI — elle kurtarılmalı', {
          draftId: draftId || '(yok)',
          paymentId: result.paymentId || '(yok)',
          paidPrice: result.paidPrice ?? '(yok)',
        });
      }
      // 📝 9.4 (9B) — SONUÇ KAYDI, yönlendirmeden ÖNCE.
      // ⚠ REFERANS YOK: İyzico callback'i `conversationId`'yi geri getirmiyor, bu
      // yüzden satır JETONLA eşlenir (initialize'da `saglayici_token`'a yazıldı);
      // jeton tutmazsa `(saglayici, draft_id)` ile EN YENİ satıra düşülür —
      // `odeme_girisimleri_saglayici_draft_idx` indeksinin varlık sebebi bu.
      // ⚠ TUTAR: `paidPrice` TL metni → `tlKurus` ile açık dönüşüm.
      await girisimCallbackSonuc({
        saglayici: 'iyzico',
        token,
        draftId: draftId || null,
        odendi: true,
        siparisVar: siparisHazir,
        tahsilKurus: tlKurus(result.paidPrice),
        sonHata: siparisHazir ? null : 'siparis-olusmadi',
      }).catch(girisimYutuldu);
      // #996130-A (madde 2): başarı sayfasına `yontem=kart&total=…` eklenir — Meta
      // Purchase ve GA4 purchase değeri bu parametreden okunuyor. `paidPrice`
      // İyzico'nun TAHSİL ETTİĞİ toplam (kargo dahil — src/lib/iyzico/client.ts:256);
      // gelmezse `total` HİÇ eklenmez.
      const cekilen = Number(result.paidPrice ?? NaN);
      // ⛔ 9.5 — `order` YALNIZ sipariş gerçekten oluştuysa eklenir. Tema hem Meta
      // Purchase'ı hem GA4 purchase'ı YALNIZ `order` varken atıyor, yani bu kapı
      // «sipariş yokken ciro sinyali gitmesin» kuralının tamamını sağlıyor.
      // BAŞARI YOLU DEĞİŞMEDİ: sipariş oluştuğunda URL bugünküyle birebir aynı.
      const okUrl =
        `${STOREFRONT}/pages/siparis-alindi` +
        `?pid=${encodeURIComponent(result.paymentId || '')}` +
        (siparisHazir && draftId ? `&order=${encodeURIComponent(draftId)}` : '&durum=siparis-bekliyor') +
        `&yontem=kart` +
        (Number.isFinite(cekilen) && cekilen > 0 ? `&total=${cekilen.toFixed(2)}` : '');
      return redirectHtml(okUrl);
    }

    // 📝 9.4 (9B) — İyzico ödemenin başarısız olduğunu bildirdi → satır kapanır.
    // (`retrieveCheckoutForm` throw ederse aşağıdaki `catch`'e düşer ve satır
    // BİLEREK yazılmaz: orada ödemenin olup olmadığı BİLİNMİYOR, mutabakat sorar.)
    await girisimCallbackSonuc({
      saglayici: 'iyzico', token, draftId: draftId || null,
      odendi: false, siparisVar: false, sonHata: `iyzico:${result.paymentStatus}`,
    }).catch(girisimYutuldu);

    // Ödeme başarısız
    return redirectHtml(
      `${STOREFRONT}/pages/odeme-hata?reason=payment_failed&status=${encodeURIComponent(result.paymentStatus)}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return redirectHtml(`${STOREFRONT}/pages/odeme-hata?reason=${encodeURIComponent(msg.slice(0, 60))}`);
  }
}

// GET — bazı İyzico setup'larında callback GET gelebilir
export async function GET(req: NextRequest) {
  return POST(req);
}
