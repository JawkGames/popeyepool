# Kaynak sayfaları (assets/src/*.png, 4x3 hücre, saydam) oyun sayfalarına çevirir:
# her kare 256x256 hücreye, alt kenarı BASE çizgisine oturur, yatayda ortalanır.
# Aynı gruptaki kareler aynı ölçekle küçültülür (en büyüğü UNIT px olur).
# Kullanım: python3 tools/sprites.py
from PIL import Image
import os

CELL, BASE, UNIT = 256, 244, 220
ROOT = os.path.join(os.path.dirname(__file__), '..')

# kare numarası -> grup (aynı grup = aynı ölçek); 'c' ile biten grup hücre ortasına konur
SHEETS = {
    'hero': {i: 'hero' for i in range(12)},
    'items': {0: 'ball c', 1: 'spinach', 2: 'barrel c', 3: 'buoy', 4: 'pirate', 5: 'pirate', 6: 'pirate', 7: 'pirate',
              8: 'gull', 9: 'gull', 10: 'gull', 11: 'coin'},
}

def crop_cells(img):
    w, h = img.size
    cw, ch = w / 4, h / 3
    out = []
    for i in range(12):
        x, y = (i % 4) * cw, (i // 4) * ch
        cell = img.crop((round(x), round(y), round(x + cw), round(y + ch)))
        a = cell.split()[3].point(lambda v: 255 if v > 24 else 0)
        box = a.getbbox()
        out.append(cell.crop(box) if box else Image.new('RGBA', (1, 1)))
    return out

for name, groups in SHEETS.items():
    src = Image.open(os.path.join(ROOT, 'assets/src', name + '.png')).convert('RGBA')
    cells = crop_cells(src)
    scale = {}
    for i, g in groups.items():
        m = max(cells[i].size)
        scale[g] = max(scale.get(g, 0), m)
    sheet = Image.new('RGBA', (CELL * 4, CELL * 3))
    for i, g in groups.items():
        c = cells[i]
        k = UNIT / scale[g]
        c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
        ox = (i % 4) * CELL + (CELL - c.width) // 2
        if g.endswith(' c'):
            oy = (i // 4) * CELL + (CELL - c.height) // 2
        else:
            oy = (i // 4) * CELL + BASE - c.height
        sheet.alpha_composite(c, (ox, oy))
    sheet.save(os.path.join(ROOT, 'assets/sprites', name + '.webp'), quality=90, method=6)
    print(name, 'ok')
