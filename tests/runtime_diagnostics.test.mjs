import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CRASH_LOG_STORAGE_KEY,
  RuntimeDiagnostics,
} from '../assets/scripts/core/RuntimeDiagnostics.ts';

test('DIAG T-01: 记录操作轨迹、异常堆栈持久化与清除恢复', () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  RuntimeDiagnostics.clearSavedErrors();
  RuntimeDiagnostics.recordTrail('switchTab:hall');
  RuntimeDiagnostics.recordTrail('switchTab:team');

  const entry = RuntimeDiagnostics.recordError('webgl_lost', 'WebGL 上下文丢失测试', 'stack line 1');
  assert.equal(entry.kind, 'webgl_lost');
  assert.equal(entry.trail.length >= 2, true);

  const saved = RuntimeDiagnostics.readSavedErrors();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].message, 'WebGL 上下文丢失测试');
  assert.ok(mem.has(CRASH_LOG_STORAGE_KEY));

  RuntimeDiagnostics.clearSavedErrors();
  assert.equal(RuntimeDiagnostics.readSavedErrors().length, 0);
});
