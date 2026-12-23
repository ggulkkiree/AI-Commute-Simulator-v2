# 캐릭터 밑그림(나노바나나) → 귀엽게(큰 머리·짧은 몸) 줄이고, 색을 갈아끼울 수 있는 층으로 나누기 (2026-12-23)
#   python scripts/avatar/split_layers.py <밑그림 폴더> public/avatars [머리,머리…]  (머리마다 따로 돌리면 한꺼번에 됨)
# 밑그림: e_portrait_<머리>.jpg (1024x1024), e_poses_<머리>.jpg (1344x756, 왼쪽 출근복·가운데 잠옷·오른쪽 앉기)
#   배경 = 하늘색(#00D8F0), 머리 = 보라, 윗옷 = 초록 → 이 색을 보고 층을 나눔
# 걷는 그림: e_walk_<머리>.jpg (1344x756, 왼쪽부터 앞·뒤·옆 걸음·옆 서기) → back, side1, side2 (앞모습은 안 씀)
# 결과: <머리>.json = { portrait|work|sleep|seated|back|side1|side2: { base, skin, top, head, hair } } (webp, base64)
#   base = 바지·신발·흰 티, skin = 목·손, head = 얼굴(눈·코·입을 지운 맨얼굴), 눈·코·입과 색은 src/ui/avatarPaint.js가 그림
import base64
import io
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
HAIR = sys.argv[3].split(',') if len(sys.argv) > 3 else ('short', 'part', 'curly', 'bob', 'long', 'pony')
CYAN = (0, 216, 240)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255


def grow(a, n):
    """둘레로 n칸 넓힘 (가로·세로를 따로, 두 배씩 뛰어서 빠르게)"""
    m = (np.clip(a, 0, 1) * 255).astype('uint8')
    for _ in range(2):
        m, left, step = np.pad(m, ((0, 0), (n, n))), 2 * n, 1
        while left > 0:
            d = min(step, left)
            m = np.maximum(m[:, d:], m[:, :-d])
            left -= d
            step *= 2
        m = m.T
    return m / 255


def spread(rgb, known, n):
    """known 자리의 색을 바깥으로 n칸쯤 번지게 (층 가장자리의 아래를 채움)"""
    out, left = rgb.copy(), ~known
    for r in (n / 5, n / 2.2, n, n * 3):
        w = blur(known.astype(float), r)
        use = left & (w > .03)
        for i in range(3):
            out[..., i][use] = (blur(rgb[..., i] / 255 * known, r) * 255 / np.maximum(w, 1e-6))[use]
        left &= ~use
    return out


def bare_face(im, faces):
    """눈·눈썹·코·입을 피부로 지움. faces = (두 눈 가운데 x, y, 크기, 옆모습?) — 크기는 얼굴 그림을 1로 봄"""
    c = np.asarray(im.convert('RGB'), float).copy()
    yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]
    for ex, ey, k, side in faces:
        X, Y = (xx - ex) / k, (yy - ey) / k
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        hair = (np.minimum(r, b) - g > 10) & (b > r * .72)
        hair &= blur(hair.astype(float), max(1, 5 * k)) > .42  # 눈썹에 비친 보라색 점은 머리카락이 아님
        if side:
            hair &= ~((X > -45) & (Y > -122) & (Y < -40) & (blur(hair.astype(float), 16 * k) < .5))
        L = c @ np.array([.3, .59, .11])
        skin = ~hair & (r - b > 28) & (r > g) & (g > b) & (r > 175)
        if side:
            area = (np.abs(X) < 210) & (Y > -190) & (Y < 215)
            hole = ((X / 58) ** 2 + (Y / 72) ** 2 < 1) | ((np.abs(X) < 62) & (Y > -112) & (Y < -50)) | ((X > -20) & (X < 80) & (Y > 88) & (Y < 150))
            hole &= (np.minimum(g, b) - r) < 20  # 얼굴 밖(배경)은 그대로
        else:
            area = (np.abs(X) < 200) & (Y > -190) & (Y < 215)
            S = np.abs(X)
            hole = ((S - 104) / 70) ** 2 + (Y / 60) ** 2 < 1
            hole |= (X / 50) ** 2 + ((Y - 62) / 46) ** 2 < 1
            hole |= (S < 78) & (Y > 92) & (Y < 152)
            hole |= grow((np.abs(S - 108) < 74) & (Y > -116) & (Y < -46) & ~hair & (L < np.median(L[skin & area]) - 34), max(2, round(9 * k))) > .5
        hole &= ~hair
        good = skin & area & ~hole & (grow(hair, max(1, round(4 * k))) < .5)
        fill, w = np.zeros_like(c), np.zeros(L.shape)
        for s, least in ((12 * k, .12), (26 * k, .12), (60 * k, .12), (75 * k, .02)):  # 둘레 피부 색을 부드럽게 채움
            ww = blur(good.astype(float), s)
            use = (w == 0) & (ww > least)
            for i in range(3):
                fill[..., i][use] = (blur(c[..., i] / 255 * good, s) * 255 / np.maximum(ww, 1e-6))[use]
            w[use] = 1
        soft = np.dstack([blur(fill[..., i] / 255, 7 * k) for i in range(3)]) * 255
        full = blur((w > 0).astype(float), 7 * k)
        fill = np.where((full > .98)[..., None], soft, fill)
        a = blur(hole & (w > 0), max(.6, 4 * k))[..., None]
        a = np.where(hair[..., None], 0, np.maximum(a, (hole & (w > 0))[..., None]))
        fill[w == 0] = c[w == 0]
        c = c * (1 - a) + fill * a
    return c


# 턱선: (눈높이에서 아래로, 얼굴 반쪽 폭) — 얼굴 그림(1024) 크기
JAW = [(-263, -9), (-262, 0), (-250, 80), (-215, 150), (-160, 182), (-100, 192), (40, 194), (80, 187), (115, 172), (145, 152), (170, 127), (190, 99), (205, 68), (214, 38), (218, 0), (219, -9)]


def split(c, spec):
    """색을 보고 층으로 → {이름: (색, 진하기)}"""
    (cx, chin), k = spec['at'], spec['k']
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    alpha = np.clip((1 - np.clip((np.minimum(g, b) - r) / 205, 0, 1) - .1) / .78, 0, 1)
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
    yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]
    ex, ey, u, side = spec['eye']  # 두 눈 가운데와 크기 (얼굴 그림을 1로 봄)
    X, Y = (xx - ex) / u, (yy - ey) / u
    # 눈썹 둘레에 남은 보라색 점은 머리카락이 아님
    brow = (Y > -128) & (Y < 40) & ((X > -45) if side else (np.abs(X) < 186)) & (blur(hair.astype(float), max(1, (16 if side else 7) * u)) < .5)
    hair, skin = hair & ~brow, skin | (hair & brow)
    L = c @ np.array([.3, .59, .11])
    tinge = ~hair & ~top & (b > g * .84) & (r > g * 1.1)  # 이마선에 비친 보라색 → 갈색
    c[tinge, 2] = g[tinge] * .78
    c[tinge, 0] = np.minimum(r[tinge], g[tinge] * 1.4)
    hair, top, skin = hair & inside, top & inside, skin & inside
    # 머리카락 사이·바깥의 짙은 테두리도 머리카락으로 (가장자리가 점점이 끊기지 않게)
    hair |= ~top & ~skin & inside & (L < 120) & (grow(hair, 2) > .5) & (grow(top, 3) < .5) & (yy < chin + 60 * k)

    def shade(m):
        lo, mid, hi = np.percentile(L[m & solid], (2, 50, 98))
        t = np.where(L < mid, .5 * (L - lo) / max(1, mid - lo), .5 + .5 * (L - mid) / max(1, hi - mid))
        return np.repeat((np.clip(t, 0, 1) * 255)[..., None], 3, 2)

    rest = ~(hair | top | skin)
    far, away = grow(hair, 3) < .5, grow(top, 2) < .5  # 바로 옆은 색이 묻어 있으므로 조금 떨어진 색을 번지게
    # 머리를 키우면 드러나는 틈: 얼굴 둘레의 자투리는 얼굴로, 머리카락에 가려졌던 어깨는 윗옷으로 채움
    near = round(7 * k)
    face = skin | (rest & solid & (yy < chin + 5 * k) & (grow(skin, near) > .5))
    s = np.abs(xx - cx) / k
    cover = hair | (rest & (grow(hair, round(3 * k)) > .5) & (s > 42))
    shoulder = cover & (s < spec['shoulder']) & (yy > chin + k * (10 + np.clip(s - 30, 0, 99) * .42))
    top_a = np.maximum(np.maximum(blur(top, .7), grow(top, near) * hair), blur(shoulder, .7))
    head, head_a = spread(c, skin & core & far & away, 14), alpha * np.maximum(blur(face, .7), grow(face, near) * hair)
    if side is False:  # 앞 얼굴: 얼룩 없이 매끈한 얼굴판 (턱선은 밑그림과 같고 이마는 머리카락 밑까지)
        half = np.interp(Y, *zip(*JAW))
        plate = np.clip((half - np.abs(X)) * u + .5, 0, 1)
        good = skin & core & (np.abs(X) < half - 8) & (grow(hair, max(2, round(12 * u))) < .5) & (Y > -150) & (Y < 214)
        P = np.dstack([np.ones_like(X), X / 200, Y / 200, (X / 200) ** 2, (Y / 200) ** 2, X * Y / 4e4])
        fit = P @ np.linalg.lstsq(P[good], c[good], rcond=None)[0]
        mid = np.median(c[good], 0)
        fit = np.clip(mid + (fit - mid) * .8, mid - 34, mid + 20)
        head = head * (1 - plate[..., None]) + fit * plate[..., None]
        # 얼굴판과 머리카락 사이의 가는 틈
        slit = ~hair & ~top & solid & (np.abs(X) > 120) & (Y > -215) & (Y < 165) & (grow(plate, max(2, round(17 * u))) > .5) & ((Y < 60) | (grow(hair, max(2, round(22 * u))) > .5))
        slit = blur(slit, .7)
        head = np.where((slit > plate)[..., None] & ((np.abs(X) < half + 17) & ((Y < -40) | (Y > 105)))[..., None], fit, head)
        ear = (np.abs(X) > 170) & (Y > -40) & (Y < 110)
        head_a = np.maximum(plate * np.where(hair | (Y > -60), np.maximum(alpha, hair), alpha), np.maximum(head_a * ear, alpha * slit))
    dirty = grow(hair, round(6 * k)) > .5
    return {
        'head': (head, head_a),
        'base': (spread(c, rest & core & far & away, 7), alpha * grow(rest & inside, 3) * ~(cover & (s > 60))),
        'skin': (spread(c, skin & core & far & away, 14), alpha * np.maximum(blur(skin, .7), grow(skin, 7) * (hair | top))),
        'top': (spread(shade(top), top & core & ~dirty, 9), alpha * top_a),
        'hair': (spread(shade(hair), hair & core, 6), alpha * blur(hair, .7)),
    }


def warp(rgb, a, xs, ys, size):
    """가로·세로를 따로 늘이고 줄임. xs·ys = [(밑그림 자리, 새 자리), …]"""
    p = np.dstack([rgb * a[..., None], a * 255])
    for axis, pts, n in ((1, xs, size[0]), (0, ys, size[1])):
        old, new = zip(*pts)
        t = np.arange(n * 3) / 3 - 1 / 3  # 한 칸을 3번 읽어 고르게
        at = np.interp(t, new, old)
        at = np.where(t < new[0], old[0] + (t - new[0]) * (old[1] - old[0]) / (new[1] - new[0]), at)
        at = np.where(t > new[-1], old[-1] + (t - new[-1]) * (old[-1] - old[-2]) / (new[-1] - new[-2]), at)
        m = p.shape[axis]
        i = np.floor(at).astype(int)
        f = (at - i).reshape((-1, 1, 1) if axis == 0 else (1, -1, 1))
        ok = ((at >= 0) & (at <= m - 1)).reshape(f.shape)
        q = (np.take(p, np.clip(i, 0, m - 1), axis) * (1 - f) + np.take(p, np.clip(i + 1, 0, m - 1), axis) * f) * ok
        p = q.reshape((n, 3) + q.shape[1:]).mean(1) if axis == 0 else q.reshape((q.shape[0], n, 3, 4)).mean(2)
    al = p[..., 3] / 255
    return p[..., :3] / np.maximum(al, 1e-4)[..., None], al


def webp(rgb, a, q=86):
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).round().astype('uint8'), 'RGBA')
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, alpha_quality=90, method=6)
    return base64.b64encode(b.getvalue()).decode()


def cute(c, spec):
    """머리는 턱을 가운데로 키우고, 몸은 세로로 줄임"""
    (cx, chin), (nx, nchin), (sx, sy), body_x, body_y, size = (spec[k] for k in ('at', 'to', 'grow', 'x', 'y', 'size'))
    L = split(c, spec)
    yy = np.arange(c.shape[0])[:, None]
    k = spec['k']
    head_x = [(cx - 100, nx - 100 * sx), (cx + 100, nx + 100 * sx)]
    head_y = [(chin - 100, nchin - 100 * sy), (chin, nchin), (chin + 100, nchin + 100 * spec['tail'])]
    hair_x, hair_y = head_x, head_y
    if 'far' in spec:  # 묶은 머리가 그림 밖으로 나가지 않게, 얼굴에서 먼 머리카락은 덜 키움
        l, rr, up, g = spec['far']
        hair_x = [(cx - l - 100, nx - l * sx - 100 * g), (cx - l, nx - l * sx), (cx + rr, nx + rr * sx), (cx + rr + 100, nx + rr * sx + 100 * g)]
        hair_y = [(chin - up - 100, nchin - up * sy - 100 * g), (chin - up, nchin - up * sy)] + head_y[1:]
    is_head = yy < chin + 5 * k
    out = {}
    for name, (rgb, a) in L.items():
        if name == 'hair':
            out['hair'] = webp(*warp(rgb, a, hair_x, hair_y, size), 82)
        elif name == 'head':
            out['head'] = webp(*warp(rgb, a * is_head, head_x, head_y, size))
        elif name == 'skin':
            out['skin'] = webp(*warp(rgb, a * (yy > chin - 22 * k), body_x, body_y, size))
        elif name == 'base':  # 귀 둘레 같은 머리 쪽 자투리는 버림
            out['base'] = webp(*warp(rgb, a * (yy > chin), body_x, body_y, size))
        else:
            out['top'] = webp(*warp(rgb, a, body_x, body_y, size), 82)
    return out


# 전신 (밑그림 자리: 눈 236, 턱 310, 어깨 318, 옷자락 505, 발목 636, 바닥 = feet)
def standing(cx, feet, chin=310, legs=.42, width=1.04):
    y = [(chin + 8, 330), (505, 474), (638, 474 + 133 * legs)]
    return {'at': (cx, chin), 'to': (225, 338), 'grow': (1.6, 1.46), 'tail': 1.05, 'k': 1, 'eye': (cx, chin - 74, 70 / 209, False), 'shoulder': 88, 'size': (450, 600),
            'x': [(cx - 100, 225 - 100 * width), (cx + 100, 225 + 100 * width)], 'y': y + [(feet, 583)]}


def seated(cx, feet):
    return {**standing(cx, feet, 326), 'to': (225, 350), 'y': [(334, 342), (500, 470), (560, 512), (638, 545), (feet, 583)]}


# 걷는 그림: 앞모습 눈 높이 → 출근복 그림과 키를 맞춤
WALK_EYE = {'short': 212, 'part': 230, 'curly': 233, 'bob': 236, 'long': 203, 'pony': 236}


def walkers(h, feet):
    """옆에 붙은 네 사람을 하나씩 떼어 출근복 그림과 같은 자리(450x756, 발 높이 feet)에 놓음"""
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
        page = Image.new('RGB', (450, 756), CYAN)
        page.paste(part, (round(225 - (cx - a) * k), round(feet - (rows[-1] + 1) * k)))
        out[name] = page
    return out


os.makedirs(OUT, exist_ok=True)
for h in HAIR:
    if not all(os.path.exists(f'{SRC}/e_{t}_{h}.jpg') for t in ('portrait', 'poses', 'walk')):
        print('아직 없음:', h)
        continue
    art = {}
    k = 70 / 209
    sheet = Image.open(f'{SRC}/e_poses_{h}.jpg')
    raw = np.asarray(sheet.convert('RGB'), float)
    feet = int(np.flatnonzero((np.minimum(raw[..., 1], raw[..., 2]) - raw[..., 0] < 100)[:, :450].sum(1) > 3)[-1]) + 1
    c = bare_face(sheet, [(223, 236, k, False), (671, 236, k, False), (1119.5, 252, k, False)])
    art['work'] = cute(c[:, 0:450], standing(223, feet))
    art['sleep'] = cute(c[:, 448:898], standing(223, feet))
    art['seated'] = cute(c[:, 894:1344], seated(225.5, feet))
    for pose, page in walkers(h, feet).items():
        side = pose != 'back'
        p = bare_face(page, [(285, 236, k, True)]) if side else np.asarray(page, float)
        art[pose] = cute(p, {**standing(225, feet), 'shoulder': 34 if side else 88, 'eye': (285, 236, k, True if side else None),
                              **({'far': (40, 90, 170, .95)} if h == 'pony' and side else {})})
    q = .6  # 얼굴 그림은 줄여서 (빠르게)
    p = bare_face(Image.open(f'{SRC}/e_portrait_{h}.jpg').convert('RGB').resize((614, 614), Image.LANCZOS), [(510.5 * q, 494 * q, q, False)])
    art['portrait'] = cute(p, {'at': (510.5 * q, 712 * q), 'to': (240, 412), 'grow': (.72 / q, .66 / q), 'tail': .5 / q, 'k': 2, 'eye': (510.5 * q, 494 * q, q, False), 'shoulder': 88, 'size': (480, 480),
                               'x': [(410.5 * q, 180), (610.5 * q, 300)], 'y': [(740 * q, 408), (1024 * q, 560)],
                               **({'far': (300 * q, 235 * q, 480 * q, .42 / q)} if h == 'pony' else {})})
    with open(f'{OUT}/{h}.json', 'w') as f:
        json.dump(art, f, separators=(',', ':'))
    print(h, 'feet', feet, round(os.path.getsize(f'{OUT}/{h}.json') / 1024), 'KB')