# 오픈월드 동네 그림 5장 만들기 (2026-12-22, 선생님: '옆집 가는데 버스 타는 건 어색해' → 동네를 떨어뜨림)
#   python scripts/avatar/compose_districts.py scripts/avatar/art public/town/map public/town
# 나노바나나 그림(t_concept.jpg)에서 건물을 오려 동네마다 다시 놓음. 자리는 src/engine/cityWorld.js와 같음 (1344×756)
# 결과: <동네>.webp, bus.webp(버스만)
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART, MAP, OUT = sys.argv[1:4]
W, H, S = 1344, 756, 2
concept = Image.open(f'{ART}/t_concept.jpg').convert('RGB')
# 확대해서 본 조각의 왼쪽 위 (조각은 2배로 봄) 과 오릴 선
Z1, Z2, Z3, Z4 = (200, 60), (560, 60), (150, 390), (520, 390)
CUT = {
    'home': (Z1, [(205, 64), (421, 64), (421, 34), (466, 34), (466, 64), (502, 64), (516, 130), (508, 135), (508, 235), (497, 305), (497, 325), (388, 333), (312, 333), (212, 333), (207, 300), (208, 200), (194, 198)]),
    'job-center': (Z2, [(138, 14), (322, 14), (404, 62), (410, 160), (400, 165), (402, 350), (314, 352), (314, 374), (135, 374), (135, 350), (48, 350), (48, 165), (36, 158), (46, 62)]),
    'blue-library': (Z2, [(640, 38), (970, 38), (1000, 130), (984, 137), (990, 360), (905, 362), (905, 374), (742, 374), (742, 360), (655, 360), (641, 300), (641, 130)]),
    'sunshine-bakery': (Z1, [(168, 392), (464, 392), (478, 438), (470, 445), (470, 478), (540, 480), (546, 505), (544, 550), (508, 562), (475, 550), (470, 620), (430, 690), (428, 698), (360, 698), (238, 690), (232, 705), (195, 705), (160, 692), (125, 675), (125, 625), (140, 595), (170, 595), (170, 530), (155, 522)]),
    'byeolbit-cafe': (Z2, [(98, 397), (350, 397), (378, 458), (386, 525), (376, 535), (376, 572), (415, 600), (415, 612), (372, 622), (424, 640), (424, 695), (385, 700), (345, 704), (305, 694), (298, 675), (150, 675), (145, 698), (100, 704), (60, 700), (28, 692), (25, 640), (60, 640), (80, 625), (32, 612), (40, 590), (76, 568), (76, 530), (62, 525), (72, 460)]),
    'haessal-mart': (Z2, [(698, 391), (996, 391), (1020, 480), (1015, 505), (1015, 575), (1010, 602), (1050, 612), (1048, 668), (1018, 668), (1018, 706), (912, 706), (912, 665), (825, 665), (825, 706), (722, 706), (722, 680), (668, 680), (672, 575), (700, 570), (716, 562), (702, 500)]),
    'pogeun-laundry': (Z3, [(226, 59), (532, 59), (540, 240), (530, 355), (490, 360), (490, 371), (408, 371), (405, 356), (215, 356), (205, 200), (197, 165)]),
    'banjjak-clean': (Z3, [(880, 62), (1208, 62), (1214, 165), (1214, 208), (1210, 212), (1210, 335), (1180, 367), (1097, 367), (1090, 360), (995, 360), (990, 367), (912, 367), (905, 338), (875, 332), (875, 205), (873, 160)]),
    'green-logistics': (Z4, [(818, 57), (1135, 57), (1168, 190), (1160, 195), (1160, 275), (1168, 340), (1168, 395), (862, 395), (862, 372), (835, 352), (832, 322), (818, 310)]),
    'stop': (Z4, [(627, 388), (832, 388), (832, 470), (875, 474), (888, 466), (918, 466), (918, 524), (888, 528), (888, 605), (860, 616), (712, 616), (682, 600), (680, 520), (690, 492), (660, 505), (650, 528), (634, 530), (634, 440), (627, 435)]),
    'bus': (Z4, [(712, 473), (870, 473), (884, 492), (888, 560), (888, 604), (862, 612), (842, 617), (826, 608), (748, 608), (730, 617), (710, 608), (684, 600), (678, 560), (686, 515), (698, 486)]),
    'blossom': (Z3, [(130, 88), (165, 100), (180, 140), (200, 175), (195, 205), (155, 215), (150, 262), (158, 275), (122, 278), (128, 215), (75, 212), (58, 185), (78, 150), (80, 110)]),
    'pine': (Z3, [(830, 113), (858, 150), (858, 180), (872, 215), (855, 238), (838, 240), (838, 262), (818, 262), (818, 240), (792, 230), (790, 205), (803, 180), (803, 150)]),
    'lamp': (Z4, [(775, 228), (795, 240), (790, 270), (787, 360), (792, 384), (766, 384), (773, 355), (773, 270), (767, 240)]),
    'hedge': (Z3, [(604, 480), (612, 470), (762, 470), (771, 480), (771, 536), (603, 536)]),
}
UP = 5  # 오린 조각을 크게 키워 둠


def cut(name):
    (ox, oz), pts = CUT[name]
    pts = [(ox + x / 2, oz + y / 2) for x, y in pts]
    x0, y0 = int(min(p[0] for p in pts)) - 2, int(min(p[1] for p in pts)) - 2
    x1, y1 = int(max(p[0] for p in pts)) + 3, int(max(p[1] for p in pts)) + 3
    im = concept.crop((x0, y0, x1, y1)).resize(((x1 - x0) * UP, (y1 - y0) * UP), Image.LANCZOS).filter(ImageFilter.UnsharpMask(4, 90, 2))
    m = Image.new('L', im.size)
    ImageDraw.Draw(m).polygon([((x - x0) * UP, (y - y0) * UP) for x, y in pts], fill=255)
    m = m.filter(ImageFilter.MinFilter(17 if name == 'bus' else 5)).filter(ImageFilter.GaussianBlur(3))
    im.putalpha(m)
    return im.crop(m.getbbox()), UP


def sprite(name):
    if name in CUT:
        return cut(name)
    if name.startswith('ware'):  # 물류 창고를 다른 색으로 (간판은 벽 색으로 덮음)
        im, k = cut('green-logistics')
        d = ImageDraw.Draw(im)
        a = im.getchannel('A')
        d.rounded_rectangle((63 * UP, 34 * UP, 124 * UP, 78 * UP), 8, fill=(104, 148, 118, 255))
        r, g, b = im.convert('RGB').split()
        im = Image.merge('RGB', (g, r, b) if name == 'ware1' else (b, r, g))
        im.putalpha(a)
        return im, k
    return Image.open(f'{MAP}/{name}.webp').convert('RGBA'), 1.18


rng = np.random.default_rng(7)


def noise(size, cells, amp):
    n = Image.fromarray((rng.random((cells[1], cells[0])) * 255).astype('uint8')).resize(size, Image.BICUBIC)
    return (np.asarray(n, float) / 255 - .5) * amp


def ground(tone):
    w, h = W * S, H * S
    a = np.zeros((h, w, 3)) + np.array(tone, float)
    a += (noise((w, h), (30, 17), 26) + noise((w, h), (220, 124), 12))[..., None] * np.array([1, .9, .7])
    im = Image.fromarray(a.clip(0, 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    for _ in range(420):  # 풀·꽃
        x, y = rng.integers(0, w), int(rng.choice([rng.integers(0, 385 * S), rng.integers(694 * S, h)]))
        if rng.random() < .8:
            for k in (-5, 0, 5):
                d.line((x + k, y, x + k * 1.6, y - 13), fill=(112, 168, 74), width=3)
        else:
            c = [(255, 255, 255), (255, 214, 120), (250, 170, 190)][rng.integers(0, 3)]
            d.ellipse((x - 5, y - 4, x + 5, y + 4), fill=c)
    # 걷는 길 (보도블록)
    pave = Image.new('RGB', (w, 158 * S), (226, 197, 165))
    p = ImageDraw.Draw(pave)
    bw, bh = 34 * S, 15 * S
    for j in range(12):
        for i in range(-1, w // bw + 2):
            x = i * bw + (j % 2) * bw // 2
            v = int(rng.integers(-9, 10))
            p.rounded_rectangle((x + 2, j * bh + 2, x + bw - 2, (j + 1) * bh - 2), 5, fill=(226 + v, 194 + v, 160 + v))
    p.rectangle((0, 0, w, 9 * S), fill=(238, 228, 212))
    im.paste(pave.filter(ImageFilter.GaussianBlur(.8)), (0, 386 * S))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 541 * S, w, 552 * S), fill=(236, 230, 219))  # 연석
    d.rectangle((0, 552 * S, w, 556 * S), fill=(190, 184, 176))
    road = np.zeros((132 * S, w, 3)) + np.array([118, 124, 136.])
    road += (noise((w, 132 * S), (60, 8), 8) + noise((w, 132 * S), (600, 60), 7))[..., None]
    im.paste(Image.fromarray(road.clip(0, 255).astype('uint8')), (0, 556 * S))
    d.rectangle((0, 686 * S, w, 696 * S), fill=(236, 230, 219))
    for x in range(0, W, 84):
        d.rounded_rectangle((x * S, 624 * S, (x + 46) * S, 629 * S), 4, fill=(247, 236, 200))
    for x in range(0, W, 42):
        for y in (541, 686):
            d.line((x * S, y * S, x * S, (y + 10) * S), fill=(205, 198, 186), width=2)
    return im


def put(im, name, cx, base, k=1.2, flip=False, shadow=True):
    sp, up = sprite(name)
    if flip:
        sp = sp.transpose(Image.FLIP_LEFT_RIGHT)
    size = (round(sp.width / up * k * S), round(sp.height / up * k * S))
    sp = sp.resize(size, Image.LANCZOS)
    x, y = round(cx * S - size[0] / 2), round(base * S - size[1])
    if shadow:
        sh = Image.new('L', im.size)
        ImageDraw.Draw(sh).ellipse((x + size[0] * .04, y + size[1] * .86, x + size[0] * 1.06, y + size[1] * 1.03), fill=95)
        im.paste((62, 78, 48), (0, 0), sh.filter(ImageFilter.GaussianBlur(11)))
    im.paste(sp, (x, y), sp)


SCENES = {
    'haessal-dong': ((158, 204, 108), [('apartment', 150, 392, .95), ('home', 430, 392, 1.38), ('pharmacy', 700, 394, .82), ('store', 950, 394, .8), ('park', 1210, 392, .82)]),
    'central-market': ((164, 204, 116), [('shop', 110, 392, .78), ('job-center', 350, 392, 1.38), ('shop', 590, 392, .78), ('haessal-mart', 860, 400, 1.38), ('bank', 1130, 392, .85), ('shop', 1310, 392, .78)]),
    'bakery-street': ((166, 206, 112), [('public', 110, 392, .82), ('pogeun-laundry', 370, 392, 1.38), ('shop', 620, 392, .78), ('sunshine-bakery', 890, 400, 1.38), ('apartment', 1190, 392, .92)]),
    'byeolbit-dong': ((150, 200, 118), [('blue-library', 240, 392, 1.38), ('byeolbit-cafe', 660, 400, 1.38), ('banjjak-clean', 1070, 392, 1.38)]),
    'industrial': ((170, 196, 124), [('ware1', 210, 390, 1.3), ('green-logistics', 690, 398, 1.42), ('ware2', 1130, 390, 1.3)]),
}
TREES = {
    'haessal-dong': [('blossom', 290, 372), ('tree', 570, 370), ('blossom', 1072, 372), ('tree', 820, 366)],
    'central-market': [('tree', 226, 366), ('tree', 480, 366), ('blossom', 706, 368), ('tree', 1016, 366), ('tree', 1232, 366)],
    'bakery-street': [('tree', 236, 368), ('blossom', 508, 370), ('tree', 742, 368), ('blossom', 1046, 370), ('tree', 1318, 372)],
    'byeolbit-dong': [('pine', 60, 372), ('pine', 405, 372), ('tree', 470, 366), ('blossom', 850, 372), ('pine', 920, 366), ('tree', 1240, 372), ('pine', 1310, 374)],
    'industrial': [('pine', 50, 372), ('pine', 400, 372), ('tree', 480, 368), ('pine', 900, 372), ('pine', 955, 374), ('tree', 1312, 372)],
}
STOP_X = 1110

# 풍남문·전동성당이 화면 오른쪽 위 버튼에 가리지 않게, 길 위쪽 그림만 왼쪽으로 옮김. 순서대로 이어 붙일 조각(원래 x 시작, 끝)과 이음매를 가릴 나무
SLIDE = {
    'central-market': ([(205, 1228), (0, 205), (1228, 1344)], [('tree', 1023, 384, .84)]),
    'bakery-street': ([(235, 1344), (0, 235)], [('tree', 1109, 386, .84)]),
}
EDGE = 407  # 여기까지가 옮기는 부분 (가게 앞 가로등 끝)


def fringe(im):
    """팔복동 철길 옆 나무는 이팝나무(흰 꽃) → 분홍으로 나온 나무도 희게"""
    c = np.asarray(im, float).copy()
    p = c[112:212]
    r, g, b = p[..., 0], p[..., 1], p[..., 2]
    pink = np.clip((r - g - 3) / 8, 0, 1) * np.clip((b - g + 22) / 10, 0, 1) * (r > 140)
    white = np.stack([r * .985, r * .98, r * .95], -1)
    c[112:212] = p * (1 - pink[..., None]) + white * pink[..., None]
    return Image.fromarray(c.clip(0, 255).astype('uint8'))


def slide(name, im):
    if name == 'industrial':
        return fringe(im)
    if name not in SLIDE:
        return im
    parts, trees = SLIDE[name]
    src = np.asarray(im, float)
    out = np.zeros((EDGE, W, 3))
    x = 0
    for a, b in parts:
        n = b - a
        if x:  # 이음매를 부드럽게 섞음: 하늘·먼 산은 넓게, 건물 높이는 좁게 (이어지는 그림이 없으면 거울처럼 뒤집어 씀)
            f = 150
            near = src[:EDGE, a - f:a] if a >= f else src[:EDGE, a:a + f][:, ::-1]
            wide = np.interp(np.arange(EDGE), [110, 200], [f, 20])[:, None]
            k = np.clip((np.arange(f)[None, :] - (f - wide)) / wide, 0, 1)
            k = (k * k * (3 - 2 * k))[..., None]
            out[:, x - f:x] = out[:, x - f:x] * (1 - k) + near * k
        out[:, x:x + n] = src[:EDGE, a:b]
        x += n
    res = src.copy()
    res[:EDGE] = out
    big = Image.fromarray(res.clip(0, 255).astype('uint8')).resize((W * S, H * S), Image.LANCZOS)
    for t, cx, base, k in trees:
        put(big, t, cx, base, k, shadow=False)
    return big.resize((W, H), Image.LANCZOS)

for name, (tone, blds) in SCENES.items():
    if os.path.exists(f'{ART}/g_{name}.jpg'):  # 나노바나나로 다시 그린 전주 그림이 있으면 그것을 씀
        slide(name, Image.open(f'{ART}/g_{name}.jpg').convert('RGB')).save(f'{OUT}/{name}.webp', quality=90, method=6)
        continue
    im = ground(tone)
    # 먼 뒤쪽: 나무 숲 (동네의 끝)
    for i, x in enumerate(range(-20, W + 60, 62)):
        put(im, ('tree', 'pine', 'tree', 'tree', 'blossom')[(i * 3 + len(name)) % 5], x + (i % 3) * 9, 196 + (i * 37) % 44, 1.0 if i % 2 else .86, shadow=False)
    far = np.asarray(im, float)
    haze = np.clip((250 * S - np.arange(H * S)) / (250 * S), 0, 1)[:, None, None] * .42
    im = Image.fromarray((far * (1 - haze) + np.array([205, 232, 236.]) * haze).astype('uint8'))
    for t, x, z in TREES[name]:
        put(im, t, x, z, .82 if t == 'tree' else 1.25)
    for b, x, z, k in blds:
        put(im, b, x, z, k)
    for x in (60, 505, 780, 1285):
        put(im, 'lamp', x, 402, 1.3, shadow=False)
    put(im, 'stop', STOP_X, 634, 1.3)
    for i, x in enumerate((90, 330, 640, 900, 1290)):
        put(im, 'hedge', x, 748, 1.2)
    im.save(f'{OUT}/{name}.webp', quality=84, method=6)
    im.resize((W, H), Image.LANCZOS).save(f'{ART}/d_{name}.jpg', quality=93)

bus, up = cut('bus')
bus.transpose(Image.FLIP_LEFT_RIGHT).resize((round(bus.width / up * 4), round(bus.height / up * 4)), Image.LANCZOS).save(f'{OUT}/bus.webp', quality=88, method=6)
print('ok')
