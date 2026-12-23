"""Paints the hills behind Dehradun for the website: python mountains.py <output folder> [draft]

Not a photo and not a map of the real range. Ridges come from noise, valleys from
simulated rain, then the land is seen from the town with sun, shadow and haze.
Needs numpy and Pillow. Takes about five minutes (a small draft: 30 seconds); the site only
loads the pictures."""
import sys
import numpy as np
from PIL import Image

DRAFT = 'draft' in sys.argv
W, H, SS = (1300, 260, 1) if DRAFT else (2600, 520, 2)  # picture, and samples per pixel each way
HORIZON = 0.985                    # where flat land meets the sky, as a share of the height
SPREAD = 0.80                      # half the width of the view at distance 1
RISE = 2.1                         # heights are drawn a little taller, as the eye sees them
OUT = sys.argv[1]


def noise(x, y, seed):
    """Smooth noise from -1 to 1"""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = (x - xi).astype(np.float32), (y - yi).astype(np.float32)
    table = np.random.default_rng(seed).uniform(0, 2 * np.pi, 65536).astype(np.float32)

    def corner(ix, iy, dx, dy):
        angle = table[((ix * 73856093) ^ (iy * 19349663)) & 65535]
        return np.cos(angle) * dx + np.sin(angle) * dy
    u, v = fx**3 * (fx * (fx * 6 - 15) + 10), fy**3 * (fy * (fy * 6 - 15) + 10)
    top = corner(xi, yi, fx, fy) * (1 - u) + corner(xi + 1, yi, fx - 1, fy) * u
    low = corner(xi, yi + 1, fx, fy - 1) * (1 - u) + corner(xi + 1, yi + 1, fx - 1, fy - 1) * u
    return (top * (1 - v) + low * v) * 1.5


def fbm(x, y, seed, octaves=5):
    return sum(noise(x * 2**i, y * 2**i, seed + i) * 0.5**i for i in range(octaves))


def ridges(x, y, seed, octaves=7):
    """Sharp crests that branch, like folded rock"""
    x, y = x + 0.45 * fbm(x * 0.8, y * 0.8, seed + 50, 3), y + 0.45 * fbm(x * 0.8 + 9, y * 0.8, seed + 60, 3)
    total, weight, size = 0, 1, 0.5
    for i in range(octaves):
        crest = (1 - np.abs(noise(x * 2**i, y * 2**i, seed + i)))**2
        total = total + crest * size * weight
        weight, size = np.clip(crest * 1.6, 0, 1), size * 0.5
    return total


def bilinear(field, row, col):
    row, col = np.clip(row, 0, field.shape[0] - 1.001), np.clip(col, 0, field.shape[1] - 1.001)
    r, c = row.astype(np.int32), col.astype(np.int32)
    a, b = (row - r).astype(np.float32), (col - c).astype(np.float32)
    if field.ndim == 3:
        a, b = a[..., None], b[..., None]
    return (field[r, c] * (1 - b) + field[r, c + 1] * b) * (1 - a) + (field[r + 1, c] * (1 - b) + field[r + 1, c + 1] * b) * a


def rain(land, drops, steps, seed, strength):
    """Drops run downhill, carry soil away and leave it where they slow down"""
    rng = np.random.default_rng(seed)
    rows, cols = land.shape
    for _ in range(4):
        n = drops // 4
        p = np.stack([rng.uniform(2, rows - 3, n), rng.uniform(2, cols - 3, n)])
        way, speed, water, soil = np.zeros((2, n)), np.ones(n), np.ones(n), np.zeros(n)
        for _ in range(steps):
            r, c = p.astype(np.int32)
            a, b = p[0] - r, p[1] - c
            h00, h01, h10, h11 = land[r, c], land[r, c + 1], land[r + 1, c], land[r + 1, c + 1]
            slope = np.stack([(h10 - h00) * (1 - b) + (h11 - h01) * b, (h01 - h00) * (1 - a) + (h11 - h10) * a])
            way = way * 0.25 - slope * 0.75
            way /= np.hypot(*way) + 1e-9
            before = (h00 * (1 - b) + h01 * b) * (1 - a) + (h10 * (1 - b) + h11 * b) * a
            p = np.clip(p + way, 2, np.array([[rows - 3], [cols - 3]]))
            drop = bilinear(land, *p) - before
            room = np.maximum(-drop, 0.02) * speed * water * 5
            change = np.where((soil > room) | (drop > 0), np.where(drop > 0, -np.minimum(drop, soil), -(soil - room) * 0.3), np.minimum((room - soil) * 0.3, np.maximum(-drop, 0)))
            soil += change
            for dr, dc, share in [(0, 0, (1 - a) * (1 - b)), (0, 1, (1 - a) * b), (1, 0, a * (1 - b)), (1, 1, a * b)]:
                land -= np.bincount((r + dr) * cols + c + dc, change * share * strength, rows * cols).reshape(rows, cols).astype(np.float32)
            speed = np.sqrt(np.maximum(speed**2 - drop * 0.4, 0.05))
            water *= 0.985
    return land


def blur(field, size):
    for axis in (0, 1):
        pad = [(size, size) if a == axis else (0, 0) for a in range(2)]
        total = np.cumsum(np.pad(field, pad, mode='edge'), axis=axis, dtype=np.float64)
        lead, lag = np.take(total, range(2 * size, total.shape[axis]), axis), np.take(total, range(0, total.shape[axis] - 2 * size), axis)
        field = ((lead - lag) / (2 * size)).astype(np.float32)
    return field


def light(land, cell, sun):
    """Sunlight on every slope (0 to 1) with cast shadows, and how open to the sky it is"""
    dz, dx = np.gradient(land, cell)
    up = 1 / np.sqrt(1 + dx**2 + dz**2)
    sun = np.array(sun) / np.linalg.norm(sun)
    direct = np.clip((-dx * sun[0] + sun[1] - dz * sun[2]) * up, 0, 1)
    rows, cols = np.mgrid[0:land.shape[0], 0:land.shape[1]].astype(np.float32)
    shade = np.ones_like(land)
    flat = np.hypot(sun[0], sun[2])
    for step in np.geomspace(2, 260, 42):
        above = bilinear(land, rows + sun[2] / flat * step, cols + sun[0] / flat * step) - (land + step * cell * sun[1] / flat)
        shade = np.minimum(shade, np.clip(1 - above / (step * cell * 0.05 + 0.01), 0, 1))
    open_sky = np.clip(0.5 + (land - blur(land, 14)) / (cell * 14) * 1.5, 0.12, 1)
    return direct * shade, open_sky, up


def look(land, near, cell, half_width, paint, steps):
    """The land seen from the town: for every pixel its colour, distance and cover"""
    w, h = W * SS, H * SS
    column = (np.arange(w) + 0.5) / w * 2 - 1
    far = near + (land.shape[0] - 2) * cell
    z = np.geomspace(near, far, steps).astype(np.float32)
    row, scale = (z - near) / cell, w / 2 / SPREAD
    top = np.empty((steps, w), np.float32)
    for i in range(steps):
        height = bilinear(land, np.full(w, row[i], np.float32), (column * SPREAD * z[i] + half_width) / cell)
        top[i] = HORIZON * h - (height - 0.05) * RISE / z[i] * scale
    top = np.minimum.accumulate(top, axis=0)
    lines = np.arange(h) + 0.5
    hit = np.stack([np.searchsorted(-top[:, c], -lines, side='left') for c in range(w)], axis=1)
    cover = hit < steps
    i = np.clip(hit, 1, steps - 1)
    cols = np.arange(w)[None, :]
    a, b = top[i - 1, cols], top[i, cols]
    t = np.clip((a - lines[:, None]) / np.maximum(a - b, 1e-3), 0, 1)
    depth = z[i - 1] + (z[i] - z[i - 1]) * t
    colour = bilinear(paint, (depth - near) / cell, (column * SPREAD * depth + half_width) / cell)
    return colour, depth, cover


def mix(a, b, t):
    return np.asarray(a, np.float32) * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]


def rgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# The hills: 9 to 27 km away, the town of Mussoorie on the crest near 18 km
CELL, NEAR, HALF = 0.032 if DRAFT else 0.016, 9.0, 22.5
rows, cols = int(18 / CELL), int(2 * HALF / CELL)
Z, X = np.mgrid[0:rows, 0:cols].astype(np.float32)
Z, X = NEAR + Z * CELL, X * CELL - HALF
wave = 1.1 * fbm(X * 0.09, Z * 0 + 3, 5, 3)
crest = np.exp(-((Z - 19.5 - wave * 2) / 3.6)**2) * (1.15 + 0.35 * fbm(X * 0.11, Z * 0 + 8, 21, 3))
foot = np.exp(-((Z - 13.2 - wave) / 1.9)**2) * (0.42 + 0.3 * fbm(X * 0.16, Z * 0 + 1, 33, 3))
hills = (crest * 1.05 + foot) * (0.42 + 0.8 * ridges(X * 0.24, Z * 0.24, 11, 8)) * smooth(9.2, 12, Z)
hills = rain(hills.astype(np.float32) / CELL, 100000 if DRAFT else 400000, 60, 4, 0.3) * CELL
hills += 0.012 * fbm(X * 5, Z * 5, 71, 3) * smooth(0.03, 0.3, hills)

# Snow peaks: 55 to 85 km away
SNOW_CELL, SNOW_NEAR, SNOW_HALF = 0.1 if DRAFT else 0.05, 52.0, 70.0
rows, cols = int(30 / SNOW_CELL), int(2 * SNOW_HALF / SNOW_CELL)
SZ, SX = np.mgrid[0:rows, 0:cols].astype(np.float32)
SZ, SX = SNOW_NEAR + SZ * SNOW_CELL, SX * SNOW_CELL - SNOW_HALF
snow = np.exp(-((SZ - 68) / 8)**2) * (5.2 + 2.2 * fbm(SX * 0.03, SZ * 0 + 2, 90, 3)) * (0.52 + 0.62 * ridges(SX * 0.12, SZ * 0.12, 101, 8))
snow = rain(snow.astype(np.float32) / SNOW_CELL, 30000 if DRAFT else 120000, 50, 8, 0.22) * SNOW_CELL

# Clouds: thin fair-weather ones, lit from the right
CW, CH = W, H * 3 // 4
CY, CX = np.mgrid[0:CH, 0:CW].astype(np.float32) / CH
wide = CW / CH
puffs = lambda x, y: fbm(x * 1.5, y * 3.4, 120, 7) + 0.55 * fbm(x * 0.6, y * 1.1, 140, 2)
density = puffs(CX, CY)
cloud = smooth(0.10, 0.75, density) * smooth(0, 0.25, CY) * smooth(1, 0.55, CY) * smooth(0, 0.3, CX) * smooth(wide, wide - 0.3, CX)
body = np.clip(0.93 - 0.55 * (puffs(CX + 0.035, CY - 0.03) - density + 0.12 * density), 0.70, 1)
cloud_colour = mix(rgb('#a9c3dd'), rgb('#ffffff'), smooth(0.70, 0.98, body))
Image.fromarray((np.dstack([cloud_colour, cloud * 0.95]).clip(0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/clouds.webp', quality=70, alpha_quality=80, method=6)

print('land ready', hills.max(), snow.max(), flush=True)
woods = fbm(X * 1.6, Z * 1.6, 41, 5)
grain = fbm(X * 11, Z * 11, 47, 3)

LOOKS = {
    'day': dict(sun=(0.88, 0.42, -0.22), sunlight=rgb('#ffe9c4') * 1.9, sky=rgb('#8fbbe6') * 0.62, haze=rgb('#a9cbe4'), low=rgb('#dcebe4'), clear=(15, 120), peak_sun=(0.88, 0.42, -0.22), peak_light=rgb('#ffe9c4') * 1.6,
                forest='#2c4d36', grass='#62803f', rock='#7f7763', snow='#ffffff', stone='#66758c'),
    'night': dict(sun=(-0.55, 0.30, 0.80), sunlight=rgb('#ff8a5c') * 0.95, sky=rgb('#5a62b8') * 0.40, haze=rgb('#54406f'), low=rgb('#1d2147'), clear=(24, 150), peak_sun=(-0.85, 0.34, -0.30), peak_light=rgb('#ff8f78') * 1.5,  # the last light is on the peaks
                 
                  forest='#24375a', grass='#3f4a78', rock='#5b4d78', snow='#dfe0ff', stone='#4a4a80'),
}
for name, c in LOOKS.items():
    sun, open_sky, up = light(hills, CELL, c['sun'])
    ground = mix(rgb(c['forest']), rgb(c['grass']), smooth(0.0, 0.9, woods + (up - 0.80) * 1.2) * 0.85)
    ground = mix(ground, rgb(c['rock']), smooth(0.62, 0.42, up) * 0.6)
    ground *= (1 + 0.32 * grain)[..., None]
    paint = ground * (sun[..., None] * c['sunlight'] + open_sky[..., None] * c['sky'])
    colour, depth, cover = look(hills, NEAR, CELL, HALF, paint.astype(np.float32), 1500)
    # Haze: thicker far away and down in the valley
    lines = (np.arange(H * SS) + 0.5)[:, None] / (H * SS)
    far = 1 - np.exp(-((depth - 8) / c['clear'][0])**1.15)
    colour = mix(colour, c['haze'], np.clip(far, 0, 1))
    colour = mix(colour, c['low'], np.broadcast_to(smooth(0.80, 1.0, lines) * 0.62, depth.shape))

    sun, open_sky, up = light(snow, SNOW_CELL, c['peak_sun'])
    ice = mix(rgb(c['stone']), rgb(c['snow']), smooth(0.40, 0.62, up) * smooth(1.6, 3.0, snow + 0.5 * fbm(SX * 0.5, SZ * 0.5, 55, 3)))
    paint = ice * (sun[..., None] * c['peak_light'] + open_sky[..., None] * c['sky'] * 1.2)
    back, back_depth, back_cover = look(snow, SNOW_NEAR, SNOW_CELL, SNOW_HALF, paint.astype(np.float32), 900)
    back = mix(back, c['haze'], np.clip(1 - np.exp(-back_depth / c['clear'][1]), 0, 1))
    fade = smooth(0.0, 0.5, 1 - lines) * 0.9 + 0.1  # the foot of far peaks dissolves into the air

    alpha = np.where(cover, 1.0, back_cover * fade)
    colour = np.where(cover[..., None], colour, back) * alpha[..., None]
    if name == 'night':
        # Mussoorie: lamps on the upper slopes, thickest in the middle of the town
        rng = np.random.default_rng(6)
        crest_row = np.argmax(cover, axis=0)
        spots = np.clip(rng.normal(0.70, 0.055, 330) * W * SS, 4, W * SS - 5).astype(int)
        below = np.abs(rng.normal(0, 0.05, 330)) * H * SS + 5 * SS
        for x, down, power in zip(spots, below, rng.uniform(0.35, 1, 330)):
            y = int(min(crest_row[x] + down, H * SS * 0.8))
            for reach, strength in ((3 * SS, 0.10), (SS, 0.9)):
                yy, xx = np.mgrid[-reach:reach + 1, -reach:reach + 1]
                spot = np.clip(1 - np.hypot(xx, yy) / (reach + 0.5), 0, 1)[..., None] * power * strength
                part = colour[y - reach:y + reach + 1, x - reach:x + reach + 1]
                part += spot[:part.shape[0], :part.shape[1]] * rgb('#ffcf80')
    shape = (H, SS, W, SS)
    alpha = alpha.reshape(shape).mean((1, 3))
    colour = colour.reshape(H, SS, W, SS, 3).mean((1, 3)) / np.maximum(alpha, 1e-4)[..., None]
    colour = np.clip(colour, 0, None)
    colour = np.where(colour < 0.75, colour, 0.75 + 0.25 * np.tanh((colour - 0.75) / 0.25))
    picture = np.dstack([colour, alpha])
    Image.fromarray((np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/hills-{name}.webp', quality=80, alpha_quality=90, method=6)
    print(name, 'done', flush=True)
