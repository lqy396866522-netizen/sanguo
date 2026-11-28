"""
首页全量美术资产一键切割、纯白泛洪抠透明与规整落盘脚本
- 全部原图备份至 art_src/boss_raw_hall/
- 自动处理中空头像框、5x2 双态 Tab、3x3 活动、3x3 功能、4x2 顶部图标、2x2 通用按钮与横匾
"""
import os
import shutil
import sys
from PIL import Image, ImageOps

sys.path.insert(0, os.path.dirname(__file__))
from process_art import key_out

ROOT = 'assets/resources/art'
BACKUP = 'art_src/boss_raw_hall'


def backup(src_path: str, sub: str) -> str:
    d = os.path.join(BACKUP, sub)
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(src_path))
    if not os.path.exists(dst):
        shutil.copy2(src_path, dst)
    return dst


def key_white(img: Image.Image, remove_inner_white: bool = False) -> Image.Image:
    out = key_out(img.convert('RGB'), (255, 255, 255), 14, 46)
    if remove_inner_white:
        px = out.load()
        w, h = out.size
        # 从中心点泛洪清除中空头像框/方孔铜钱内部的纯白
        cx, cy = w // 2, h // 2
        if px[cx, cy][3] > 0 and min(px[cx, cy][:3]) > 235:
            stack = [(cx, cy)]
            visited = set()
            while stack:
                x, y = stack.pop()
                if (x, y) in visited:
                    continue
                visited.add((x, y))
                r, g, b, a = px[x, y]
                if a == 0 or min(r, g, b) < 220:
                    continue
                px[x, y] = (0, 0, 0, 0)
                if x > 0: stack.append((x - 1, y))
                if x < w - 1: stack.append((x + 1, y))
                if y > 0: stack.append((x, y - 1))
                if y < h - 1: stack.append((x, y + 1))
    return out


def crop_and_fit(img: Image.Image, target_w: int, target_h: int, pad: int = 4) -> Image.Image:
    bbox = img.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    cropped = img.crop(bbox) if bbox else img
    bw, bh = cropped.size
    scale = min((target_w - pad * 2) / max(1, bw), (target_h - pad * 2) / max(1, bh))
    nw, nh = max(1, int(bw * scale)), max(1, int(bh * scale))
    resized = cropped.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2), resized)
    return canvas


def split_grid(src_path: str, cols: int, rows: int, outputs: list):
    src = Image.open(src_path).convert('RGB')
    W, H = src.size
    cw, ch = W / cols, H / rows
    for idx, item in enumerate(outputs):
        dst_path, tw, th, hollow = item
        r, c = idx // cols, idx % cols
        cell = src.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
        keyed = key_white(cell, remove_inner_white=hollow)
        out = crop_and_fit(keyed, tw, th, pad=3)
        out.save(dst_path, format='PNG', optimize=True)
        print(f'  OK: {dst_path} ({tw}x{th}, {os.path.getsize(dst_path)//1024}KB)')


def main():
    # 1. 首页大件
    hall_dir = os.path.join(ROOT, 'hall')
    bg_p = os.path.join(hall_dir, 'bg_hall_main.jpg')
    if os.path.exists(bg_p):
        raw = backup(bg_p, 'hall')
        img = ImageOps.fit(Image.open(raw).convert('RGB'), (750, 1334), method=Image.LANCZOS)
        img.save(bg_p, format='JPEG', quality=86, optimize=True)
        print(f'BG OK: {bg_p} ({os.path.getsize(bg_p)//1024}KB)')

    btn_p = os.path.join(hall_dir, 'btn_challenge_main.png')
    if os.path.exists(btn_p):
        raw = backup(btn_p, 'hall')
        keyed = key_white(Image.open(raw))
        crop_and_fit(keyed, 460, 112, pad=2).save(btn_p, format='PNG', optimize=True)
        print(f'BTN OK: {btn_p} ({os.path.getsize(btn_p)//1024}KB)')

    chest_p = os.path.join(hall_dir, 'hall_idle_chest.png')
    if os.path.exists(chest_p):
        raw = backup(chest_p, 'hall')
        keyed = key_white(Image.open(raw))
        crop_and_fit(keyed, 128, 128, pad=4).save(chest_p, format='PNG', optimize=True)
        print(f'CHEST OK: {chest_p} ({os.path.getsize(chest_p)//1024}KB)')

    # 2. 5x2 双态导航 Tab
    ic_dir = os.path.join(ROOT, 'icons')
    tabs_p = os.path.join(ic_dir, 'sheet_tabs_5x2.png')
    if os.path.exists(tabs_p):
        raw = backup(tabs_p, 'icons')
        names = [
            'tab_town_off', 'tab_main_off', 'tab_hero_off', 'tab_gacha_off', 'tab_wall_off',
            'tab_town_on',  'tab_main_on',  'tab_hero_on',  'tab_gacha_on',  'tab_wall_on',
        ]
        split_grid(raw, 5, 2, [(os.path.join(ic_dir, f'{n}.png'), 112, 112, False) for n in names])
        os.remove(tabs_p)

    # 3. 3x3 左侧活动图标
    act_p = os.path.join(ic_dir, 'sheet_act_3x3.png')
    if os.path.exists(act_p):
        raw = backup(act_p, 'icons')
        names = [
            'act_shop', 'act_rush', 'act_season',
            'act_event', 'act_daily_deal', 'act_ad_treasure',
            'act_newbie', 'act_first_charge', 'act_limited_pack',
        ]
        split_grid(raw, 3, 3, [(os.path.join(ic_dir, f'{n}.png'), 112, 112, False) for n in names])
        os.remove(act_p)

    # 4. 3x3 右侧功能图标
    func_p = os.path.join(ic_dir, 'sheet_func_3x3.png')
    if os.path.exists(func_p):
        raw = backup(func_p, 'icons')
        names = [
            'func_daily', 'func_signin', 'func_market',
            'func_mail', 'func_rank', 'func_friend',
            'func_formation', 'func_bag', 'func_setting',
        ]
        split_grid(raw, 3, 3, [(os.path.join(ic_dir, f'{n}.png'), 96, 96, False) for n in names])
        os.remove(func_p)

    # 5. 4x2 顶部头像与货币小图标
    top_p = os.path.join(ic_dir, 'sheet_top_icons_4x2.png')
    if os.path.exists(top_p):
        raw = backup(top_p, 'icons')
        specs = [
            ('hud_avatar_frame', 128, 128, True),
            ('hud_avatar_lord',  112, 112, False),
            ('icon_power',        64,  64, False),
            ('icon_gold',         64,  64, True),
            ('icon_gem',          64,  64, False),
            ('icon_exp_pill',     64,  64, False),
            ('icon_stone',        64,  64, False),
            ('icon_red_dot',      40,  40, False),
        ]
        split_grid(raw, 4, 2, [(os.path.join(ic_dir, f'{n}.png'), w, h, hol) for n, w, h, hol in specs])
        os.remove(top_p)

    # 6. 2x2 通用按钮与章节横匾
    ui_dir = os.path.join(ROOT, 'ui')
    ui_p = os.path.join(ui_dir, 'sheet_ui_btns_2x2.png')
    if os.path.exists(ui_p):
        raw = backup(ui_p, 'ui')
        specs = [
            ('ui_btn_gold',     240, 78, False),
            ('ui_btn_blue',     240, 78, False),
            ('ui_btn_red',      240, 78, False),
            ('ui_chapter_pill', 460, 76, False),
        ]
        split_grid(raw, 2, 2, [(os.path.join(ui_dir, f'{n}.png'), w, h, hol) for n, w, h, hol in specs])
        os.remove(ui_p)

    # 清理残余 sheet_*.meta
    for d in (ic_dir, ui_dir):
        for f in os.listdir(d):
            if f.startswith('sheet_') and f.endswith('.meta'):
                os.remove(os.path.join(d, f))

    print('=== HALL ASSETS ALL PROCESSED ===')


if __name__ == '__main__':
    main()
