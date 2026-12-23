# 회사마다 다른 일하는 방 그림: art/n_w_<방>.jpg (나노바나나 그림) → public/images/scenes/v4/work-<방>.webp (16:9, 1600×900)
#   python scripts/avatar/cut_rooms.py scripts/avatar/art public/images/scenes/v4
import os
import sys

from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
for n in ('library', 'laundry', 'clean', 'mart', 'cafe', 'logistics'):
    im = Image.open(os.path.join(src, f'n_w_{n}.jpg')).convert('RGB')
    w, h = im.size
    if w * 9 > h * 16:  # 16:9로 가운데를 자름
        nw = h * 16 // 9
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = w * 9 // 16
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((1600, 900), Image.LANCZOS)
    im.save(os.path.join(dst, f'work-{n}.webp'), 'WEBP', quality=84, method=6)
    print(n, (w, h))