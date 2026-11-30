import type { HeroMasterTierConfig, HeroMasterTrack } from '../types.ts';

export const HERO_MASTER_TRACK_LABELS: Record<HeroMasterTrack, string> = {
  level: '等级大师',
  stars: '星级大师',
  tier: '进阶大师',
};

export const HERO_MASTER_CONFIGS: Record<HeroMasterTrack, HeroMasterTierConfig[]> = {
  level: [
    { track: 'level', stage: 1, threshold: 30, atkPct: 0.02, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 2000, gem: 30 }, rewardDesc: '铜钱×2000 + 元宝×30' },
    { track: 'level', stage: 2, threshold: 60, atkPct: 0.04, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 4000, food: 400, gem: 40 }, rewardDesc: '铜钱×4000 + 粮草×400 + 元宝×40' },
    { track: 'level', stage: 3, threshold: 100, atkPct: 0.06, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 6000, food: 600, gem: 60 }, rewardDesc: '铜钱×6000 + 粮草×600 + 元宝×60' },
    { track: 'level', stage: 4, threshold: 150, atkPct: 0.08, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 10000, food: 1000, gem: 80 }, rewardDesc: '铜钱×1万 + 粮草×1000 + 元宝×80' },
    { track: 'level', stage: 5, threshold: 220, atkPct: 0.10, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 15000, food: 1500, gem: 100 }, rewardDesc: '铜钱×1.5万 + 粮草×1500 + 元宝×100' },
    { track: 'level', stage: 6, threshold: 300, atkPct: 0.12, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 20000, food: 2000, gem: 120 }, rewardDesc: '铜钱×2万 + 粮草×2000 + 元宝×120' },
    { track: 'level', stage: 7, threshold: 400, atkPct: 0.14, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 30000, food: 3000, gem: 140 }, rewardDesc: '铜钱×3万 + 粮草×3000 + 元宝×140' },
    { track: 'level', stage: 8, threshold: 520, atkPct: 0.16, critRate: 0, critDmg: 0, wallHpPct: 0, rewards: { coin: 50000, food: 5000, gem: 150 }, rewardDesc: '铜钱×5万 + 粮草×5000 + 元宝×150' },
  ],
  stars: [
    { track: 'stars', stage: 1, threshold: 8, atkPct: 0, critRate: 0.01, critDmg: 0.03, wallHpPct: 0, rewards: { gem: 50, recruit_token: 1 }, rewardDesc: '元宝×50 + 招贤令×1' },
    { track: 'stars', stage: 2, threshold: 12, atkPct: 0, critRate: 0.02, critDmg: 0.06, wallHpPct: 0, rewards: { gem: 60, recruit_token: 1 }, rewardDesc: '元宝×60 + 招贤令×1' },
    { track: 'stars', stage: 3, threshold: 18, atkPct: 0, critRate: 0.03, critDmg: 0.09, wallHpPct: 0, rewards: { gem: 80, recruit_token: 2 }, rewardDesc: '元宝×80 + 招贤令×2' },
    { track: 'stars', stage: 4, threshold: 25, atkPct: 0, critRate: 0.04, critDmg: 0.12, wallHpPct: 0, rewards: { gem: 100, recruit_token: 2 }, rewardDesc: '元宝×100 + 招贤令×2' },
    { track: 'stars', stage: 5, threshold: 35, atkPct: 0, critRate: 0.05, critDmg: 0.15, wallHpPct: 0, rewards: { gem: 120, recruit_token: 2 }, rewardDesc: '元宝×120 + 招贤令×2' },
    { track: 'stars', stage: 6, threshold: 45, atkPct: 0, critRate: 0.06, critDmg: 0.18, wallHpPct: 0, rewards: { gem: 150, recruit_token: 3 }, rewardDesc: '元宝×150 + 招贤令×3' },
    { track: 'stars', stage: 7, threshold: 60, atkPct: 0, critRate: 0.07, critDmg: 0.21, wallHpPct: 0, rewards: { gem: 180, recruit_token: 3 }, rewardDesc: '元宝×180 + 招贤令×3' },
    { track: 'stars', stage: 8, threshold: 75, atkPct: 0, critRate: 0.08, critDmg: 0.24, wallHpPct: 0, rewards: { gem: 200, recruit_token: 3, any_soul: 10 }, rewardDesc: '元宝×200 + 招贤令×3 + 万能魂×10' },
  ],
  tier: [
    { track: 'tier', stage: 1, threshold: 3, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.03, rewards: { tier_token: 10, gem: 40 }, rewardDesc: '将符×10 + 元宝×40' },
    { track: 'tier', stage: 2, threshold: 6, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.06, rewards: { tier_token: 15, gem: 50 }, rewardDesc: '将符×15 + 元宝×50' },
    { track: 'tier', stage: 3, threshold: 10, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.09, rewards: { tier_token: 20, gem: 60 }, rewardDesc: '将符×20 + 元宝×60' },
    { track: 'tier', stage: 4, threshold: 15, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.12, rewards: { tier_token: 25, gem: 80 }, rewardDesc: '将符×25 + 元宝×80' },
    { track: 'tier', stage: 5, threshold: 22, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.15, rewards: { tier_token: 30, gem: 100 }, rewardDesc: '将符×30 + 元宝×100' },
    { track: 'tier', stage: 6, threshold: 30, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.18, rewards: { tier_token: 35, gem: 120 }, rewardDesc: '将符×35 + 元宝×120' },
    { track: 'tier', stage: 7, threshold: 40, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.21, rewards: { tier_token: 40, gem: 150 }, rewardDesc: '将符×40 + 元宝×150' },
    { track: 'tier', stage: 8, threshold: 55, atkPct: 0, critRate: 0, critDmg: 0, wallHpPct: 0.24, rewards: { tier_token: 50, gem: 180 }, rewardDesc: '将符×50 + 元宝×180' },
  ],
};
