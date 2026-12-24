# 3×3 그림 한 장 → 그림 카드 9장 (고르기·할 일·일감 그림)
#   python scripts/avatar/cut_cards.py [그림 이름 …]     (이름을 안 쓰면 scripts/avatar/art에 있는 것 모두)
#   n_cards* → public/images/cards (360×360) · n_items* → public/images/items (280×280)
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, 'art')
IMAGES = os.path.join(HERE, '..', '..', 'public', 'images')
SHEETS = {
    'n_cards1': ('board', 'leave', 'seat', 'strap', 'aisle', 'getoff', 'red', 'green', 'bell'),
    'n_cards2': ('card', 'remote', 'mug', 'brush', 'tap', 'number', 'driver', 'door', 'medal'),
    'n_cards3': ('alarm', 'weather', 'bag', 'walk', 'stop', 'bus', 'phone', 'company', 'idcard'),
    'n_cards4': ('sit', 'stand', 'wait', 'cross', 'window', 'onphone', 'sleep', 'queue', 'giveseat'),
    'n_cards5': ('plan', 'ok', 'alarmon', 'look', 'pick', 'reply', 'home', 'order', 'breakfast'),
    'n_cards6': ('wakeup', 'greet', 'work', 'tidy', 'wash', 'dress', 'ask', 'late', 'bye'),
    'n_cards7': ('bread', 'croissant', 'bagel', 'muffin', 'scone', 'wash-tools', 'wash-mop', 'apron-off', 'skip-tidy'),
    'n_cards8': ('cup', 'ice', 'coffee', 'pour-water', 'pour-milk', 'soymilk', 'syrup', 'sort-books', 'tidy-seat'),
    'n_cards9': ('apple', 'banana', 'grape', 'mandarin', 'milk', 'juice', 'cola', 'water', 'cookie'),
    'n_cards10': ('candy', 'chocolate', 'popcorn', 'carrot', 'cucumber', 'potato', 'onion', 'tshirt', 'shirt'),
    'n_cards11': ('blouse', 'jeans', 'shorts', 'long-socks', 'short-socks', 'coat', 'gown', 'pick-trash', 'sweep'),
    'n_cards12': ('sign', 'mop', 'spray', 'wipe', 'rest', 'cart', 'boxes', 'basket', 'store-tools'),
    'n_cards13': ('full', 'nextbus', 'shelter', 'wet', 'openumbrella', 'charge', 'cash', 'sneak', 'backhome'),
    # 14번부터는 앞의 이름을 새 그림으로 바꾸기도 함 (shelter·backhome·wet·cross) → 차례를 바꾸지 말 것
    'n_cards14': ('nohold', 'lost', 'roadwork', 'timetable', 'ontime', 'shelter', 'backhome', 'wet', 'cross'),
    'n_cards15': ('greet-library', 'greet-cafe', 'greet-mart', 'greet-laundry', 'greet-clean', 'greet-logistics', 'put-badge', 'gloves-off', 'wash-cups'),
    'n_cards16': ('fruits', 'veggies', 'snacks', 'drinks', 'tops', 'trousers', 'socks', 'outerwear', 'buscard'),
    'n_cards17': ('box-ok', 'box-bad', 'idcard', 'wait', 'casual', 'call', 'stay-home', 'sneak-late', 'arms-crossed'),
    'n_cards18': ('any', 'teacher-says', 'dunno', 'hide', 'blame', 'endure', 'tell-sick', 'tell-mistake', 'danger-stop'),
    'n_items3': ('apron', 'boots', 'coat', 'medicine', 'phone', 'pillow', 'shower', 'wash', 'work-gloves'),
    'n_items2': ('doll', 'snack', 'game', 'mask', 'fan', 'umbrella', 'transit-card', 'name-tag', 'water'),
}
BLUE = ('buscard', 'transit-card')  # 교통카드는 어디서나 같은 진한 파랑 (단말기에 대는 카드·충전 그림과 같은 색)
TRIM = {'bell': (.07, .03, .83, .79), 'medal': (.11, .07, .89, .85)}  # 구석에 남은 것 잘라 내기


def runs(on):
    """하얀 틈 사이의 그림 칸 셋"""
    e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    got = [(p, q) for p, q in zip(e[::2], e[1::2]) if q - p > len(on) * .2]
    assert len(got) == 3, got
    return got


def deep_blue(im):
    """하늘색 교통카드를 진한 파랑으로 (하얀 버스·손·바탕은 그대로)"""
    h, s, v = (np.asarray(c, float) for c in im.convert('HSV').split())
    on = np.clip((s - 14) / 22, 0, 1) * ((h > 125) & (h < 172))
    out = [h + (154 - h) * on, s + (176 + (s - 110) * .18 - s) * on, v + (np.clip(v * .84, 0, 205) - v) * on]
    return Image.merge('HSV', [Image.fromarray(np.uint8(np.clip(c, 0, 255))) for c in out]).convert('RGB')


def bus_mark(im):
    """물건 그림의 교통카드: 구석의 작은 버스를 지우고, 카드 그림(buscard)의 하얀 버스를 가운데에 크게"""
    px = np.asarray(im).copy()
    x0, y0, x1, y1 = 160, 70, 213, 122
    small = px[y0:y1, x0:x1]
    small[small.max(2) < 170] = px[150, 120]
    im = Image.fromarray(px)
    _, s, v = (np.asarray(c, float) for c in Image.open(os.path.join(IMAGES, 'cards', 'buscard.webp')).convert('RGB').crop((112, 112, 210, 208)).convert('HSV').split())
    bus = Image.fromarray(np.uint8(np.clip((v - 190) / 40, 0, 1) * np.clip((100 - s) / 40, 0, 1) * 255)).rotate(17, Image.BICUBIC, expand=True)
    im.paste((255, 255, 255), (140 - bus.width // 2, 141 - bus.height // 2), bus)
    return im


def cut(sheet):
    im = Image.open(f'{ART}/{sheet}.jpg').convert('RGB')
    folder, size = ('items', 280) if sheet.startswith('n_items') else ('cards', 360)
    out = os.path.join(IMAGES, folder)
    os.makedirs(out, exist_ok=True)
    dark = np.asarray(im, float).min(2) < 246
    cols, rows = runs(dark.mean(0) > .2), runs(dark.mean(1) > .2)
    for j, name in enumerate(SHEETS[sheet]):
        (x0, x1), (y0, y1) = cols[j % 3], rows[j // 3]
        a0, b0, a1, b1 = TRIM.get(name, (0, 0, 1, 1)) if folder == 'cards' else (0, 0, 1, 1)
        w, h = x1 - x0, y1 - y0
        m = 5
        box = (x0 + w * a0 + m, y0 + h * b0 + m, x0 + w * a1 - m, y0 + h * b1 - m)
        card = im.crop(tuple(round(v) for v in box)).resize((size, size), Image.LANCZOS)
        card = deep_blue(card) if name in BLUE else card
        (bus_mark(card) if name == 'transit-card' else card).save(f'{out}/{name}.webp', quality=83, method=6)


if __name__ == '__main__':
    todo = sys.argv[1:] or [n for n in SHEETS if os.path.exists(f'{ART}/{n}.jpg')]
    for n in todo:
        cut(n)
        print(n, *SHEETS[n])
