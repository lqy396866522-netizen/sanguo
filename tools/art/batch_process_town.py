#!/usr/bin/env python3
"""
将 art_src/town_raw/ 下的 gpt-ge 城镇原图做白底抠图 + 分辨率压缩后输出到 assets/resources/art/town/
运行示例：python tools/art/batch_process_town.py
"""
import os
from pathlib import Path
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
RAW_DIR = REPO / "art_src" / "town_raw"
OUT_DIR = REPO / "assets" / "resources" / "art" / "town"


def remove_white_bg(img: Image.Image, threshold: int = 238) -> Image.Image:
    rgba = img.convert("RGBA")
    pixels = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if r >= threshold and g >= threshold and b >= threshold:
                pixels[x, y] = (r, g, b, 0)
    return rgba


def main() -> None:
    if not RAW_DIR.exists():
        print(f"未找到原图目录: {RAW_DIR}")
        return
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for f in sorted(RAW_DIR.iterdir()):
        if f.suffix.lower() not in (".png", ".jpg", ".jpeg"):
            continue
        out_path = OUT_DIR / f.name
        with Image.open(f) as im:
            if f.stem == "bg_town_main":
                resized = im.convert("RGB").resize((750, 1334), Image.Resampling.LANCZOS)
                resized.save(out_path, format="JPEG", quality=84, optimize=True)
            else:
                cut = remove_white_bg(im)
                bbox = cut.getbbox()
                if bbox:
                    cut = cut.crop(bbox)
                cut.thumbnail((256, 256), Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
                ox = (256 - cut.width) // 2
                oy = (256 - cut.height) // 2
                canvas.paste(cut, (ox, oy), cut)
                canvas.save(out_path, format="PNG", optimize=True)
        print(f"OK -> {out_path.relative_to(REPO)}")


if __name__ == "__main__":
    main()
