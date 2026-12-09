"""Draw the in-app night sky background from scratch at full iPhone resolution.

Usage:
    python scripts/night_sky.py "assets/Garden Assets/Icons/Starry_Night_Sky.jpg"

Why this exists: the original Starry_Night_Sky.png was an 848x1264 JPEG-ish
image. The app shows it full screen with resizeMode="cover", so on a 6.9"
iPhone (1320x2868) it was stretched about 2.3x and its stars and moon looked
blocky and soft. Upscaling can't recover detail it never had, so this redraws
the same scene (navy gradient, faint violet wisps, dot stars, a few glowing
sparkles and stars, a warm crescent) at the phone's native size.

It is drawn at 2x and downsampled for clean antialiasing, and the gradient is
dithered so it doesn't band on the phone's screen. The canvas is the phone's
own aspect ratio, so "cover" no longer crops away the sides as it did with the
old, wider image.
"""
import math
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1320, 2868          # iPhone 6.9" native; smaller phones downscale it
SS = 2                     # supersampling factor
SW, SH = W * SS, H * SS

# Sampled from the original image, minus its muddy grey-brown top edge.
GRADIENT = [(0.0, (6, 9, 21)), (0.22, (5, 11, 27)), (0.5, (8, 19, 41)),
            (0.8, (11, 31, 63)), (1.0, (14, 38, 76))]
MOON = (255, 214, 146)
HALO = (255, 206, 140)      # warm, but kept tight so it doesn't spread into a brown haze
MOON_AT = (0.76, 0.255, 80)  # cx, cy as fractions of the canvas; radius in px
WARM = (255, 236, 200)


def gradient():
    t = np.linspace(0, 1, SH)[:, None]
    out = np.zeros((SH, 1, 3))
    for (t0, c0), (t1, c1) in zip(GRADIENT, GRADIENT[1:]):
        m = (t >= t0) & (t <= t1)
        k = np.clip((t - t0) / (t1 - t0), 0, 1)
        for ch in range(3):
            out[..., ch] = np.where(m, c0[ch] + (c1[ch] - c0[ch]) * k, out[..., ch])
    return np.repeat(out, SW, axis=1)


def wisp(layer, pts, width, colour, blur):
    """A soft band of colour along a smooth path (the faint 'milky way')."""
    g = Image.new('RGBA', layer.size)
    d = ImageDraw.Draw(g)
    path = []
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        for s in range(20):
            u = s / 20
            path.append((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + math.sin(u * math.pi) * 30 * SS))
    path.append(pts[-1])
    for (x, y) in path:
        r = width * SS
        d.ellipse([x - r, y - r * 0.55, x + r, y + r * 0.55], fill=colour)
    return Image.alpha_composite(layer, g.filter(ImageFilter.GaussianBlur(blur * SS)))


def glow(layer, x, y, r, colour):
    g = Image.new('RGBA', layer.size)
    ImageDraw.Draw(g).ellipse([x - r, y - r, x + r, y + r], fill=colour)
    return Image.alpha_composite(layer, g.filter(ImageFilter.GaussianBlur(r * 0.5)))


def sparkle(d, x, y, L, colour):
    """Four-point twinkle with slightly concave sides."""
    w = L * 0.13
    pts = []
    for k in range(8):
        a = k * math.pi / 4 - math.pi / 2
        rr = L if k % 2 == 0 else w
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d.polygon(pts, fill=colour)


def star5(d, x, y, R, colour):
    pts = []
    for k in range(10):
        a = k * math.pi / 5 - math.pi / 2
        rr = R if k % 2 == 0 else R * 0.48
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d.polygon(pts, fill=colour)


def crescent(layer, cx, cy, r):
    m = Image.new('L', layer.size, 0)
    md = ImageDraw.Draw(m)
    md.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    # the bite: an offset circle up and to the left, as in the original
    md.ellipse([cx - r * 1.38, cy - r * 1.22, cx + r * 0.5, cy + r * 0.62], fill=0)
    m = m.filter(ImageFilter.GaussianBlur(SS * 0.6))
    # The glow is the crescent itself blurred, so it hugs the lit edge instead
    # of filling the dark bite with a brown disc.
    for blur, strength in ((r * 0.9, 0.55), (r * 0.3, 0.75)):
        a = m.filter(ImageFilter.GaussianBlur(blur)).point(lambda v, k=strength: round(v * k))
        g = Image.new('RGBA', layer.size, HALO + (0,))
        g.putalpha(a)
        layer = Image.alpha_composite(layer, g)
    # a little shading so it isn't a flat sticker: lighter towards the outer rim
    body = Image.new('RGBA', layer.size, MOON + (255,))
    sh = Image.new('L', layer.size, 0)
    ImageDraw.Draw(sh).ellipse([cx - r * 0.95, cy - r * 0.95, cx + r * 0.75, cy + r * 0.75], fill=90)
    sh = sh.filter(ImageFilter.GaussianBlur(r * 0.35))
    body = Image.composite(Image.new('RGBA', layer.size, (236, 176, 104, 255)), body, sh)
    layer.paste(body, (0, 0), m)
    return layer


def build(seed=7):
    rnd = random.Random(seed)
    base = Image.fromarray(np.clip(gradient(), 0, 255).astype('uint8'), 'RGB').convert('RGBA')

    # Faint violet/blue wisps, like the original's two bands.
    base = wisp(base, [(SW * 0.30, SH * 0.42), (SW * 0.62, SH * 0.36), (SW * 1.05, SH * 0.27)],
                150, (82, 62, 140, 85), 85)
    base = wisp(base, [(-SW * 0.05, SH * 0.74), (SW * 0.35, SH * 0.64), (SW * 0.70, SH * 0.60)],
                170, (70, 64, 150, 78), 90)

    mx, my, mr = MOON_AT[0] * SW, MOON_AT[1] * SH, MOON_AT[2] * SS
    # Dot stars: many faint ones, fewer bright ones, thinning towards the bottom.
    dots = Image.new('RGBA', base.size)
    d = ImageDraw.Draw(dots)
    for _ in range(520):
        x = rnd.uniform(0, SW)
        y = SH * (rnd.random() ** 1.1)
        if math.hypot(x - mx, y - my) < mr * 1.15:
            continue   # no stars in front of the moon
        bright = rnd.random() < 0.28
        r = (rnd.uniform(1.6, 2.6) if bright else rnd.uniform(0.9, 1.5)) * SS
        a = rnd.randint(170, 255) if bright else rnd.randint(70, 160)
        tint = rnd.choice([(255, 255, 255), (255, 246, 228), (226, 234, 255)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=tint + (a,))
    base = Image.alpha_composite(base, dots.filter(ImageFilter.GaussianBlur(SS * 0.35)))

    # Feature stars: positions as fractions of the canvas, picked to echo the original.
    sparkles = [(0.86, 0.075, 22), (0.20, 0.25, 20), (0.80, 0.39, 18), (0.64, 0.495, 12),
                (0.16, 0.645, 17), (0.83, 0.845, 18), (0.42, 0.73, 11), (0.08, 0.13, 11)]
    stars = [(0.09, 0.47, 27), (0.74, 0.66, 26), (0.15, 0.81, 21)]
    for fx, fy, L in sparkles:
        base = glow(base, fx * SW, fy * SH, L * 2.2 * SS, WARM + (70,))
    for fx, fy, R in stars:
        base = glow(base, fx * SW, fy * SH, R * 2.6 * SS, WARM + (95,))
    d = ImageDraw.Draw(base)
    for fx, fy, L in sparkles:
        sparkle(d, fx * SW, fy * SH, L * SS, (255, 248, 230, 255))
    for fx, fy, R in stars:
        star5(d, fx * SW, fy * SH, R * SS, (255, 238, 204, 255))

    base = crescent(base, mx, my, mr)

    img = np.asarray(base.convert('RGB').resize((W, H), Image.LANCZOS), dtype=np.float64)
    # Dither: +-1 level of noise breaks up gradient bands on the dark sky.
    img += np.random.default_rng(seed).uniform(-1.0, 1.0, img.shape)
    return Image.fromarray(np.clip(np.round(img), 0, 255).astype('uint8'), 'RGB')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    img = build()
    if sys.argv[1].lower().endswith(('.jpg', '.jpeg')):
        # q92 with no chroma subsampling: ~155 KB and no visible artefacts even
        # around the moon's edge, versus ~3 MB as a PNG (the dither defeats PNG).
        img.save(sys.argv[1], quality=92, subsampling=0, optimize=True)
    else:
        img.save(sys.argv[1], optimize=True)
    print('wrote', sys.argv[1], img.size)


if __name__ == '__main__':
    main()
