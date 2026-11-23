'use strict';
// 貓修女（mot08）與其他持續性聲量修正
const test = require('node:test');
const { scen, choose, pick, card, labels, assert } = require('./helpers');
const { Game } = require('../engine/engine');
const S = (p0, p1, extra = {}) => scen(Object.assign({ factions: ['鴉教團', '逐光者'], players: [p0, p1] }, extra));
const adv = g => { for (let i = 0; i < 10 && g.pending && g.pending.player === 0 && g.pending.info !== 'counter'; i++) pick(g, [g.P[0].field.find(c => c.id === 'cro06') ? 'cro06' : 'cro05']); };
const FIVE = ['cro05', 'cro06', 'cro10', { id: 'cro14', guilty: true }, 'cro05'];

test('貓修女：敵方 5 個信徒（含罪惡）→ 控訴聲量 5-5=0，手牌顯示控訴 0', () => {
  const g = S({ field: FIVE, hand: ['cro21'] }, { hand: ['mot08'] }, { active: 0 });
  const c = card(g, 1, 'mot08');
  assert.equal(g.counterVolume(c), 0);
  const hv = g.view(1).players[1].hand.find(x => x.id === 'mot08');
  assert.equal(hv.cvol, 0);
  // 對手看不到你的手牌
  assert.equal(g.view(0).players[1].hand, undefined);
});

test('貓修女：每個敵方信徒各 -1（0~6 個），新規則最低 0', () => {
  for (let n = 0; n <= 6; n++) {
    const g = S({ field: Array(n).fill('cro05') }, { hand: ['mot08'] }, { active: 0 });
    assert.equal(g.counterVolume(card(g, 1, 'mot08')), Math.max(0, 5 - n), `n=${n}`);
  }
});

test('貓修女：舊房間（volFloor=false）保留原本的負值計算以便重播', () => {
  const g = new Game({ seed: 3, factions: ['鴉教團', '逐光者'], volFloor: false }).loadScenario({ players: [{ field: Array(6).fill('cro05') }, { hand: ['mot08'] }], active: 0 });
  assert.equal(g.counterVolume(card(g, 1, 'mot08')), -1);
});

test('貓修女：敵方 3 個信徒時可用控訴聲量 2 控訴黯燭（災厄 1）；5 個信徒時（控訴聲量 0）不能控訴', () => {
  // cro21 = 鴉教團魔法（災厄 2 以上）
  const g = S({ field: ['cro05', 'cro06', { id: 'cro10', guilty: true }], hand: ['cro21'] }, { hand: ['mot08'] }, { active: 0 });
  choose(g, '打出 ');
  adv(g);
  const lb = g.pending && g.pending.info === 'counter' ? labels(g).join('|') : '';
  assert.match(lb, /貓修女（控訴聲量 2）/); // 黯燭 災厄 1
  const g2 = S({ field: FIVE, hand: ['cro21'] }, { hand: ['mot08'] }, { active: 0 });
  g2.P[1].autoSkipCounter = false;
  choose(g2, '打出 ');
  adv(g2);
  assert.equal(g2.pending && g2.pending.info, 'counter');
  assert.doesNotMatch(labels(g2).join('|'), /貓修女/);
});

test('貓修女：場上的貓修女聲量（襲擊／聖戰用）不受此效果影響（卡面只寫控訴聲量）', () => {
  const g = S({ field: FIVE }, { field: ['mot08'] }, { active: 1 });
  assert.equal(g.vol(card(g, 1, 'mot08')), 5);
});

test('其他持續聲量修正：面守、狐渡、數列女士、Δ議會預言者、黃石、院長', () => {
  const g = scen({ factions: ['白狐神社', '鴉教團'], players: [{ hand: ['fox12', 'fox13'], field: ['fox19'] }, { field: ['cro05'] }], active: 1 });
  assert.equal(g.counterVolume(card(g, 0, 'fox12')), 2 + 2 * g.guardingCount(0));
  const bridges = [...g.locations(0), ...g.locations(1)].filter(l => g.locType(l) === '橋').length;
  assert.equal(g.counterVolume(card(g, 0, 'fox13')), 3 + 2 * bridges);
  const g2 = scen({ factions: ['瘋人院', '鴉教團'], players: [{ hand: ['asy11'], field: ['asy01', { id: 'asy05', guilty: true }, { id: 'asy06', guilty: true }] }, { field: [] }], active: 1 });
  // 數列女士 1 + 剛好 2 個罪惡 → +3，院長 +1
  assert.equal(g2.counterVolume(card(g2, 0, 'asy11')), 1 + 3 + 1);
  assert.equal(g2.view(0).players[0].hand.find(x => x.id === 'asy11').cvol, 5);
});
