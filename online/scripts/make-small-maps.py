"""Makes a phone-sized copy (name-s.webp, 1400 px wide) of every board picture in client/public.
Run:  python scripts/make-small-maps.py        (needs Pillow)
Phones use the small copy; laptops and TVs keep the full one."""
import glob, os
from PIL import Image

for path in sorted(glob.glob('client/public/board*.webp')):
    if path.endswith('-s.webp'):
        continue
    out = path[:-5] + '-s.webp'
    im = Image.open(path).convert('RGB')
    w = 1400
    h = round(im.height * w / im.width)
    im.resize((w, h), Image.LANCZOS).save(out, 'WEBP', quality=74, method=6)
    print(f'{os.path.basename(out):34s} {os.path.getsize(path)//1024:5d} KB -> {os.path.getsize(out)//1024:5d} KB')
