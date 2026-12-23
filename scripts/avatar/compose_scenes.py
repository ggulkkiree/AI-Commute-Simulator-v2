# 튜토리얼·버스 장면 그림(제미나이, 2026-12-24)을 앱에 넣을 모양으로 자르고 뚫기
#   python scripts/avatar/compose_scenes.py scripts/avatar/art public/images/scenes/v4
# r_home_door → home-hall.webp(현관), home-door.webp(문짝만) · n_front → bus-front.webp(버스 옆면은 노선 색이 비치게)
# n_rear → bus-rear.webp(문 자리를 뚫음) · n_seat → bus-seat.webp(앉은 자리, 창문을 뚫음) · n_choose → bus-aisle.webp(자리 고르기)
# r_ride_people + j_ride → bus-cabin.webp(서서 가는 자리)에 앉은 사람들을 얹음 · n_cards1~4 → public/images/cards/*.webp(고르기·할 일 그림)
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
CARD_OUT = os.path.join(os.path.dirname(os.path.dirname(OUT.rstrip('/'))), 'cards')  # public/images/cards
W, H = 1195, 672  # 오른쪽 가장자리를 잘라 낸 16:9


def load(n, y):
    return Image.open(f'{SRC}/{n}.jpg').convert('RGB').crop((0, y, W, y + H))


def soft(m, r):
    return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255


def grow(m, n):
    return np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(2 * n + 1))) > 127


def save(im, name, q=84):
    im.resize((round(im.width * 1600 / W), round(im.height * 1600 / W)), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=q, method=6)


def rgba(c, a):
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), np.clip(a, 0, 1) * 255]).round().astype('uint8'), 'RGBA')


def pct(x0, y0, x1, y1):
    return f'left {x0 / W:.2%} top {y0 / H:.2%} width {(x1 - x0) / W:.2%} height {(y1 - y0) / H:.2%}'


# 현관: 문짝은 따로 떼어 열리게
hall = load('r_home_door', 42)
save(hall, 'home-hall')
door = (541, 98, 837, 595)
save(hall.crop(door), 'home-door')
print('home door', pct(*door))

def cut(c, pad=6):
    """자홍색 자리를 투명하게. 둘레에 묻은 자홍색은 잿빛으로"""
    hole = np.clip((np.minimum(c[..., 0], c[..., 2]) - c[..., 1] - 60) / 130, 0, 1)
    near = grow(hole > .02, 3)
    c = c.copy()
    c[near] = np.minimum(c[near], c[near][:, 1:2] * 1.08 + 6)
    return c, hole


# 앞문 (2026-12-24 다시 그림: 버스가 오른쪽으로 달리므로 기사님은 오른쪽 안에서 오른쪽을 봄)
# 양 끝 버스 옆면(파랑)은 그늘·빛만 남겨 뒤에 깐 노선 색이 비치게
im = Image.open(f'{SRC}/n_front.jpg').convert('RGB')
c = np.asarray(im, float)
r, g, b = c[..., 0], c[..., 1], c[..., 2]
x = np.arange(im.width)[None, :] / im.width
y = np.arange(im.height)[:, None] / im.height
side = (x < .05) | ((x > .9) & (x < .97) & (y > .02))
body = soft((b - r > 45) & (b - g > 14) & side & (b > 80), 1.4)
body = np.where(body > .35, np.minimum(1, body * 1.3), 0)
L = c @ np.array([.3, .59, .11])
mid = np.median(L[body > .9])
shade = np.clip((L - mid) / 120, -.75, .75)
tone = np.where(shade[..., None] < 0, 0, 255) * np.ones(3)
rgba(c * (1 - body[..., None]) + tone * body[..., None], 1 - body * (1 - np.abs(shade))).save(f'{OUT}/bus-front.webp', quality=84, method=6)

# 뒷문: 자홍색 문 자리를 뚫음 (의자는 모두 앞쪽=왼쪽을 봄)
c, hole = cut(np.asarray(load('n_rear', 50), float))
ys, xs = np.nonzero(hole > .9)
save(rgba(c, 1 - hole), 'bus-rear')
print('rear door', pct(xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

# 앉은 자리: 오른쪽 창가에 앉아 앞을 봄 (내 무릎·가방, 앞자리 등받이). 창문을 모두 뚫음
SW, SH, SY = 1808, 1017, 49  # 오른쪽 가장자리를 잘라 낸 16:9
im = Image.open(f'{SRC}/n_seat.jpg').convert('RGB').crop((0, SY, SW, SY + SH)).resize((1920, 1080), Image.LANCZOS)
c, hole = cut(np.asarray(im, float))
rgba(c, 1 - hole).save(f'{OUT}/bus-seat.webp', quality=86, method=6)
for n, px, py in (('vanishing point', .41, .34), ('led', .3497, .2315), ('led end', .4427, .2804), ('bell', .6667, .2765)):
    print('seat', n, f'{px * 1920 / SW:.2%} {(py * 1080 - SY) / SH:.2%}')

# 자리 고르기: 앞에서 뒤쪽 통로를 봄 (의자가 모두 나를 봄)
save(load('n_choose', 40), 'bus-aisle')

# 그림 카드 36장 (3×3 그림 넉 장을 잘라 냄)
CARDS = (('board', 'leave', 'seat', 'strap', 'aisle', 'getoff', 'red', 'green', 'bell'),
         ('card', 'remote', 'mug', 'brush', 'tap', 'number', 'driver', 'door', 'medal'),
         ('alarm', 'weather', 'bag', 'walk', 'stop', 'bus', 'phone', 'company', 'idcard'),
         ('sit', 'stand', 'wait', 'cross', 'window', 'onphone', 'sleep', 'queue', 'giveseat'))
TRIM = {'bell': (.07, .03, .83, .79), 'medal': (.11, .07, .89, .85), 'idcard': (0, 0, .885, .885)}
os.makedirs(CARD_OUT, exist_ok=True)


def runs(on):
    """하얀 틈 사이의 그림 칸 셋"""
    e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    got = [(p, q) for p, q in zip(e[::2], e[1::2]) if q - p > len(on) * .2]
    assert len(got) == 3, got
    return got


for i, names in enumerate(CARDS):
    im = Image.open(f'{SRC}/n_cards{i + 1}.jpg').convert('RGB')
    dark = np.asarray(im, float).min(2) < 246
    cols, rows = runs(dark.mean(0) > .2), runs(dark.mean(1) > .2)
    for j, name in enumerate(names):
        (x0, x1), (y0, y1) = cols[j % 3], rows[j // 3]
        a0, b0, a1, b1 = TRIM.get(name, (0, 0, 1, 1))
        w, h = x1 - x0, y1 - y0
        m = 5
        box = (x0 + w * a0 + m, y0 + h * b0 + m, x0 + w * a1 - m, y0 + h * b1 - m)
        im.crop(tuple(round(v) for v in box)).resize((360, 360), Image.LANCZOS).save(f'{CARD_OUT}/{name}.webp', quality=83, method=6)

# 창문에 겹치는 사람 테두리 (1672×941 그림에서 잰 자리): 할머니, 기사님, 단발머리, 양복
PEOPLE = (
    ((672, 320), (662, 322), (650, 327), (640, 336), (636, 345), (635, 353), (631, 360), (632, 370), (638, 378), (641, 381), (640, 390), (646, 398), (652, 400), (612, 424), (606, 470), (734, 470), (728, 440), (720, 427), (700, 412), (686, 402), (692, 396), (698, 380), (700, 367), (705, 355), (703, 343), (697, 333), (690, 327), (680, 321)),
    ((704, 338), (712, 330), (722, 324), (735, 320), (748, 321), (755, 326), (758, 331), (756, 338), (753, 343), (755, 347), (753, 351), (754, 355), (752, 370), (750, 378), (752, 383), (765, 387), (775, 389), (785, 393), (794, 401), (797, 405), (802, 405), (806, 415), (805, 421), (802, 430), (800, 455), (780, 470), (700, 470), (697, 385), (703, 360), (703, 350)),
    ((1015, 333), (1005, 336), (997, 342), (992, 350), (990, 360), (987, 375), (987, 384), (990, 389), (998, 392), (1004, 393), (1003, 398), (994, 403), (980, 411), (972, 425), (972, 480), (1010, 480), (1030, 400), (1034, 392), (1042, 384), (1042, 376), (1039, 362), (1037, 350), (1033, 342), (1026, 336)),
    ((1216, 298), (1205, 301), (1195, 306), (1185, 314), (1175, 320), (1179, 322), (1175, 340), (1179, 346), (1182, 352), (1182, 366), (1185, 380), (1191, 395), (1197, 400), (1190, 411), (1170, 420), (1150, 429), (1145, 480), (1310, 480), (1302, 436), (1299, 429), (1280, 421), (1256, 409), (1249, 399), (1243, 391), (1240, 385), (1246, 375), (1254, 363), (1259, 350), (1260, 337), (1259, 325), (1254, 315), (1247, 308), (1243, 302), (1234, 299), (1225, 298)),
)
# 버스 안: 달라진 자리(사람)만 골라 지금 쓰는 그림에 얹음
cabin = Image.open(f'{SRC}/bus-cabin-empty.webp').convert('RGBA')
size = cabin.size
new = np.asarray(Image.open(f'{SRC}/r_ride_people.jpg').convert('RGB').resize(size, Image.LANCZOS), float)
old = np.asarray(Image.open(f'{SRC}/j_ride.jpg').convert('RGB').resize(size, Image.LANCZOS), float)
k = size[0] / 1344
diff = np.abs(new - old).max(2) > 34
who = np.zeros(diff.shape, bool)
for x0, y0, x1, y1 in ((484, 250, 604, 470), (564, 250, 652, 440), (772, 262, 842, 424), (920, 236, 1056, 388)):
    s = np.s_[round(y0 * k):round(y1 * k), round(x0 * k):round(x1 * k)]
    who[s] |= diff[s]
who = soft(soft(who, 5) > .42, 1)  # 잔점은 버리고 덩어리만
base = np.asarray(cabin, float)
who = grow(who > .5, 2) & ~grow(base[..., 3] < 250, 3)  # 창문 자리는 바깥 나무가 섞이므로 사람 테두리대로만 오림
line = Image.new('L', (size[0] * 4, size[1] * 4))
for man in PEOPLE:
    ImageDraw.Draw(line).polygon([(px * 4, py * 4) for px, py in man], fill=255)
who = np.maximum(soft(who, 1.2), np.asarray(line.resize(size, Image.LANCZOS), float) / 255)[..., None]
a = np.maximum(base[..., 3:] / 255, who)
Image.fromarray(np.dstack([base[..., :3] * (1 - who) + new * who, a * 255]).round().astype('uint8'), 'RGBA').save(f'{OUT}/bus-cabin.webp', quality=86, method=6)
