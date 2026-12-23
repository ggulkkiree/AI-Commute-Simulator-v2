# 정류장으로 들어오는 버스: 정류장 그림에서 버스만 오려 내고, 노선 종류마다 색을 입힘
#   python scripts/scenes/cut_bus_front.py
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import sys
SRC = 'public/images/scenes/bus-stop-clean-v1.png'
OUT = 'public/images/scenes/v4'
EMPTY = 'scripts/scenes/art/r_stop_empty.jpg'  # 나노바나나: 버스 없는 정류장(건너편은 한옥 거리)
COLORS = {'trunk': '#1f5fd0', 'branch': '#3a9d2f', 'express': '#d6383b', 'village': '#7cc142', 'circular': None}
OX, OY, Z = 750, 140, 3  # 3배로 확대해서 잰 점
OUTLINE = [(345, 122), (370, 97), (430, 74), (700, 52), (950, 51), (1200, 61), (1380, 87), (1428, 107), (1452, 143), (1470, 202), (1479, 290), (1495, 288), (1505, 300), (1540, 302),
           (1560, 325), (1562, 389), (1590, 392), (1602, 412), (1600, 555), (1580, 569), (1520, 562), (1507, 545), (1503, 402), (1512, 390), (1545, 388), (1545, 362), (1496, 362),
           (1500, 700), (1512, 840), (1512, 1030), (1511, 1140), (1520, 1152), (1510, 1285), (1495, 1297), (1352, 1301), (1345, 1345), (1325, 1374), (1215, 1374), (1185, 1345), (1170, 1310),
           (385, 1310), (380, 1345), (360, 1384), (250, 1386), (228, 1340), (215, 1270), (208, 1240), (170, 1222), (160, 1244), (105, 1251), (90, 1220), (85, 1163), (43, 1110), (43, 850),
           (49, 640), (56, 580), (102, 500), (211, 337), (252, 267), (340, 132)]
LAMPS = [(326, 1022, 394, 1152), (1463, 1022, 1514, 1148), (430, 155, 480, 206), (1348, 172, 1394, 220), (230, 798, 247, 972), (392, 1040, 580, 1150), (1290, 1040, 1466, 1150)]

src = Image.open(SRC).convert('RGB')
k = 4
m = Image.new('L', (src.width * k, src.height * k), 0)
ImageDraw.Draw(m).polygon([((OX + x / Z) * k, (OY + y / Z) * k) for x, y in OUTLINE], fill=255)
m = m.resize(src.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(.5))
box = (OX + 40 // Z, OY + 45 // Z, OX + 1608 // Z, OY + 1392 // Z)
print('box', box)
rgb = np.asarray(src.crop(box)).astype(float) / 255
mask = np.asarray(m.crop(box))
hi, lo = rgb.max(2), rgb.min(2)
sat = (hi - lo) / np.maximum(hi, .01)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
hue_ok = np.clip((r - b) * 4, 0, 1) * np.clip((g - b - .02) * 6, 0, 1) * np.clip((r - g + .03) * 20, 0, 1)
paint = hue_ok * np.clip((sat - .38) * 5, 0, 1) * np.clip((hi - .3) * 5, 0, 1)
for x1, y1, x2, y2 in LAMPS:
    paint[int(y1 / Z + OY - box[1]):int(y2 / Z + OY - box[1]) + 1, int(x1 / Z + OX - box[0]):int(x2 / Z + OX - box[0]) + 1] = 0
glass = Image.new('L', src.size, 0)  # 앞 유리 속 노란 기둥은 그대로
ImageDraw.Draw(glass).polygon([(OX + x / Z, OY + y / Z) for x, y in [(375, 320), (1465, 330), (1490, 800), (380, 800), (350, 700)]], fill=255)
paint *= 1 - np.asarray(glass.crop(box)) / 255
lum = (r * .3 + g * .59 + b * .11) / .69
for name, hexc in COLORS.items():
    out = rgb
    if hexc:
        c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255
        f = lum[..., None]
        new = c * np.minimum(1, f) + (1 - c) * np.clip(f - 1, 0, .5) * .8
        out = rgb * (1 - paint[..., None]) + new * paint[..., None]
    im = Image.fromarray((np.dstack([np.clip(out, 0, 1), mask / 255]) * 255).astype('uint8'), 'RGBA')
    im = im.resize((round(im.width * 1.5), round(im.height * 1.5)), Image.LANCZOS)
    im.save(f'{OUT}/bus-{name}.webp', quality=88, method=6)
Image.open(EMPTY).convert('RGB').save(f'{OUT}/stop-empty.webp', quality=88, method=6)
if len(sys.argv) > 1:
    sheet = Image.new('RGB', (1600, 1300), '#9fc3e0')
    for i, n in enumerate(COLORS):
        im = Image.open(f'{OUT}/bus-{n}.webp').resize((520, 446)); sheet.paste(im, (10 + i % 3 * 530, 10 + i // 3 * 460), im)
    sheet.crop((0, 0, 1600, 930)).save(sys.argv[1])
