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
      if (draftId) {
        if ((await getStore()).backend === 'native') await completeNativeCardOrder(draftId);
        else await completeDraftOrder(draftId, istemciBilgisi(req.headers));
      }
      // #996130-A (madde 2): başarı sayfasına `yontem=kart&total=…` eklenir — Meta
      // Purchase ve GA4 purchase değeri bu parametreden okunuyor. `paidPrice`
      // İyzico'nun TAHSİL ETTİĞİ toplam (kargo dahil — src/lib/iyzico/client.ts:256);
      // gelmezse `total` HİÇ eklenmez.
      const cekilen = Number(result.paidPrice ?? NaN);
      const okUrl =
        `${STOREFRONT}/pages/siparis-alindi` +
        `?pid=${encodeURIComponent(result.paymentId || '')}` +
        (draftId ? `&order=${encodeURIComponent(draftId)}` : '') +
        `&yontem=kart` +
        (Number.isFinite(cekilen) && cekilen > 0 ? `&total=${cekilen.toFixed(2)}` : '');
      return redirectHtml(okUrl);
    }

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
