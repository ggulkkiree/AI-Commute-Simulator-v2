# 횡단보도 앞 그림 다듬기: 오른쪽 아래 별 무늬 지우기 + 위쪽 버튼에 신호등이 가려지지 않게 그림을 조금 내림 → public/images/scenes/v4/crossing.webp
#   python scripts/avatar/compose_crossing.py scripts/avatar/art public/images/scenes/v4
import sys
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
im = Image.open(f'{SRC}/n_cross.jpg').convert('RGB')
W, H = im.size
cx, cy, r = round(W * .9107), round(H * .8413), 34
patch = im.crop((cx - r - 92, cy - r, cx + r - 92, cy + r))  # 바로 왼쪽 길 무늬로 덮음
mask = Image.new('L', patch.size)
ImageDraw.Draw(mask).ellipse((3, 3, 2 * r - 3, 2 * r - 3), fill=255)
im.paste(patch, (cx - r, cy - r), mask.filter(ImageFilter.GaussianBlur(4)))
k = round(H * .075)  # 내린 만큼 위는 하늘·나뭇잎을 거울처럼 이어 붙임 (경계가 안 보임)
low = Image.new('RGB', (W, H))
low.paste(im.crop((0, 0, W, k)).transpose(Image.FLIP_TOP_BOTTOM), (0, 0))
low.paste(im.crop((0, 0, W, H - k)), (0, k))
low.resize((1600, round(1600 * H / W)), Image.LANCZOS).save(f'{OUT}/crossing.webp', quality=86, method=6)
