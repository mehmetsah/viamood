/**
 * #996135 · 9.6 (9B) — MUTABAKAT UYARI E-POSTASI (İÇ UYARI, saf şablon).
 *
 * ⚠️ MÜŞTERİYE GİTMEZ. Alıcı yalnız `ODEME_MUTABAKAT_UYARI_EPOSTA` ortam
 * değişkenindeki iç adres(ler)dir; adres KODA YAZILMAZ (Yunus'un şartı).
 *
 * ⚠️ NİÇİN `templates.ts`'E EKLENMEDİ: oradaki şablonlar müşteriye gider ve ortak
 * `wrap()` marka kabuğunu (logo, alt bilgi, abonelik çıkış iskeleti) kullanıyor.
 * Bu bir OPERASYON uyarısıdır; marka kabuğu gereksiz, üstelik «gövde yalnız açık
 * alan listesinden kurulur, `JSON.stringify` YOK» kapısını küçük ve okunur bir
 * dosyada ölçmek mümkün oluyor. Saf fonksiyon olma şartı korundu: DB yok, ağ yok.
 *
 * 🔒 GÖVDEDE ASLA BULUNMAZ (çivi kaynak metninden ölçüyor):
 *   kart no · BIN · son kullanma · CVV · kart sahibi · herhangi bir sağlayıcı jetonu
 *   (`saglayiciToken`, PayTR token, `hash_key`) · merchant/app secret · TC/vergi no ·
 *   tam adres · ham sağlayıcı JSON'u.
 * Gövde AÇIK ALAN LİSTESİNDEN kurulur — satır nesnesi hiçbir yerde toptan basılmaz.
 *
 * ⚠️ `metinSuz` BURADA KULLANILMAZ — ters anlaşılması kolay bir ayrıntı:
 * o fonksiyon bir LOG süzgeci (`kaynak-izi.ts:54`); telefon benzeri rakam dizilerini
 * `[numara]`, e-postaları `[e-posta]` yapıyor. Uyarı gövdesinde kullanılsa
 * OPERATÖRÜN İHTİYAÇ DUYDUĞU İKİ ALANI yok ederdi — elle sipariş açmanın anahtarı
 * tam olarak ad + telefon. Burada koruma yöntemi HTML KAÇIŞI (`kac`), süzme değil.
 */
import { env } from '@/lib/env';

/** Şablon adı — aynı zamanda `mail_log` üzerindeki özet-freni anahtarı. */
export const UYARI_SABLON = 'odeme-mutabakat-uyari';

export interface UyariSatiri {
  satir: {
    referans: string;
    saglayici: string;
    draftId: string | null;
    tutarKurus: bigint;
    tahsilKurus: bigint | null;
    taksit: number | null;
    durum: string;
    musteriAd: string | null;
    musteriTelefon: string | null;
    musteriEposta: string | null;
    sepetOzeti: string | null;
    createdAt: Date;
    tahsilAt: Date | null;
    uyariGonderildiAt: Date | null;
    uyariSayisi: number;
  };
  sebep?: string;
}

/** HTML kaçışı — ürün başlığı `<script>alert(1)</script>` olsa bile metin kalır. */
export function kac(d: string | null | undefined): string {
  return String(d ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Kuruş → «1.234,56 TL». Para hesabı tam sayı üzerinden, float yok. */
export function tl(k: bigint | null | undefined): string {
  if (k == null) return '—';
  const negatif = k < 0n;
  const mutlak = negatif ? -k : k;
  const lira = mutlak / 100n;
  const kur = mutlak % 100n;
  const liraMetin = lira.toLocaleString('tr-TR');
  return `${negatif ? '−' : ''}${liraMetin},${String(kur).padStart(2, '0')} TL`;
}

/** Europe/Istanbul — sunucu UTC'de koşuyor, operatör TR saatiyle bakıyor. */
export function zaman(d: Date | null | undefined): string {
  if (!d) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

/** Taslağın Shopify yönetici bağlantısı — operatörün tek tıkla açacağı yer. */
export function taslakBagi(draftId: string | null): string | null {
  const alan = (env as { SHOPIFY_STORE_DOMAIN?: string }).SHOPIFY_STORE_DOMAIN;
  if (!draftId || !alan) return null;
  return `https://${alan}/admin/draft_orders/${encodeURIComponent(draftId)}`;
}

function satirHtml(u: UyariSatiri): string {
  const s = u.satir;
  const bag = taslakBagi(s.draftId);
  const uyusmaz = s.tahsilKurus != null && s.tahsilKurus > 0n && s.tahsilKurus !== s.tutarKurus;
  const alanlar: Array<[string, string]> = [
    ['Referans', `<code>${kac(s.referans)}</code>`],
    ['Sağlayıcı', kac(s.saglayici)],
    ['Tutar (bizim)', kac(tl(s.tutarKurus))],
    // Tahsil YALNIZ farklıysa ayrı satır — aynıysa gürültü olurdu.
    ...(uyusmaz
      ? ([['⚠ Tahsil edilen', `<strong>${kac(tl(s.tahsilKurus))}</strong> (TUTAR UYUŞMUYOR)`]] as Array<[string, string]>)
      : []),
    ['Taksit', s.taksit == null ? '—' : String(s.taksit)],
    ['Tahsil zamanı', kac(zaman(s.tahsilAt))],
    ['Girişim zamanı', kac(zaman(s.createdAt))],
    ['Durum', `<code>${kac(s.durum)}</code>${u.sebep ? ` · ${kac(u.sebep)}` : ''}`],
    [
      'Taslak',
      bag
        ? `<a href="${kac(bag)}">#${kac(s.draftId)} — yönetimde aç</a>`
        : s.draftId
          ? `#${kac(s.draftId)} (mağaza alan adı tanımsız)`
          : '<strong>TASLAK YOK</strong>',
    ],
    ['Müşteri', kac(s.musteriAd) || '—'],
    ['Telefon', kac(s.musteriTelefon) || '—'],
    ['E-posta', kac(s.musteriEposta) || '—'],
    ['Sepet', kac(s.sepetOzeti) || '—'],
    [
      'Uyarı',
      s.uyariGonderildiAt
        ? `ilk: ${kac(zaman(s.uyariGonderildiAt))} · ${s.uyariSayisi + 1}. kez`
        : 'ilk kez',
    ],
  ];
  const govde = alanlar
    .map(
      ([k, v]) =>
        `<tr><td style="padding:3px 10px 3px 0;color:#5b6b7a;white-space:nowrap;vertical-align:top">${kac(k)}</td>` +
        `<td style="padding:3px 0;color:#10263D">${v}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" style="border-collapse:collapse;font:14px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:0 0 18px;padding:12px;background:#fafbfc;border:1px solid #e3e8ee;border-radius:6px;width:100%">${govde}</table>`;
}

function satirMetin(u: UyariSatiri): string {
  const s = u.satir;
  const bag = taslakBagi(s.draftId);
  const uyusmaz = s.tahsilKurus != null && s.tahsilKurus > 0n && s.tahsilKurus !== s.tutarKurus;
  return [
    `  Referans      : ${s.referans}`,
    `  Sağlayıcı     : ${s.saglayici}`,
    `  Tutar (bizim) : ${tl(s.tutarKurus)}`,
    ...(uyusmaz ? [`  ⚠ Tahsil      : ${tl(s.tahsilKurus)}  (TUTAR UYUŞMUYOR)`] : []),
    `  Taksit        : ${s.taksit == null ? '—' : s.taksit}`,
    `  Tahsil zamanı : ${zaman(s.tahsilAt)}`,
    `  Durum         : ${s.durum}${u.sebep ? ` · ${u.sebep}` : ''}`,
    `  Taslak        : ${bag ?? (s.draftId ? `#${s.draftId}` : 'TASLAK YOK')}`,
    `  Müşteri       : ${s.musteriAd ?? '—'} · ${s.musteriTelefon ?? '—'} · ${s.musteriEposta ?? '—'}`,
    `  Sepet         : ${s.sepetOzeti ?? '—'}`,
    // ⚠ HTML gövdesinde bu satır zaten vardı (:126); düz metinde EKSİKTİ ve
    // «bu kayıt ne kadardır açık» sorusu tam olarak SÜREN bloğunda sorulur
    // (10 Ara'da örnek gövde basılırken yakalandı). İki sürüm artık aynı alanları
    // taşıyor — düz metin bazı istemcilerde gösterilen TEK gövde.
    ...(s.uyariGonderildiAt
      ? [`  Uyarı         : ilk ${zaman(s.uyariGonderildiAt)} · ${s.uyariSayisi + 1}. kez`]
      : []),
  ].join('\n');
}

const NE_YAPILACAK_METIN = [
  '1) Taslağı yukarıdaki bağlantıdan aç ve siparişi ELLE tamamla (ödendi işaretle).',
  '2) Sağlayıcı panelinde referansı ara, tahsilatı ve tutarı DOĞRULA.',
  '3) Müşteriye ulaş: sipariş oluştu, TEKRAR ÖDEME ALINMAZ.',
];

/**
 * Uyarı maili. Saf fonksiyon — girdiden `{subject, html, text}` üretir.
 *
 * KONU bilerek kararlı, süzülebilir ve PII'SİZ: `mail_log.konu` sonsuza kalıyor
 * ve konu telefon bildiriminin önizlemesine düşüyor. Müşteri adı/telefonu konuya
 * GİRMEZ.
 */
export function mutabakatUyariMaili(g: {
  yeni: UyariSatiri[];
  suren: UyariSatiri[];
  ozet: { eskiFormAcildi: number; incelenmeli: number; tarandi: number };
  simdi: Date;
  azamiYeni?: number;
  azamiSuren?: number;
}): { subject: string; html: string; text: string } {
  const azamiYeni = g.azamiYeni ?? 50;
  const azamiSuren = g.azamiSuren ?? 200;
  const yeni = g.yeni.slice(0, azamiYeni);
  const yeniGizli = g.yeni.length - yeni.length;
  const suren = g.suren.slice(0, azamiSuren);
  const surenGizli = g.suren.length - suren.length;

  const toplamKurus = [...g.yeni, ...g.suren].reduce(
    (t, u) => t + (u.satir.tahsilKurus ?? u.satir.tutarKurus),
    0n,
  );

  const subject =
    `[VM-MUTABAKAT] ${g.yeni.length} yeni tahsilat siparişsiz · ` +
    `${g.yeni.length + g.suren.length} açık · ${tl(toplamKurus)}`;

  const blok = (baslik: string, aciklama: string, satirlar: UyariSatiri[], gizli: number) =>
    satirlar.length === 0 && gizli === 0
      ? ''
      : `<h2 style="font:600 16px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#10263D;margin:24px 0 4px">${kac(baslik)}</h2>` +
        `<p style="font:13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#5b6b7a;margin:0 0 12px">${kac(aciklama)}</p>` +
        satirlar.map(satirHtml).join('') +
        (gizli > 0
          ? `<p style="font:13px -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#5b6b7a">… ve <strong>${gizli}</strong> satır daha (e-posta sınırı).</p>`
          : '');

  const html =
    `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
    `<body style="margin:0;padding:20px;background:#fff">` +
    `<p style="font:600 18px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#b03030;margin:0 0 4px">` +
    `Ödeme mutabakatı: tahsil edilmiş ama siparişi olmayan kayıt(lar) var</p>` +
    `<p style="font:13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#5b6b7a;margin:0 0 8px">` +
    `${kac(zaman(g.simdi))} · taranan ${g.ozet.tarandi} satır · iç uyarı, müşteriye gönderilmedi</p>` +
    blok(
      '⛔ YENİ',
      'İlk kez uyarılıyor. Para çekilmiş, sipariş yok — elle açılması gerekiyor.',
      yeni,
      yeniGizli,
    ) +
    blok(
      '↻ SÜREN',
      'Daha önce uyarıldı, hâlâ kapanmadı. Kapandığında bu listeden kendiliğinden düşer.',
      suren,
      surenGizli,
    ) +
    (g.ozet.eskiFormAcildi > 0
      ? `<h2 style="font:600 16px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#10263D;margin:24px 0 4px">⚠ İNCELENMELİ</h2>` +
        `<p style="font:13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#5b6b7a;margin:0 0 12px">` +
        `<strong>${g.ozet.eskiFormAcildi}</strong> kayıtta ödeme formu açıldı ama sağlayıcı bildirimi HİÇ gelmedi ` +
        `(48 saatten eski). Tahsilat olup olmadığı bizim kayıtlarımızdan BİLİNMİYOR — sağlayıcı panelinden ` +
        `işlem raporuna bakılmalı. Satır bazında uyarı atılmadı, çünkü bilmiyoruz.</p>`
      : '') +
    `<h2 style="font:600 16px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#10263D;margin:24px 0 4px">Ne yapılacak</h2>` +
    `<ol style="font:14px/1.7 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#10263D;margin:0;padding-left:20px">` +
    NE_YAPILACAK_METIN.map((x) => `<li>${kac(x.replace(/^\d\)\s*/, ''))}</li>`).join('') +
    `</ol></body></html>`;

  const metinBlok = (baslik: string, satirlar: UyariSatiri[], gizli: number) =>
    satirlar.length === 0 && gizli === 0
      ? []
      : [
          '',
          `== ${baslik} ==`,
          ...satirlar.map((u) => `${satirMetin(u)}\n`),
          ...(gizli > 0 ? [`… ve ${gizli} satır daha (e-posta sınırı).`] : []),
        ];

  const text = [
    'ÖDEME MUTABAKATI — tahsil edilmiş ama siparişi olmayan kayıt(lar) var',
    `${zaman(g.simdi)} · taranan ${g.ozet.tarandi} satır · iç uyarı, müşteriye gönderilmedi`,
    ...metinBlok('YENİ (ilk kez uyarılıyor)', yeni, yeniGizli),
    ...metinBlok('SÜREN (kapanmadı)', suren, surenGizli),
    ...(g.ozet.eskiFormAcildi > 0
      ? [
          '',
          '== İNCELENMELİ ==',
          `  ${g.ozet.eskiFormAcildi} kayıtta form açıldı, sağlayıcı bildirimi hiç gelmedi (48 sa+).`,
          '  Tahsilat BİLİNMİYOR — sağlayıcı panelindeki işlem raporuna bakılmalı.',
        ]
      : []),
    '',
    '== NE YAPILACAK ==',
    ...NE_YAPILACAK_METIN.map((x) => `  ${x}`),
  ].join('\n');

  return { subject, html, text };
}
