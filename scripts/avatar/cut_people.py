# 담당자(어른) 그림 오리기: 자홍색 배경에 네 명이 나란히 선 그림 → 한 사람씩 투명 배경 (2026-12-24)
#   python scripts/avatar/cut_people.py
#   <id>.webp = 온몸 600×800(학생 캐릭터와 같은 자리에 발이 옴), <id>-face.webp = 얼굴 300×300. 쓰는 곳: src/ui/personPic.js
import os
import numpy as np
from PIL import Image
from split_layers_util import cut_magenta

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'images', 'people')
SHEETS = {
    'n_people1': ('bakery-manager', 'library-manager', 'cafe-manager', 'logistics-manager'),
    'n_people2': ('mart-manager', 'laundry-manager', 'clean-manager', 'center-teacher'),
}
W, H = 600, 800
FEET, TALL = .952, .925  # 발끝 자리, 키 (칸 높이에서)


def people(a):
    """세로로 비어 있는 틈으로 네 사람을 나눔"""
    on = (a > .4).mean(0) > .004
    e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    got = [(p, q) for p, q in zip(e[::2], e[1::2]) if q - p > a.shape[1] * .05]
    assert len(got) == 4, got
    return got


os.makedirs(OUT, exist_ok=True)
for sheet, ids in SHEETS.items():
    c, a = cut_magenta(np.asarray(Image.open(os.path.join(HERE, 'art', f'{sheet}.jpg')).convert('RGB'), float))
    for (x0, x1), name in zip(people(a), ids):
        ys = np.flatnonzero((a[:, x0:x1] > .4).any(1))
        y0, y1 = ys[0], ys[-1] + 1
        pad = 4
        box = np.s_[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad]
        man = Image.fromarray(np.dstack([c[box], a[box] * 255]).round().clip(0, 255).astype('uint8'), 'RGBA')
        k = H * TALL / (y1 - y0)
        man = man.resize((round(man.width * k), round(man.height * k)), Image.LANCZOS)
        page = Image.new('RGBA', (W, H))
        page.alpha_composite(man, (max(0, (W - man.width) // 2), round(H * FEET - H * TALL - pad * k)), (max(0, (man.width - W) // 2), 0))
        page.save(os.path.join(OUT, f'{name}.webp'), quality=88, method=6)
        # 얼굴: 머리 꼭대기부터 가슴까지, 머리 가운데에 맞춤
        top = round(H * (FEET - TALL))
        head = np.asarray(page)[top:top + round(H * .16), :, 3] > 100
        cx = np.flatnonzero(head.any(0)).mean()
        s = round(H * .3)
        page.crop((round(cx - s / 2), top - round(s * .07), round(cx + s / 2), top + round(s * .93))).resize((300, 300), Image.LANCZOS).save(os.path.join(OUT, f'{name}-face.webp'), quality=88, method=6)
        print(name, man.size)
