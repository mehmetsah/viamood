#!/bin/bash
# Server-side deploy — git pull + build + restart
# Çalıştırma (sunucuda): cd /var/www/viamood && bash scripts/deploy.sh
# Local'den: ./scripts/push.sh (otomatik tetikler)
set -e

cd /var/www/viamood

# ──────────────────────────────────────────────────────────────────────────
# Ortak deploy kilidi — cron auto-deploy.sh ile ÇAKIŞMAYI önler.
# 1.9GB instance'ta iki eşzamanlı Next.js build OOM yapar → sshd boğulur, build yarıda kalır.
# auto-deploy.sh kilidi ZATEN tutuyorsa (DEPLOY_LOCK_HELD=1 geçirir) tekrar alma → deadlock yok.
# Manuel `bash scripts/deploy.sh`'ta ise kilidi al → cron build'iyle çakışmayı engelle.
# FD 9 re-exec'e miras kalır (lock korunur); flock yalnız ilk (re-exec öncesi) çağrıda alınır.
# ──────────────────────────────────────────────────────────────────────────
if [ -z "$DEPLOY_LOCK_HELD" ] && [ -z "$DEPLOY_REEXEC" ]; then
  # Kilit dosyası bilerek PAYLAŞILAN /tmp yolunda: iki süreç AYNI kilidi görmeli,
  # kullanıcıya özel yapmak kilidi işlevsiz bırakır. Ama `exec 9>` de açılamazsa
  # sessizce düşer — log tuzağının kardeşi. Açıkça söylenir ve ayrı kodla çıkılır.
  if ! exec 9>/tmp/viamood-autodeploy.lock 2>/dev/null; then
    echo "  ✗ KİLİT DOSYASI AÇILAMADI: /tmp/viamood-autodeploy.lock"
    echo "    sahip : $(stat -c '%U:%G %a' /tmp/viamood-autodeploy.lock 2>/dev/null || echo '(yok)')"
    echo "    koşan : $(id -un)"
    exit 4
  fi
  if ! flock -w 600 9; then echo "⚠ Başka bir deploy (cron) sürüyor — atlandı."; exit 1; fi
fi

# ──────────────────────────────────────────────────────────────────────────
# Self-update guard: deploy.sh kendini güncelliyor (git reset diskteki betiği değiştirir).
# Bash betiği byte-offset ile okuduğundan, pull sonrası ESKİ sürüm çalışmaya devam eder →
# yeni adımlar (migration vs.) atlanır. Çözüm: İLK çağrıda SADECE pull + YENİ deploy.sh re-exec.
# ──────────────────────────────────────────────────────────────────────────
if [ -z "$DEPLOY_REEXEC" ]; then
  OLD_COMMIT=$(git rev-parse --short HEAD)
  echo "▸ Git pull..."
  git fetch --quiet origin main
  git reset --hard origin/main --quiet
  exec env DEPLOY_REEXEC=1 DEPLOY_OLD_COMMIT="$OLD_COMMIT" bash scripts/deploy.sh
fi

# ── Buradan itibaren YENİ deploy.sh çalışıyor (re-exec sonrası) ──
OLD_COMMIT="${DEPLOY_OLD_COMMIT:-$(git rev-parse --short HEAD)}"
NEW_COMMIT=$(git rev-parse --short HEAD)

echo "════════════════════════════════════════════"
echo "  Via Mood — Production Deploy"
echo "  $(date +'%Y-%m-%d %H:%M:%S')"
echo "════════════════════════════════════════════"
echo "  $OLD_COMMIT → $NEW_COMMIT"

# package.json değiştiyse npm ci
if [ "$OLD_COMMIT" != "$NEW_COMMIT" ] && git diff --name-only "$OLD_COMMIT" "$NEW_COMMIT" 2>/dev/null | grep -q "^package\(-lock\)\?\.json$"; then
  echo ""
  echo "▸ package.json değişti — npm ci..."
  npm ci --legacy-peer-deps --no-audit --no-fund
fi

# Env (migration + build için)
set -a && source .env.production && set +a

# Journaled migration'lar (drizzle-kit migrate — meta/_journal.json'daki 0000-0005)
echo ""
echo "▸ Drizzle migrate (journaled)..."
npx drizzle-kit migrate || echo "  (drizzle-kit migrate uyarı/no-op)"

# Elle yazılan idempotent migration'lar (journal'da YOK — db:generate kırıktı, ekip elle yazıyor).
# HER deploy'da güvenle tekrar uygulanır (IF NOT EXISTS / DO-EXCEPTION guard). Build'den ÖNCE →
# yeni kod eksik kolona/tabloya düşmez.
#
# 🔴 30 EYL 2026 — ÖLÇÜLMÜŞ KUSUR: burada ELLE yazılmış bir liste vardı ve 0026_veri_silme'de
# bitiyordu. Sonradan eklenen ALTI göç (0006, 0007, 0027_mail_log, 0028_urun_sss,
# 0029_user_yetkileri, 0030_invite_tokens) listeye EKLENMEDİĞİ için HİÇ koşmadı ve
# koşmayacaktı. Bedeli ölçüldü: canlıda invite_tokens tablosu olmadığı için
# /auth/davet?token=... 500 döndü (#992334). Listenin KENDİSİ kusurun kaynağıydı —
# artık DİZİNDEN türetiliyor, elle güncelleme gerektirmiyor.
#
# ⛔ DIŞLANANLAR — bilerek, gerekçesiyle:
#   · MANUEL-A-SIKKI-user_role-enum.sql → "ALTER TYPE ... ADD VALUE" GERİ ALINAMAZ
#     (enum değeri silinemez). Onay bekliyor; otomatiğe ASLA girmez.
#   · 0000-0005 → drizzle-kit migrate zaten journal'dan uyguluyor; tek sahibi o olsun.
#   · 0007_shipping_rates → İDEMPOTENT DEĞİL. ÖLÇÜLDÜ (30 Eyl, yerel geçici DB'de iki kez
#     koşturarak): 2. koşuda `ERROR: type "shipping_rate_status" already exists` ile
#     DÜŞÜYOR — 4. satırdaki `CREATE TYPE ... AS ENUM` guard'sız ve PostgreSQL'de
#     `CREATE TYPE IF NOT EXISTS` YOK. Döngüye alınsaydı İLK deploy geçer, SONRAKİ HER
#     deploy bu satırda `exit 1` ile dururdu — yani listeyi açmak deploy'u topyekûn
#     kilitlerdi. Göç dosyasına DOKUNULMADI (başkasının göçü + prod'da uygulanmış olabilir);
#     otomatikten çıkarıldı, gerekirse elle koşulur.
ELLE_DISLANAN='MANUEL-A-SIKKI-user_role-enum'
IDEMPOTENT_DEGIL='0007_shipping_rates'
JOURNAL_ARALIGI='^000[0-5]_'

echo ""
echo "▸ Elle migration'lar (idempotent, DİZİNDEN türetiliyor)..."
KOSULAN=0
for f in $(ls drizzle/*.sql 2>/dev/null | sort -V); do
  m=$(basename "$f" .sql)
  if [ "$m" = "$ELLE_DISLANAN" ]; then
    echo "  ⊘ $m (DIŞLANDI: geri alınamaz enum göçü, onay bekliyor)"; continue
  fi
  if [ "$m" = "$IDEMPOTENT_DEGIL" ]; then
    echo "  ⊘ $m (DIŞLANDI: idempotent değil — guard'sız CREATE TYPE, 2. koşuda düşer)"; continue
  fi
  if echo "$m" | grep -qE "$JOURNAL_ARALIGI"; then
    echo "  ⊘ $m (drizzle-kit journal'ında, orada koşuyor)"; continue
  fi
  if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f"; then
    echo "  ✓ $m"; KOSULAN=$((KOSULAN+1))
  else
    echo "  ✗ $m FAİL"; exit 1
  fi
done

# SESSİZ ATLAMA OLMASIN: dizindeki her .sql ya koştu ya da AÇIKÇA dışlandı.
# Sayı tutmuyorsa deploy durmaz ama EKRANA BAĞIRIR — bir daha "listede yoktu" olmasın.
TOPLAM=$(ls drizzle/*.sql 2>/dev/null | wc -l | tr -d ' ')
BEKLENEN=$(ls drizzle/*.sql 2>/dev/null | xargs -n1 basename | sed 's/\.sql$//' \
  | grep -vE "$JOURNAL_ARALIGI" | grep -vx "$ELLE_DISLANAN" | grep -vx "$IDEMPOTENT_DEGIL" | wc -l | tr -d ' ')
echo "  → $KOSULAN göç koştu (beklenen $BEKLENEN · dizinde toplam $TOPLAM .sql)"
if [ "$KOSULAN" != "$BEKLENEN" ]; then
  echo "  ⚠️  UYARI: dizinde olup koşulmayan göç var — sessiz atlama şüphesi, kontrol et."
fi

# Tip kapısı — build'den ÖNCE. `next build` zaten tip denetimi yapar ama 129 sn sürer ve
# o süre boyunca .next ağacına dokunulmuş olur. `tsc --noEmit` aynı hatayı diske HİÇ
# dokunmadan yakalar; 25 Eyl'de canlıyı 502'ye düşüren hata tam buydu
# (route.ts:294 'son' is possibly 'undefined').
# Kapsam tsconfig.deploy.json: tests/ HARİÇ — `next build` de testleri derlemez, kapı
# build'den daha sıkı olursa deploy edilmeyen kod yüzünden yayın durur (ölçüldü: kök
# yapılandırmayla 11 hata, hepsi tests/ içinde).
# ─────────────────────────────────────────────────────────────────────────────
# LOG YOLU — 25 Eyl 2026'da ÜÇ SAAT KAYBETTİREN TUZAK BURADAYDI.
# Loglar sabit /tmp/viamood-*.log yollarına yazılıyordu. Makinede hem root hem
# ubuntu deploy koşturabiliyor; dosyayı ilk kim yaratırsa sahibi o oluyor (644).
# Sonra diğer kullanıcı `> /tmp/viamood-build.log` yazmaya kalkınca BASH KOMUTU
# HİÇ ÇALIŞTIRMIYOR — yönlendirme açılamadığı için doğrudan hata dalına giriyor.
# Ölçüldü: build.log root:root, ubuntu "Permission denied"; deploy 13 sn'de
# "BUILD FAİL" yazıyordu ama `npm run build` hiç koşmamıştı ve ekrana ÜÇ SAAT
# ÖNCEKİ bayat log basılıyordu. Hata gerçek değildi, ETİKETİ yanlıştı.
LOG_DIR="${LOG_DIR:-$HOME/.viamood-log}"
mkdir -p "$LOG_DIR" 2>/dev/null
TSC_LOG="$LOG_DIR/tsc.log"
BUILD_LOG="$LOG_DIR/build.log"

# Yazılabilirlik ÖNCEDEN sınanır: sessizce "build başarısız" demek yerine
# sorunun LOG olduğunu açıkça söyler ve AYRI çıkış koduyla (3) çıkar.
for _l in "$TSC_LOG" "$BUILD_LOG"; do
  if ! : > "$_l" 2>/dev/null; then
    echo "  ✗ BUILD LOGU AÇILAMADI: $_l"
    echo "    sahip : $(stat -c '%U:%G %a' "$_l" 2>/dev/null || echo '(dosya yok — dizin yazılamıyor)')"
    echo "    koşan : $(id -un) ($(id -u))"
    echo "    ÇÖZÜM : bu dosyayı silin ya da LOG_DIR=<yazılabilir-dizin> ile koşun."
    exit 3
  fi
done

echo ""
echo "▸ Tip denetimi (tsc --noEmit)..."
TSC_BAS=$(date +%s)
if ! npx tsc --noEmit -p tsconfig.deploy.json > "$TSC_LOG" 2>&1; then
  echo "  ✗ TİP HATASI — build'e hiç girilmedi, .next'e DOKUNULMADI ($(( $(date +%s) - TSC_BAS ))s)"
  grep -E 'error TS' "$TSC_LOG" | head -10
  exit 1
fi
echo "  ✓ Tip denetimi temiz ($(( $(date +%s) - TSC_BAS ))s)"

# Build
echo ""
echo "▸ Next.js build..."
# ÖLÇÜLMÜŞ ARIZA (25 Eyl 2026): build TS hatasıyla düştü, burada `exit 1` verildi ve
# YARIM KALAN .next öylece bırakıldı. Next build çıktı ağacını önce siler; çalışan pm2
# süreci silinmiş inode'da asılı kaldı (cwd=…/.next/standalone (deleted)) ve tüm istekler
# 502 almaya başladı. Kapı vardı, GERİ DÖNÜŞ yoktu.
#
# Yedek yöntemi `cp -al` (hardlink): 68 MB'lık ağacı saniyeler yerine anlık kopyalar ve
# disk yemez — dosya içerikleri paylaşılır, yalnız dizin girdileri çoğalır. Next build
# dosyaları SİLİP yeniden yazdığı için (üzerine yazmaz) hardlink'ler bozulmaz.
# `mv` seçilmedi: build sırasında .next yolu tümden kaybolur ve çalışan süreç lazy chunk
# okuyamaz. Hardlink'te orijinal yol build bitene kadar yerinde kalır.
YEDEK=".next.onceki-$(date +%H%M%S)"
if [ -d .next ]; then
  cp -al .next "$YEDEK" 2>/dev/null || cp -r .next "$YEDEK"
fi
# ── SAĞLIK ADRESİ — TEK KAYNAK (#991394) ─────────────────────────────────────
# ÖLÇÜLEN KUSUR (2 Eki 2026): rollback log satırı `http://localhost/api/health`
# kullanıyordu. O adres nginx'in VARSAYILAN sunucusuna gider ve uygulama sapasağlam
# olsa bile **404** döner (betiğin kendi notu da bunu söylüyor, aşağıdaki açıklama
# bloğuna bak). Yani bir deploy geri alındığında log'a yanlış teşhis düşüyordu —
# 25 Eyl'de kapatılan "yanlış hedefi ölçen kontrol" arızasının artığı.
#
# ⚠ DÜZELTME NEDEN BURAYA TAŞINDI: `SAGLIK_URL` eskiden build'den SONRA (197. satır
# civarı) tanımlıydı; rollback satırı ondan ÖNCE koşuyor. Oraya `$SAGLIK_URL` yazmak
# arızayı değiştirirdi, çözmezdi — boş adrese curl atardı. Tanım build'den ÖNCEye
# alındı; hem rollback hem sağlık kapısı AYNI değişkeni okuyor, kopya kalmadı.
#
# Port pm2 ortamından okunur; bulunamazsa 4001 (ölçülen canlı port).
# Port pm2 ortamından okunur; bulunamazsa 4001 (ölçülen canlı port).
SAGLIK_PORT="${PORT:-$(sudo -u ubuntu pm2 jlist 2>/dev/null | python3 -c "import json,sys
try:
    for p in json.load(sys.stdin):
        if p.get('name')=='viamood-web':
            print(p['pm2_env'].get('env',{}).get('PORT') or p['pm2_env'].get('PORT') or '')
except Exception: pass" 2>/dev/null)}"
SAGLIK_PORT="${SAGLIK_PORT:-4001}"
SAGLIK_URL="http://127.0.0.1:${SAGLIK_PORT}/api/health"

if ! NEXT_TELEMETRY_DISABLED=1 npm run build > "$BUILD_LOG" 2>&1; then
  echo "  ✗ BUILD FAİL — eski .next geri konuyor"
  tail -20 "$BUILD_LOG"
  if [ -d "$YEDEK" ]; then
    rm -rf .next && mv "$YEDEK" .next
    # Süreç yarım ağaçta asılı kalmasın diye sağlam .next ile yeniden bağlanır.
    NEXT_BUILD_ID="$(git rev-parse --short HEAD 2>/dev/null || echo bilinmiyor)" \
      pm2 restart viamood-web --update-env > /dev/null 2>&1
    sleep 3
    echo "  ↩ eski .next geri kondu · BUILD_ID=$(cat .next/BUILD_ID 2>/dev/null || echo YOK) · health=$(curl -s -o /dev/null -m 5 -w '%{http_code}' "$SAGLIK_URL")"
  else
    echo "  ⚠ geri konacak yedek YOK — .next hiç yoktu"
  fi
  exit 1
fi
rm -rf "$YEDEK"          # başarılı build: yedek birikmesin
echo "  ✓ Build OK"

# Standalone bundle'a static + public kopyala
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
cp .env.production .next/standalone/.env.production

# Gitignored credentials HTML'i (access-*.html) korumak için
# /var/www/viamood-extras/ persistent klasöründen kopyala
if [ -d /var/www/viamood-extras ]; then
  for f in /var/www/viamood-extras/access-*.html; do
    [ -f "$f" ] && cp "$f" public/ && cp "$f" .next/standalone/public/ && echo "  ✓ Restored: $(basename $f)"
  done
fi

echo ""
echo "▸ PM2 restart..."
# BUILD_ID — hangi commit canlıda, ÖLÇÜLEBİLİR olsun.
# ÖLÇÜLEN ARIZA (25 Eyl 2026): /api/health `buildId: null` dönüyordu; bu yüzden
# "main'de var ama canlıda yok" hâli günlerce görünmedi — merge kanıtı teslim
# kanıtı sanıldı. Commit SHA'yı pm2'ye --update-env ile geçiriyoruz; sağlık ucu
# zaten process.env.NEXT_BUILD_ID okuyor (health/route.ts:56).
# .env.production'a YAZILMIYOR: o dosya sır taşıyor, deploy'un ona dokunması istenmez.
NEXT_BUILD_ID="$(git rev-parse --short HEAD 2>/dev/null || echo bilinmiyor)" \
  pm2 restart viamood-web --update-env > /dev/null
sleep 2

# ÖLÇÜLDÜ (25 Eyl 2026): bu kapı SESSİZCE HİÇ ÇALIŞMIYORDU.
#   http://localhost/api/health            → 404   (nginx'in varsayılan sunucusu)
#   https://hesap.viamood.com.tr/api/health → 200   (uç ÇALIŞIYOR)
# `localhost` isteği uygulamanın sanal sunucusuna değil, varsayılan server bloğuna
# düşüyordu; uç sağlamken kapı 404 görüp `exit 1` veriyor, auto-deploy.sh ise
# deploy.sh'ın çıkış kodunu kontrol etmediği için log'a "deploy bitti" yazıyordu.
# Sessiz geçen sağlık kapısı, olmayan kapıdan kötüdür: deploy "başarılı" derken
# site ölü olabilirdi. Artık DOĞRUDAN uygulama portuna soruluyor.
# Sağlık adresi YUKARIDA, build'den ÖNCE kuruldu (#991394) — rollback yolu da
# aynı değişkeni kullanıyor; iki yerde ayrı adres yazılmasın diye tek kaynak.
STATUS=$(curl -s -o /dev/null -m 10 -w "%{http_code}" "$SAGLIK_URL")
if [ "$STATUS" = "200" ]; then
  echo "  ✓ Health: $STATUS ($SAGLIK_URL)"
else
  echo "  ✗ Health: $STATUS ($SAGLIK_URL) — deploy BAŞARISIZ sayılıyor"
  pm2 logs viamood-web --lines 10 --nostream
  exit 1
fi

# hesap.viamood.com.tr SSL kurulumu (idempotent, best-effort — deploy'u asla bozmaz)
bash scripts/hesap-ssl.sh || echo "  (hesap-ssl adımı atlandı)"

# E-posta akışı kurulumu (#994057) — AYNI KALIP: idempotent, best-effort.
# Bayrağı/cron'u yoksa kurar, varsa dokunmaz; sonunda kuru koşuyu log'a yazar.
# SSH'sız tek yol: prod'un 22'si kapalı ama auto-deploy.sh 2 dk'da bir bu betiği
# origin/main'den çekip koşuyor (kanıt: push sonrası /api/health buildId eşitlendi).
bash scripts/eposta-akis-kur.sh || echo "  (eposta-akis kurulum adımı atlandı)"

# Ödeme mutabakatı kurulumu (#996135 · 9.6 / 9B) — AYNI KALIP: idempotent, best-effort.
# ÜÇ ortam satırını (iki bayrak KAPALI + iç uyarı adresi) ve günlük crontab satırını
# yoksa kurar, varsa DOKUNMAZ; sonunda kuru koşuyu log'a yazar. Ortam dosyasına
# dokunmanın TEK yolu bu betiktir (Yunus, 10 Ara) — elle kalan iş yalnız bayrakları
# 1 yapmak + pm2 restart.
bash scripts/odeme-mutabakat-kur.sh || echo "  (odeme-mutabakat kurulum adımı atlandı)"

# Onaylı tek seferlik içerik işleri (#994831 SSS ilk 20 · #994995 iç not temizliği) — AYNI KALIP:
# damga varsa dokunmaz; yoksa KURU → (temizse) UYGULA → damga. Ayrıntı: scripts/_damgali-kur.sh.
bash scripts/sss-ilk-20-kur.sh || echo "  (sss-ilk-20 adımı atlandı)"
bash scripts/aciklama-ic-not-kur.sh || echo "  (aciklama-ic-not adımı atlandı)"
bash scripts/sss-dalga2-kur.sh || echo "  (sss-dalga2 adımı atlandı)"
bash scripts/aciklama-ic-baslik-kur.sh || echo "  (aciklama-ic-baslik adımı atlandı)"
bash scripts/sss-dalga3-kur.sh || echo "  (sss-dalga3 adımı atlandı)"
bash scripts/aciklama-baslik-tekrar-kur.sh || echo "  (aciklama-baslik-tekrar adımı atlandı)"
bash scripts/sss-dalga4-kur.sh || echo "  (sss-dalga4 adımı atlandı)"
bash scripts/aciklama-pazar-blok-kur.sh || echo "  (aciklama-pazar-blok adımı atlandı)"
bash scripts/aciklama-baslik-tekrar-2-kur.sh || echo "  (aciklama-baslik-tekrar-2 adımı atlandı)"
bash scripts/sss-dalga5-kur.sh || echo "  (sss-dalga5 adımı atlandı)"
bash scripts/aciklama-pazar-blok-2-kur.sh || echo "  (aciklama-pazar-blok-2 adımı atlandı)"
bash scripts/aciklama-bas-blok-kur.sh || echo "  (aciklama-bas-blok adımı atlandı)"
bash scripts/sss-dalga7-kur.sh || echo "  (sss-dalga7 adımı atlandı)"
bash scripts/aciklama-duzeltme-kur.sh || echo "  (aciklama-duzeltme adımı atlandı)"
bash scripts/aciklama-pilot-kur.sh || echo "  (aciklama-pilot adımı atlandı)"
bash scripts/aciklama-dalga2-kur.sh || echo "  (aciklama-dalga2 adımı atlandı)"
bash scripts/aciklama-degistir-kur.sh || echo "  (aciklama-degistir adımı atlandı)"
bash scripts/aciklama-kalan-kur.sh || echo "  (aciklama-kalan adımı atlandı)"
bash scripts/aciklama-jada-olcu-kur.sh || echo "  (aciklama-jada-olcu adımı atlandı)"
bash scripts/sss-dalga8-kur.sh || echo "  (sss-dalga8 adımı atlandı)"
bash scripts/sss-jada-boyut-kur.sh || echo "  (sss-jada-boyut adımı atlandı)"
bash scripts/sss-iade-dusur-kur.sh || echo "  (sss-iade-dusur adımı atlandı)"
bash scripts/sss-dalga9-kur.sh || echo "  (sss-dalga9 adımı atlandı)"
bash scripts/sss-yer-tutucu-dusur-kur.sh || echo "  (sss-yer-tutucu-dusur adımı atlandı)"
bash scripts/aciklama-yer-tutucu-kur.sh || echo "  (aciklama-yer-tutucu adımı atlandı)"
bash scripts/gorsel-bag-coz-kur.sh || echo "  (gorsel-bag-coz adımı atlandı)"
bash scripts/gorsel-bag-coz-sanrio-kur.sh || echo "  (gorsel-bag-coz-sanrio adımı atlandı)"
bash scripts/aciklama-dalga10-kur.sh || echo "  (aciklama-dalga10 adımı atlandı)"

echo ""
echo "════════════════════════════════════════════"
echo "  ✓ Deploy tamam: $OLD_COMMIT → $NEW_COMMIT"
echo "════════════════════════════════════════════"
