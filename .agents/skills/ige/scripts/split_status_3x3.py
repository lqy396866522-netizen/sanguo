"""将 status_icons_3x3.png 切成 9 张 status_*.png（3×3 等分）。"""
import sys
from pathlib import Path

from PIL import Image

NAMES = [
    "status_burn.png",
    "status_poison.png",
    "status_vuln.png",
    "status_armor_break.png",
    "status_slow.png",
    "status_freeze.png",
    "status_stun.png",
    "status_shield.png",
    "status_force_crit.png",
]


def main() -> None:
    if len(sys.argv) < 3:
        print("用法: python split_status_3x3.py <sheet.png> <out_dir>")
        sys.exit(1)
    src = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    cw, ch = w // 3, h // 3
    for i, name in enumerate(NAMES):
        x = (i % 3) * cw
        y = (i // 3) * ch
        cell = im.crop((x, y, x + cw, y + ch))
        dest = out_dir / name
        cell.save(dest)
        print(dest)


if __name__ == "__main__":
    main()