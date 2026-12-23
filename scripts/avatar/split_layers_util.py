# 그림 오리기 도구가 같이 쓰는 것
import numpy as np
from PIL import Image, ImageFilter


def spread(rgb, known, n):
    """known 자리의 색을 바깥으로 n번 번지게 (층 가장자리 아래를 채움)"""
    rgb, known = rgb.copy(), known.astype(float)
    for _ in range(n):
        s, w = np.zeros_like(rgb), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            k = np.roll(known, (dy, dx), (0, 1))
            s += np.roll(rgb * known[..., None], (dy, dx), (0, 1))
            w += k
        new = (known == 0) & (w > 0)
        rgb[new] = s[new] / w[new][:, None]
        known[new] = 1
    return rgb


def shrink(m, n):
    return np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MinFilter(n))) > 0


def cut_magenta(im, clean=True):
    """자홍색 배경을 투명하게: (색, 투명도 0~1). clean = 가장자리에 밴 자홍색도 뺌"""
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    key = np.clip((np.minimum(r, b) - g) / 235, 0, 1)
    a = np.clip((1 - key - .12) / .76, 0, 1)
    core = shrink(a > .97, 3)
    c = spread(im, core, 6)
    if clean:
        spill = np.clip(np.minimum(c[..., 0], c[..., 2]) - c[..., 1] - 4, 0, None)  # 가는 부분(첨탑·처마 끝)
        c[..., 0] -= spill
        c[..., 2] -= spill
        # JPG는 색만 흐릿하게 번짐 → 가장자리는 밝기만 그대로 두고 색은 안쪽에서 가져옴
        deep = shrink(core, 9)
        inner = spread(c, deep, 12)
        band = (a > 0) & ~deep
        c[band] = (inner + ((c - inner) @ np.array([.299, .587, .114]))[..., None])[band]
    return c, a
