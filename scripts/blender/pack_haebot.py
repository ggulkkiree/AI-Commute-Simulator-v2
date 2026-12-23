# build_haebot.py 가 그린 그림을 게임용으로 묶기
#   python scripts/blender/pack_haebot.py <build_haebot 결과 폴더>
# → public/images/haebot/haebot.webp (가로 8컷 × 세로 자세 6줄), hand.webp, bell-off.webp, bell-on.webp, public/town/strap.glb
# 자세 줄 차례는 src/ui/Haebot.jsx 의 ROWS 와 같아야 함
import os
import shutil
import sys
from PIL import Image

SRC = sys.argv[1]
OUT = 'public/images/haebot'
POSES = ('idle', 'talk', 'wave', 'point', 'cheer', 'fly')
W, H = 300, 330
os.makedirs(OUT, exist_ok=True)

sheet = Image.new('RGBA', (W * 8, H * len(POSES)))
for r, pose in enumerate(POSES):
    for c in range(8):
        im = Image.open(f'{SRC}/bot_{pose}_{c}.png').convert('RGBA').resize((W, H), Image.LANCZOS)
        sheet.paste(im, (c * W, r * H))
sheet.save(f'{OUT}/haebot.webp', quality=86, method=6)


def trimmed(name, height):
    im = Image.open(f'{SRC}/{name}.png').convert('RGBA')
    im = im.crop(im.getbbox())
    return im.resize((round(im.width * height / im.height), height), Image.LANCZOS)


hand = trimmed('hand', 240)
hand.save(f'{OUT}/hand.webp', quality=88, method=6)
for on in ('off', 'on'):
    trimmed(f'bell_{on}', 420).save(f'{OUT}/bell-{on}.webp', quality=88, method=6)
shutil.copyfile(f'{SRC}/strap.glb', 'public/town/strap.glb')
for f in sorted(os.listdir(OUT)):
    print(f, Image.open(f'{OUT}/{f}').size, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB')
print('strap.glb', os.path.getsize('public/town/strap.glb') // 1024, 'KB')
