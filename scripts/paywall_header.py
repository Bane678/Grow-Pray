# Draws the paywall's header: a night garden on a grassy hill, trees planted in it.
# The app adds its own twinkling fireflies on top, so none are drawn here.
#   python -I scripts/paywall_header.py "assets/Garden Assets/Paywall/Paywall_Header.jpg"
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import os
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'Garden Assets') + '/'
OUT = sys.argv[1]
S = 3                      # drawn at 3x, shown at 393 x 260
W, H = 393 * S, 260 * S
NAVY = (15, 21, 38)
rnd = random.Random(11)

def tree(name):
    im = Image.open(A + 'Tree Types/' + name).convert('RGBA')
    im = im.crop(im.getbbox())
    a = im.getchannel('A')
    w, h = im.size
    # Where the trunk meets the ground: the middle of the solid pixels in the bottom rows.
    xs = [x for y in range(h - max(3, h // 60), h) for x in range(w) if a.getpixel((x, y)) > 128]
    foot = (sum(xs) / len(xs)) if xs else w / 2
    return im, foot

def hill_y(x):              # crest of the hill, in output pixels
    t = x / W
    return (196 - 26 * math.sin(math.pi * (0.15 + 0.7 * t)) + 6 * math.sin(2 * math.pi * t * 1.3)) * S

img = Image.new('RGBA', (W, H))
d = ImageDraw.Draw(img)
# Sky
for y in range(H):
    k = y / H
    c = tuple(int(a + (b - a) * k) for a, b in zip((10, 15, 30), (31, 42, 74)))
    d.line([(0, y), (W, y)], fill=c + (255,))
# Soft glow behind the trees
glow = Image.new('L', (W, H)); gd = ImageDraw.Draw(glow)
gd.ellipse([W * .18, H * .18, W * .82, H * .95], fill=70)
glow = glow.filter(ImageFilter.GaussianBlur(60 * S))
img = Image.composite(Image.new('RGBA', (W, H), (70, 88, 140, 255)), img, glow)
d = ImageDraw.Draw(img)
# Stars
for _ in range(46):
    x, y = rnd.uniform(0, W), rnd.uniform(48 * S, 165 * S)
    if math.hypot(x - 40 * S, y - 100 * S) < 30 * S: continue   # keep the moon's sky clear
    r = rnd.choice([0.7, 0.9, 1.1, 1.5]) * S
    o = rnd.randint(90, 235)
    d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, o))
# Crescent moon, top left
m = Image.new('L', (W, H)); md = ImageDraw.Draw(m)
cx, cy, R = 40 * S, 100 * S, 15 * S   # low enough that trimming the sky never hides it
md.ellipse([cx - R, cy - R, cx + R, cy + R], fill=255)
md.ellipse([cx - R + 9 * S, cy - R - 5 * S, cx + R + 9 * S, cy + R - 5 * S], fill=0)
halo = m.filter(ImageFilter.GaussianBlur(10 * S)).point(lambda v: v * 0.5)
img = Image.composite(Image.new('RGBA', (W, H), (255, 236, 190, 255)), img, halo)
img = Image.composite(Image.new('RGBA', (W, H), (252, 238, 200, 255)), img, m)

# The hill: night grass, lit along its crest, sinking into the page colour.
ground = Image.new('RGBA', (W, H)); g = ImageDraw.Draw(ground)
top = min(hill_y(x) for x in range(W))
for y in range(int(top), H):
    k = (y - top) / (H - top)
    c = tuple(int(a + (b - a) * min(1, k * 1.25)) for a, b in zip((44, 74, 52), NAVY))
    g.line([(0, y), (W, y)], fill=c + (255,))
mask = Image.new('L', (W, H)); mdr = ImageDraw.Draw(mask)
mdr.polygon([(x, hill_y(x)) for x in range(0, W + 1, 2)] + [(W, H), (0, H)], fill=255)
# Speckled grass texture
tex = Image.new('RGBA', (W, H)); td = ImageDraw.Draw(tex)
for _ in range(2600):
    x = rnd.uniform(0, W); y = rnd.uniform(top, top + 70 * S)
    if y < hill_y(x): continue
    fade = max(0, 1 - (y - hill_y(x)) / (60 * S))
    c = rnd.choice([(70, 110, 66), (36, 62, 42), (90, 130, 80)])
    td.line([(x, y), (x + rnd.uniform(-1, 1) * S, y - rnd.uniform(1.5, 4) * S)], fill=c + (int(150 * fade),), width=S)
ground = Image.alpha_composite(ground, tex)
img.paste(ground, (0, 0), mask)
# Moonlit rim along the crest
rim = Image.new('RGBA', (W, H)); rd = ImageDraw.Draw(rim)
rd.line([(x, hill_y(x) + 1 * S) for x in range(0, W + 1, 2)], fill=(150, 190, 140, 150), width=2 * S)
img = Image.alpha_composite(img, rim.filter(ImageFilter.GaussianBlur(0.6 * S)))

# Trees: oak, willow, cedar. Each foot sits a little way down the slope, on the grass.
plan = [  # file, centre x (pt), height (pt), how far below the crest the foot stands (pt)
    ('Cedar Trees/Cedar_Flourished.png', 106, 120, 24),
    ('Willow Trees/Willow_Flourishing.png', 290, 116, 12),
    ('Oak Trees/Oak_Flourishing.png', 199, 130, 20),       # in front, so drawn last
]
for name, x, hgt, down in plan:
    im, foot = tree(name)
    k = hgt * S / im.size[1]
    im = im.resize((round(im.size[0] * k), round(hgt * S)), Image.LANCZOS)
    fx = x * S
    fy = hill_y(fx) + down * S
    # Contact shadow
    sh = Image.new('L', (W, H)); sd = ImageDraw.Draw(sh)
    sw = im.size[0] * 0.42
    sd.ellipse([fx - sw, fy - 5 * S, fx + sw, fy + 6 * S], fill=150)
    sh = sh.filter(ImageFilter.GaussianBlur(5 * S))
    img = Image.composite(Image.new('RGBA', (W, H), (8, 16, 12, 255)), img, sh)
    left = round(fx - foot * k); topy = round(fy - im.size[1] + 3 * S)   # roots sink 3pt into the grass
    img.alpha_composite(im, (left, topy))
    # Grass in front of the roots, so the tree grows out of the hill
    gd2 = ImageDraw.Draw(img)
    for _ in range(70):
        gx = fx + rnd.gauss(0, sw * 0.55); gy = fy + rnd.uniform(-1, 5) * S
        c = rnd.choice([(58, 96, 60), (80, 122, 76), (40, 70, 46)])
        gd2.line([(gx, gy), (gx + rnd.uniform(-1.5, 1.5) * S, gy - rnd.uniform(2, 6) * S)], fill=c + (255,), width=S)

img.convert('RGB').save(OUT, quality=90, optimize=True)
print('saved', img.size)
