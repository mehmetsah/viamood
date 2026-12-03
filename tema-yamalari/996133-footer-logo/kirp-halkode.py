# -*- coding: utf-8 -*-
"""#996133 · Halkode logosunun KENAR BOSLUGUNU KIRPAR ve footer olcusune olcekler.

KAYNAK: C:\\Projeler\\viamood-notlar\\kaynak\\halkode.png
  Yunus'un verdigi C:\\Users\\Y\\Downloads\\halkode.png dosyasinin KOPYASI (3 Ara).
  Bu betik artik YALNIZ bu kopyayi okur; Downloads'a hic bakmaz.
  Kopya da yalnizca OKUNUR, degistirilmez.

OLCULDU (3 Ara): kaynak RGBA ve icerigin DISI ZATEN SAYDAM (kose alfa 0, alfa
dagiliminin %96'si 0). Bu yuzden BEYAZ ZEMIN EKLENMEZ — cikti SAYDAM kalir.
(Ilk surum beyaz zemin basiyordu; Yunus 3 Ara'da «beyaz zeminler kalksin» dedi.)

Sinir kutusu PIKSEL PIKSEL olculur, sabit sayi YAZILMAZ:
  «bos» piksel = saydam (alpha < ESIK_A) VEYA beyaza yakin ve yari saydam
Cikti: YENI/via-pay-halkode.png — RGBA, saydam zemin, HEDEF_Y yuksekliginde.
Logonun MUREKKEBI kutunun tamamini doldurur (kirpma sonrasi pay yok) — cip
icindeki gorsel yukseklik hesabi buna dayaniyor.
"""
import hashlib
import io
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

KAYNAK = os.path.join('C:' + os.sep, 'Projeler', 'viamood-notlar', 'kaynak', 'halkode.png')
KOK = os.path.dirname(os.path.abspath(__file__))
CIKTI = os.path.join(KOK, 'YENI', 'via-pay-halkode.png')
ESIK_A = 16        # bundan saydamsa bos
ESIK_B = 245       # uc kanali da bundan aciksa (ve opak degilse) bos
HEDEF_Y = 72       # ekranda ~24px -> 3x (retina)


def kutu(im):
    """Icerik sinir kutusu — satir/sutun tarayarak."""
    px = im.load()
    g, y = im.size
    sol, sag, ust, alt = g, -1, y, -1
    for j in range(y):
        for i in range(g):
            r, ye, m, a = px[i, j]
            bos = (a < ESIK_A) or (a < 255 and min(r, ye, m) > ESIK_B)
            if not bos:
                if i < sol: sol = i
                if i > sag: sag = i
                if j < ust: ust = j
                if j > alt: alt = j
    if sag < 0:
        raise SystemExit('DUR: gorselde icerik bulunamadi')
    return sol, ust, sag, alt


def main():
    if not os.path.exists(KAYNAK):
        raise SystemExit('DUR: kaynak kopya yok: %s' % KAYNAK)
    im = Image.open(KAYNAK)
    print('kaynak    : %s' % KAYNAK)
    print('  boyut   : %dx%d  kip=%s  bayt=%d' % (im.width, im.height, im.mode, os.path.getsize(KAYNAK)))
    im = im.convert('RGBA')
    kose = [im.getpixel(p) for p in ((0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1))]
    if max(k[3] for k in kose) >= ESIK_A:
        raise SystemExit('DUR: kaynagin koseleri saydam degil; beyaz zemin varsayimi degisti')
    print('  koseler : saydam (alfa 0) -> cikti da SAYDAM olacak')

    sol, ust, sag, alt = kutu(im)
    g, y = sag - sol + 1, alt - ust + 1
    print('  icerik  : sol=%d ust=%d sag=%d alt=%d -> %dx%d (tuvalin %%%.1f\'i)'
          % (sol, ust, sag, alt, g, y, 100.0 * g * y / (im.width * im.height)))
    if g < 100 or y < 20:
        raise SystemExit('DUR: icerik kutusu beklenmedik kadar kucuk')

    # PAY YOK: murekkep kutunun kenarina kadar gelir (gorsel yukseklik hesabi icin)
    kes = im.crop((sol, ust, sag + 1, alt + 1))
    oran = kes.width / kes.height
    hedef_g = int(round(HEDEF_Y * oran))
    print('  kirpildi: %dx%d (pay 0) oran=%.3f' % (kes.width, kes.height, oran))

    kucuk = kes.resize((hedef_g, HEDEF_Y), Image.LANCZOS)
    os.makedirs(os.path.dirname(CIKTI), exist_ok=True)
    kucuk.save(CIKTI, 'PNG', optimize=True)

    b = io.open(CIKTI, 'rb').read()
    print('cikti     : %s' % CIKTI)
    print('  boyut   : %dx%d  kip=RGBA(SAYDAM zemin)  bayt=%d  md5=%s'
          % (kucuk.width, kucuk.height, len(b), hashlib.md5(b).hexdigest()))
    print('  oran %.3f : 1  (24px yuksekligde ~%d px genislik)' % (oran, round(24 * oran)))


if __name__ == '__main__':
    main()
