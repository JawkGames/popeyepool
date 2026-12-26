# Simge çizimi: assets/src/icon-art.png = Popeye (kol kası) + önünde parlak 8 numara top. Saydam zemin.
# Kullanım: python3 tools/ikon-art.py && python3 tools/ikon.py
from PIL import Image, ImageDraw, ImageFont
import math, os
ROOT = os.path.join(os.path.dirname(__file__), '..')
S = 1024
out = Image.new('RGBA', (S, S))
src = Image.open(os.path.join(ROOT, 'assets/src/hero.png')).convert('RGBA')
cw, ch = src.width / 4, src.height / 3
i = 11  # kol kası pozu
cell = src.crop((round((i % 4) * cw), round((i // 4) * ch), round((i % 4 + 1) * cw), round((i // 4 + 1) * ch)))
cell = cell.crop(cell.getbbox())
k = 930 / cell.height
cell = cell.resize((round(cell.width * k), round(cell.height * k)), Image.LANCZOS)
out.alpha_composite(cell, (max(0, 400 - cell.width // 2), S - cell.height - 30))
# 8 numara top
R = 250
ball = Image.new('RGBA', (2 * R, 2 * R))
px = ball.load()
lx, ly, lz = -0.4, -0.5, 0.77
for y in range(2 * R):
    for x in range(2 * R):
        nx, ny = (x - R + 0.5) / R, (y - R + 0.5) / R
        q = nx * nx + ny * ny
        if q > 1:
            continue
        nz = math.sqrt(1 - q)
        a = max(0, min(1, (1 - math.sqrt(q)) * R))
        dif = 0.25 + 0.8 * max(0, nx * lx + ny * ly + nz * lz)
        rz = 2 * (nx * lx + ny * ly + nz * lz) * nz - lz
        spec = max(0, rz) ** 40 * 255 + max(0, rz) ** 5 * 30
        # numara dairesi (merkezden biraz yukarı-sağa)
        cx, cy = nx - 0.08, ny + 0.06
        white = cx * cx + cy * cy < 0.24
        base = 250 if white else 22
        v = min(255, int(base * dif + spec))
        px[x, y] = (v, v, v, int(255 * a))
d = ImageDraw.Draw(ball)
font = None
for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', os.path.join(ROOT, 'assets/Lilita.ttf')]:
    if os.path.exists(f):
        font = ImageFont.truetype(f, 200)
        break
d.text((R + 0.08 * R, R - 0.06 * R + 8), '8', fill=(20, 20, 20, 255), font=font, anchor='mm')
out.alpha_composite(ball, (S - 2 * R - 20, S - 2 * R - 30))
out.save(os.path.join(ROOT, 'assets/src/icon-art.png'))
print('ok')
