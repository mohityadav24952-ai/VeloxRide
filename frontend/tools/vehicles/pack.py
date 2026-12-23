"""Crops the rendered pictures and writes what the site uses. Run from this folder: python pack.py"""
import json, os
from PIL import Image

OUT, ASSETS, DATA = 'out/', '../../src/assets/', '../../src/data/vehicles.json'
WIDTH = {'auto': 1000, 'car': 1000, 'moto': 800, 'rider': 520}
FLARE = {'auto': 46, 'car': 30, 'moto': 40, 'rider': 40}
info = {}
for name, width in WIDTH.items():
    full = Image.open(f'{OUT}{name}-full.png').convert('RGBA')
    x0, y0, x1, y1 = full.getbbox()
    box = (x0 - 8, y0 - 8, x1 + 8, y1 + 8)
    w, h = box[2] - box[0], box[3] - box[1]
    height = round(width * h / w)
    frames = [Image.open(f'{OUT}{name}-wheel{i}.png').convert('RGBA') for i in range(8)]
    top = min(f.getbbox()[1] for f in frames) - 4
    bottom = box[3]
    fh = round(width * (bottom - top) / w)
    Image.open(f'{OUT}{name}-body.png').crop(box).resize((width, height), Image.LANCZOS).save(f'{ASSETS}{name}-body.webp', quality=86, method=6)
    strip = Image.new('RGBA', (width, fh * 8))
    for i, f in enumerate(frames):
        strip.paste(f.crop((box[0], top, box[2], bottom)).resize((width, fh), Image.LANCZOS), (0, fh * i))
    strip.save(f'{ASSETS}{name}-wheels.webp', quality=80, method=6)
    if name != 'rider':
        full.crop(box).resize((280, round(280 * h / w)), Image.LANCZOS).save(f'{ASSETS}{name}-card.webp', quality=86, method=6)
    lamp = json.load(open(f'{OUT}{name}.json'))['lamp']
    pct = lambda v: round(v * 100, 2)
    info[name] = {'width': width, 'height': height, 'wheelTop': pct((top - box[1]) / h), 'wheelHeight': pct((bottom - top) / h),
                  'lampX': pct((lamp[0] - box[0]) / w), 'lampY': pct((lamp[1] - box[1]) / h), 'flare': FLARE[name]}
json.dump(info, open(DATA, 'w'), indent=2)
for f in sorted(os.listdir(ASSETS)): print(f, os.path.getsize(ASSETS + f) // 1024, 'KB')
print(json.dumps(info))
