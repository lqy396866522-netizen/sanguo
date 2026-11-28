# ige_queue.json 字段

```json
{
  "version": 1,
  "createdAt": "ISO-8601",
  "geminiUrl": "https://gemini.google.com/app?pli=1",
  "repoRoot": "绝对路径",
  "items": [ /* ... */ ]
}
```

## items[]

| 字段 | 说明 |
|------|------|
| `id` | 唯一键，如 `hero_taiyin_idle` |
| `assetKind` | `hero_avatar` \| `hero_idle` \| `hero_attack` \| `enemy_move` \| `enemy_attack` \| `vfx_ult` \| `status_sheet` |
| `aspectRatio` | Gemini 宽高比字符串 |
| `geminiFormat` | 固定 `图片` |
| `destDir` | 相对仓库根 |
| `destFile` | 最终文件名 |
| `prompt` | 粘贴到 Gemini 的全文 |
| `status` | `pending` \| `in_progress` \| `done` \| `failed` |
| `workerId` | 认领者 |
| `claimedAt` | ISO 时间 |
| `error` | 失败原因 |

模板占位符规则见 `docs/HERO_ART_PRODUCTION_TABLE.md` 第六节；头像模板 F 见 `scripts/prompts.mjs` 中 `promptHeroAvatarZh`。