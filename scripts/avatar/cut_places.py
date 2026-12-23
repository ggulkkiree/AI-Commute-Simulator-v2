"""동네 그림(public/town/*.webp)에서 집·취업센터·회사 일곱 곳을 네모로 잘라 카드 그림으로 (public/images/cards/place-<id>.webp, 360²).
쓰는 법: python scripts/avatar/cut_places.py public/town public/images/cards
"""
import sys
from pathlib import Path

from PIL import Image

# id: (동네, 왼쪽, 위, 한 변) — 1344×756 기준
PLACES = {
    'home': ('haessal-dong', 290, 128, 280),
    'job-center': ('central-market', 14, 112, 276),
    'haessal-mart': ('central-market', 520, 120, 284),
    'pogeun-laundry': ('bakery-street', 28, 146, 262),
    'sunshine-bakery': ('bakery-street', 532, 140, 272),
    'blue-library': ('byeolbit-dong', 82, 108, 312),
    'byeolbit-cafe': ('byeolbit-dong', 506, 128, 292),
    'banjjak-clean': ('byeolbit-dong', 934, 142, 276),
    'green-logistics': ('industrial', 546, 116, 290),
}

src, out = Path(sys.argv[1]), Path(sys.argv[2])
for pid, (town, x, y, w) in PLACES.items():
    im = Image.open(src / f'{town}.webp').convert('RGB')
    k = im.width / 1344
    box = [round(v * k) for v in (x, y, x + w, y + w)]
    im.crop(box).resize((360, 360), Image.LANCZOS).save(out / f'place-{pid}.webp', quality=86, method=6)
    print(pid, box)
