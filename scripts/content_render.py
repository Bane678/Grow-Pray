"""Render a batch of Grow Pray social posts into slides and short videos.

Usage:
    python scripts/content_render.py marketing/batches/2026-12-01.json
    python scripts/content_render.py <batch.json> --only p03      # one post
    python scripts/content_render.py <batch.json> --no-video      # slides only

For every post in the batch this writes, under marketing/out/<batch name>/<post id>/:
    story_01.png ...   1080x1920 slides (TikTok photo mode, IG/FB Stories)
    feed_01.png ...    1080x1350 slides (Instagram carousel)
    reel.mp4           1080x1920 video of the story slides, rendered frame by
                       frame: slow push-in on images, text rising in line by
                       line, crossfades, and the app's own sound effects
                       (Reels, TikTok, YouTube Shorts, Facebook Reels)
    caption.txt        caption + hashtags, ready to paste
and one contact.jpg per batch so the whole batch can be reviewed at a glance.

Audio: sound design generated in code (scripts/content_audio.py) plus the
app's own effects, and an optional voiceover for any slide with a `say` line
(scripts/content_voice.py, local Kokoro model). No music, so nothing to
license. Voiceover is off by default: the owner rejected the local Kokoro voice,
and voiced videos are made in GrowPray-Studio. --voice turns it back on.

Slide types (see marketing/README.md for the batch format):
    text   headline (+ optional sub) on a sky background
    shot   a real app screenshot, "bleed" (full screen) or "card" (phone card)
    quote  an ayah or hadith pulled BY ID from data/reflections.ts or
           data/hadith.ts, so the Arabic, translation and citation are always
           the verified text that ships in the app, never retyped
    cta    app icon, name and where to get it
    sequence  several screenshots behind one headline; the video steps
           through them (a garden growing), a still shows the last one

*word* in any headline is drawn in the accent colour.
"""
import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from content_audio import SR as SR_AUDIO, Mix
from content_voice import DEFAULT_SPEED, DEFAULT_VOICE, speak

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_DIR = os.path.join(ROOT, 'node_modules', '@expo-google-fonts')
SERIF = os.path.join(FONT_DIR, 'fraunces', '800ExtraBold', 'Fraunces_800ExtraBold.ttf')
SERIF_SOFT = os.path.join(FONT_DIR, 'fraunces', '600SemiBold', 'Fraunces_600SemiBold.ttf')
ARABIC = os.path.join(FONT_DIR, 'amiri', '700Bold', 'Amiri_700Bold.ttf')
SANS_B = 'C:/Windows/Fonts/segoeuib.ttf'
SANS = 'C:/Windows/Fonts/segoeui.ttf'
SHOTS = os.path.join(ROOT, 'assets', 'Screenshots')
# The same file app.json uses for the app icon, so posts always match the store.
ICON = os.path.join(ROOT, 'assets', 'Garden Assets', 'Icons', 'Logo_V5_1024.png')

SIZES = {'story': (1080, 1920), 'feed': (1080, 1350)}
FPS = 30
FADE = 0.16          # quick dissolve between slides, under a whoosh

ACCENTS = {'orange': '#e8a87c', 'peri': '#a5b4fc', 'gold': '#fbbf24',
           'sage': '#8fbf9f', 'green': '#4ade80'}
SKIES = {
    'night': ((10, 15, 30), (24, 34, 70)),
    'dusk': ((22, 28, 66), (196, 112, 92)),
    'dawn': ((40, 48, 96), (238, 170, 120)),
    'day': ((92, 146, 214), (196, 222, 244)),
}


# ─── Verified religious text ──────────────────────────────────────────────────

_STR = r"""('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")"""


def _unquote(s):
    body = s[1:-1]
    return re.sub(r'\\(.)', r'\1', body)


def load_verified():
    """Parse every {id, arabic, translation, source, narrator} entry out of the
    app's own data files. Only these may be quoted."""
    out = {}
    for name in ('reflections.ts', 'hadith.ts'):
        with open(os.path.join(ROOT, 'data', name), encoding='utf-8') as f:
            src = f.read()
        for block in re.split(r'\n\s*\{\s*\n', src)[1:]:
            fields = {}
            for m in re.finditer(r'(\w+):\s*' + _STR, block):
                fields.setdefault(m.group(1), _unquote(m.group(2)))
            if 'id' in fields and 'translation' in fields and 'source' in fields:
                out[fields['id']] = fields
    return out


# ─── Drawing helpers ──────────────────────────────────────────────────────────

def rgb(h, a=255):
    h = ACCENTS.get(h, h).lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def sky(W, H, name, seed):
    top, bottom = SKIES[name]
    bg = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(bg)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    bg = bg.convert('RGBA')
    if name == 'day':
        return bg
    stars = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(stars)
    rnd = random.Random(seed)
    limit = H * (0.55 if name in ('dusk', 'dawn') else 1.0)
    for _ in range(int(W * H / 24000)):
        x, y = rnd.uniform(0, W), rnd.uniform(0, limit)
        r = rnd.choice([1.2, 1.6, 2.2, 3])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randint(40, 170)))
    return Image.alpha_composite(bg, stars)


def load_shot(name):
    path = name if os.path.isabs(name) else os.path.join(SHOTS, name)
    if not os.path.exists(path):
        raise SystemExit(f'Screenshot not found: {path}')
    return Image.open(path).convert('RGBA')


STATUS_BAR = 0.055  # iPhone status bar, as a fraction of screenshot height


def cover(img, W, H, focus=0.5, skip_top=0.0):
    """Scale img to cover W x H, cropping vertically around `focus` (0 top,
    1 bottom). `skip_top` is a fraction of the image that must never show
    (the status bar, with its clock and battery); the image is scaled up a
    little more if that's what it takes."""
    usable = img.height * (1 - skip_top)
    s = max(W / img.width, H / usable)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    x = (img.width - W) // 2
    top = round(img.height * skip_top)
    y = top + round((img.height - top - H) * min(1, max(0, focus)))
    return img.crop((x, y, x + W, y + H))


def tokens(text):
    """Split '*accent* plain' text into [(word, accented)] keeping explicit newlines."""
    out = []
    for line_no, line in enumerate(text.split('\n')):
        if line_no:
            out.append(('\n', False))
        accent = False
        for part in re.split(r'(\*)', line):
            if part == '*':
                accent = not accent
                continue
            for w in part.split():
                out.append((w, accent))
    return out


def layout(text, font_path, size, max_w, max_lines, min_size):
    """Wrap text, shrinking the font until it fits in max_lines."""
    toks = tokens(text)
    while True:
        font = ImageFont.truetype(font_path, size)
        space = font.getlength(' ')
        lines, cur, cur_w = [], [], 0
        for w, acc in toks:
            if w == '\n':
                lines.append(cur)
                cur, cur_w = [], 0
                continue
            ww = font.getlength(w)
            if cur and cur_w + space + ww > max_w:
                lines.append(cur)
                cur, cur_w = [], 0
            cur.append((w, acc, ww))
            cur_w += (space if len(cur) > 1 else 0) + ww
        lines.append(cur)
        widest = max((sum(x[2] for x in ln) + space * (len(ln) - 1) for ln in lines if ln), default=0)
        if (len(lines) <= max_lines and widest <= max_w) or size <= min_size:
            return font, lines, space
        size -= 4


def draw_text(img, text, box, font_path, size, color, accent, align='center',
              max_lines=5, min_size=44, line_gap=1.12, shadow=True, valign='top'):
    """Draw wrapped text inside box=(x0, y0, x1, y1). Returns the bottom y used."""
    x0, y0, x1, y1 = box
    font, lines, space = layout(text, font_path, size, x1 - x0, max_lines, min_size)
    asc, desc = font.getmetrics()
    lh = round((asc + desc) * line_gap)
    total = lh * len(lines)
    y = y0 if valign == 'top' else y0 + max(0, (y1 - y0 - total) // 2)
    # Draw into a layer just big enough for this block (plus room for the
    # shadow blur), then composite it at its position.
    pad = 30
    layer = Image.new('RGBA', (img.width, total + 2 * pad))
    d = ImageDraw.Draw(layer)
    ly = pad
    for ln in lines:
        lw = sum(x[2] for x in ln) + space * max(0, len(ln) - 1)
        x = x0 if align == 'left' else x0 + (x1 - x0 - lw) / 2
        for w, acc, ww in ln:
            d.text((x, ly), w, font=font, fill=rgb(accent) if acc else color)
            x += ww + space
        ly += lh
    if shadow:
        sh = Image.new('RGBA', layer.size)
        sh.putalpha(layer.getchannel('A').filter(ImageFilter.GaussianBlur(10)).point(lambda a: a * 0.55))
        img.alpha_composite(sh, (0, y - pad))
    img.alpha_composite(layer, (0, y - pad))
    return y + total


class Stack:
    """Lay items out top to bottom on a tall scratch layer, then drop the whole
    group into a region centred vertically, so short and long slides both
    sit in the middle of the safe area instead of hugging the top."""

    def __init__(self, W, H):
        self.layer = Image.new('RGBA', (W, H * 2))
        self.y = 0

    def text(self, text, x0, x1, font, size, color, accent, gap_before=0, **kw):
        self.y += gap_before
        self.y = draw_text(self.layer, text, (x0, self.y, x1, self.y + 100000), font, size,
                           color, accent, **kw)

    def image(self, img, gap_before=0):
        self.y += gap_before
        self.layer.alpha_composite(img, ((self.layer.width - img.width) // 2, self.y))
        self.y += img.height

    def place(self, fg, y0, y1, bias=0.42):
        box = self.layer.getchannel('A').getbbox()
        if not box:
            return
        top, bottom = box[1], box[3]
        content = self.layer.crop((0, top, self.layer.width, bottom))
        h = bottom - top
        y = y0 + max(0, round((y1 - y0 - h) * bias))
        fg.alpha_composite(content, (0, y))


def scrim(img, y0, y1, strength=0.62, top=True):
    """Darken a band so text over a screenshot stays readable."""
    W, H = img.size
    band = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(band)
    span = max(1, y1 - y0)
    for y in range(y0, y1):
        t = (y - y0) / span
        a = (1 - t) if top else t
        d.line([(0, y), (W, y)], fill=(8, 12, 28, round(255 * strength * a ** 1.3)))
    img.alpha_composite(band)


def rounded(img, radius):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius, fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out


_ARABIC_LETTER = re.compile(r'[ء-يٱ-ۓە]')


def arabic_lines(text, max_chars):
    """Wrap Arabic into balanced lines. Qur'anic pause marks (e.g. ۗ ۚ) are
    written as separate space-delimited tokens; they stay glued to the word
    before them so a mark never ends up alone on a line."""
    words = []
    for tok in text.split():
        if words and not _ARABIC_LETTER.search(tok):
            words[-1] += tok  # attach the mark so it sits above the word, as in print
        else:
            words.append(tok)

    def size(s):  # count letters only; harakat take no width of their own
        return len(_ARABIC_LETTER.findall(s)) + s.count(' ')

    total = sum(size(w) for w in words) + len(words) - 1
    n = max(1, -(-total // max_chars))
    target = total / n
    lines, cur = [], ''
    for w in words:
        if cur and size(cur) + 1 + size(w) > target * 1.15 and len(lines) < n - 1:
            lines.append(cur)
            cur = w
        else:
            cur = f'{cur} {w}' if cur else w
    lines.append(cur)
    return lines


def render_arabic(text, max_w, size=74, max_chars=26, color='white'):
    """Pillow here has no libraqm, so Arabic is shaped by ffmpeg's drawtext
    (HarfBuzz + FriBidi) into a transparent PNG and composited back in."""
    lines = arabic_lines(text, max_chars)
    lh = round(size * 2.1)
    W, H = max_w * 2, lh * len(lines) + size
    tmp = tempfile.mkdtemp(prefix='gp_ar_')
    try:
        def esc(p):
            return p.replace(os.sep, '/').replace(':', r'\:')
        filters = []
        for i, line in enumerate(lines):
            tf = os.path.join(tmp, f'l{i}.txt')
            with open(tf, 'w', encoding='utf-8') as f:
                f.write(line)
            filters.append(
                f"drawtext=fontfile='{esc(ARABIC)}':textfile='{esc(tf)}':fontsize={size}:"
                f"fontcolor={color}:x=(w-tw)/2:y={i * lh + size // 3}:text_shaping=1")
        out = os.path.join(tmp, 'ar.png')
        run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi',
             '-i', f'color=c=black@0.0:s={W}x{H},format=rgba', '-frames:v', '1',
             '-vf', ','.join(filters), out])
        img = Image.open(out).convert('RGBA')
        img.load()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    bbox = img.getchannel('A').getbbox()
    if not bbox:
        return None
    img = img.crop(bbox)
    if img.width > max_w:
        img = img.resize((max_w, round(img.height * max_w / img.width)), Image.LANCZOS)
    return img


# ─── Slides ───────────────────────────────────────────────────────────────────

class Ctx:
    def __init__(self, W, H, accent, seed, verified, handle):
        self.W, self.H, self.accent, self.seed = W, H, accent, seed
        self.verified, self.handle = verified, handle
        story = H / W > 1.6
        # Keep clear of the platform UI: TikTok/Reels cover the top tabs, the
        # bottom caption block and the right-hand button column.
        self.top = 250 if story else 110
        self.bottom = H - (430 if story else 120)
        self.left = 90
        self.right = W - (150 if story else 90)


def slide_text(s, c):
    bg = sky(c.W, c.H, s.get('sky', 'night'), c.seed)
    if s.get('image'):
        shot = cover(load_shot(s['image']), c.W, c.H, s.get('focus', 0.5))
        shot = shot.filter(ImageFilter.GaussianBlur(s.get('blur', 14)))
        bg = Image.alpha_composite(shot, Image.new('RGBA', (c.W, c.H), (8, 12, 28, s.get('dim', 120))))
    fg = Image.new('RGBA', (c.W, c.H))
    accent = s.get('accent', c.accent)
    st = Stack(c.W, c.H)
    st.text(s['text'], c.left, c.right, SERIF, s.get('size', 118), (255, 255, 255, 255), accent,
            max_lines=s.get('max_lines', 6), min_size=60)
    if s.get('sub'):
        st.text(s['sub'], c.left + 10, c.right - 10, SANS_B, s.get('sub_size', 64), (232, 236, 255, 240),
                accent, gap_before=46, max_lines=6, min_size=42)
    st.place(fg, c.top, c.bottom)
    return bg, fg


def slide_shot(s, c):
    shot = load_shot(s['image'])
    fg = Image.new('RGBA', (c.W, c.H))
    accent = s.get('accent', c.accent)
    if s.get('layout', 'bleed') == 'bleed':
        bg = cover(shot, c.W, c.H, s.get('focus', 0.45), skip_top=STATUS_BAR)
        if s.get('text'):
            # Scrims go on the background layer so the text layer holds only
            # text, which the motion renderer animates line by line.
            scrim(bg, 0, round(c.H * 0.48), s.get('scrim', 0.6))
            # The right-hand button column only covers the lower half, so a
            # top headline can use the full width.
            draw_text(fg, s['text'], (c.left - 20, c.top - 20, c.W - c.left + 20, round(c.H * 0.4)), SERIF,
                      s.get('size', 100), (255, 255, 255, 255), accent, max_lines=3, min_size=64)
        if s.get('sub'):
            scrim(bg, round(c.H * 0.62), c.H, 0.55, top=False)
            draw_text(fg, s['sub'], (c.left, c.bottom - 260, c.right, c.bottom), SANS_B, 50,
                      (236, 240, 255, 245), accent, max_lines=3, min_size=36, valign='center')
        return bg, fg
    # card: headline above a rounded phone card holding the untouched screenshot
    bg = sky(c.W, c.H, s.get('sky', 'night'), c.seed)
    y = c.top
    if s.get('text'):
        y = draw_text(fg, s['text'], (c.left, c.top, c.right, c.top + 420), SERIF, s.get('size', 88),
                      (255, 255, 255, 255), accent, max_lines=3)
    card_top = y + 40
    card_h = c.H - card_top - (60 if c.H / c.W > 1.6 else 40)
    card_w = round(card_h * shot.width / shot.height)
    if card_w > c.W - 2 * c.left:
        card_w = c.W - 2 * c.left
        card_h = round(card_w * shot.height / shot.width)
    card = rounded(shot.resize((card_w, card_h), Image.LANCZOS), round(card_w * 0.09))
    x = (c.W - card_w) // 2
    glow = Image.new('RGBA', (c.W, c.H))
    ImageDraw.Draw(glow).rounded_rectangle([x - 6, card_top - 6, x + card_w + 6, card_top + card_h + 6],
                                           round(card_w * 0.1), fill=(0, 0, 0, 150))
    bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(24)))
    bg.alpha_composite(card, (x, card_top))
    return bg, fg


def slide_quote(s, c):
    ref = c.verified.get(s['ref'])
    if not ref:
        raise SystemExit(f"Quote ref '{s['ref']}' is not in data/reflections.ts or data/hadith.ts. "
                         "Only verified text that ships in the app may be quoted.")
    bg = sky(c.W, c.H, s.get('sky', 'night'), c.seed)
    fg = Image.new('RGBA', (c.W, c.H))
    accent = s.get('accent', c.accent)
    st = Stack(c.W, c.H)
    if s.get('text'):
        st.text(s['text'], c.left, c.right, SERIF, 76, (255, 255, 255, 255), accent, max_lines=3)
        st.y += 70
    ar_text = ref.get('arabic', '')
    if ar_text and s.get('arabic', True) and len(ar_text) < 260:
        short = len(_ARABIC_LETTER.findall(ar_text)) < 45
        ar = render_arabic(ar_text, c.right - c.left, size=88 if short else 70,
                           max_chars=20 if short else 26)
        if ar:
            st.image(ar)
            st.y += 70
    tr = ref['translation']
    st.text(f'\u201c{tr}\u201d', c.left, c.right, SERIF_SOFT, 64 if len(tr) < 150 else 52,
            (242, 244, 255, 255), accent, max_lines=10, min_size=36)
    cite = ref['source'] + (f" \u00b7 {ref['narrator']}" if ref.get('narrator') else '')
    st.text(cite, c.left, c.right, SANS_B, 44, rgb(accent), accent, gap_before=40,
            max_lines=2, min_size=30, shadow=False)
    st.place(fg, c.top, c.bottom)
    return bg, fg


def slide_cta(s, c):
    bg = sky(c.W, c.H, s.get('sky', 'dusk'), c.seed)
    fg = Image.new('RGBA', (c.W, c.H))
    accent = s.get('accent', c.accent)
    story = c.H / c.W > 1.6
    icon_w = 340 if story else 250
    icon = rounded(Image.open(ICON).convert('RGBA').resize((icon_w, icon_w), Image.LANCZOS), round(icon_w * 0.22))
    pad = 40
    block = Image.new('RGBA', (icon_w + 2 * pad, icon_w + 2 * pad + 16))
    ImageDraw.Draw(block).rounded_rectangle([pad, pad + 16, pad + icon_w, pad + icon_w + 16],
                                            round(icon_w * 0.22), fill=(0, 0, 0, 150))
    block = block.filter(ImageFilter.GaussianBlur(20))
    block.alpha_composite(icon, (pad, pad))
    st = Stack(c.W, c.H)
    st.image(block)
    st.text(s.get('text', 'Grow Pray'), c.left, c.right, SERIF, 112 if story else 96,
            (255, 255, 255, 255), accent, gap_before=20, max_lines=2)
    st.text(s.get('sub', 'Grow a garden through prayer'), c.left + 20, c.right - 20, SANS_B,
            60 if story else 50, (236, 240, 255, 240), accent, gap_before=24, max_lines=3, min_size=40)
    pill = s.get('pill', 'On the App Store')
    font = ImageFont.truetype(SANS_B, 54 if story else 46)
    pw, ph = round(font.getlength(pill) + 110), 120 if story else 100
    st.y += 60
    pill_img = Image.new('RGBA', (pw, ph))
    d = ImageDraw.Draw(pill_img)
    d.rounded_rectangle([0, 0, pw - 1, ph - 1], ph / 2, fill=rgb(accent))
    d.text((pw / 2, ph / 2), pill, font=font, fill=(20, 22, 40, 255), anchor='mm')
    st.image(pill_img)
    st.place(fg, c.top, c.bottom)
    return bg, fg


def slide_sequence(s, c):
    """Several screenshots behind one headline. The video steps through them
    (e.g. a garden growing); a still uses the last one. Returns (bgs, fg)."""
    bgs, fg = [], None
    for image in s['images']:
        bg, layer = slide_shot(dict(s, type='shot', image=image), c)
        bgs.append(bg)
        fg = fg or layer
    return bgs, fg


def slide_compare(s, c):
    """A headline over a stack of numbered gardens ("which one is yours?").
    Each item: {"image", "label", optional "focus" (garden centre, 0-1 of
    the screenshot's height) and "band" (how much height to keep)}. The
    numbers are what people answer with in the comments."""
    bg = sky(c.W, c.H, s.get('sky', 'night'), c.seed)
    fg = Image.new('RGBA', (c.W, c.H))
    accent = s.get('accent', c.accent)
    story = c.H / c.W > 1.6
    y = draw_text(fg, s['text'], (c.left - 20, c.top - 30, c.W - c.left + 20, c.top + 400), SERIF,
                  s.get('size', 92 if story else 76), (255, 255, 255, 255), accent, max_lines=3, min_size=56)
    items = s['items']
    gap = 26 if story else 16
    top = y + (44 if story else 24)
    bottom = c.bottom + (150 if story else 0)
    row_h = (bottom - top - gap * (len(items) - 1)) // len(items)
    for i, it in enumerate(items):
        ry = top + i * (row_h + gap)
        shot = load_shot(it['image'])
        # one crop height for every item, so the cards all come out the same size
        band = s.get('band', 0.38) * shot.height
        cy = it.get('focus', 0.52) * shot.height
        y0 = max(shot.height * STATUS_BAR, min(shot.height - band, cy - band / 2))
        crop = shot.crop((0, round(y0), shot.width, round(y0 + band)))
        gw = min(round(row_h * crop.width / crop.height), round(c.W * 0.6))
        gh = round(gw * crop.height / crop.width)
        card = rounded(crop.resize((gw, gh), Image.LANCZOS), 30)
        gx, gy = c.W - gw - (40 if story else 50), ry + (row_h - gh) // 2
        # The gardens go on the background so they're on screen from the very
        # first frame of a reel; only the words animate in over them.
        glow = Image.new('RGBA', (gw + 80, gh + 80))
        ImageDraw.Draw(glow).rounded_rectangle([40, 52, gw + 40, gh + 52], 34, fill=(0, 0, 0, 150))
        bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)), (gx - 40, gy - 40))
        bg.alpha_composite(card, (gx, gy))
        # number and label, centred in the space to the left of the garden
        block = Image.new('RGBA', (c.W, row_h * 2))
        by = draw_text(block, str(i + 1), (c.left - 10, 30, gx - 30, 400), SERIF, 132 if story else 96,
                       rgb(it.get('accent', accent)), accent, align='left', max_lines=1)
        draw_text(block, it['label'], (c.left - 10, by + 4, gx - 34, by + 400), SANS_B, 52 if story else 40,
                  (236, 240, 255, 245), accent, align='left', max_lines=4, min_size=32)
        box = block.getchannel('A').getbbox()
        if box:
            part = block.crop((0, box[1], c.W, box[3]))
            fg.alpha_composite(part, (0, ry + max(0, (row_h - part.height) // 2)))
    return bg, fg


SLIDES = {'text': slide_text, 'shot': slide_shot, 'quote': slide_quote, 'cta': slide_cta,
          'compare': slide_compare}


def word_count(s, verified):
    words = len(re.findall(r'\w+', ' '.join(str(s.get(k, '')) for k in ('text', 'sub'))))
    if s['type'] == 'quote' and s.get('ref') in verified:
        words += len(verified[s['ref']]['translation'].split())
    return words


def duration(s, verified, images=1):
    if 'secs' in s:
        return float(s['secs'])
    # Brisk: words pop in as they're read, so a slide only needs to hold for
    # a beat after the last one lands. Short reels get watched through and
    # replayed, which is what the platforms reward.
    words = word_count(s, verified)
    if s['type'] == 'compare':
        words += sum(len(it.get('label', '').split()) for it in s.get('items', []))
    secs = min(4.6, max(1.8, 0.9 + 0.17 * words))
    if images > 1:
        secs = max(secs, s.get('step', 0.55) * images + 0.8)
    return round(secs, 2)


def voiced_duration(s, verified, images, voice_secs, first):
    """With a voiceover the voice sets the pace: the slide lasts as long as
    its line plus a short tail, and a little longer when the screen shows
    words that aren't spoken, so they can still be read. An explicit `secs`
    or a growth sequence's steps can only make it longer."""
    shown = word_count(s, verified)
    spoken = len(re.findall(r'\w+', s.get('say', '')))
    secs = voice_start(first) + voice_secs + 0.35 + 0.08 * max(0, shown - spoken)
    if 'secs' in s:
        secs = max(secs, float(s['secs']))
    if images > 1:
        secs = max(secs, s.get('step', 0.55) * images + 0.8)
    return round(max(1.6, secs), 2)


# ─── Video ────────────────────────────────────────────────────────────────────

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"Command failed: {' '.join(cmd[:6])} ...\n{r.stderr[-1500:]}")


POP_TIME = 0.22         # seconds for one word to pop in
WORD_STAGGER = 0.075    # seconds between words appearing
LINE_PAUSE = 0.05       # extra pause before the next line starts
HOOK_STAGGER = 0.045    # the hook builds faster: it has under a second to land
LINE_TIME = 0.42        # 'lines' reveal (quotes): one line rises in
LINE_RISE = 34
STEP_FADE = 0.2         # crossfade between images in a sequence slide
PUNCH = 0.05            # zoom-in that settles at the start of each slide
PUNCH_TIME = 0.45
MIN_WORD_GAP = 12       # px of empty columns that separate two words
SOLID = 90              # alpha above this is text, below is shadow or nothing


def ease_out(x):
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3


def ease_in_out(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def ease_out_back(x):
    x = min(1.0, max(0.0, x))
    c1 = 1.9
    return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2


def _runs(values, threshold, min_gap):
    """Index ranges where values rise above threshold, merging small gaps."""
    runs, start, gap = [], None, 0
    for i, v in enumerate(values):
        if v > threshold:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                runs.append((start, i - gap + 1))
                start, gap = None, 0
    if start is not None:
        runs.append((start, len(values)))
    return runs


def _partition(runs, size):
    """Cut points halfway between runs, so every pixel lands in exactly one
    piece (a shadow is never drawn twice)."""
    cuts = [0] + [(a[1] + b[0]) // 2 for a, b in zip(runs, runs[1:])] + [size]
    return list(zip(cuts, cuts[1:]))


def text_pieces(fg, mode):
    """Split the text layer into the pieces that animate in, in reading order.
    mode 'words': one piece per word or image; 'lines': one per line;
    'none': everything at once. Returns [(x, y, sprite, line_index)]."""
    if mode == 'none':
        box = fg.getchannel('A').getbbox()
        return [(box[0], box[1], fg.crop(box), 0)] if box else []
    # A row or column is empty when nothing in it is more than a faint shadow.
    # Using the strongest pixel (not the average) means a letter on just one
    # line of a two-line label still keeps that column from being cut.
    alpha = np.asarray(fg.getchannel('A'))
    bands = _partition(_runs(alpha.max(axis=1), SOLID, 8), fg.height)
    pieces = []
    for li, (y0, y1) in enumerate(bands):
        band = fg.crop((0, y0, fg.width, y1))
        if not band.getchannel('A').getbbox():
            continue
        if mode == 'lines':
            spans = [(0, fg.width)]
        else:
            spans = _partition(_runs(alpha[y0:y1].max(axis=0), SOLID, MIN_WORD_GAP), fg.width)
        for x0, x1 in spans:
            part = band.crop((x0, 0, x1, y1 - y0))
            box = part.getchannel('A').getbbox()
            if box:
                pieces.append((x0 + box[0], y0 + box[1], part.crop(box), li))
    return pieces


def zoomed(img, z):
    if z <= 1.0005:
        return img
    W, H = img.size
    w, h = W / z, H / z
    return img.transform((W, H), Image.AFFINE, (w / W, 0, (W - w) / 2, 0, h / H, (H - h) / 2),
                         resample=Image.BILINEAR)


VOICE_LEAD = 0.08       # captions land a touch before the word is heard


def voice_start(first):
    return 0.05 if first else FADE * 0.7


class MotionSlide:
    def __init__(self, s, bgs, fg, secs, first, voice=None):
        self.s = s
        self.voice = voice
        self.bgs = [b.convert('RGB') for b in bgs]
        self.secs = secs
        self.first = first
        media = s['type'] in ('shot', 'sequence', 'compare')
        self.zoom = s.get('zoom', 0.06 if media else 0.04)
        self.punch = s.get('punch', PUNCH)
        self.step = s.get('step', 0.55)
        self.mode = s.get('reveal', 'lines' if s['type'] == 'quote' else 'words')
        self.pieces = text_pieces(fg, self.mode)
        # The hook starts building on frame one. Later slides start just after
        # the cut, so two headlines never share the screen.
        t = 0.0 if first else FADE * 0.7
        stagger = HOOK_STAGGER if first else (LINE_TIME * 0.45 if self.mode == 'lines' else WORD_STAGGER)
        self.times, last_line = [], 0
        if voice is not None:
            # Spread the words across the spoken line, longer words taking
            # longer, so the captions follow the voice.
            start = voice_start(first)
            span = len(voice) / SR_AUDIO * 0.9
            widths = [spr.width for _, _, spr, _ in self.pieces]
            total, acc = sum(widths) or 1, 0
            for w in widths:
                self.times.append(max(0.0, start - VOICE_LEAD + span * acc / total))
                acc += w
            return
        for _, _, _, li in self.pieces:
            if li != last_line:
                t += LINE_PAUSE
                last_line = li
            self.times.append(t)
            t += stagger

    def frame(self, t):
        n = len(self.bgs)
        if n > 1:
            i = min(int(t / self.step), n - 1)
            base = self.bgs[i]
            into = t - i * self.step
            if i > 0 and into < STEP_FADE:
                base = Image.blend(self.bgs[i - 1], base, ease_in_out(into / STEP_FADE))
        else:
            base = self.bgs[0]
        z = 1 + self.punch * (1 - ease_out(t / PUNCH_TIME)) + self.zoom * ease_in_out(t / self.secs)
        img = zoomed(base, z).convert('RGBA')
        for (x, y, spr, _), t0 in zip(self.pieces, self.times):
            dur = LINE_TIME if self.mode == 'lines' else POP_TIME
            p = (t - t0) / dur
            if p <= 0:
                continue
            if p >= 1:
                img.alpha_composite(spr, (x, y))
                continue
            if self.mode == 'lines':
                e = ease_out(p)
                faded = spr.copy()
                faded.putalpha(spr.getchannel('A').point(lambda a, e=e: round(a * e)))
                img.alpha_composite(faded, (x, y + round(LINE_RISE * (1 - e))))
                continue
            sc = 0.5 + 0.5 * ease_out_back(p)
            fade = ease_out(min(1.0, p * 1.8))
            w, h = spr.size
            nw, nh = max(1, round(w * sc)), max(1, round(h * sc))
            sp = spr.resize((nw, nh), Image.BILINEAR)
            sp.putalpha(sp.getchannel('A').point(lambda a, f=fade: round(a * f)))
            img.paste(sp, (x + (w - nw) // 2, y + (h - nh) // 2), sp)
        return img.convert('RGB')

    def sounds(self, start):
        """(time, kind, pitch) events for this slide, in video time."""
        s, out = self.s, []
        if self.first and s.get('impact', True):
            out.append((start + 0.02, 'impact', 1.0))
        elif s.get('impact'):
            out.append((start + FADE * 0.5, 'impact', 1.0))
        if s.get('riser'):
            out.append((start + FADE * 0.5, 'riser', 1.0))
        if self.voice is not None:
            out.append((start + voice_start(self.first), 'voice', self.voice))
        if s.get('pops', True) and self.mode == 'words':
            rnd = random.Random(len(self.pieces) * 31 + int(start * 100))
            for t0 in self.times:
                out.append((start + t0 + 0.02, 'pop', rnd.uniform(0.9, 1.15)))
        if s.get('sfx'):
            at = self.times[0] if self.times else 0
            out.append((start + at, s['sfx'], 1.0))
        if s.get('step_sfx') and len(self.bgs) > 1:
            for j in range(1, len(self.bgs)):
                # each step a little higher, like levelling up
                out.append((start + j * self.step + 0.03, s['step_sfx'], 2 ** (1.5 * j / 12)))
        return out


def make_video(slides, out_path, W, H, seed=7):
    """Render MotionSlides frame by frame with quick dissolves between them,
    then build the sound design and lay it under the picture."""
    starts, t = [], 0.0
    for s in slides:
        starts.append(t)
        t += s.secs - FADE
    total = t + FADE
    frames = round(total * FPS)
    tmp = tempfile.mkdtemp(prefix='gp_vid_')
    silent = os.path.join(tmp, 'v.mp4')
    try:
        enc = subprocess.Popen(
            ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
             '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow',
             '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', silent],
            stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            for f in range(frames):
                now = f / FPS
                live = [i for i, s in enumerate(slides) if starts[i] <= now < starts[i] + slides[i].secs]
                if not live:
                    live = [len(slides) - 1]
                a = live[0]
                img = slides[a].frame(now - starts[a])
                if len(live) > 1:
                    b = live[1]
                    mix = ease_in_out((now - starts[b]) / FADE)
                    img = Image.blend(img, slides[b].frame(now - starts[b]), mix)
                enc.stdin.write(img.tobytes())
        finally:
            enc.stdin.close()
            err = enc.stderr.read().decode(errors='replace')
            if enc.wait():
                raise SystemExit(f'Video encode failed:\n{err[-1500:]}')

        mix = Mix(total, seed=seed, voiced=any(s.voice is not None for s in slides))
        mix.bed()
        for i, s in enumerate(slides):
            if i:
                mix.event('whoosh', starts[i] + FADE * 0.5)
            for at, kind, extra in s.sounds(starts[i]):
                if kind == 'voice':
                    mix.voice(at, extra)
                else:
                    mix.event(kind, at, extra)
        audio = mix.write(os.path.join(tmp, 'a.wav'), tmp)
        run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', silent, '-i', audio,
             '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
             '-t', f'{total:.3f}', '-movflags', '+faststart', out_path])
        return total
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ─── Batch ────────────────────────────────────────────────────────────────────

def contact_sheet(rows, out_path):
    """rows: [(post id, [story png paths])]"""
    tw, th, pad, label = 216, 384, 12, 40
    cols = max(len(p) for _, p in rows)
    sheet = Image.new('RGB', (pad + cols * (tw + pad), len(rows) * (th + label + pad) + pad), (18, 20, 32))
    d = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(SANS_B, 22)
    for r, (pid, paths) in enumerate(rows):
        y = pad + r * (th + label + pad)
        d.text((pad, y + 6), pid, font=font, fill=(230, 232, 255))
        for i, p in enumerate(paths):
            im = Image.open(p).convert('RGB').resize((tw, th), Image.LANCZOS)
            sheet.paste(im, (pad + i * (tw + pad), y + label))
    sheet.save(out_path, quality=85)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('batch')
    ap.add_argument('--only', help='comma-separated post ids')
    ap.add_argument('--no-video', action='store_true')
    # Voiceover is OFF unless asked for. The owner rejected the local Kokoro
    # voice: voiced videos are made in GrowPray-Studio with ElevenLabs instead.
    # --no-voice is still accepted so older commands keep working.
    ap.add_argument('--voice', action='store_true',
                    help='speak `say` lines with the local Kokoro voice (rejected by the owner; leave off)')
    ap.add_argument('--no-voice', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--out', help='output folder (default marketing/out/<batch name>)')
    args = ap.parse_args()

    with open(args.batch, encoding='utf-8') as f:
        batch = json.load(f)
    name = os.path.splitext(os.path.basename(args.batch))[0]
    out_root = args.out or os.path.join(ROOT, 'marketing', 'out', name)
    os.makedirs(out_root, exist_ok=True)
    verified = load_verified()
    only = set(args.only.split(',')) if args.only else None
    handle = batch.get('handle', '')
    base_tags = batch.get('hashtags', [])
    sheet_rows = []

    for n, post in enumerate(batch['posts']):
        pid = post['id']
        if only and pid not in only:
            continue
        pdir = os.path.join(out_root, pid)
        os.makedirs(pdir, exist_ok=True)
        # Clear the old slides (a post may have fewer now), but keep an existing
        # reel when this run isn't making a new one.
        for old in os.listdir(pdir):
            if old.endswith('.png') or old == 'caption.txt' or (old == 'reel.mp4' and not args.no_video):
                os.remove(os.path.join(pdir, old))
        accent = ACCENTS.get(post.get('accent', 'orange'), post.get('accent', '#e8a87c'))
        making_video = not args.no_video and post.get('video', True)
        voice = post.get('voice', batch.get('voice', DEFAULT_VOICE))
        speed = post.get('speed', batch.get('speed', DEFAULT_SPEED))
        story_paths, motion = [], []
        for size_name, (W, H) in SIZES.items():
            c = Ctx(W, H, accent, seed=n * 7 + 3, verified=verified, handle=handle)
            for i, s in enumerate(post['slides'], 1):
                kind = s['type']
                if kind == 'sequence':
                    bgs, fg = slide_sequence(s, c)
                elif kind in SLIDES:
                    bg, fg = SLIDES[kind](s, c)
                    bgs = [bg]
                else:
                    raise SystemExit(f"{pid}: unknown slide type '{kind}'")
                flat = Image.alpha_composite(bgs[-1], fg).convert('RGB')
                path = os.path.join(pdir, f'{size_name}_{i:02d}.png')
                flat.save(path, optimize=True)
                if size_name == 'story':
                    story_paths.append(path)
                    secs = duration(s, verified, len(bgs))
                    line = None
                    if s.get('say') and making_video and args.voice and not args.no_voice:
                        line = speak(s['say'], voice, speed)
                        secs = voiced_duration(s, verified, len(bgs), len(line) / SR_AUDIO, i == 1)
                    motion.append(MotionSlide(s, bgs, fg, secs, first=(i == 1), voice=line))
        secs = 0
        if making_video:
            secs = make_video(motion, os.path.join(pdir, 'reel.mp4'), *SIZES['story'], seed=n + 1)

        tags = ' '.join('#' + t.lstrip('#') for t in post.get('hashtags', []) + base_tags)
        with open(os.path.join(pdir, 'caption.txt'), 'w', encoding='utf-8') as f:
            f.write(post.get('caption', '').strip() + ('\n\n' + tags if tags else '') + '\n')
        sheet_rows.append((f"{pid} \u00b7 {post.get('format', '')} \u00b7 {post.get('hook', '')[:60]}", story_paths))
        print(f"{pid}: {len(post['slides'])} slides" + (f", {secs:.1f}s video" if secs else ''))

    if sheet_rows:
        contact_sheet(sheet_rows, os.path.join(out_root, 'contact.jpg'))
        print(f'Done: {out_root}')


if __name__ == '__main__':
    sys.exit(main())
