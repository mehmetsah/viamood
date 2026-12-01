/**
 * #996130-SAAT — «1 SAAT KURALI» için SUNUCU tarafı: order-name ucu siparişin
 * YAŞINI (saniye) döndürüyor mu, doğru hesaplıyor mu, mevcut alanları bozuyor mu?
 *
 * KARAR (Yunus, 1 Ara): /pages/siparis-alindi, Meta Purchase ve GA4 purchase
 * olaylarını YALNIZ sipariş 1 saatten yeniyse göndersin. Yaş MÜŞTERİNİN TELEFON
 * SAATİNDEN hesaplanmayacak (saat yanlış olabilir) → tek doğruluk kaynağı sunucu.
 *
 * ÖLÇÜLEN DURUM: uç yalnız name/status_url/total/items döndürüyordu — yaş YOKTU.
 * Bu yüzden iki alan EKLENDİ (`olusturma`, `yas_sn`) ve havale/kapıda yolu için
 * ikinci bir kip (`?siparis=<sipariş no>`) açıldı: o yolda başarı sayfasına taslak
 * id'si değil SİPARİŞ NUMARASI geliyor ve bu uç onunla sorgulanamıyordu.
 *
 * NİÇİN KAYNAK OKUNUYOR: uç Shopify Admin API'ye çıkıyor; sunucuyu ayağa kaldırmak
 * yerine depodaki house pattern uygulanır (bkz. tests/halkode-callback-saglayici-hata
 * .test.ts): hesaplayan ifade kaynaktan SÖKÜLÜR ve gerçek değerlerle ÇALIŞTIRILIR.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// NOT: `src/**` çalışma kopyası CRLF (core.autocrlf=true; .gitattributes yalnız
// tema-yamalari/ ve tests/ için LF sabitler). Çok satırlı desenler CRLF'e takılıyordu
// (ilk koşuda suite toplanma anında patladı) → okurken LF'e normalleştiriyoruz.
const KAYNAK = readFileSync(
  path.resolve(__dirname, '../src/app/api/v1/payment/paytr/order-name/route.ts'),
  'utf8',
).replace(/\r\n/g, '\n');

/** Kaynaktaki `yasHesapla` tanımını söküp çalıştırır (JS'e indirgenmiş tip imzası). */
function yasHesapla(olusturma: string | null): number | null {
  const m = KAYNAK.match(/const yasHesapla =[\s\S]*?\n {2}\};/);
  expect(m, 'yasHesapla tanımı bulunamadı').toBeTruthy();
  const js = m![0]
    .replace('const yasHesapla = (olusturma?: string | null): number | null =>', 'function f(olusturma)')
    .replace(/\};$/, '}');
  // eslint-disable-next-line no-new-func
  return new Function(`${js} return f;`)()(olusturma) as number | null;
}

const once = (sn: number) => new Date(Date.now() - sn * 1000).toISOString();

describe('#996130-SAAT · yaş SUNUCUDA hesaplanıyor', () => {
  it('5 dk önce oluşan sipariş ≈ 300 sn', () => {
    const y = yasHesapla(once(300));
    expect(y).not.toBeNull();
    expect(Math.abs((y as number) - 300)).toBeLessThanOrEqual(2);
  });

  it('eşiğin iki yanı: 59 dk < 3600 ≤ 61 dk', () => {
    expect(yasHesapla(once(3540))! < 3600).toBe(true);
    expect(yasHesapla(once(3660))! > 3600).toBe(true);
  });

  it('2 gün önce ≈ 172800 sn', () => {
    expect(Math.abs(yasHesapla(once(172800))! - 172800)).toBeLessThanOrEqual(3);
  });

  it('tarih yoksa/geçersizse null döner — tema bunu BİLİNMİYOR sayıp olayı GÖNDERİR', () => {
    expect(yasHesapla(null)).toBeNull();
    expect(yasHesapla('')).toBeNull();
    expect(yasHesapla('bozuk-tarih')).toBeNull();
  });

  it('gelecek tarihli created_at negatif yaş vermez (0\'a kırpılır)', () => {
    expect(yasHesapla(new Date(Date.now() + 60_000).toISOString())).toBe(0);
  });

  it('hesap SUNUCU saatiyle: Date.now() kullanılıyor, istemciden parametre YOK', () => {
    const m = KAYNAK.match(/const yasHesapla =[\s\S]*?\n {2}\};/)![0];
    expect(m).toContain('Date.now()');
    expect(m).toContain("new Date(olusturma).getTime()");
    expect(m).not.toContain('searchParams');       // yaş istemciden ALINMIYOR
  });
});

describe('#996130-SAAT · `draft` kipi: mevcut alanlar BOZULMADI', () => {
  it('created_at Shopify sorgusuna eklendi', () => {
    expect(KAYNAK).toContain(
      '?fields=name,financial_status,order_status_url,total_price,line_items,created_at',
    );
  });

  it('yanıtta eski alanların HEPSİ duruyor + iki yeni alan', () => {
    const govde = KAYNAK.match(/completed: true,[\s\S]*?items: \(o\.line_items/)![0];
    for (const alan of ['name: o.name', 'status_url: o.order_status_url', 'total: o.total_price']) {
      expect(govde, `eski alan kayıp: ${alan}`).toContain(alan);
    }
    expect(govde).toContain('olusturma: o.created_at ?? null');
    expect(govde).toContain('yas_sn: yasHesapla(o.created_at)');
  });

  it('tamamlanmamış taslak yanıtı değişmedi ({ok:true, completed:false})', () => {
    expect(KAYNAK).toContain("{ ok: true, completed: false }");
  });
});

describe('#996130-SAAT · `siparis` kipi (havale / kapıda)', () => {
  /** Yalnız-yaş dalının döndürdüğü nesnenin ANAHTARLARI. */
  const yasDali = KAYNAK.match(/\/\/ ---- YALNIZ YAŞ kipi[\s\S]*?\n {2}\}\n/)![0];

  it('sipariş NUMARASIYLA sorguluyor (orders.json?name=…)', () => {
    expect(yasDali).toContain('orders.json');
    expect(yasDali).toContain('status=any');
    expect(yasDali).toContain('name=${encodeURIComponent(siparis)}');
  });

  it('YALNIZ yaş döner — kalem, tutar, durum linki, ad/soyad YOK', () => {
    expect(yasDali).toContain('yas_sn: yasHesapla(olusturma)');
    for (const yasak of ['items', 'total', 'status_url', 'line_items', 'email', 'customer', 'name:']) {
      expect(yasDali, `yalnız-yaş dalı ${yasak} döndürmemeli`).not.toContain(`${yasak} `);
    }
  });

  it('Shopify\'dan da yalnız üç alan çekiliyor (fields=id,name,created_at)', () => {
    expect(yasDali).toContain('fields=id,name,created_at');
  });

  it('hata/olmayan sipariş durumunda {ok:true} döner — tema BİLİNMİYOR sayar', () => {
    expect(yasDali).toContain('{ ok: true }');
  });

  it('baştaki # işareti temizleniyor (order_code "#1032" gelebilir)', () => {
    expect(KAYNAK).toContain(".trim().replace(/^#/, '')");
  });
});

describe('#996130-SAAT · parametre kapısı', () => {
  it('ikisi de geçersizse 422 (eski davranış korunur)', () => {
    const m = KAYNAK.match(/if \(!\/\^\\d\{5,20\}\$\/\.test\(draft\)[\s\S]*?\}\n/)![0];
    expect(m).toContain('siparis');
    expect(m).toContain("status: 422");
  });

  it('jeton yoksa yine 200 + {ok:false} (eski davranış)', () => {
    expect(KAYNAK).toContain("if (!token) return NextResponse.json({ ok: false }, { status: 200, headers });");
  });

  it('CORS başlıkları her yanıtta aynı helper\'dan geliyor', () => {
    expect(KAYNAK.split('headers }').length - 1).toBeGreaterThanOrEqual(4);
  });
});
