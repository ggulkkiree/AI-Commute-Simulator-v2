# 3D 버스의 칠: 차체 겉면을 펼친 그림 (노선 종류마다 한 장)
#   python scripts/blender/paint_bus.py public/models          → bus-trunk.webp · bus-branch.webp · bus-express.webp · bus-village.webp · bus-circular.webp
#   python scripts/blender/paint_bus.py <폴더> --look trunk     → 블렌더 미리보기용 wrap.png
# - 가로 = 둘레 u (앞 가운데가 그림 한가운데, 왼쪽 = 문 쪽. 밖에서 본 그대로, 앞쪽은 더 촘촘), 세로 = 높이 z. build_bus.py 가 적어 둔 bus_size.json 의 치수를 씀
# - 글자와 무늬는 직접 그린 것 (실제 회사 이름·상표 없음)
import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
K = json.load(open(os.path.join(HERE, 'bus_size.json')))
P1, P2, P3, P4, P5 = K['P']
ZT, L = K['ZT'], K['L']
W, H = 4096, 768
SS = 2
COLORS = {'trunk': '#2a63dc', 'branch': '#2f9e4c', 'express': '#d8362f', 'village': '#69b42d', 'circular': '#f2b61f'}
CREAM = '#fbf3e2'
FONT = 'C:/Windows/Fonts/malgunbd.ttf'


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def u_of(px):
    t = (.5 - px / (W * SS)) * 2
    a = np.abs(t)
    f, s = K['uFront'], K['frontShare']
    return np.sign(t) * np.where(a < s, a / s * f, f + (a - s) / (1 - s) * (P5 - f))


def px_of(u):
    a, f, s = abs(u), K['uFront'], K['frontShare']
    t = a / f * s if a < f else s + (a - f) / (P5 - f) * (1 - s)
    return (.5 - (t if u >= 0 else -t) / 2) * W * SS


def py_of(z):
    return (1 - (z - .28) / (ZT - .28)) * H * SS


def u_at(y):
    b = .13
    y0 = (y - b / 2) / (1 - b / L)
    return P2 + y0 + L / 2 - .36


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def paint(kind):
    main = rgb(COLORS[kind])
    dark = main * .80
    u = u_of(np.arange(W * SS) + .5)[None, :]
    z = (ZT - (np.arange(H * SS) + .5) / (H * SS) * (ZT - .28))[:, None]
    a = np.abs(u)
    img = np.broadcast_to(main, (H * SS, W * SS, 3)).copy()

    def put(mask, color, k=1.):
        m = (mask.astype(float) * k)[..., None]
        img[:] = img * (1 - m) + color * m

    d = a - P2                                             # 옆면이 시작되는 곳에서 뒤로 간 거리
    # 크림색 물결: 앞 모서리의 등을 감싸고 옆 아래를 따라 뒤로 가며 가늘어짐
    lo = .28 + .10 * smooth(d / 2.5) + .26 * smooth((d - 2) / 7)
    hi = 1.06 - .16 * smooth((d - .5) / 4.5) + .10 * smooth((d - 5.5) / 3)
    sweep = .62 + .34 * smooth((z - .60) / .46)            # 앞면에서 크림색이 시작되는 자리 (아래는 안쪽, 위는 바깥쪽)
    cream = (a > sweep) & (z < np.where(a < P2, 1.10, hi)) & (z > np.where(a < P2, .0, lo))
    put(cream, rgb(CREAM))
    line = (a > sweep - .045) & (a <= sweep) & (z < 1.10)
    put(line, dark)
    for q, w in ((hi + .035, .020), (hi + .085, .010)):    # 물결을 따라가는 가는 줄
        put((a > P2) & (np.abs(z - q) < w) & (d < L - 1.2), rgb(CREAM))
    # 뒤쪽 빗금 셋
    for k in range(3):
        c = u_at(L / 2 - 2.15) + k * .30 - (z - 1.0) * .42
        put((np.abs(a - c) < .075) & (z > lo) & (z < 2.9), rgb(CREAM), .96)
    # 지붕 아래 가는 줄, 지붕은 밝게
    put((np.abs(z - 2.80) < .012) & (a > P2 + .1) & (a < P3), rgb(CREAM))
    put(z > 3.06, rgb('#f2f3f1'), .0)

    im = Image.fromarray(np.clip(img, 0, 255).astype('uint8'))
    g = ImageDraw.Draw(im, 'RGBA')
    ink = (20, 24, 32, 92)
    lit = (255, 255, 255, 46)

    def seam(x0, z0, x1, z1, w=2.6):                       # 철판 이음새: 어두운 줄 + 밝은 줄
        g.line([(px_of(x0), py_of(z0)), (px_of(x1), py_of(z1))], fill=ink, width=round(w * SS / 1.4))
        o = 1.5 * SS
        g.line([(px_of(x0) + (o if x0 == x1 else 0), py_of(z0) + (o if z0 == z1 else 0)), (px_of(x1) + (o if x0 == x1 else 0), py_of(z1) + (o if z0 == z1 else 0))], fill=lit, width=round(w * SS / 1.8))

    yf, yr = K['yFront'], K['yRear']
    for s in (-1, 1):
        cuts = [yf + .75, yf + 1.42, yr - 1.75, yr - .72, yr + .72, yr + 1.6] if s > 0 else [yf - 1.2, yf + .75, yf + 1.75, yf + 2.75, yr - 1.4, yr - .72, yr + .72, yr + 1.6]
        for y in cuts:
            q = u_at(y)
            if s > 0 and K['doorM'][0] - .1 < q < K['doorM'][1] + .1:
                continue
            seam(s * q, .33, s * q, 1.10)
        seam(s * (P2 + .02), 1.10, s * (P3 - .02), 1.10, 2.2)
        seam(s * (P2 + .02), 2.52, s * (P3 - .02), 2.52, 2.2)
        q = u_at(yr + 1.15)                                # 주유구, 뒤 숨구멍
        g.rounded_rectangle(sorted_box(px_of(s * (q - .14)), py_of(.98), px_of(s * (q + .14)), py_of(.74)), 10 * SS, outline=ink, width=3 * SS)
        q0, q1 = u_at(yr + 1.72), u_at(yr + 2.32)
        for k in range(7):
            zz = .56 + k * .055
            g.line([(px_of(s * q0), py_of(zz)), (px_of(s * q1), py_of(zz))], fill=(18, 20, 26, 150), width=4 * SS)
    seam(-.60, 1.0, .60, 1.0, 2.2)                         # 앞 뚜껑
    seam(-.60, .70, .60, .70, 2.2)

    # 글자: 해 무늬 + 햇살버스
    f = ImageFont.truetype(FONT, 46 * SS)
    for s, y in ((1, yf + 2.02 + 1.9), (-1, yf + 1.35)):
        cx, cy = px_of(s * u_at(y)), py_of(2.655)
        tile = Image.new('RGBA', (330 * SS, 74 * SS))
        t = ImageDraw.Draw(tile)
        c = (37 * SS, 37 * SS)
        for k in range(12):
            q = 2 * np.pi * k / 12
            t.line([(c[0] + np.cos(q) * 20 * SS, c[1] + np.sin(q) * 20 * SS), (c[0] + np.cos(q) * 31 * SS, c[1] + np.sin(q) * 31 * SS)], fill=(255, 201, 60, 255), width=5 * SS)
        t.ellipse((c[0] - 15 * SS, c[1] - 15 * SS, c[0] + 15 * SS, c[1] + 15 * SS), fill=(255, 201, 60, 255))
        t.text((82 * SS, 37 * SS), '햇살버스', font=f, fill=(255, 255, 255, 255), anchor='lm')
        im.paste(tile, (round(cx - tile.width / 2), round(cy - tile.height / 2)), tile)
    im = im.resize((W, H), Image.LANCZOS)
    # 아주 옅은 얼룩: 단색이 너무 매끈해 보이지 않게, 아래쪽은 흙먼지로 조금 어둡게
    r = np.random.default_rng(3)
    n = Image.fromarray((r.random((H // 24, W // 24)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(8))
    v = 1 + (np.asarray(n, float) / 255 - .5) * .05
    zz = (ZT - (np.arange(H) + .5) / H * (ZT - .28))[:, None]
    v = v * (1 - .13 * smooth((.62 - zz) / .34))
    return Image.fromarray(np.clip(np.asarray(im, float) * v[..., None], 0, 255).astype('uint8'))


def sorted_box(x0, y0, x1, y1):
    return (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))


os.makedirs(OUT, exist_ok=True)
if '--look' in sys.argv:
    paint(sys.argv[sys.argv.index('--look') + 1]).save(os.path.join(OUT, 'wrap.png'))
else:
    for kind in COLORS:
        f = os.path.join(OUT, f'bus-{kind}.webp')
        paint(kind).save(f, quality=84, method=6)
        print(kind, round(os.path.getsize(f) / 1024), 'KB')
