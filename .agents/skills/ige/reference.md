# Gemini（IGE）浏览器操作对照

## 使用方式（默认）

**用 ego lite 客户端**（Citro Labs），**不要**用 Cursor 内置浏览器。

| 项 | 路径 / 命令 |
|----|-------------|
| 安装目录 | `C:\Program Files\Citro Labs\ego lite\Application` |
| 启动器 | `ego.exe` |
| 打开 Gemini | `node .agents/skills/ige/scripts/open_gemini_ego.mjs` |

在 ego lite 中保持 Google 账号已登录。Agent 负责：队列、`export_prompt`、下载后 `ingest`；出图与点选「制作图片」由人在 ego lite 完成，或由 **ego-browser** CLI 代操作（执行前先 `ego-browser skill` 读指南）。

## 会话初始化（每个 ego lite 标签做一次）

1. 用 `open_gemini_ego.mjs` 或手动在 ego lite 打开 https://gemini.google.com/app?pli=1。
2. 输入框左侧 **+** → 选择 **「制作图片」**（本会话保持，勿切回纯对话）。
3. 底部 **格式**：选 **「图片」**（雪碧图为静态 PNG；**不要选 GIF**）。
4. 底部 **宽高比**：与队列项 `aspectRatio` 一致（见下表）。

| assetKind | 宽高比 |
|-----------|--------|
| hero_avatar / status_sheet | **1:1** |
| hero_idle / hero_attack / enemy_* | **16:9** |
| vfx_ult | **4:3** |

## 单条出图（批量默认：当前页续跑）

1. **不要**刷新、不要点「发起新对话」；保持 **ige-taiyin-smoke** 标签已在「制作图片 + 格式图片」。
2. 脚本只改 **宽高比** → 清空输入框 → 粘贴 `prompt` → 回车。
3. 首次若未选制作图片：`run_ige_worker.mjs --setup-image-mode` 仅第一条会点开菜单。
4. 等待生成完成（结果区出现大图）。
3. **禁止**点 Gemini「下载 / 下载完整尺寸的图片」——会弹出 Windows **另存为**（常记住上次 `vfx` 目录且无法自动关）。
4. 用 **canvas 导出**：`run_ige_worker.mjs`（推荐）或 `save_gemini_image.mjs` → 再 `ingest`。
5. 若另存为已卡住：点 **取消** 或 **Esc**，不要用该方式保存英雄图到 `vfx`。

## 并行注意

- 每路 worker 使用不同 `--worker` 名与独立 inbox 子目录。
- 同账号多标签可能限速；建议 2–4 路并发。
- 必须用 `queue_claim next` 领任务，禁止两 Agent 手动做同一 `id`。

## 自动化（可选）

代操作一律走 **ego-browser**（操控 **ego lite**，见 `paths.json` → `egoLite`），**禁止** cursor-ide-browser。默认仍为人在 ego lite 内手工出图与下载。