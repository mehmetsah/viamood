import type { PublicPaymentSettings } from '@/db/schema';
import { getStoreSettings } from '@/lib/settings/store';
import { halkodeOnizlemeOrtami } from '@/lib/halkode/preview';
import { CheckoutForm } from './CheckoutForm';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const settings = await getStoreSettings();

  // Gizli önizleme (yalnız ?halkode=1 çerezi olan kişi): kart gateway'i BU İSTEK için
  // Halköde kabul edilir. DB'deki ayarlar DEĞİŞMEZ — normal müşteri bugünkü akışı görür.
  // Test modu zorlanır; bu yoldan canlı POS'a gidilmesi mümkün değildir (client.ts cfg()).
  //
  // ⚠️ YALNIZ 'test' ÖNİZLEMESİ — 'canli' çerezi buraya BİLEREK geçmez. Geçseydi
  // canlı deneme linkini açan kişi sonra /odeme'ye uğradığında GERÇEK sipariş
  // akışını (draft + RDS kaydı) canlı POS'a bağlamış olurdu: küçük bir deneme
  // linki, farkında olmadan gerçek bir satış hattına dönüşürdü. Canlı deneme
  // kendi ayrı sayfasında kalır.
  const preview = (await halkodeOnizlemeOrtami()) === 'test';

  // ⚠️ İSTEMCİYE YALNIZ BEYAZ LİSTE GİDER — nesneyi olduğu gibi geçme.
  // CheckoutForm bir istemci bileşeni; buraya verilen her alan sayfanın RSC
  // yüküne serileşir ve giriş yapmamış herkes tarafından okunabilir hâle gelir.
  // 17 Eyl 2026'da tam bu yoldan PayTR mağaza anahtarı/salt'ı ve (kısa süre)
  // Halköde canlı kimlikleri açıkta kaldı — ölçülerek bulundu. Alanlar tek tek
  // yazılıyor ki yeni bir sır alanı eklendiğinde SESSİZCE sızmasın.
  const p = settings.payment;
  const payment: PublicPaymentSettings = {
    card_gateway: preview ? 'halkode' : p.card_gateway,
    iyzico_enabled: p.iyzico_enabled,
    paytr_enabled: p.paytr_enabled,
    halkode_enabled: preview ? true : p.halkode_enabled,
    havale_enabled: p.havale_enabled,
    cod_enabled: p.cod_enabled,
  };

  return (
    <div className="emp">
      <div className="emp-wrap" style={{ maxWidth: 960, paddingBlock: 'clamp(28px,4vw,48px)' }}>
        <h1 style={{ fontSize: 'clamp(1.5rem,2.6vw,2rem)', fontWeight: 700, margin: '0 0 24px', letterSpacing: '-.015em' }}>Ödeme</h1>
        <CheckoutForm payment={payment} />
      </div>
    </div>
  );
}
