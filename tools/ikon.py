# Uygulama simgeleri: saydam zeminde Popeye + 8 numara top -> android-res/mipmap-*, assets/icon.png, assets/icon-512.png
# Kullanım: python3 tools/ikon.py
from PIL import Image
import os
ROOT = os.path.join(os.path.dirname(__file__), '..')
# simge çizimi: assets/src/icon-art.png (Popeye kol kası + 8 numara top; tools/ikon-art.py üretir)
base = Image.open(os.path.join(ROOT, 'assets/src/icon-art.png')).convert('RGBA')
base = base.crop(base.getbbox())
def fit(size, fill):
    im = Image.new('RGBA', (size, size))
    k = fill * size / max(base.size)
    c = base.resize((round(base.width * k), round(base.height * k)), Image.LANCZOS)
    im.alpha_composite(c, ((size - c.width) // 2, (size - c.height) // 2))
    return im

dens = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for dn, sz in dens.items():
    out = os.path.join(ROOT, 'android-res', 'mipmap-' + dn)
    os.makedirs(out, exist_ok=True)
    fit(sz, 0.96).save(os.path.join(out, 'ic_launcher.png'))
    fit(sz, 0.96).save(os.path.join(out, 'ic_launcher_round.png'))
    fs = sz * 108 // 48  # uyarlanabilir simge ön katmanı (güvenli alan %66)
    fit(fs, 0.64).save(os.path.join(out, 'ic_launcher_foreground.png'))
os.makedirs(os.path.join(ROOT, 'android-res/values'), exist_ok=True)
open(os.path.join(ROOT, 'android-res/values/ic_launcher_background.xml'), 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#00000000</color>\n</resources>\n')
fit(192, 0.96).save(os.path.join(ROOT, 'assets/icon.png'))
fit(512, 0.96).save(os.path.join(ROOT, 'assets/icon-512.png'))
print('ok')
