"""Puts the 36 pictures of each vehicle (index.html?m=auto,car,moto&spin) on one sheet. Run from this folder: python spin.py"""
import os, sys
import numpy as np
from PIL import Image

OUT, ASSETS = 'out/', '../../src/assets/'
WIDTH, COLUMNS, FRAMES = 660, 6, 36

def warm(sheet):
    """The blue light from behind turns yellow cloth green: bring those shades back to yellow"""
    hsv = np.array(sheet.convert('RGB').convert('HSV')).astype(float)
    hue, strong = hsv[..., 0], hsv[..., 1] > 90
    green = strong & (hue > 32) & (hue < 60)  # 45 to 85 degrees
    hsv[..., 0] = np.where(green, 32 + (hue - 32) * 0.12, hue)
    hsv[..., 2] = np.where(green, np.minimum(255, hsv[..., 2] * 1.1), hsv[..., 2])
    fixed = Image.fromarray(hsv.astype('uint8'), 'HSV').convert('RGB')
    fixed.putalpha(sheet.getchannel('A'))
    return fixed


for name in sys.argv[1:] or ['auto', 'car', 'moto']:
    frames = [Image.open(f'{OUT}{name}-spin{i:02}.png').convert('RGBA') for i in range(FRAMES)]
    boxes = [f.getbbox() for f in frames]
    # The same frame for all of them, with the turning point in the middle
    half = max(max(800 - b[0], b[2] - 800) for b in boxes) + 6
    top, bottom = min(b[1] for b in boxes) - 6, max(b[3] for b in boxes) + 6
    height = round(WIDTH * (bottom - top) / (2 * half))
    sheet = Image.new('RGBA', (WIDTH * COLUMNS, height * (FRAMES // COLUMNS)))
    for i, f in enumerate(frames):
        small = f.crop((800 - half, top, 800 + half, bottom)).resize((WIDTH, height), Image.LANCZOS)
        sheet.paste(small, (i % COLUMNS * WIDTH, i // COLUMNS * height))
    if name == 'auto':
        sheet = warm(sheet)
    path = f'{ASSETS}{name}-spin.webp'
    sheet.save(path, quality=70, alpha_quality=80, method=6)
    print(name, sheet.size, os.path.getsize(path) // 1024, 'KB')
