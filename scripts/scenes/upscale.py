# 배경 그림을 크고 또렷하게 (2026-12-24). 내려받는 도구 없이 numpy와 Pillow만 씀
#   python scripts/scenes/upscale.py public        (이미 큰 그림은 건너뜀. 배경 그림을 새로 만들었으면 맨 끝에 한 번)
#   python scripts/scenes/upscale.py fronts        (거리의 건물 앞모습 public/town/front — 걸어가며 바로 옆에서 보므로 2.4배, 2026-12-25)
# 큰 화면에서 그림이 늘어나 흐려 보이던 것: 키운 다음 선을 따라 매끈하게 섞고(계단 없앰), 둘레의 밝기 범위 안에서만 또렷하게(흰 테두리 없음)
import os
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

TOWN = ['haessal-dong', 'central-market', 'bakery-street', 'byeolbit-dong', 'industrial']
ROOMS = ['room-evening', 'room-morning', 'room-wake', 'do-breakfast', 'do-dress', 'do-shower', 'do-wash', 'home-hall', 'office', 'worktable', 'crossing', 'bus-aisle',
         'work-cafe', 'work-clean', 'work-laundry', 'work-library', 'work-logistics', 'work-mart']
JOBS = [(f'town/{n}.webp', (2688, 1512)) for n in TOWN] + [('images/scenes/v4/stop-empty.webp', (2688, 1512))] + [(f'images/scenes/v4/{n}.webp', (1920, 1080)) for n in ROOMS]
DRAWN = (1344, 756)  # 처음 그려진 크기. 그보다 크게 늘려 둔 그림은 먼저 이 크기로 되돌린 다음 키움

def arr(im): return np.asarray(im, np.float32)
def img(a): return Image.fromarray(np.uint8(np.clip(a + .5, 0, 255)))
def rs(a, size, f=Image.LANCZOS): return np.dstack([np.asarray(Image.fromarray(a[..., c]).resize(size, f)) for c in range(a.shape[2])])
def blur(a, r): return np.dstack([gauss(a[..., c], r) for c in range(a.shape[2])])
def gauss(x, s):
    n = int(np.ceil(s * 2.5)); k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * s * s)).astype(np.float32); k /= k.sum()
    p = np.pad(x, n, 'edge'); t = sum(w * p[:, i:i + x.shape[1]] for i, w in enumerate(k)); return sum(w * t[i:i + x.shape[0]] for i, w in enumerate(k))
def box(a, r, fn):  # 둘레의 가장 어두운/밝은 값
    out = a
    for ax in (0, 1):
        o = out
        for d in range(1, r + 1):
            for s in (d, -d):
                sh = np.roll(o, s, ax)
                if ax == 0: sh[(slice(0, s) if s > 0 else slice(s, None))] = o[(slice(0, s) if s > 0 else slice(s, None))]
                else: sh[:, (slice(0, s) if s > 0 else slice(s, None))] = o[:, (slice(0, s) if s > 0 else slice(s, None))]
                out = fn(out, sh)
    return out
def sample(x, yy, xx):  # 사이 값 (두 줄 섞기)
    h, w = x.shape[:2]; yy = np.clip(yy, 0, h - 1.001); xx = np.clip(xx, 0, w - 1.001)
    y0 = yy.astype(np.int32); x0 = xx.astype(np.int32); fy = (yy - y0)[..., None]; fx = (xx - x0)[..., None]
    i = y0 * w + x0; f = x.reshape(-1, x.shape[2])
    return (f[i] * (1 - fx) + f[i + 1] * fx) * (1 - fy) + (f[i + w] * (1 - fx) + f[i + w + 1] * fx) * fy
def along(x, s, taps=3):  # 선을 따라가며 섞기 → 계단이 없어짐. 선이 뚜렷한 곳에서만
    g = gauss(x @ np.float32([.3, .59, .11]), s * .5)
    gy, gx = np.gradient(g)
    a, b, c = gauss(gx * gx, s), gauss(gy * gy, s), gauss(gx * gy, s)
    d = np.sqrt((a - b) ** 2 + 4 * c * c) + 1e-6
    th = .5 * np.arctan2(2 * c, a - b) + np.pi / 2
    tx, ty = np.cos(th), np.sin(th); k = np.clip((d / (a + b + 1e-3) - .35) / .4, 0, 1) * np.clip((np.sqrt(a + b) - 1.5) / 4, 0, 1)
    yy, xx = np.mgrid[:g.shape[0], :g.shape[1]].astype(np.float32)
    out, n = x.copy(), 1.
    for i in range(1, taps + 1):
        w = np.exp(-(i / taps) ** 2)
        out += w * (sample(x, yy + ty * i * s * .5, xx + tx * i * s * .5) + sample(x, yy - ty * i * s * .5, xx - tx * i * s * .5)); n += 2 * w
    return x + (out / n - x) * k[..., None]
def up(src, scale, amount=1.1, rounds=2):
    h, w = src.shape[:2]; size = (round(w * scale), round(h * scale))
    x = along(np.clip(rs(src, size), 0, 255), scale)
    r = max(1, round(scale * .75))
    lo, hi = box(x, r, np.minimum), box(x, r, np.maximum)
    for _ in range(rounds):
        x = np.clip(x + amount * (x - blur(x, .6 * scale)), lo, hi)
        x = along(x, scale * .8, 2)
    return np.clip(x, 0, 255)


def job(args):
    root, (name, size), out = args
    im = Image.open(os.path.join(root, name)).convert('RGB')
    if im.width >= size[0]:
        return f'{name}: 그대로 {im.size}'
    if im.width > DRAWN[0] and os.path.basename(name).split('-')[0] not in ('room', 'do'):  # 방·아침 준비 그림은 처음부터 크게 그려짐
        im = im.resize(DRAWN, Image.LANCZOS)
    big = img(up(arr(im), size[0] / im.width))
    path = os.path.join(out, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    big.resize(size, Image.LANCZOS).save(path, 'WEBP', quality=86, method=6)
    return f'{name}: {im.size} -> {size}, {os.path.getsize(path) // 1024}KB'


def front(path):  # 바탕이 투명한 그림: 색은 가장자리 밖으로 번지게 채운 뒤 키우고(어두운 테두리 없음), 투명도는 따로 키움
    im = Image.open(path).convert('RGBA')
    if im.width > 600 or im.height > 560: return f'{os.path.basename(path)}: 그대로 {im.size}'
    a = arr(im); rgb, alpha = a[..., :3], a[..., 3:] / 255; w = (alpha > .92).astype(np.float32); fill = rgb * w; done = w > 0
    for s in (1.2, 3, 8, 20): near = blur(w, s); est = blur(rgb * w, s) / np.maximum(near, 1e-3); new = ~done & (near > .03); fill = np.where(new, est, fill); done = done | new
    k = 2.4 if im.width > 200 else 3.4; big = up(fill, k); al = np.clip((up(np.repeat(alpha * 255, 3, axis=2), k, .8, 1)[..., 0] / 255 - .5) * 1.7 + .5, 0, 1) * 255
    Image.fromarray(np.uint8(np.dstack([big, al]) + .5), 'RGBA').save(path, 'WEBP', quality=84, method=6)
    return f'{os.path.basename(path)}: {im.size} -> {big.shape[1]}x{big.shape[0]}, {os.path.getsize(path) // 1024}KB'


if __name__ == '__main__':
    root = sys.argv[1]
    if root == 'fronts':
        with ProcessPoolExecutor(4) as pool:
            for line in pool.map(front, [os.path.join('public/town/front', f) for f in sorted(os.listdir('public/town/front'))]): print(line, flush=True)
        sys.exit()
    out = sys.argv[2] if len(sys.argv) > 2 else root
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(job, [(root, j, out) for j in JOBS]):
            print(line, flush=True)
