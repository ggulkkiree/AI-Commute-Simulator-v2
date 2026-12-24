# 길에 다니는 차의 칠: 차체(위 5/8)와 유리집(아래 3/8)을 펼친 그림 한 장
#   python scripts/blender/paint_cars.py public/models   → car-hatch.webp · car-sedan.webp · car-van.webp · car-truck.webp
# - 투명도 = 무엇인지: 255 칠(게임에서 색을 입힘) / 128 유리(반들거림) / 0 나머지 (고무·등·쇠)
import os
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from car_shapes import KINDS, Shape, rounded  # noqa: E402

OUT = sys.argv[1]
N, SS = 1024, 2
SPLIT = .625
C = {'paint': (255, 255, 255, 255), 'dark': (30, 33, 38, 0), 'seam': (120, 124, 130, 255), 'glass': (44, 62, 74, 128), 'pillar': (22, 25, 29, 128), 'head': (255, 248, 226, 0), 'lampbox': (92, 102, 110, 0),
     'tail': (206, 34, 26, 0), 'orange': (255, 146, 30, 0), 'grille': (24, 26, 30, 0), 'chrome': (212, 218, 223, 0), 'sill': (44, 48, 54, 0)}


def draw(kind):
    S = Shape(kind)
    k = S.k
    H = round(N * SPLIT) * SS
    u = ((np.arange(N * SS) + .5) / (N * SS))[None, :]
    v = ((np.arange(H) + .5) / H)[:, None]
    x, y, z = np.broadcast_arrays(*S.body(u, v))
    ay = np.abs(y)
    img = np.empty((*x.shape, 4), np.uint8)
    img[:] = C['paint']

    def put(mask, name):
        img[mask] = C[name]

    sideways = ay > .45
    for d in k['doors']:                                   # 문 이음새
        lean = d + np.where(d < k['doors'][-1], .05 * (z - .6), -.30 * np.maximum(0, .82 - z)) if kind != 'truck' else d + 0 * z
        put((np.abs(x - lean) < .0085) & (z > .36) & sideways, 'dark')
    put((np.abs(z - .372) < .008) & (x > k['doors'][0]) & (x < k['doors'][-1]) & sideways, 'dark')
    put((np.abs(z - (S.top(x) - .155)) < .006) & (x > S.x0 + .35) & (x < S.x1 - .3) & sideways, 'seam')      # 옆 선
    for w in k['wheels']:                                  # 바퀴 자리
        r = np.hypot(x - w, z - k['r'])
        put((r < k['r'] + .072) & (ay > .3), 'dark')
    put(z < .305 if kind != 'truck' else z < .40, 'sill')
    f, b = S.x0, S.x1                                      # 앞뒤
    if kind == 'truck':
        put((x < f + .30) & (rounded(ay, z, .40, .84, .58, .80, .05) < 0), 'lampbox')
        put((x < f + .30) & (rounded(ay, z, .44, .70, .60, .78, .05) < 0), 'head')
        put((x < f + .30) & (rounded(ay, z, .73, .88, .61, .77, .03) < 0), 'orange')
        put((x < f + .16) & (rounded(ay, z, -.36, .36, .60, .78, .03) < 0), 'grille')
        put((x < f + .5) & (z < .52), 'sill')
    else:
        zl = S.top(np.array(f + .16)) - .075
        put((x < f + .42) & (rounded(ay, z, .34, .90, zl - .075, zl + .055, .05) < 0), 'lampbox')
        put((x < f + .40) & (rounded(ay, z, .38, .72, zl - .055, zl + .038, .045) < 0), 'head')
        put((x < f + .46) & (rounded(ay, z, .745, .90, zl - .05, zl + .03, .03) < 0), 'orange')
        put((x < f + .12) & (rounded(ay, z, -.40, .40, .405, .545, .05) < 0), 'grille')
        put((x < f + .10) & (np.abs(z - .475) < .007) & (ay < .38), 'chrome')
        put((x < f + .10) & (rounded(ay, z, -.25, .25, zl - .04, zl + .015, .02) < 0), 'grille')
        zr = S.top(np.array(b - .14)) - .10
        put((x > b - .34) & (rounded(ay, z, .40, .92, zr - .085, zr + .07, .045) < 0), 'lampbox')
        put((x > b - .32) & (rounded(ay, z, .43, .92, zr - .065, zr + .052, .04) < 0), 'tail')
        put((x > b - .10) & (rounded(ay, z, .30, .42, zr - .03, zr + .03, .02) < 0), 'chrome')
        put((x > b - .12) & (z < .50), 'sill')
    top = img.copy()

    H2 = N * SS - H
    v2 = u                                                 # 가로 = 둘레
    u2 = ((np.arange(H2) + .5) / H2)[:, None]
    x, y, z = np.broadcast_arrays(*S.glass(u2, v2))
    img = np.empty((*x.shape, 4), np.uint8)
    img[:] = C['paint']
    zq = np.minimum(z, S.roof)
    fr, bk, sd = S.front(zq), S.back(zq), S.side(zq)
    flank = np.abs(y) / np.maximum(sd, .01)
    lo, hi = k['band']
    side = flank > .80
    spans = []
    for a, c in k['windows']:
        spans.append((fr + a if a == k['windows'][0][0] else a + 0 * z, bk + c if c < 0 and c == k['windows'][-1][1] else c + 0 * z))
    for a, c in spans:
        d = rounded(x, z, a, c, lo, hi, .05)
        put(side & (d < 0), 'pillar')
        put(side & (d < -.016), 'glass')
    ends = ~side & (z > lo - .03) & (z < hi + .035)
    ahead = x < (fr + bk) / 2
    put(ends & ahead, 'pillar')
    put(ends & (kind != 'truck'), 'pillar')
    inner = ~side & (z > lo - .005) & (z < hi + .01) & (np.abs(y) < sd - .085)
    put(inner & (ahead | (kind != 'truck')), 'glass')
    if kind == 'truck':
        put(~side & ~ahead & (rounded(y, z, -.42, .42, 1.25, 1.62, .04) < 0), 'glass')
    full = np.concatenate([top, img], 0).astype(float)
    out = full.reshape(N, SS, N, SS, 4).mean((1, 3))
    return Image.fromarray(out.round().astype('uint8'), 'RGBA')


os.makedirs(OUT, exist_ok=True)
for kind in KINDS:
    f = os.path.join(OUT, f'car-{kind}.webp')
    draw(kind).save(f, quality=88, method=6, exact=True, alpha_quality=100)
    print(kind, round(os.path.getsize(f) / 1024), 'KB')
