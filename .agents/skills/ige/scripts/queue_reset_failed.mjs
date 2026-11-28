#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { skillDir } from './repo_root.mjs';

const q =
  process.argv[2] || path.join(skillDir(), 'ige_queue.json');
const doc = JSON.parse(fs.readFileSync(q, 'utf8'));
let n = 0;
for (const it of doc.items) {
  if (it.status === 'failed' || it.status === 'in_progress') {
    it.status = 'pending';
    it.workerId = null;
    it.claimedAt = null;
    it.error = null;
    n++;
  }
}
fs.writeFileSync(q, JSON.stringify(doc, null, 2));
console.log(`reset ${n} items in ${q}`);