#!/usr/bin/env node
/** 用 ego lite 客户端打开 Gemini（本机已登录会话） */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { skillDir } from './repo_root.mjs';

const paths = JSON.parse(fs.readFileSync(path.join(skillDir(), 'paths.json'), 'utf8'));
const url = process.argv[2] ?? paths.geminiUrl;
const ego = paths.egoLite;
const exe = path.join(ego.applicationDir.replace(/\//g, path.sep), ego.exe);
if (!fs.existsSync(exe)) {
  console.error(`未找到 ego lite: ${exe}`);
  process.exit(1);
}
const child = spawn(exe, [url], { detached: true, stdio: 'ignore' });
child.unref();
console.log(`opened ${url} via ${exe}`);