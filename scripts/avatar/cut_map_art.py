# 동네 지도(걷기)의 건물·나무 그림 오리기 (나노바나나 그림 한 장 → 투명 배경 8개). 배경 = 자홍색
#   python scripts/avatar/cut_map_art.py <그림.jpg> public/town/map
#   버스 창밖의 전주 풍경(2026-12-23): python scripts/avatar/cut_map_art.py scripts/avatar/art/j_ride.jpg public/town/map hanok,hanok2,gate,church,pavilion,market,factory,fringe
#   정류장을 알아보는 건물(2026-12-24): python scripts/avatar/cut_map_art.py scripts/avatar/art/n_marks.jpg public/town/map bakery,villa,community,cityhall,station,library,cafe,laundry   (이름 대신 - = 건너뜀)
import sys
import numpy as np
from PIL import Image
from split_layers_util import cut_magenta

im = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float)
H, W = im.shape[:2]
names = sys.argv[3].split(',') if len(sys.argv) > 3 else ['apartment', 'shop', 'store', 'pharmacy', 'public', 'bank', 'park', 'tree']
c, a = cut_magenta(im, clean=len(sys.argv) > 3)
for i, n in enumerate(names):
    if n == '-':
        continue
    x0, y0 = (i % 4) * W // 4, (i // 4) * H // 2
    A = a[y0:y0 + H // 2, x0:x0 + W // 4]
    ys, xs = np.where(A > .3)
    x1, x2, y1, y2 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    out = np.dstack([c[y0 + y1:y0 + y2, x0 + x1:x0 + x2], A[y1:y2, x1:x2] * 255]).round().clip(0, 255).astype('uint8')
    Image.fromarray(out, 'RGBA').save(f'{sys.argv[2]}/{n}.webp', quality=88, method=6)
    print(n, out.shape[1], out.shape[0])
