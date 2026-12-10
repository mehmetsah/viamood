/**
 * POST /api/v1/payment/paytr/callback   (PayTR "Bildirim URL")
 *
 * PayTR ödeme sonucunu server-to-server form-encoded POST eder.
 * Hash doğrulanır (merchant_oid+merchant_salt+status+total_amount). Geçerliyse:
 *   - status=success → merchant_oid'deki draft order id'si complete edilir (sipariş = ödendi)
 *   - her geçerli bildirimde DÜZ "OK" döner (yoksa PayTR tekrar tekrar dener)
 *
 * Bu URL PayTR mağaza panelinde "Bildirim URL" olarak ayarlanır.
 * Browser yönlendirmesi AYRI (merchant_ok_url / merchant_fail_url, initialize'da set edilir).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';
import { verifyPaytrCallback, parseDraftIdFromOid } from '@/lib/paytr/client';
import { getStore } from '@/lib/store';
import { taslakTamamlanincaIlDenetle } from '@/lib/shopify/adres-uyusmaz';
import { metaPurchaseArkaPlanda, taslaktanGirdi } from '@/lib/meta/capi-bagla';
import { completeNativeCardOrder } from '@/lib/store/native-create-order';
import { shopifyTaslakTamamMi } from '@/lib/odeme/taslak-ac';
import { girisimCallbackSonuc, girisimYutuldu, kurus } from '@/lib/odeme/girisim';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function completeDraftOrder(draftId: string): Promise<boolean> {
  const token = env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (!token) return false;
  try {
    const url = `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/draft_orders/${draftId}/complete.json`;
    const resp = await fetch(url, {
      method: 'PUT',
      headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_pending: false }), // ödendi (paid)
    });
    // Tamamlanırken Shopify ili posta kodundan yeniden yazabiliyor (#1164/#1169) — değiştiyse
    // logla + 'adres-uyusmaz' etiketi. Beklenmez, hata fırlatmaz: geri dönüşü geciktirmez.
    if (resp.ok) {
      resp
        .json()
        .then((j) => {
          // #994827 Meta CAPI Purchase — event_id 'via-pur-'+draftId (temanın `order`ı). PayTR
          // sunucu-sunucu çağırır: müşteri IP/UA'sı burada YOK, gönderilmez (uydurulmaz).
          metaPurchaseArkaPlanda(taslaktanGirdi(j, draftId));
          return taslakTamamlanincaIlDenetle(j, 'paytr');
        })
        .catch(() => {});
    }
    return resp.ok;
  } catch {
    return false;
  }
}

function okText(): NextResponse {
  return new NextResponse('OK', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function POST(req: NextRequest) {
  const p: Record<string, string> = {};
  try {
    const form = await req.formData();
    for (const [k, v] of form.entries()) p[k] = String(v);
  } catch {
    return new NextResponse('bad request', { status: 400 });
  }

  const merchantOid = p.merchant_oid || '';
  const status = p.status || '';
  const totalAmount = p.total_amount || '';
  const hash = p.hash || '';

  if (!(await verifyPaytrCallback(merchantOid, status, totalAmount, hash))) {
    // Hash tutmuyor → işleme alma (sahtecilik koruması). PayTR yeniden deneyebilir.
    console.error('[paytr/callback] bad hash — işlenmedi', { merchantOid, status });
    return new NextResponse('PAYTR notification failed: bad hash', { status: 400 });
  }

  // Hash geçerli → her durumda OK dön (PayTR retry döngüsü dursun).
  //
  // ⚠️ #996135 · 9.5 SINIRI — BU UÇ TARAYICIYI YÖNLENDİREMEZ.
  // PayTR'da sonuç sayfasının adresi `merchant_ok_url` olarak INITIALIZE anında
  // kurulur (`paytr/initialize:260-264`); burası sunucu-sunucu bildirimdir ve
  // müşterinin gideceği yeri artık değiştiremez. Halköde ve İyzico'da eklenen
  // `durum=siparis-bekliyor` kapısının PayTR karşılığı bu yüzden YOKTUR.
  // 9.1 sayesinde `draftId` artık hiç null olamaz (taslak yoksa jeton bile
  // alınmıyor); geriye kalan tek açık, complete'in başarısız olduğu durumdur ve
  // onu madde 9.6'nın (9B) mutabakatı yakalar. Buradaki tek iyileştirme: hata
  // ARTIK SESSİZ DEĞİL ve «zaten tamamlanmış» hâli yanlış alarm üretmiyor.
  if (status === 'success') {
    const draftId = parseDraftIdFromOid(merchantOid);
    let siparisHazir = false;
    if (draftId) {
      try {
        // native → RDS paid+komisyon; aksi → Shopify draft complete (ikisi de idempotent)
        if ((await getStore()).backend === 'native') {
          siparisHazir = await completeNativeCardOrder(draftId);
          if (siparisHazir) console.log('[paytr/callback] native sipariş tamamlandı', { merchantOid, draftId });
        } else {
          siparisHazir = await completeDraftOrder(draftId);
          if (siparisHazir) {
            console.log('[paytr/callback] Shopify draft complete', { merchantOid, draftId });
          } else {
            // İKİNCİ GÖRÜŞ: PayTR bildirimi İKİ KEZ gelebilir (biz OK dönene kadar
            // tekrar dener). İkinci çağrıda complete hata döner ama sipariş VARDIR.
            siparisHazir = await shopifyTaslakTamamMi('paytr', draftId);
            if (siparisHazir) {
              console.warn('[paytr/callback] complete hata döndü ama taslak ZATEN tamamlanmış', {
                merchantOid,
                draftId,
              });
            }
          }
        }
      } catch (e) {
        siparisHazir = false;
        console.error('[paytr/callback] tamamlama HATA verdi', {
          merchantOid,
          draftId,
          e: String(e).slice(0, 200),
        });
      }
    }
    if (!siparisHazir) {
      // Müşteri yine başarı sayfasına gidecek (yukarıdaki sınır). Bu satır, madde 9.6
      // mutabakatının ve elle kurtarmanın TEK dayanağıdır — sessiz kalmamalı.
      console.error('[paytr/callback] ⛔ PARA ÇEKİLDİ ama SİPARİŞ OLUŞMADI — elle kurtarılmalı', {
        merchantOid,
        draftId: draftId || '(yok)',
        totalAmount,
      });
    }
    // 📝 9.4 (9B) — PayTR'DA BU KAYIT YETKİLİ KAYNAKTIR (Yunus'un kararı, 9 Ara).
    // Buraya yalnız hash'i DOĞRULANMIŞ (`verifyPaytrCallback`) ve `status=success`
    // olan bildirimle gelinir; PayTR'ın ayrı bir durum sorgu ucu YAZILMAYACAK.
    // Mutabakat «tahsil edildi mi?» sorusunu bu satırın `tahsil_at`/`tahsil_kurus`
    // alanlarından cevaplar — belgelenmiş PayTR boşluğu (callback koştu, complete
    // düştü, müşteri yine «Siparişiniz Alındı» gördü) tam olarak böyle yakalanır.
    // ⚠ `total_amount` KURUŞ gelir ve eşitlik VARSAYILMAZ: `tutar_kurus` ile farklıysa
    // mutabakat `tutar-uyusmaz` sebebiyle uyarır.
    await girisimCallbackSonuc({
      saglayici: 'paytr',
      referans: merchantOid,
      draftId,
      odendi: true,
      siparisVar: siparisHazir,
      tahsilKurus: kurus(totalAmount),
      sonHata: siparisHazir ? null : 'siparis-olusmadi',
    }).catch(girisimYutuldu);
  } else {
    console.log('[paytr/callback] status!=success', { merchantOid, status });
    // 📝 9.4 (9B) — hash DOĞRULANDI ve PayTR «başarısız» dedi → satır kapanır.
    await girisimCallbackSonuc({
      saglayici: 'paytr', referans: merchantOid, odendi: false, siparisVar: false,
      sonHata: `paytr:status=${status}`,
    }).catch(girisimYutuldu);
  }
  return okText();
}

// PayTR bazı durumlarda test amaçlı GET atabilir
export async function GET() {
  return okText();
}
