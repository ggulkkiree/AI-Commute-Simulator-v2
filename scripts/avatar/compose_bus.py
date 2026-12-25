# 버스 앞문·통로·뒷문 그림(제미나이)을 앱에 넣을 모양으로 다듬기 (2026-12-25)
#   python scripts/avatar/compose_bus.py   → public/images/scenes/v4/bus-front.webp · bus-aisle.webp · bus-rear.webp
#   그다음 python scripts/avatar/cut_windows.py (비·눈 오는 날의 창문 자리)
# 밑그림은 scripts/scenes/bus-inside.html: 우리 3D 버스를 그 자리에서 찍은 것 → 문·운전석·의자·단말기의 자리와 크기가 실제 버스와 같음
# - n_front 길에서 앞문으로 버스 안을 옆에서 봄 (기사님은 오른쪽 = 앞을 봄) · n_choose 통로 가운데에서 뒤를 봄 (왼쪽 창밖 = 인도와 정류장, 오른쪽 = 찻길)
# - n_rear 버스 안에서 내리는 문을 봄: 문과 창문을 자홍색으로 받아 뚫음 → 밖은 3D (street3d/outside.js)
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'scenes'))
from upscale import arr, blur, img, up  # noqa: E402

SRC, OUT = os.path.join(HERE, 'art'), os.path.join(HERE, '..', '..', 'public', 'images', 'scenes', 'v4')
SIZE = (1920, 1080)


def load(name):
    im = Image.open(f'{SRC}/{name}.jpg').convert('RGB')
    h = round(im.width * 9 / 16)
    return arr(im.crop((0, (im.height - h) // 2, im.width, (im.height - h) // 2 + h)))


def save(c, name, alpha=None):
    k = SIZE[0] / c.shape[1]
    big = up(c, k)
    if alpha is not None:
        a = up(np.repeat(alpha[..., None] * 255, 3, axis=2).astype(np.float32), k, .8, 1)[..., 0] / 255
        big = np.dstack([big, np.clip(a, 0, 1) * 255])
    im = Image.fromarray(np.uint8(np.clip(big + .5, 0, 255)), 'RGB' if alpha is None else 'RGBA') if alpha is not None else img(big)
    im.resize(SIZE, Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=86, method=6)
    print(name, im.size, f'{os.path.getsize(f"{OUT}/{name}.webp") // 1024}KB')


def holes(c):
    """자홍색 자리의 진하기 (0~1). 둘레에 묻은 자홍색은 잿빛으로"""
    hole = np.clip((np.minimum(c[..., 0], c[..., 2]) - c[..., 1] - 60) / 120, 0, 1)
    near = blur(hole[..., None].astype(np.float32), 1.6)[..., 0] > .02
    c[near] = np.minimum(c[near], c[near][:, 1:2] * 1.06 + 6)
    # 뚫린 곳의 색은 둘레의 색으로 채워 둠 (키울 때 테두리가 밝아지지 않게)
    w = (hole < .05).astype(np.float32)[..., None]
    soft = blur(c * w, 3) / np.maximum(blur(w, 3), 1e-3)
    return c * w + soft * (1 - w), hole


if __name__ == '__main__':
    save(load('n_front'), 'bus-front')
    save(load('n_choose'), 'bus-aisle')
    rear, hole = holes(load('n_rear'))
    glass = (np.arange(rear.shape[1]) < rear.shape[1] * .41) | (np.arange(rear.shape[1]) > rear.shape[1] * .72)  # 창문에는 옅은 유리 빛, 문은 그대로 뚫림
    shine = hole[..., None] * glass[None, :, None]
    save(rear * (1 - shine) + np.float32([228, 240, 247]) * shine, 'bus-rear', 1 - hole * (1 - .09 * glass[None, :]))
