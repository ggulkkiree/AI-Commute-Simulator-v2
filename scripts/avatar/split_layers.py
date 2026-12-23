# 캐릭터 밑그림(나노바나나) → 색을 갈아끼울 수 있는 층으로 나누기 (2026-12-22)
#   python scripts/avatar/split_layers.py <밑그림 폴더> public/avatars [머리,머리…]  (머리마다 30초쯤. 따로 돌리면 한꺼번에 됨)
# 밑그림: e_portrait_<머리>.jpg (1024x1024), e_poses_<머리>.jpg (1344x756, 왼쪽 출근복·가운데 잠옷·오른쪽 앉기)
#   배경 = 하늘색(#00D8F0), 머리 = 보라, 윗옷 = 초록 → 이 색을 보고 층을 나눔
# 걷는 그림: e_walk_<머리>.jpg (1344x756, 왼쪽부터 앞·뒤·옆 걸음·옆 서기) → back, side1, side2 (2026-12-23. 앞모습은 안 씀)
# 결과: <머리>.json = { portrait|work|sleep|seated|back|side1|side2: { base, skin, top, hair } } (webp, base64). 색 입히기는 src/ui/avatarPaint.js
import base64
import io
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter
from split_layers_util import spread

SRC, OUT = sys.argv[1], sys.argv[2]
HAIR = sys.argv[3].split(',') if len(sys.argv) > 3 else ('short', 'part', 'curly', 'bob', 'long', 'pony')
# 잘라 낼 자리 (x, y, w, h) → 결과 크기
CUTS = {
    'portrait': ('portrait', (112, 60, 800, 800), (480, 480)),
    'work': ('poses', (0, 92, 450, 600), (450, 600)),
    'sleep': ('poses', (448, 92, 450, 600), (450, 600)),
    'seated': ('poses', (894, 92, 450, 600), (450, 600)),
}


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255


def grow(a, n):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    return np.asarray(im.filter(ImageFilter.MaxFilter(n * 2 + 1)), float) / 255




def webp(rgb, a, q=86):
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).round().astype('uint8'), 'RGBA')
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, alpha_quality=90, method=6)
    return base64.b64encode(b.getvalue()).decode()


# 얼굴 자리: 두 눈 가운데 (x, y)와 크기 (얼굴 그림을 1로 봄)
FACES = {'portrait': [(510.5, 494, 1)], 'poses': [(223, 236, 70 / 209), (671, 236, 70 / 209), (1119.5, 252, 70 / 209)]}


def calm_face(im, faces):
    """굵은 눈썹과 작은 입을 피부로 지움 (표정은 src/ui/avatarPaint.js가 새로 그림. 선생님: '얼굴이 너무 단호해 보여')"""
    c = np.asarray(im.convert('RGB'), float).copy()
    yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]
    for ex, ey, k in faces:
        X, Y = (xx - ex) / k, (yy - ey) / k
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        hair = (np.minimum(r, b) - g > 10) & (b > r * .72)
        brow = (np.abs(np.abs(X) - 108) < 74) & (Y > -116) & (Y < -46)
        mouth = (np.abs(X) < 78) & (Y > 92) & (Y < 152)
        area = (np.abs(X) < 200) & (Y > -190) & (Y < 215)
        L = c @ np.array([.3, .59, .11])
        skin = area & ~hair & (r - b > 28) & (r > g) & (g > b) & (r > 175)
        mid = np.median(L[skin])
        ink = (brow & ~hair & (L < mid - 34)) | (mouth & (L < mid - 14))
        n = max(2, round(9 * k))
        hole = (grow(ink, n) > .5) & ~hair & (brow | mouth)
        good = skin & ~hole & (grow(hair, max(1, round(4 * k))) < .5)
        # 둘레 피부 색을 부드럽게 채움
        fill, w = np.zeros_like(c), np.zeros(L.shape)
        for s in (5 * k, 12 * k, 26 * k, 60 * k):
            ww = blur(good.astype(float), s)
            use = (w == 0) & (ww > .12)
            for i in range(3):
                fill[..., i][use] = (blur(c[..., i] / 255 * good, s) * 255 / np.maximum(ww, 1e-6))[use]
            w[use] = 1
        a = blur(hole & (w > 0), max(.6, 2.5 * k))[..., None]
        a = np.where(hair[..., None], 0, np.maximum(a, (hole & (w > 0))[..., None]))
        fill[w == 0] = c[w == 0]
        c = c * (1 - a) + fill * a
    return Image.fromarray(c.round().clip(0, 255).astype('uint8'))


def split(im, size):
    c = np.asarray(im.convert('RGB').resize(size, Image.LANCZOS), float)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    cyan = np.clip((np.minimum(g, b) - r) / 205, 0, 1)
    alpha = np.clip((1 - cyan - .1) / .78, 0, 1)
    solid = alpha > .97
    # 테두리에 묻은 배경색 빼기: 안쪽 색을 바깥으로 번지게
    core = np.asarray(Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.MinFilter(3))) > 0
    c = spread(c, core, 7)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    hair = (np.minimum(r, b) - g > 16) & (b > r * .72)
    top = (g - np.maximum(r, b) > 14) & ~hair
    skin = (r - b > 28) & (r > g) & (g > b) & (r > 138) & ~hair & ~top
    # 머리카락과 피부 사이의 불그스름한 점은 피부로 (안 그러면 머리색을 바꿔도 보라색 테두리가 남음)
    skin |= ~hair & ~top & (grow(hair, 4) > .5) & (grow(skin, 5) > .5) & (b > g * .86) & (r > 95) & (r > g * 1.12)
    inside = alpha > .02
    L = c @ np.array([.3, .59, .11])
    # 눈썹·이마선에 비친 보라색 → 갈색
    tinge = ~hair & ~top & (b > g * .84) & (r > g * 1.1)
    c[tinge, 2] = g[tinge] * .78
    c[tinge, 0] = np.minimum(r[tinge], g[tinge] * 1.4)
    out = {}
    masks = {k: (m & inside) for k, m in (('hair', hair), ('top', top), ('skin', skin))}

    def shade(m):
        v = L[m & solid]
        lo, mid, hi = np.percentile(v, (2, 50, 98))
        t = np.where(L < mid, .5 * (L - lo) / max(1, mid - lo), .5 + .5 * (L - mid) / max(1, hi - mid))
        return np.clip(t, 0, 1) * 255

    rest = ~(masks['hair'] | masks['top'] | masks['skin'])
    far = grow(masks['hair'], 3) < .5  # 머리카락 바로 옆은 보라색이 묻어 있으므로 조금 떨어진 색을 번지게
    away = grow(masks['top'], 2) < .5
    out['base'] = webp(spread(c, rest & core & far & away, 7), alpha * grow(rest & inside, 3))
    out['skin'] = webp(spread(c, masks['skin'] & core & far & away, 9), alpha * np.maximum(blur(masks['skin'], .7), grow(masks['skin'], 4) * (masks['hair'] | masks['top'])))
    for k, under in (('top', masks['hair']), ('hair', None)):
        s = np.repeat(shade(masks[k])[..., None], 3, 2)
        a = blur(masks[k], .7)
        if under is not None:
            a = np.maximum(a, grow(masks[k], 4) * under)
        out[k] = webp(spread(s, masks[k] & core, 6), alpha * a, 82)
    if masks['skin'].any():
        out['_skin'] = np.median(c[masks['skin'] & core], 0).round().tolist()
    return out


# 걷는 그림: 앞모습 눈 높이 → 출근복 그림과 키를 맞춤
WALK_EYE = {'short': 212, 'part': 230, 'curly': 233, 'bob': 236, 'long': 203, 'pony': 236}


def walkers(h, feet):
    """옆에 붙은 네 사람을 하나씩 떼어 출근복 그림과 같은 자리(450x600, 발 높이 feet)에 놓음"""
    im = Image.open(f'{SRC}/e_walk_{h}.jpg').convert('RGB')
    c = np.asarray(im, float)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    fg = (np.minimum(g, b) - r) < 100
    cols = np.concatenate([[False], fg.sum(0) > 3, [False]])
    edge = np.flatnonzero(cols[1:] != cols[:-1]).reshape(-1, 2)
    segs = [(a, z) for a, z in edge if z - a > 40]
    assert len(segs) == 4, (h, segs)
    k = 438 / (674 - WALK_EYE[h])
    green = (g - np.maximum(r, b) > 14) & fg
    skin = (r - b > 28) & (r > g) & (g > b) & (r > 138) & fg
    out = {}
    for name, (a, z) in zip(('back', 'side1', 'side2'), segs[1:]):
        rows = np.flatnonzero(fg[:, a:z].sum(1) > 3)
        if name == 'back':
            hem = np.flatnonzero(green[:, a:z].sum(1) > 40)[-1]  # 바지 가운데 = 뒤집는 축 (다리만 뒤집어 두 걸음을 만듦)
            legs = (fg & ~skin & ~green)[hem + 36:hem + 46, a:z]  # 손보다 아래
            xs = np.flatnonzero(legs.sum(0) > 6)
            cx = a + (xs[0] + xs[-1]) / 2
        else:  # 얼굴 앞쪽 끝을 맞춤 → 걸음을 바꿔도 머리가 흔들리지 않음
            xs = np.flatnonzero(skin[:300, a:z].sum(0) > 3)
            cx = a + xs[-1] - 86 / k
        a, z = max(0, a - 6), min(1344, z + 6)
        part = im.crop((a, 0, z, 756))
        part = part.resize((round(part.width * k), round(756 * k)), Image.LANCZOS)
        page = Image.new('RGB', (450, 600), (0, 216, 240))
        page.paste(part, (round(225 - (cx - a) * k), round(feet - (rows[-1] + 1) * k)))
        out[name] = page
    return out


os.makedirs(OUT, exist_ok=True)
for h in HAIR:
    if not all(os.path.exists(f'{SRC}/e_{t}_{h}.jpg') for t in ('portrait', 'poses', 'walk')):
        print('아직 없음:', h)
        continue
    art, sheets = {}, {}
    for pose, (sheet, (x, y, w, hh), size) in CUTS.items():
        im = sheets.setdefault(sheet, None) or calm_face(Image.open(f'{SRC}/e_{sheet}_{h}.jpg'), FACES[sheet])
        sheets[sheet] = im
        if h == 'pony' and pose in ('work', 'sleep'):
            y -= 9  # 묶은 머리 꼭대기가 잘리지 않게 (그릴 때 6만큼 내림: avatarPaint.js의 lift)
        art[pose] = split(im.crop((x, y, x + w, y + hh)), size)
    raw = np.asarray(sheets['poses'], float)[92:, :450]
    feet = np.flatnonzero((np.minimum(raw[..., 1], raw[..., 2]) - raw[..., 0] < 100).sum(1) > 3)[-1] + 1
    for pose, page in walkers(h, feet + (9 if h == 'pony' else 0)).items():
        art[pose] = split(page, (360, 480))
    print(h, 'feet', feet, {p: art[p].pop('_skin') for p in art})
    with open(f'{OUT}/{h}.json', 'w') as f:
        json.dump(art, f, separators=(',', ':'))
    print('  ', round(os.path.getsize(f'{OUT}/{h}.json') / 1024), 'KB')
