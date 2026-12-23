# 캐릭터 밑그림(제미나이) → 색을 갈아끼울 수 있는 층으로 나누기 (2026-12-24 새 캐릭터: 선생님이 고른 여섯 명)
#   python scripts/avatar/split_layers.py <밑그림 폴더> public/avatars [머리,머리…]
# 밑그림: portrait_<머리>.jpg (1024x1024), poses_<머리>.jpg (1344x756, 왼쪽 출근복·가운데 잠옷·오른쪽 앉기)
#   walk_<머리>.jpg (1344x756, 왼쪽부터 앞·뒤 걸음·옆 걸음·옆 서기)
#   배경 = 하늘색(#00D8F0), 머리 = 보라, 윗옷 = 초록 → 이 색을 보고 층을 나눔. 얼굴은 밑그림 그대로 씀
# 결과: <머리>.json = { portrait|work|sleep|seated|walk|back|side1|side2: { base, skin, top, hair, eye?, flip? } }
#   base = 그림 전체(머리·윗옷 자리는 잿빛), 나머지는 그 위에 색을 입혀 덮는 층 (webp, base64)
#   eye = 안경을 그릴 자리 [두 눈 가운데 x, y, 눈 사이] (옆모습은 [눈 x, y, 0]), flip = 걸음을 바꿀 때 다리만 뒤집는 높이
import base64
import io
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
HAIR = sys.argv[3].split(',') if len(sys.argv) > 3 else ('short', 'part', 'curly', 'bob', 'long', 'pony')
CYAN = np.array([0., 215., 239.])
BOX, PX, FEET, EYE, GAP = (300, 400), 1.6, 388, 88, 32.6  # 그림 상자, 상자 한 칸에 몇 점, 발바닥·눈 높이, 두 눈 사이


def img(m):
    return Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8'))


def blur(m, r):
    return np.asarray(img(m).filter(ImageFilter.GaussianBlur(r)), float) / 255


def grow(m, n):
    return np.asarray(img(m).filter(ImageFilter.MaxFilter(2 * n + 1))) > 127


def spread(rgb, known, n):
    """known 자리의 색을 바깥으로 번지게 (층 가장자리에 배경색이 묻지 않게)"""
    out, left = rgb.copy(), ~known
    for r in (1, 2.5, 6, n):
        w = blur(known.astype(float), r)
        use = left & (w > .02)
        for i in range(3):
            out[..., i][use] = (blur(rgb[..., i] / 255 * known, r) * 255 / np.maximum(w, 1e-6))[use]
        left &= ~use
    return out


def cut(c):
    """배경을 빼서 (색, 진하기). 반짝이 표시처럼 옅은 것은 속이 찬 곳에서 멀면 버림"""
    a = np.clip((1 - np.clip((np.minimum(c[..., 1], c[..., 2]) - c[..., 0]) / 205, 0, 1) - .1) / .78, 0, 1)
    a[~grow(a > .92, 2)] = 0
    # 가장자리: 섞인 하늘색을 덜어 내 테두리 선이 끊기지 않게
    t = np.clip(1 - (np.minimum(c[..., 1], c[..., 2]) - c[..., 0]) / 214, 0, 1)
    edge = grow(a < .1, 3) & (t < .97)
    purple = blur(((np.minimum(c[..., 0], c[..., 2]) - c[..., 1]) > 25).astype(float), 1.2) > .4
    gap = grow(purple, 6) & (t < .86) & ~edge  # 머리카락 사이에 갇힌 좁은 배경: 색은 옆 머리에서 가져옴
    a[gap] = np.minimum(a, np.clip((t - .25) / .75, 0, 1))[gap]
    c = c.copy()
    c[edge] = np.clip((c - (1 - t[..., None]) * CYAN) / np.maximum(t, .25)[..., None], 0, 255)[edge]
    dark = edge & (c @ np.array([.3, .59, .11]) < 105) & (c[..., 2] > c[..., 0])
    c[dark] = (c[dark] @ np.array([.3, .59, .11]))[:, None] * np.array([1.05, .97, .98])  # 짙은 테두리에 남은 푸른 기운
    return spread(c, (t > .38) & ~gap, 12), a


def split(c, a):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    L = c @ np.array([.3, .59, .11])
    fg = a > .02
    purple, green = np.minimum(r, b) - g, g - np.maximum(r, b)
    hair = fg & (purple > 12) & (b > r * .72)
    hair |= fg & (purple > 3) & (b > r * .7) & (L < 110) & grow(hair, 2)
    hair &= blur(hair.astype(float), 2.2) > .3  # 외톨이 점은 버림 (볼·입술)
    top = fg & (green > 9) & ~hair
    top &= blur(top.astype(float), 2.2) > .25
    skin = fg & (r - b > 22) & (r > g) & (g > b * .98) & (r > 120) & ~hair & ~top

    def shade(m):
        lo, mid, hi = np.percentile(L[m & (a > .97)], (1.5, 50, 98.5))
        t = np.where(L < mid, .5 * (L - lo) / max(1, mid - lo), .5 + .5 * (L - mid) / max(1, hi - mid))
        return np.repeat((np.clip(t, 0, 1) * 255)[..., None], 3, 2)

    base = c.copy()
    near = grow(hair | top, 2) & ~skin
    base[near] = np.repeat((L * .62)[..., None], 3, 2)[near]  # 경계에 보라·초록이 비치지 않게
    brow = fg & ~hair & ~top & ~near & (purple > 4) & (L < 150) & grow(hair, 16)
    base[brow] = (L[..., None] * np.array([1.18, .94, .86]))[brow]  # 앞머리에 가린 눈썹에 묻은 보라
    soft = {n: blur(m.astype(float), .6) * a for n, m in (('hair', hair), ('top', top), ('skin', skin))}
    return {
        'base': (base, a),
        'skin': (spread(c, skin, 6), soft['skin']),
        'top': (spread(shade(top), top, 6), soft['top']),
        'hair': (spread(shade(hair), hair, 6), soft['hair']),
    }, {'hair': hair, 'top': top, 'skin': skin}


def place(rgb, a, k, dx, dy, size):
    """k배로 줄여 (dx, dy)만큼 옮긴 새 종이"""
    p = np.dstack([rgb * a[..., None], a * 255]).clip(0, 255)
    out = []
    for i in range(4):
        m = Image.fromarray(p[..., i].astype('float32'), 'F')
        out.append(np.asarray(m.transform(size, Image.AFFINE, (1 / k, 0, -dx / k, 0, 1 / k, -dy / k), Image.BICUBIC) if k >= 1
                              else m.resize((round(m.width * k), round(m.height * k)), Image.LANCZOS).transform(size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy), Image.BICUBIC), float))
    al = np.clip(out[3], 0, 255) / 255
    return np.dstack(out[:3]) / np.maximum(al, 1e-3)[..., None], al


def webp(rgb, a, q):
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).round().astype('uint8'), 'RGBA')
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, alpha_quality=80, method=6)
    return base64.b64encode(b.getvalue()).decode()


def eyes(c, a, m, side):
    """짙은 눈동자 자리: 앞모습은 두 눈 가운데와 사이, 옆모습은 눈 하나"""
    L = c @ np.array([.3, .59, .11])
    ys, xs = np.nonzero(m['skin'])
    y0 = ys.min()
    neck = np.nonzero(m['top'])[0].min()
    dark = (L < 62) & ~grow(m['hair'], 1) & ~grow(a < .5, 7)
    dark[:y0], dark[neck:] = False, False
    solid = blur(dark.astype(float), 3) > .62  # 가는 선(눈썹·얼굴 테두리)은 빠지고 눈동자만 남음
    if not solid.any():
        solid = blur(dark.astype(float), 2.2) > .55
    y, x = np.nonzero(solid)
    if side:
        return [x.mean(), y.mean(), 0]
    mid = (x.min() + x.max()) / 2
    le, ri = x < mid, x >= mid
    a, b = x[le].mean(), x[ri].mean()
    return [(a + b) / 2, y.mean(), GAP]


def pack(c, a, k, dx, dy, size, box, eye=None, flip=None):
    L, _ = split(c, a)
    out = {n: webp(*place(rgb, al, k, dx, dy, size), 82 if n in ('base', 'skin') else 78) for n, (rgb, al) in L.items()}
    u = box[0] / size[0]
    if eye:
        out['eye'] = [round((eye[0] * k + dx) * u, 1), round((eye[1] * k + dy) * u, 1), eye[2]]
    if flip:
        out['flip'] = round((flip * k + dy) * u, 1)
    return out


def figures(path, n):
    """그림 한 장에서 사람을 하나씩: (색, 진하기, 머리끝, 발끝)"""
    c, a = cut(np.asarray(Image.open(path).convert('RGB'), float))
    cols = np.concatenate([[False], (a > .5).sum(0) > 2, [False]])
    e = np.flatnonzero(cols[1:] != cols[:-1]).reshape(-1, 2)
    segs = [(p, q) for p, q in e if q - p > 60]
    assert len(segs) == n, (path, segs)
    out = []
    for p, q in segs:
        p, q = max(0, p - 5), min(c.shape[1], q + 5)
        rows = np.flatnonzero((a[:, p:q] > .5).sum(1) > 2)
        out.append((c[:, p:q], a[:, p:q], rows[0], rows[-1] + 1))
    return out


def middle(m):
    x = np.flatnonzero(m.sum(0) > 2)
    return (x[0] + x[-1]) / 2


os.makedirs(OUT, exist_ok=True)
W, H = round(BOX[0] * PX), round(BOX[1] * PX)
for h in HAIR:
    art = {}
    poses = figures(f'{SRC}/poses_{h}.jpg', 3)
    c, a, y0, y1 = poses[0]
    k = (FEET - EYE) * PX / (y1 - eyes(c, a, split(c, a)[1], False)[1])  # 눈에서 발까지를 모두 같게 (묶은 머리는 머리끝이 더 높음)
    for name, (c, a, y0, y1) in zip(('work', 'sleep', 'seated'), poses):
        m = split(c, a)[1]
        e = eyes(c, a, m, False)
        art[name] = pack(c, a, k, 150 * PX - e[0] * k, FEET * PX - y1 * k, (W, H), BOX, e)
    walk = figures(f'{SRC}/walk_{h}.jpg', 4)
    c, a, y0, y1 = walk[3]
    kw = (FEET - EYE) * PX / (y1 - eyes(c, a, split(c, a)[1], True)[1])
    for name, (c, a, y0, y1) in zip(('walk', 'back', 'side1', 'side2'), walk):
        m = split(c, a)[1]
        hem = np.flatnonzero(m['top'].sum(1) > 30)[-1]
        if name in ('walk', 'back'):
            legs = (a > .5) & ~m['skin']
            hands = np.flatnonzero(m['skin'][hem - 40:hem + 110].sum(1) > 1)[-1] + hem - 40
            cx = middle(legs[hands + 6:hands + 14])  # 바지 가운데 = 뒤집는 축
            art[name] = pack(c, a, kw, 150 * PX - cx * kw, FEET * PX - y1 * kw, (W, H), BOX, eyes(c, a, m, False) if name == 'walk' else None, hands + 5)
        else:  # 얼굴 앞쪽 끝을 맞춤 → 걸음을 바꿔도 머리가 흔들리지 않음
            chin = np.flatnonzero(m['top'].sum(1) > 8)[0]
            nose = np.flatnonzero(m['skin'][:chin - 20].sum(0) > 2)[-1]
            art[name] = pack(c, a, kw, 193 * PX - nose * kw, FEET * PX - y1 * kw, (W, H), BOX, eyes(c, a, m, True))
    c, a = cut(np.asarray(Image.open(f'{SRC}/portrait_{h}.jpg').convert('RGB'), float))
    q = 480 / 836  # 얼굴 그림: 1024 그림에서 836칸만 (92, 28)부터
    art['portrait'] = pack(c, a, q, -92 * q, -28 * q, (480, 480), (240, 240), [510, 490, 57])  # 얼굴 그림은 여섯 장의 눈 자리가 같음
    with open(f'{OUT}/{h}.json', 'w') as f:
        json.dump(art, f, separators=(',', ':'))
    print(h, round(os.path.getsize(f'{OUT}/{h}.json') / 1024), 'KB', {n: (v.get('eye'), v.get('flip')) for n, v in art.items()})
