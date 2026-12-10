#!/bin/bash
# ÖDEME MUTABAKATI — SUNUCU TARAFI KURULUM (#996135 · 9.6 / 9B, 10 Ara 2026)
#
# NEDEN BU DOSYA VAR: prod'a SSH ile ulaşılamıyor (22 kapalı, kasada erişim kaydı
# yok — raporlar/994057-kasa-ssh-prod-20261016.md). Buna karşılık `auto-deploy.sh`
# sunucuda crontab ile 2 dk'da bir koşuyor ve origin/main'i kendiliğinden deploy
# ediyor. Yani SSH'sız tek yol, zaten güvenilen deploy borusuna idempotent bir adım
# eklemek. Kardeşi: scripts/eposta-akis-kur.sh (birebir aynı kalıp).
#
# ⚠ ORTAM DOSYASINA DOKUNMANIN **TEK YOLU** BU BETİKTİR (Yunus, 10 Ara):
#   Önceki tasarımda e-posta değişkenini hem bu betik hem elle bir adım ekliyordu —
#   çelişkiydi. Artık ÜÇ SATIRI DA yalnız burası ekler. Elle kalan tek iş
#   bayrakları 1 yapmak + pm2 restart.
#
# ÜÇ ADIM — HEPSİ İDEMPOTENT, hiçbiri deploy'u düşürmez (best-effort; çağıran
# `|| echo` ile sarar, `eposta-akis-kur.sh` ile aynı kalıp):
#   1) .env.production'a ÜÇ satırı YOKSA ekler / VARSA DOKUNMAZ:
#        ODEME_MUTABAKAT_AKTIF=0          (1. evre: uyarı — KAPALI)
#        ODEME_VERI_TEMIZLE_AKTIF=0       (2. evre: saklama — KAPALI)
#        ODEME_MUTABAKAT_UYARI_EPOSTA=…   (iç uyarı adresi)
#   2) crontab'a günlük çağırıcıyı YOKSA ekler (varsa tekrar eklemez).
#   3) Kuru koşu (--prova) ile ucu yoklar ve SONUCU LOG'A yazar.
#
# ⚠ .env.production'A DOKUNMA GERİLİMİ — bilerek ve dar: deploy.sh'ın kendi notu
#   "o dosya sır taşıyor, deploy'un ona dokunması istenmez" diyor. Buradaki dokunuş
#   o kuralı GEVŞETMEZ:
#   · yalnız EKLER, var olan hiçbir satırı değiştirmez/silmez,
#   · dosyanın zaman damgalı YEDEĞİNİ önce alır (alamazsa HİÇ DOKUNMAZ),
#   · eklediği üç değer SIR DEĞİL: iki açma/kapama bayrağı + bir İÇ uyarı adresi.
#   Bayrağı açan satırı `1` yapar; betik varsa dokunmadığı için kararı EZMEZ.
#
# ⚠ ANAHTAR URL'YE / CRON'A / argv'YE GİRMEZ: yoklama betiği Authorization
#   başlığını stdin üzerinden curl'a verir.
set -u

UYG_DIZIN="${UYG_DIZIN:-/var/www/viamood}"
ENV_DOSYA="$UYG_DIZIN/.env.production"
UC="${ODEME_MUTABAKAT_UC:-https://hesap.viamood.com.tr/api/cron/odeme-mutabakat}"
UYARI_EPOSTA="${ODEME_MUTABAKAT_UYARI_EPOSTA_VARSAYILAN:-info@viamood.com}"
LOG_DIR="${LOG_DIR:-$HOME/.viamood-log}"
mkdir -p "$LOG_DIR" 2>/dev/null
LOG="$LOG_DIR/odeme-mutabakat-kur.log"
yaz() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG"; echo "  $*"; }

[ -f "$ENV_DOSYA" ] || { yaz "⚠ $ENV_DOSYA yok — kurulum atlandı"; exit 0; }

# ── 1) ÜÇ SATIR: yoksa ekle, VARSA DOKUNMA ─────────────────────────────────
# Yedek YALNIZ BİR KEZ alınır (eklenecek bir şey varsa) — her deploy'da yeni
# yedek dosyası üretip dizini şişirmesin.
YEDEK_ALINDI=0
yedekle() {
  [ "$YEDEK_ALINDI" = '1' ] && return 0
  if cp -p "$ENV_DOSYA" "$ENV_DOSYA.yedek-$(date +%Y%m%d-%H%M%S)" 2>/dev/null; then
    YEDEK_ALINDI=1
    yaz "✓ yedek alındı: $(basename "$ENV_DOSYA").yedek-*"
    return 0
  fi
  yaz "⛔ yedek alınamadı — ortam dosyasına DOKUNULMADI"
  return 1
}

satir_ekle() {
  local ad="$1" deger="$2" not="$3"
  if grep -qE "^[[:space:]]*${ad}=" "$ENV_DOSYA"; then
    yaz "✓ $ad zaten tanımlı — dokunulmadı (sahibin kararı korunur)"
    return 0
  fi
  yedekle || return 1
  printf '\n# %s\n%s=%s\n' "$not" "$ad" "$deger" >> "$ENV_DOSYA" \
    && yaz "✓ $ad=$deger EKLENDİ" || yaz "⛔ $ad eklenemedi"
}

satir_ekle ODEME_MUTABAKAT_AKTIF 0 \
  '#996135 9.6 — 1. evre (mutabakat + uyarı e-postası). Açık onaydan sonra elle 1 yapılır; varsayılan KAPALI'
satir_ekle ODEME_VERI_TEMIZLE_AKTIF 0 \
  '#996135 9B.4 — 2. evre (saklama süresi / anonimleştirme). Ayrı bayrak: uyarıyı kapatmak yasal yükümlülüğü durdurmamalı'
satir_ekle ODEME_MUTABAKAT_UYARI_EPOSTA "$UYARI_EPOSTA" \
  '#996135 9.6 — İÇ uyarı alıcısı (müşteriye gitmez). Adres koda yazılmaz, yalnız burada durur'

# ── 2) ÇAĞIRICI: günlük crontab satırı, yoksa ekle ─────────────────────────
# 03:10 — gece trafiği en düşük, sağlayıcı sorguları sıraya girebilir.
# Mevcut diğer cron'lara DOKUNMAZ, yalnız bu işin satırını arar.
CRON_SATIR="10 3 * * * UYG_DIZIN=\"$UYG_DIZIN\" ODEME_MUTABAKAT_UC=\"$UC\" bash \"$UYG_DIZIN/scripts/odeme-mutabakat-yokla.sh\" >> \"$LOG_DIR/odeme-mutabakat.log\" 2>&1"
MEVCUT="$(crontab -l 2>/dev/null || true)"
if printf '%s\n' "$MEVCUT" | grep -Fq 'scripts/odeme-mutabakat-yokla.sh'; then
  yaz "✓ mutabakat çağırıcısı zaten var"
else
  { [ -z "$MEVCUT" ] || printf '%s\n' "$MEVCUT"; printf '%s\n' "$CRON_SATIR"; } | crontab - \
    && yaz "✓ günlük çağırıcı kuruldu (03:10)" || yaz "⛔ crontab yazılamadı"
fi

# ── 3) CANLILIK YOKLAMASI — `--prova` DEĞİL ────────────────────────────────
# ⚠ DÜZELTİLDİ 10 Ara, BAĞIMSIZ İNCELEME BULGUSU 8. Burada eskiden `--prova`
# çağrılıyordu. `?prova=1` bayrakları GEÇERSİZ KILIYOR (route.ts: `aktif || prova`)
# ve kuru koşunun AMACI gereği sağlayıcı + Shopify okumalarını GERÇEKTEN yapıyor.
# Bu betik ise `deploy.sh`'tan HER DEPLOY'da koşuyor ve auto-deploy 2 dakikada bir
# origin/main'i izliyor. Sonuç: `ODEME_MUTABAKAT_AKTIF=0` iken bile her deploy
# canlı Halköde `getToken` + checkstatus ve Shopify taslak okumaları üretiyordu —
# yani «bayrak kapalıyken sıfır sağlayıcı çağrısı» şartı pratikte HİÇ geçerli
# değildi (9B.5 kapı kuralı).
# Kurulumun doğrulaması gereken şey sağlayıcı değil ZİNCİR: uç ayakta mı, yetki
# geçiyor mu, crontab'ın çağıracağı adres doğru mu. Bayraksız çağrı tam olarak
# bunu ölçer ve `{aktif:false}` dönüp SIFIR sağlayıcı çağrısı yapar.
# Gerçek kuru koşu BİLİNÇLİ bir elle adımdır (9B.8 adım 3).
if [ -f "$UYG_DIZIN/scripts/odeme-mutabakat-yokla.sh" ]; then
  YANIT="$(UYG_DIZIN="$UYG_DIZIN" ODEME_MUTABAKAT_UC="$UC" bash "$UYG_DIZIN/scripts/odeme-mutabakat-yokla.sh" 2>/dev/null | head -c 600)"
  yaz "canlılık yanıtı: ${YANIT:-(yanıt yok)}"
else
  yaz "⚠ yoklama betiği henüz yok — canlılık yoklaması atlandı"
fi
exit 0
