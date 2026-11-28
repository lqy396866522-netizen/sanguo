---
name: ige
description: >-
  本机 Gemini 客户端/浏览器批图（非 Cursor 内置浏览器）：生成队列与 prompt 文本，用户出图下载后 ingest 至 art_battle。
  支持 queue_claim 多标签并行。触发词：ige、Gemini、制作图片、批图、art_battle。
disable-model-invocation: true
---

# IGE — Gemini 批图落盘

## 用户原话（操作顺序勿改）

> 帮我批量生成图标，然后下载并且改名到指定目录，每个英雄有3张图片（头像，静态呼吸，攻击/释放技能），敌怪有两张，技能是一张，并且根据下方的模板提示词，复制到ige浏览器，选择制作图片（选一次就行），然后输入提示词，选择图片类型和宽高比进行制作。

**入口**：https://gemini.google.com/app?pli=1

落盘路径见 [`paths.md`](paths.md) / [`paths.json`](paths.json)。数据与提示词来源 [`data/art_units.json`](data/art_units.json)、[docs/HERO_ART_PRODUCTION_TABLE.md](../../../docs/HERO_ART_PRODUCTION_TABLE.md)。

执行前读项目 [`wechat-art-pipeline`](../wechat-art-pipeline/SKILL.md) 体积红线。

**出图环境**：**ego lite**（`C:\Program Files\Citro Labs\ego lite\Application\ego.exe`）；Agent **不**用 Cursor 内置浏览器。打开 Gemini：`node .agents/skills/ige/scripts/open_gemini_ego.mjs`。队列 + `export_prompt` → 人在 ego lite 出图下载 → `ingest`。

---

## Phase 0：先试 1 张（硬门禁）

未获用户确认「效果 OK」前，**禁止**多 worker 全量并行。

```bash
cd h:/sanguo_tafang
node .agents/skills/ige/scripts/build_ige_queue.mjs --heroes taiyin --only idle --out ige_queue_smoke.json
node .agents/skills/ige/scripts/queue_claim.mjs next --worker smoke-0 --queue .agents/skills/ige/ige_queue_smoke.json
```

在本机 Gemini 按 [`reference.md`](reference.md) 操作。提示词可：

```bash
node .agents/skills/ige/scripts/export_prompt.mjs --id hero_taiyin_idle --queue .agents/skills/ige/ige_queue_smoke.json
```

完成后：

```bash
node .agents/skills/ige/scripts/ingest_ige_download.mjs --id hero_taiyin_idle --worker smoke-0 --queue .agents/skills/ige/ige_queue_smoke.json
```

展示落盘文件与网格效果，等用户确认后再 Phase 1。

---

## Phase 1：并行批跑（无「另存为」弹窗）

```bash
node .agents/skills/ige/scripts/build_ige_queue.mjs
```

**推荐单命令 worker**（ego-browser 出图 + canvas 保存 + ingest，**不点下载按钮**）：

```bash
node .agents/skills/ige/scripts/run_ige_worker.mjs --worker w1
# 默认在 ego lite 窗口 **ige-taiyin-smoke** 单路跑（可见出图）。多 worker 会抢同一页，除非你为每路配独立 task-space。
```

手工流程：

1. `queue_claim.mjs next` → `export_prompt.mjs`
2. ego lite 出图后 **`save_gemini_image.mjs` 或 round-07** 导出 PNG 到 inbox（勿点下载）
3. `ingest_ige_download.mjs --src ...`

**另存为弹窗**：浏览器记住了 `art_battle\vfx` 路径；点取消/Esc。英雄资源只会通过 `ingest` 进 `heroes/`。

僵尸任务：`node queue_claim.mjs release-stale --minutes 30`

---

## 脚本索引

| 脚本 | 作用 |
|------|------|
| `scripts/build_ige_queue.mjs` | 生成队列；`--heroes`、`--only idle\|attack\|avatar\|ult`、`--shard i/n` |
| `scripts/queue_claim.mjs` | `next` / `complete` / `list` / `release-stale` |
| `scripts/ingest_ige_download.mjs` | 改名落入 `art_battle`，可选 `process_art.py` |
| `scripts/split_status_3x3.py` | 状态九宫格切 9 图标 |
| `scripts/export_prompt.mjs` | 导出可粘贴的 `*_prompt.txt`（供 ego lite / Gemini 使用） |
| `scripts/open_gemini_ego.mjs` | 用 ego.exe 打开 Gemini URL |
| `scripts/run_ige_worker.mjs` | 批量 worker：claim→出图→canvas→ingest |
| `scripts/save_gemini_image.mjs` | 单次 canvas 导出（勿点下载） |
| `tools/art/ige_inbox/smoke-0/round-05.mjs` 等 | 可复用的 ego-browser 自动出图脚本范例 |

更多字段说明：[`queue-spec.md`](queue-spec.md)。