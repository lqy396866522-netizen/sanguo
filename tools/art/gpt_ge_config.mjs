import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG_PATH = path.join(REPO, 'tools/art/gpt-ge.config.json');

export function loadGptGeConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`缺少 ${CONFIG_PATH}，请从 gpt-ge.config.example.json 复制`);
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const envName = cfg.apiKeyEnv || 'IGE_GPT_GE_KEY';
  const apiKey = process.env[envName] || cfg.apiKey;
  if (!apiKey) {
    throw new Error(`请在 gpt-ge.config.json 配置 apiKey 或设置环境变量 ${envName}`);
  }
  const base = cfg.apiBaseUrl?.replace(/\/$/, '') || 'https://api.gpt.ge';
  const pathPart = cfg.imagesGenerationsPath || '/v1/images/generations';
  return {
    ...cfg,
    apiKey,
    apiUrl: `${base}${pathPart}`,
    defaults: cfg.defaults || {},
    sizeByAspect: cfg.sizeByAspect || {},
  };
}