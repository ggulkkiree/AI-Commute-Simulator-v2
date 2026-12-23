# build_cars.py 가 그린 차를 게임용으로 (그림책 같은 테두리선 + 바닥 그림자)
#   python scripts/blender/pack_cars.py <build_cars 결과 폴더> public/images/scenes/v4
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
LINE = (58, 52, 48)
box = None
for i in range(3):
    im = Image.open(f'{SRC}/car_{i}.png').convert('RGBA')
    pad = Image.new('RGBA', (im.width + 80, im.height + 60))
    pad.paste(im, (40, 10))
    a = pad.getchannel('A')
    edge = a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.8))
    shadow = Image.new('L', pad.size)
    x0, y0, x1, y1 = a.getbbox()
    ImageDraw.Draw(shadow).ellipse((x0 + 14, y1 - 30, x1 - 14, y1 + 20), fill=130)
    shadow = shadow.filter(ImageFilter.GaussianBlur(11))
    out = Image.merge('RGBA', [Image.new('L', pad.size, v) for v in (28, 32, 40)] + [shadow])
    out.alpha_composite(Image.merge('RGBA', [Image.new('L', pad.size, v) for v in LINE] + [edge]))
    c = np.asarray(pad, float)
    c[..., :3] = np.clip((c[..., :3] - 128) * .94 + 126, 0, 255)  # 배경 그림처럼 조금 부드럽게
    out.alpha_composite(Image.fromarray(c.round().astype('uint8'), 'RGBA'))
    box = box or out.getbbox()
    out = out.crop(box)
    out = out.resize((900, round(out.height * 900 / out.width)), Image.LANCZOS)
    out.save(f'{OUT}/car-{i}.webp', quality=86, method=6)
    print(i, out.size)
