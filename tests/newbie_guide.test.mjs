import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NEWBIE_GUIDE_DONE,
  NEWBIE_GUIDE_STEPS,
} from '../assets/scripts/core/configs/NewbieGuideConfigs.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

class MemoryRepo {
  constructor() {
    this.data = null;
  }
  load() {
    return this.data ? JSON.parse(JSON.stringify(this.data)) : null;
  }
  save(d) {
    this.data = JSON.parse(JSON.stringify(d));
  }
  clear() {
    this.data = null;
  }
}

test('M2-15 T-01: 10 步强引导线性推进与文案长度规范（≤18字）', () => {
  assert.equal(NEWBIE_GUIDE_STEPS.length, 10);
  for (const s of NEWBIE_GUIDE_STEPS) {
    assert.ok(s.bubbleText.length <= 18, `Step ${s.step} 气泡文案超 18 字：${s.bubbleText}`);
  }

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  assert.equal(store.getCurrentGuideStep().step, 1);

  for (let step = 1; step <= 10; step++) {
    assert.equal(store.getCurrentGuideStep().step, step);
    assert.equal(store.advanceGuideStep(step), true);
  }
  assert.equal(store.isGuideFinished(), true);
  assert.equal(store.data.tasks.guideStep, NEWBIE_GUIDE_DONE);
  assert.equal(store.getCurrentGuideStep(), null);

  // 完成后不可重复推进或回退
  assert.equal(store.advanceGuideStep(), false);
});

test('M2-15 T-02: 中途强杀重启断点自愈跳步（已升级直跳招贤，已抽卡直跳布阵）', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 模拟玩家已过 1-1 且在 Step 6 升过级后强杀重启（guideStep 停在 6）
  store.data.maxClearedStage = 1;
  store.data.heroes['wukong'].level = 2;
  store.data.tasks.guideStep = 6;
  store.flush();

  const reloaded = new PlayerStore(repo);
  reloaded.syncGuideAutoHeal();
  assert.equal(reloaded.getCurrentGuideStep().step, 7, '已升级应自愈跳至 Step 7（招贤）');

  // 再模拟完成首抽后重启，自愈跳至 Step 9（布阵）
  reloaded.data.totalPulls = 1;
  reloaded.syncGuideAutoHeal();
  assert.equal(reloaded.getCurrentGuideStep().step, 9, '已首抽应自愈跳至 Step 9（布阵）');
});

test('M2-15 T-03: 跳过引导单向落盘与老号（已过 ≥2 关）自动豁免', () => {
  // 1. 跳过引导后重启永不再弹
  const repo1 = new MemoryRepo();
  const s1 = new PlayerStore(repo1);
  assert.equal(s1.skipNewbieGuide(), true);
  const s1Reload = new PlayerStore(repo1);
  assert.equal(s1Reload.isGuideFinished(), true);
  assert.equal(s1Reload.data.tasks.guideStep, NEWBIE_GUIDE_DONE);

  // 2. 老号（已通关 1-5）自动豁免置 999
  const repo2 = new MemoryRepo();
  const s2 = new PlayerStore(repo2);
  s2.data.maxClearedStage = 5;
  s2.data.tasks.guideStep = 1;
  s2.syncGuideAutoHeal();
  assert.equal(s2.isGuideFinished(), true);
  assert.equal(s2.data.tasks.guideStep, NEWBIE_GUIDE_DONE);
});
