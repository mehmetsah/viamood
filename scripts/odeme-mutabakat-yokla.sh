#!/bin/bash
# ViaMood ödeme mutabakatı cron çağırıcısı (#996135 · 9.6 / 9B).
#
# INTERNAL_API_KEY hiçbir zaman URL'de, crontab'da veya curl process argv'sinde
# taşınmaz: `--header @-` başlıkları STDIN'den okur (curl 7.55+).
# Kardeşi: scripts/eposta-akis-yokla.sh — aynı kalıp, aynı gerekçe.
#
# Kullanım:
#   bash scripts/odeme-mutabakat-yokla.sh            # gerçek koşu
#   bash scripts/odeme-mutabakat-yokla.sh --prova    # KURU koşu (hiçbir şey yazmaz)
set -eu
UYG_DIZIN="${UYG_DIZIN:-/var/www/viamood}"
ENV_DOSYA="$UYG_DIZIN/.env.production"
[ -f "$ENV_DOSYA" ] || { echo "ortam dosyası yok" >&2; exit 1; }
# shellcheck disable=SC1090
. "$ENV_DOSYA"
[ -n "${INTERNAL_API_KEY:-}" ] || { echo "cron yetki anahtarı tanımsız" >&2; exit 1; }
UC="${ODEME_MUTABAKAT_UC:-https://hesap.viamood.com.tr/api/cron/odeme-mutabakat}"
SORGU='?limit=100'
if [ "${1:-}" = '--prova' ]; then SORGU='?prova=1&limit=20'; fi
# -m 120: sağlayıcı sorguları sırayla koşuyor (çağrı başına 8 sn tavan) ve rota
# kendi içinde 90 sn duvar saati bütçesine sahip; 120 sn o bütçenin üstü.
printf 'Authorization: Bearer %s\n' "$INTERNAL_API_KEY" | curl -fsS -m 120 --header @- "$UC$SORGU"
