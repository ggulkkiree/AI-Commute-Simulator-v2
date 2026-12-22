# 그림 오리기 도구가 같이 쓰는 것
import numpy as np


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
