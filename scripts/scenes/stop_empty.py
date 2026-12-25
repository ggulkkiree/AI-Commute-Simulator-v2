# 빈 정류장 그림(제미나이, art/r_stop_empty.jpg)을 앱에 넣을 모양으로 → public/images/scenes/v4/stop-empty.webp
#   python scripts/scenes/stop_empty.py          (그림을 새로 받았으면 OURS와 LINE을 다시 잼)
# 크고 또렷하게 키우고(upscale.py), 맞은편 차로와 나누는 줄이 흰 점선으로 그려져 있던 것을 노란 두 줄 중앙선으로 (2026-12-25 물리 검수)
# 그림에서 잰 줄을 길바닥의 자리(m)로 바꿔 실제 너비로 그린 다음 다시 그림의 자리로 → 멀수록 가늘어짐. 원근은 src/scenes/bus3d/road.js와 같음
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from upscale import arr, img, up

SRC, PATH = 'scripts/scenes/art/r_stop_empty.jpg', 'public/images/scenes/v4/stop-empty.webp'
F, YH, W, H = 1100, 332, 1280, 720                     # 무대에서 본 눈 (road.js CAM)
WIDE = 3.75                                            # 우리 차로의 너비 (realSize.js LANE + EDGE)
# 우리 차로의 두 줄 [흰 선 x, y, 점선 x, y] = road.js PAINTED_LINES → 그 줄(y)에서 눈이 길바닥보다 얼마나 높은지
OURS = [(498, 576, 1190, 553), (486, 471, 908, 464.7), (482, 420, 750, 417.5), (492, 396.7, 676, 395.5), (510, 382.6, 640, 382.2), (532, 373.4, 624.5, 373.4), (553.5, 367.7, 621, 367.7), (569.4, 364, 623.8, 364)]
# 중앙선이 될 줄의 가운데 (무대 px, 먼 곳부터)
LINE = [(667, 364.2), (683, 369.2), (698, 373.2), (721, 377.7), (753.5, 382.8), (799.5, 390.3), (860, 399.7), (947, 413.7), (1053, 430.7), (1150, 446.3), (1290, 468.8)]


def eye_at(y):
    rows = []
    for ex, ey, lx, ly in OURS:
        a, b = [np.array([(px - W / 2) / (py - YH), F / (py - YH)]) for px, py in ((ex, ey), (lx, ly))]
        rows.append(((ey + ly) / 2, WIDE / np.hypot(*(a - b))))
    ys, es = zip(*sorted(rows))
    return np.interp(y, ys, es)


pts = np.array(LINE, float)
t = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
fine = np.linspace(0, t[-1], 400)
x, y = np.interp(fine, t, pts[:, 0]), np.interp(fine, t, pts[:, 1])
k = np.exp(-np.linspace(-2, 2, 41) ** 2)
k /= k.sum()
x, y = [np.convolve(np.pad(v, 20, 'edge'), k, 'valid') for v in (x, y)]                                   # 매끈하게
eye = eye_at(y)
z = eye * F / (y - YH)
X = (x - W / 2) * z / F
dx, dz = np.gradient(X), np.gradient(z)
n = np.hypot(dx, dz)
side = np.stack([-dz / n, dx / n], 1)                                                                      # 길에 직각인 쪽

src = Image.open(SRC).convert('RGB')
im = img(up(arr(src), 2688 / src.width))
S = 1.15                                                                                                    # busStop.css .bus-stop__bg (scale 1.15, 100% 60%)
scale = im.width / W


def back(px, py):
    """무대의 점 → 그림 파일의 점"""
    return (px + W * (S - 1)) / S * scale, (py + H * .6 * (S - 1)) / S * scale


def strip(a, b):
    """줄 가운데에서 a~b(m) 떨어진 띠"""
    out = []
    for off in (a, b):
        qx, qz = X + side[:, 0] * off, z + side[:, 1] * off
        out.append([back(W / 2 + u * F / v, YH + e * F / v) for u, v, e in zip(qx, qz, eye)])
    return out[0] + out[1][::-1]


def mask(*polys):
    m = Image.new('L', (im.width * 2, im.height * 2), 0)
    d = ImageDraw.Draw(m)
    for p in polys:
        d.polygon([(u * 2, v * 2) for u, v in p], fill=255)
    return np.asarray(m.resize(im.size, Image.LANCZOS), np.float32)[..., None] / 255


c = np.asarray(im, np.float32)
light = c @ np.float32([.3, .59, .11])
calm = np.asarray(im.convert('L').filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(14)), np.float32)
band = mask(strip(-.42, .42))[..., 0] > .5
white = Image.fromarray(np.uint8(band & (light > calm + 9)) * 255).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.2))
w = np.asarray(white, np.float32)[..., None] / 255
clean = np.asarray(Image.fromarray(np.uint8(c)).filter(ImageFilter.GaussianBlur(1)), np.float32)
beside = [np.roll(c, round(s * d * scale / S), axis=0) for d in (4.5, 9) for s in (1, -1)]                       # 그 자리는 바로 위아래의 아스팔트로 (먼 곳은 가까이에서)
near = np.clip((np.arange(im.width) / im.width - .55) / .1, 0, 1)[None, :, None]
road = (beside[0] + beside[1]) / 2 * (1 - near) + (beside[2] + beside[3]) / 2 * near
c = c * (1 - w) + road * w
shade = np.clip(np.asarray(Image.fromarray(np.uint8(np.clip(c, 0, 255))).convert('L').filter(ImageFilter.GaussianBlur(3)), np.float32) / 158, .45, 1.12)[..., None]
gold = np.float32([232, 178, 62]) * shade                                                                   # 나무 그늘에서는 어둡게
a = mask(strip(-.17, -.05), strip(.05, .17)) * .92
out = c * (1 - a) + gold * a
Image.fromarray(np.uint8(np.clip(out + .5, 0, 255))).save(PATH, quality=88, method=6)
print('ok', im.size)
