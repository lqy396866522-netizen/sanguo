"""
V2 全量战斗美术资产一键自动化后处理脚本：
- 原图完整备份至 art_src/boss_raw_v2/
- 英雄待机/攻击（4x2）：纯白泛洪抠透明 + 脚底对齐 -> 1024x512 RGBA
- 英雄头像（avatar）：纯白泛洪抠透明 -> 192x192 RGBA
- 敌怪行军/攻墙（4x2）：纯白泛洪抠透明 + 脚底对齐 -> 小怪 640x320 / 精英Boss 1024x512 RGBA
- 16 套专属大招 VFX（4x3）：纯黑亮度转透明（适配 Additive）-> 1024x768 RGBA
- 9 个状态小图标：纯白泛洪抠透明 -> 64x64 RGBA
"""
import os
import re
import shutil
import sys
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from process_art import key_out

BASE = 'assets/bundles/art_battle'
BACKUP = 'art_src/boss_raw_v2'


def backup_file(src_path: str, sub: str):
    dst_dir = os.path.join(BACKUP, sub)
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, os.path.basename(src_path))
    if not os.path.exists(dst):
        shutil.copy2(src_path, dst)
    return dst


def process_white_grid(src_path: str, dst_path: str, cols: int, rows: int, frames: int, cell_size: int):
    src = Image.open(src_path).convert('RGB')
    W, H = src.size
    cw, ch = W / cols, H / rows
    sheet = Image.new('RGBA', (cell_size * cols, cell_size * rows), (0, 0, 0, 0))
    for i in range(frames):
        row, col = i // cols, i % cols
        cell = src.crop((int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch)))
        keyed = key_out(cell, (255, 255, 255), 16, 48)
        bbox = keyed.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
        if bbox:
            cropped = keyed.crop(bbox)
            bw, bh = cropped.size
            scale = min((cell_size - 16) / max(1, bw), (cell_size - 16) / max(1, bh))
            nw, nh = max(1, int(bw * scale)), max(1, int(bh * scale))
            resized = cropped.resize((nw, nh), Image.LANCZOS)
            ox = (cell_size - nw) // 2
            oy = cell_size - nh - 8
            sheet.paste(resized, (col * cell_size + ox, row * cell_size + oy), resized)
    sheet.save(dst_path, format='PNG', optimize=True)


def process_white_single(src_path: str, dst_path: str, size: int, pad: int = 4):
    src = Image.open(src_path).convert('RGB')
    keyed = key_out(src, (255, 255, 255), 14, 44)
    bbox = keyed.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    if bbox:
        cropped = keyed.crop(bbox)
    else:
        cropped = keyed
    bw, bh = cropped.size
    scale = min((size - pad * 2) / max(1, bw), (size - pad * 2) / max(1, bh))
    nw, nh = max(1, int(bw * scale)), max(1, int(bh * scale))
    resized = cropped.resize((nw, nh), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(resized, ((size - nw) // 2, (size - nh) // 2), resized)
    out.save(dst_path, format='PNG', optimize=True)


def process_black_vfx_4x3(src_path: str, dst_path: str, cell_size: int = 256):
    src = Image.open(src_path).convert('RGB')
    W, H = src.size
    cw, ch = W / 4.0, H / 3.0
    sheet = Image.new('RGBA', (cell_size * 4, cell_size * 3), (0, 0, 0, 0))
    for row in range(3):
        for col in range(4):
            cell = src.crop((int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch)))
            cell = cell.resize((cell_size, cell_size), Image.LANCZOS)
            rgba = Image.new('RGBA', (cell_size, cell_size))
            cpx = cell.load()
            opx = rgba.load()
            for y in range(cell_size):
                for x in range(cell_size):
                    r, g, b = cpx[x, y]
                    m = max(r, g, b)
                    a = 0 if m < 10 else min(255, int(m * 1.15))
                    opx[x, y] = (r, g, b, a)
            sheet.paste(rgba, (col * cell_size, row * cell_size), rgba)
    sheet.save(dst_path, format='PNG', optimize=True)


def main():
    count = 0
    # 1. 英雄目录（跳过已处理过的 2 张悟空雪碧图）
    h_dir = os.path.join(BASE, 'heroes')
    for f in sorted(os.listdir(h_dir)):
        if f.endswith('.meta') or f in ('hero_wukong_idle_4x2_8f.png', 'hero_wukong_attack_4x2_8f.png'):
            continue
        p = os.path.join(h_dir, f)
        raw = backup_file(p, 'heroes')
        if f.endswith('_avatar.png'):
            process_white_single(raw, p, 192, pad=4)
        else:
            m = re.search(r'_(\d+)x(\d+)_(\d+)f', f)
            if m:
                process_white_grid(raw, p, int(m.group(1)), int(m.group(2)), int(m.group(3)), 256)
        count += 1
        print(f'[HERO {count}] {f} -> {os.path.getsize(p)//1024}KB')

    # 2. 敌怪目录
    e_dir = os.path.join(BASE, 'enemies')
    for f in sorted(os.listdir(e_dir)):
        if f.endswith('.meta'):
            continue
        p = os.path.join(e_dir, f)
        raw = backup_file(p, 'enemies')
        m = re.search(r'_(\d+)x(\d+)_(\d+)f', f)
        if m:
            is_big = any(f.startswith(k) for k in ('tank_', 'elite_', 'boss_'))
            cell_sz = 256 if is_big else 160
            process_white_grid(raw, p, int(m.group(1)), int(m.group(2)), int(m.group(3)), cell_sz)
            count += 1
            print(f'[ENEMY {count}] {f} -> {os.path.getsize(p)//1024}KB')

    # 3. 16 套独立大招 VFX（清理误放的 Gemini 重复图与旧 explosion 图）
    v_dir = os.path.join(BASE, 'vfx')
    for f in sorted(os.listdir(v_dir)):
        if f.endswith('.meta'):
            continue
        p = os.path.join(v_dir, f)
        if f.startswith('Gemini_') or f == 'vfx_explosion_fire_4x3_12f.png':
            backup_file(p, 'vfx_removed')
            os.remove(p)
            if os.path.exists(p + '.meta'):
                os.remove(p + '.meta')
            print(f'[CLEAN] removed {f}')
            continue
        raw = backup_file(p, 'vfx')
        process_black_vfx_4x3(raw, p, 256)
        count += 1
        print(f'[VFX {count}] {f} -> {os.path.getsize(p)//1024}KB')

    # 4. 9 个状态小图标（清理 3x3 原图）
    s_dir = os.path.join(BASE, 'status')
    for f in sorted(os.listdir(s_dir)):
        if f.endswith('.meta'):
            continue
        p = os.path.join(s_dir, f)
        if f == 'status_icons_3x3.png':
            backup_file(p, 'status_removed')
            os.remove(p)
            if os.path.exists(p + '.meta'):
                os.remove(p + '.meta')
            print(f'[CLEAN] removed {f}')
            continue
        raw = backup_file(p, 'status')
        process_white_single(raw, p, 64, pad=2)
        count += 1
        print(f'[STATUS {count}] {f} -> {os.path.getsize(p)//1024}KB')

    print(f'=== ALL DONE! Processed {count} files ===')


if __name__ == '__main__':
    main()
