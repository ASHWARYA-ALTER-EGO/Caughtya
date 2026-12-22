"""Draws a cover picture for every map from its own board art: a close crop on the map's signature feature, a gold ring on it,
the name, a one-line hook and a few feature chips. Writes client/public/pop/cover-<id>.webp.
Run:  python scripts/make-covers.py      (needs Pillow; Windows fonts Impact and Bahnschrift, or edit FONTS)"""
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance
import os

PUB = 'client/public'
OUT = f'{PUB}/pop'
FONTS = {'title': 'C:/Windows/Fonts/impact.ttf', 'body': 'C:/Windows/Fonts/bahnschrift.ttf'}
W, H = 960, 640
GOLD = (242, 194, 48)

# id: (art file, focus point on the 2250 px art, zoom, title, hook, chips, ring label)
MAPS = {
    'rivercity': ('board-rivercity', (1450, 760), 1.0, 'Port Marlowe', 'The river that splits the city', ['Ferry', 'River bend', 'Harbour'], 'The bend'),
    'highcombe': ('board-highcombe', (1055, 290), 1.0, 'Vesper Heights', 'A hill town above the water', ['Cable car', 'Reservoir', 'No ferry'], 'Reservoir'),
    'saltcove': ('board-saltcove', (1560, 1130), 1.0, 'Sable Bay', 'A harbour city on the open sea', ['Ferry', 'Lighthouse isle', 'Piers'], 'Lighthouse isle'),
    'twinrivers': ('board-twinrivers', (1210, 790), 1.0, 'Fork Haven', 'Two rivers, one island', ['Ferry', 'Fork island', 'Bridges'], 'Fork island'),
    'lockhaven': ('board-lockhaven', (900, 610), 1.0, 'Venn Locks', 'A city of canals and bridges', ['Water taxi', 'Lock gates', 'Canals'], 'Canal crossing'),
    'illustrated': ('board-illustrated', (1340, 860), 1.0, 'Crown City', 'The illustrated capital', ['Final prize', 'Illustrated', 'River loop'], 'River loop'),
    'classic': ('board', (1385, 1040), 1.0, 'Old Smoke', 'Where it all began', ['Final prize', 'Original board', 'Ferry'], 'The river'),
    'highcombe-night': ('board-highcombe-night', (1055, 290), 1.0, 'Vesper After Dark', 'The hill town after midnight', ['Night art', 'Cable car', 'Reservoir'], 'Reservoir'),
    'saltcove-night': ('board-saltcove-night', (1560, 1130), 1.0, 'Sable Midnight', 'The bay under a black sky', ['Night art', 'Ferry', 'Lighthouse isle'], 'Lighthouse isle'),
    'twinrivers-night': ('board-twinrivers-night', (1210, 790), 1.0, 'Fork Haven Noir', 'Two rivers, no witnesses', ['Night art', 'Ferry', 'Fork island'], 'Fork island'),
    'lockhaven-night': ('board-lockhaven-night', (900, 610), 1.0, 'Venn Locks After Hours', 'Lock lamps on black water', ['Night art', 'Water taxi', 'Canals'], 'Canal crossing'),
}


def font(kind, size, bold=False):
    f = ImageFont.truetype(FONTS[kind], size)
    if kind == 'body':
        try:
            f.set_variation_by_name('Bold' if bold else 'Regular')
        except Exception:
            pass
    return f


def cover(mid, spec):
    art, (fx, fy), zoom, title, hook, chips, ring = spec
    src = Image.open(f'{PUB}/{art}.webp').convert('RGB')
    cw, ch = int(1180 / zoom), int(1180 * H / W / zoom)
    # keep the crop inside the art, with the focus point a little right of centre and above the text
    x0 = min(max(fx - int(cw * 0.55), 0), src.width - cw)
    y0 = min(max(fy - int(ch * 0.42), 0), src.height - ch)
    im = src.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.LANCZOS)
    night = mid.endswith('-night')
    im = ImageEnhance.Contrast(im).enhance(1.12)
    im = ImageEnhance.Color(im).enhance(1.1 if not night else 1.25)
    # focus point in cover coordinates
    px = int((fx - x0) * W / cw)
    py = int((fy - y0) * H / ch)
    # darken everything but the focus, so the highlight reads first
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).ellipse((px - 230, py - 170, px + 230, py + 170), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(120))
    dark = ImageEnhance.Brightness(im).enhance(0.55 if not night else 0.7)
    im = Image.composite(im, dark, mask)
    # bottom scrim for the type
    scrim = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(scrim)
    for y in range(H):
        t = max(0.0, (y - H * 0.42) / (H * 0.58))
        d.line([(0, y), (W, y)], fill=(5, 14, 10, int(235 * t ** 1.4)))
    im = Image.alpha_composite(im.convert('RGBA'), scrim)
    d = ImageDraw.Draw(im)
    # ring and label
    for r, a in ((46, 70), (38, 255)):
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(ov).ellipse((px - r, py - r, px + r, py + r), outline=GOLD + (a,), width=5 if r == 38 else 10)
        im = Image.alpha_composite(im, ov)
    d = ImageDraw.Draw(im)
    lf = font('body', 24, True)
    tw = d.textlength(ring, font=lf)
    bx = min(max(px + 58, 24), W - tw - 56)
    by = py - 62 if py > 150 else py + 58
    d.rounded_rectangle((bx, by, bx + tw + 28, by + 40), radius=20, fill=GOLD)
    d.text((bx + 14, by + 20), ring, font=lf, fill=(26, 20, 7), anchor='lm')
    # name, hook, chips
    tf = font('title', 84 if len(title) < 16 else 66)
    d.text((44, H - 168), title.upper(), font=tf, fill=(244, 237, 219), anchor='ls')
    d.text((46, H - 118), hook, font=font('body', 31), fill=(214, 224, 217), anchor='ls')
    x = 46
    cf = font('body', 24, True)
    for c in chips:
        w = d.textlength(c, font=cf) + 32
        d.rounded_rectangle((x, H - 92, x + w, H - 48), radius=22, outline=(244, 237, 219, 200), width=2)
        d.text((x + 16, H - 70), c, font=cf, fill=(244, 237, 219), anchor='lm')
        x += w + 12
    d.text((W - 44, 40), 'CAUGHTYA', font=font('body', 22, True), fill=(244, 237, 219, 190), anchor='ra')
    if night:
        veil = Image.new('RGBA', (W, H), (20, 30, 90, 40))
        im = Image.alpha_composite(im, veil)
    out = f'{OUT}/cover-{mid}.webp'
    im.convert('RGB').save(out, 'WEBP', quality=80, method=6)
    return os.path.getsize(out) // 1024


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for mid, spec in MAPS.items():
        print(f'cover-{mid}.webp  {cover(mid, spec)} KB')
