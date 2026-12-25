"""버스 안 그림에서 창문 자리만 남긴 그림 (비·눈 오는 날 창밖에만 비가 내리게, src/ui/WeatherFall.jsx 의 PictureSky).

쓰는 법: python scripts/avatar/cut_windows.py [미리보기 폴더]
- 창문 모양은 아래에 손으로 적은 다각형 (그림을 1280x720으로 보았을 때의 자리)
- 창문 앞에 있는 노란 기둥과 검은 창틀은 색으로 가려서 뺌
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/images/scenes/v4'
W, H = 1280, 720

GLASS = {
    'bus-aisle': { # 통로 가운데에서 뒤를 봄
        'in': [
            [(0, 26), (240, 104), (240, 482), (0, 618)],
            [(272, 112), (354, 142), (354, 420), (272, 464)],
            [(375, 166), (436, 190), (436, 302), (375, 306)],
            [(446, 192), (474, 202), (474, 298), (446, 302)],
            [(520, 192), (762, 192), (762, 250), (520, 250)],
            [(806, 200), (830, 192), (834, 246), (810, 250)],
            [(838, 188), (886, 172), (886, 240), (838, 240)],
            [(900, 160), (1000, 130), (1000, 462), (956, 440), (956, 246), (900, 246)],
            [(1036, 116), (1280, 38), (1280, 582), (1036, 462)],
        ],
        'out': [
            [(828, 296), (834, 250), (850, 240), (876, 242), (890, 262), (894, 246), (922, 244), (952, 254), (956, 300), (946, 330), (828, 330)],  # 단발머리, 양복
        ],
    },
    'bus-front': { # 길에서 앞문으로 버스 안을 옆에서 봄
        'in': [
            [(0, 197), (40, 197), (40, 384), (0, 384)],
            [(219, 197), (346, 197), (354, 384), (219, 384)],
            [(382, 197), (480, 197), (480, 328), (388, 328)],
            [(525, 197), (770, 197), (783, 410), (525, 410)],
            [(872, 158), (942, 140), (942, 496), (902, 482)],
            [(972, 100), (1084, 52), (1164, 612), (972, 496)],
        ],
        'out': [
            [(580, 412), (582, 330), (590, 304), (616, 298), (648, 300), (660, 330), (652, 372), (636, 412)], [(506, 420), (508, 350), (552, 348), (560, 420)],  # 기사님, 머리 받침
            [(878, 150), (924, 142), (924, 256), (878, 256)],  # 거울
            [(436, 292), (458, 292), (458, 328), (436, 328)],  # 벨
        ],
    },
}


def glass_of(name, spec):
    im = Image.open(ART / f'{name}.webp').convert('RGBA').resize((W, H), Image.LANCZOS)
    rgb = np.asarray(im, dtype=np.float32)[..., :3]
    mask = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(mask)
    for p in spec['in']:
        d.polygon(p, fill=255)
    for p in spec['out']:
        d.polygon(p, fill=0)
    m = np.asarray(mask, dtype=np.uint8).copy()
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    pole = (r > 150) & (r > g * 1.12) & (g > b * 1.6)  # 노란 기둥 (나뭇잎은 초록이 더 셈)
    frame = rgb.max(axis=2) < 62  # 검은 창틀·와이퍼
    for part, grow in ((pole, 5), (frame, 3)):
        k = Image.fromarray((part * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(grow))
        m[np.asarray(k) > 0] = 0
    soft = Image.fromarray(m).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
    return im, soft


def main():
    look = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    for name, spec in GLASS.items():
        im, m = glass_of(name, spec)
        out = Image.new('RGBA', (W, H), (255, 255, 255, 0))
        out.putalpha(m)
        path = ART / f'{name}-glass.webp'
        out.save(path, 'WEBP', quality=40, alpha_quality=70, method=6)
        print(name, f'{path.stat().st_size / 1024:.0f}KB')
        if look:
            red = Image.composite(Image.new('RGB', (W, H), (255, 0, 80)), im.convert('RGB'), m.point(lambda v: v * 6 // 10))
            red.save(look / f'glass_{name}.jpg', quality=88)


if __name__ == '__main__':
    main()
