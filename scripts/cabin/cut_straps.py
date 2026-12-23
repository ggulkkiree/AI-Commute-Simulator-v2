"""버스 안 그림에서 손잡이를 떼어 내기 (2026-12-24)
bus-cabin.webp → bus-cabin-plate.webp (손잡이를 지우고 뒤를 메운 그림) + bus-cabin-straps.webp (손잡이만, 나머지는 투명)
화면에서는 src/scenes/busRide/cabinWarp.js 가 손잡이를 따로 흔듦. 자리(px)는 1672×941 그림에서 잰 값
쓰는 법: python scripts/cabin/cut_straps.py public/images/scenes/v4 [확인 그림을 둘 폴더]
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# 손잡이마다 (바깥 테두리, 안쪽 구멍). 봉에 걸린 고리는 그림에 그대로 두고 그 아래만 뗌
STRAPS = [
    ([(642, 148), (657, 150), (658, 172), (663, 188), (671, 209), (673, 219), (671, 227), (664, 232), (633, 232), (626, 224), (626, 213), (633, 194), (640, 174)],
     [(645, 184), (653, 184), (659, 195), (665, 210), (665, 220), (661, 223), (638, 223), (635, 219), (636, 206), (641, 192)]),
    ([(683, 178), (696, 180), (697, 204), (703, 220), (708, 236), (708, 244), (703, 250.5), (680, 250.5), (674, 244), (674, 235), (680, 216), (685, 203)],
     [(688, 214), (693, 214), (698, 224), (701.5, 236), (701, 242), (682, 242.5), (680.5, 238), (682, 227)]),
    ([(1096, 114), (1111, 112), (1112, 146), (1119, 157), (1127, 180), (1131, 196), (1129, 205), (1122, 210), (1091, 210), (1084, 204), (1082, 194), (1088, 170), (1094, 148)],
     [(1101, 159.5), (1110, 159.5), (1116, 172), (1121, 188), (1120, 198), (1116, 200.5), (1096, 200.5), (1092.5, 196), (1094, 180), (1098, 166)]),
    ([(1044, 163), (1057, 161), (1057, 192), (1062, 206), (1068, 226), (1067, 235), (1061, 242), (1039, 242), (1033, 237), (1032, 227), (1037, 209), (1042, 193)],
     [(1046, 203), (1053, 203), (1058, 213), (1061.5, 226), (1060, 234), (1041, 234.5), (1039, 230), (1041, 216)]),
    ([(1013, 191), (1023, 189), (1023, 215), (1028, 230), (1032, 243), (1031, 251), (1026, 257), (1008, 257), (1003, 252), (1002, 244), (1006, 229), (1011, 215)],
     [(1015.5, 224), (1019.5, 224), (1024, 234), (1027, 245), (1025, 250.5), (1010, 250.5), (1008, 246), (1010, 234)]),
    ([(1234, -14), (1260, -14), (1260, 33), (1267, 42), (1275, 66), (1285, 98), (1286, 110), (1280, 122), (1270, 129), (1232, 129), (1221, 122), (1216, 110), (1218, 95), (1226, 62), (1234, 38)],
     [(1244, 52), (1254, 52), (1261, 68), (1270, 98), (1270, 110), (1265, 115), (1240, 115), (1233, 109), (1233, 97), (1239, 70)]),
    ([(1296, -14), (1412, -14), (1398, 0), (1362, 27), (1348, 35), (1313, 35), (1303, 28), (1297, 16)],
     [(1312, -14), (1402, -14), (1386, 0), (1356, 23), (1350, 25), (1322, 23.5), (1312, 15)]),
    ([(1502, -14), (1567, -14), (1572, 0), (1583, 32), (1588, 52), (1587, 68), (1578, 85), (1562, 96), (1526, 96.5), (1502, 93), (1487, 81), (1479, 64), (1479, 50), (1490, 20)],
     [(1526, -14), (1541, -14), (1546, 0), (1553, 18), (1560, 38), (1563, 58), (1560, 72), (1553, 75.5), (1516, 74.5), (1506, 67), (1504.5, 57), (1511, 33), (1518, 14)], -.345),  # 창틀을 따라 메우는 기울기
]
POLE = (1130, 1153)
SS = 4  # 가장자리를 곱게: 4배로 그렸다 줄임


def smooth(pts, times=2):
    for _ in range(times):
        out = []
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            out += [(a[0] * .8 + b[0] * .2, a[1] * .8 + b[1] * .2), (a[0] * .2 + b[0] * .8, a[1] * .2 + b[1] * .8)]
        pts = out
    return pts


def along(img, hole, slope):
    """구멍마다 창틀 기울기를 따라 양쪽으로 가서 처음 만나는 색 둘을 섞음 (곧은 줄이 끊기지 않게)"""
    h, w = hole.shape
    pad = np.pad(img, ((60, 60), (0, 0), (0, 0)), mode='edge'); hp = np.pad(hole, ((60, 60), (0, 0)), mode='edge')
    def walk(x, y, step):
        t = 0
        while True:
            t += 1
            u, v = x + step * t, y + slope * step * t + 60
            k = int(np.floor(v)); f = v - k
            if not (0 <= u < w and 0 <= k < h + 118): return None
            if not hp[k, u] and not hp[k + 1, u]: return pad[k, u] * (1 - f) + pad[k + 1, u] * f, t
    out = img.copy()
    for y, x in zip(*np.nonzero(hole)):
        a, b = walk(x, y, -1), walk(x, y, 1)
        if a and b: out[y, x] = (a[0] * b[1] + b[0] * a[1]) / (a[1] + b[1])
        elif a or b: out[y, x] = (a or b)[0]
    return out


def main():
    folder = sys.argv[1]
    im = Image.open(f'{folder}/bus-cabin.webp').convert('RGBA')
    w, h = im.size
    big = Image.new('L', (w * SS, 300 * SS), 0)
    d = ImageDraw.Draw(big)
    for outer, inner, *_ in STRAPS:
        d.polygon([(x * SS, y * SS) for x, y in smooth(outer)], fill=255)
        d.polygon([(x * SS, y * SS) for x, y in smooth(inner)], fill=0)
    mask = Image.new('L', (w, h), 0)
    mask.paste(big.resize((w, 300), Image.LANCZOS), (0, 0))
    px = np.asarray(im).astype(np.float64) / 255
    a = np.asarray(mask).astype(np.float64) / 255

    strap = px.copy()
    strap[..., 3] = px[..., 3] * a
    # 투명한 곳에도 가까운 손잡이 색을 채워 둠 (줄여 그릴 때 테두리가 하얘지지 않게)
    col, wt = strap[..., :3] * strap[..., 3:4], strap[..., 3].copy()
    for _ in range(6):
        k = lambda m: sum(np.roll(np.roll(m, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))
        near = wt > 1e-3
        c2, w2 = k(col), k(wt)
        col = np.where(near[..., None], col, c2); wt = np.where(near, wt, w2)
    strap[..., :3] = np.where(wt[..., None] > 1e-3, col / np.maximum(wt[..., None], 1e-3), 0)

    # 뒤 메우기: 손잡이를 2px 넓게 지우고, 둘레 색이 부드럽게 이어지게 (라플라스). 창문의 투명함도 같이 이어짐
    hole = np.asarray(mask.filter(ImageFilter.MaxFilter(5))) > 8
    hole = hole.copy(); hole[:300, POLE[0]:POLE[1]] = False  # 손잡이 앞 기둥은 그대로
    pre = px.copy(); pre[..., :3] *= pre[..., 3:4]
    for outer, _, *slope in STRAPS:
        x0, x1 = int(min(p[0] for p in outer)) - 8, int(max(p[0] for p in outer)) + 9
        y0, y1 = max(0, int(min(p[1] for p in outer)) - 8), int(max(p[1] for p in outer)) + 9
        x1 = min(x1, w)
        t, m = pre[y0:y1, x0:x1].copy(), hole[y0:y1, x0:x1]
        known = t[..., 0] - t[..., 2] < .3  # 노란 봉·기둥 색은 번지지 않게 셈에서 뺌
        use = (m | known).astype(np.float64)[..., None]
        t[m] = t[~m & known].mean(0)
        side = lambda p: p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]
        pad = lambda q: np.pad(q, ((1, 1), (1, 1), (0, 0)), mode='edge')
        n = np.maximum(side(pad(use)), 1)
        for _ in range(2600):
            t[m] = (side(pad(t * use)) / n)[m]
        if slope:
            t = along(pre[y0:y1, x0:x1], m, slope[0])
        pre[y0:y1, x0:x1] = t
    plate = pre.copy(); plate[..., :3] = np.where(pre[..., 3:4] > 1e-3, pre[..., :3] / np.maximum(pre[..., 3:4], 1e-3), px[..., :3])
    out = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    out(plate).save(f'{folder}/bus-cabin-plate.webp', quality=88, method=6, exact=True)
    out(strap).save(f'{folder}/bus-cabin-straps.webp', quality=88, method=6, exact=True)
    if len(sys.argv) > 2:
        boxes = [(610, 130, 780, 280), (955, 95, 1165, 280), (1200, 0, 1640, 140)]
        sheet = Image.new('RGB', (440 * 3, (150 + 185 + 140) * 3 * 2), (90, 90, 90)); y = 0
        for b in boxes:
            for pic, bgc in ((out(plate), (120, 190, 230, 255)), (out(strap), (255, 0, 255, 255))):
                bg = Image.new('RGBA', im.size, bgc); bg.alpha_composite(pic)
                c = bg.convert('RGB').crop(b).resize(((b[2] - b[0]) * 3, (b[3] - b[1]) * 3), Image.LANCZOS)
                sheet.paste(c, (0, y)); y += c.height
        sheet.save(f'{sys.argv[2]}/cut.png')


main()
