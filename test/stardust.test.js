'use strict';
// 設計者 2026-11-23 裁定：符合星塵條件時，由玩家選擇是否發動星塵效果；以及《螢火蟲男孩》回報
const test = require('node:test');
const { scen, choose, pick, zone, card, assert } = require('./helpers');
const { aiAnswer } = require('../engine/bots');
const D = ['fox17', 'fox17', 'fox17', 'fox17', 'fox17', 'fox17'];
const S = (p0, p1, factions = ['鴉教團', '白狐神社']) => {
  const g = scen({ factions, players: [Object.assign({ deck: D }, p0), Object.assign({ deck: D }, p1)] });
  g.manualSd = true; // 由測試自行回答星塵詢問
  return g;
};
const lastLogs = (g, n = 12) => g.logs.slice(-n).map(l => l.text).join('\n');
const sdAnswer = (g, yes) => { const ch = g.pending; assert.equal(ch.info, 'stardust', ch.prompt); const r = g.answer(ch.player, [ch.options.findIndex(o => o.key === (yes ? 1 : 0))]); assert.ok(r.ok, r.err); };

test('星塵：符合條件時詢問玩家是否發動；選「發動」→ 結算星塵效果（物質瓦解改為除外）', () => {
  const g = S({ hand: ['dor19'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  choose(g, '打出 物質瓦解');
  assert.equal(g.pending.info, 'stardust');
  assert.equal(g.pending.player, 0);
  assert.match(g.pending.prompt, /物質瓦解.*星塵 3\/3/);
  assert.equal(g.pending.options.length, 2);
  assert.match(g.pending.options[0].label, /發動星塵效果：改為除外場上1個信徒或地點/);
  assert.match(g.pending.options[1].label, /不發動/);
  sdAnswer(g, true);
  pick(g, ['fox13']);
  assert.deepEqual(zone(g, 1, 'exile'), ['fox13']);
  assert.match(lastLogs(g), /發動 《物質瓦解》 的星塵效果/);
});

test('星塵：選「不發動」→ 只結算基本效果（物質瓦解破壞）', () => {
  const g = S({ hand: ['dor19'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  choose(g, '打出 物質瓦解'); sdAnswer(g, false);
  pick(g, ['fox13']);
  assert.deepEqual(zone(g, 1, 'discard'), ['fox13']);
  assert.deepEqual(zone(g, 1, 'exile'), []);
  assert.match(lastLogs(g), /選擇不發動 《物質瓦解》 的星塵效果/);
});

test('星塵：未達條件時不詢問；被《未知語言學家》封鎖時也不詢問', () => {
  const g = S({ hand: ['dor19'], field: ['cro05', 'cro06'] }, { field: ['fox13'] });
  choose(g, '打出 物質瓦解');
  assert.notEqual(g.pending.info, 'stardust');
  assert.match(lastLogs(g), /星塵 2\/3，未達星塵條件/);
  const g2 = S({ hand: ['dor19'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['dor14', 'cro08', 'cro11', 'cro12', 'cro17'] });
  assert.ok(g2.sym(1, '禁忌') >= 4);
  choose(g2, '打出 物質瓦解');
  assert.notEqual(g2.pending.info, 'stardust');
  assert.match(lastLogs(g2), /星塵效果被封鎖/);
});

test('星塵：會提高災厄的星塵效果，選擇後才決定災厄（黯燭 +2）', () => {
  const g = S({ hand: ['cro21'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  const base = g.magicCalamity(0, card(g, 0, 'cro21'), false);
  choose(g, '打出 黯燭');
  assert.match(g.pending.options[0].label, new RegExp(`災厄 ${base} → ${base + 2}`));
  sdAnswer(g, false);
  assert.match(lastLogs(g), new RegExp(`《黯燭》 的災厄為 ${base}`));
  const g2 = S({ hand: ['cro21'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  choose(g2, '打出 黯燭'); sdAnswer(g2, true);
  assert.match(lastLogs(g2), new RegExp(`《黯燭》 的災厄為 ${base + 2}`));
});

test('星塵：「可改為」類（鳴災、開胃菜、狂亂質詢、轉生術）只問一次，不再重複詢問', () => {
  const g = S({ hand: ['kit22'], field: ['cro05', 'cro06', 'cro07', 'cro08'] }, { hand: ['fox19', 'fox18', 'fox16'] });
  choose(g, '打出 開胃菜'); sdAnswer(g, true);
  assert.equal(g.pending.info, 'discard'); // 直接進入敵方棄牌，沒有第二次「可改為」詢問
  pick(g, ['fox19', 'fox18'], 1);
  assert.deepEqual(zone(g, 1, 'hand'), ['fox16']);
  const g2 = S({ hand: ['kit22'], field: ['cro05', 'cro06', 'cro07', 'cro08'] }, { hand: ['fox19'] });
  choose(g2, '打出 開胃菜'); sdAnswer(g2, false);
  assert.equal(g2.P[1].hand.length, 3); // 基本效果：敵方抽 2
});

test('星塵：基本效果無法結算時，選擇發動的星塵效果仍照常結算（重要的數據）', () => {
  const g = S({ hand: ['dor24'], field: ['dor07', 'dor09', 'cro05'] }, {});
  choose(g, '打出 重要的數據'); sdAnswer(g, true);
  assert.ok(g.P[0].hand.length >= 1);
});

test('星塵：舊房間（sdChoice=false）維持自動發動，不出現詢問', () => {
  const g = S({ hand: ['dor19'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  g.sdChoice = false;
  choose(g, '打出 物質瓦解');
  assert.notEqual(g.pending.info, 'stardust');
  pick(g, ['fox13']);
  assert.deepEqual(zone(g, 1, 'exile'), ['fox13']);
});

test('星塵：AI 通常選擇發動；《痛苦調味》在敵方有儀式時不發動', () => {
  const g = S({ hand: ['dor19'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox13'] });
  choose(g, '打出 物質瓦解');
  const a = aiAnswer(g, g.pending, 0);
  assert.equal(g.pending.options[a[0]].key, 1);
  const g2 = S({ hand: ['kit21'], field: ['cro05', 'cro06', 'cro07'] }, { field: ['fox03'], hand: ['fox13'] });
  choose(g2, '打出 痛苦調味');
  assert.equal(g2.pending.info, 'stardust');
  const b = aiAnswer(g2, g2.pending, 0);
  assert.equal(g2.pending.options[b[0]].key, 0);
});

test('螢火蟲男孩：煉金 4 → 雙方各獻祭牌庫頂 2 張，日誌寫明煉金數量', () => {
  const g = S({ hand: ['mot12'], field: ['mot02', 'mot20', 'mot09', 'mot14'] }, { field: ['fox03'] }, ['逐光者', '白狐神社']);
  const d0 = g.P[0].deck.length, d1 = g.P[1].deck.length;
  choose(g, '打出 螢火蟲男孩');
  assert.equal(g.sym(0, '煉金'), 4);
  assert.equal(g.P[0].under.length, 2);
  assert.equal(g.P[1].under.length, 2);
  assert.equal(g.P[0].deck.length, d0 - 2);
  assert.equal(g.P[1].deck.length, d1 - 2);
  assert.match(lastLogs(g, 20), /你場上有 4 個煉金符號，雙方各獻祭牌庫頂 2 張牌/);
});

test('螢火蟲男孩：煉金不足 2 時日誌說明沒有效果；一方沒有儀式時日誌說明無法獻祭', () => {
  const g = S({ hand: ['mot12'], field: ['mot02'] }, { field: ['fox03'] }, ['逐光者', '白狐神社']);
  choose(g, '打出 螢火蟲男孩');
  assert.match(lastLogs(g), /煉金符號只有 1 個.*沒有效果/);
  assert.equal(g.P[0].under.length + g.P[1].under.length, 0);
  const g2 = S({ hand: ['mot12'], field: ['mot02', 'mot09'] }, {}, ['逐光者', '白狐神社']);
  choose(g2, '打出 螢火蟲男孩');
  assert.equal(g2.P[0].under.length, 1);
  assert.match(lastLogs(g2), /玩家二 場上沒有儀式，無法獻祭/);
});
