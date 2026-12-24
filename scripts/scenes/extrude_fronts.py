# 건물 앞모습 그림(public/town/front)을 두께가 있는 입체로 세우기 위한 자료: 그림의 둘레선과 그 둘레의 색
#   python scripts/scenes/extrude_fronts.py   → src/scenes/street3d/fronts.json
# - 둘레선을 따라 뒤로 밀어낸 옆면은 그 자리 그림의 색(지붕·처마·벽)으로 칠함 → 옆에서 봐도 종이가 아니라 건물
import glob
import json
import os
import numpy as np
from PIL import Image

OUT = 'src/scenes/street3d/fronts.json'
STEP = 1.6      # 둘레선을 얼마나 단순하게 (px)


def outline(mask):
    """가장 큰 덩어리의 바깥 둘레 (한 칸씩 따라가기, 시계 방향)"""
    h, w = mask.shape
    m = np.pad(mask, 1)
    seen = np.zeros_like(m, int)
    best, label = 0, 0
    for y, x in zip(*np.nonzero(m)):      # 덩어리마다 번호
        if seen[y, x]:
            continue
        label += 1
        stack, n = [(y, x)], 0
        seen[y, x] = label
        while stack:
            a, b = stack.pop()
            n += 1
            for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if m[c, d] and not seen[c, d]:
                    seen[c, d] = label
                    stack.append((c, d))
        if n > best:
            best, keep = n, label
    m = seen == keep
    y, x = min(zip(*np.nonzero(m)))
    dirs = [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]
    path, at, d = [(y, x)], (y, x), 0
    for _ in range(40000):
        for k in range(8):
            q = (d + 6 + k) % 8
            n = (at[0] + dirs[q][0], at[1] + dirs[q][1])
            if m[n]:
                at, d = n, q
                break
        if at == path[0] and len(path) > 8:
            break
        path.append(at)
    return np.array([(b - 1, a - 1) for a, b in path], float), m[1:-1, 1:-1]


def simplify(p, eps):
    """둘레선을 적은 점으로 (Douglas–Peucker)"""
    def go(a, b):
        if b <= a + 1:
            return []
        s, e = p[a], p[b]
        d = e - s
        L = np.hypot(*d) or 1
        q = p[a + 1:b] - s
        far = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / L if np.hypot(*d) else np.hypot(q[:, 0], q[:, 1])
        k = int(far.argmax())
        if far[k] < eps:
            return []
        k += a + 1
        return go(a, k) + [k] + go(k, b)
    half = int(np.hypot(*(p - p[0]).T).argmax())
    keep = [0] + go(0, half) + [half] + go(half, len(p) - 1)
    return p[keep]


out = {}
for f in sorted(glob.glob('public/town/front/*.webp')):
    im = Image.open(f).convert('RGBA')
    a = np.asarray(im, float)
    h, w = a.shape[:2]
    line, body = outline(a[..., 3] > 130)
    pts = simplify(line, STEP)
    ys, xs = np.nonzero(body)
    cx, cy = xs.mean(), ys.mean()
    cols = []
    for i, p in enumerate(pts):           # 각 변의 가운데에서 조금 안쪽 색
        m = (p + pts[(i + 1) % len(pts)]) / 2
        d = np.array([cx, cy]) - m
        d /= np.hypot(*d) or 1
        c = None
        for r in (5, 7, 9, 12, 16):
            x, y = np.clip((m + d * r).round().astype(int), 0, [w - 1, h - 1])
            box = a[max(0, y - 2):y + 3, max(0, x - 2):x + 3].reshape(-1, 4)
            box = box[box[:, 3] > 200]
            if len(box) > 8:
                c = np.median(box[:, :3], 0)
                break
        cols.append(('%02x%02x%02x' % tuple(int(v) for v in c)) if c is not None else '8a8078')
    out[os.path.basename(f)[:-5]] = {'w': w, 'h': h, 'p': [[round(float(x)), round(float(y))] for x, y in pts], 'c': cols}
    print(os.path.basename(f), len(line), '→', len(pts))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(round(os.path.getsize(OUT) / 1024), 'KB')
