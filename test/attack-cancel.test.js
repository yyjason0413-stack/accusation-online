'use strict';
// 襲擊取消：回合行動宣告的襲擊，在選擇襲擊信徒時可取消；取消不花費行動、不觸發效果、不計入襲擊次數
const test = require('node:test');
const { Game } = require('../engine/engine');
const { scen, choose, pick, zone, card, isAction, hasOption, labels, assert } = require('./helpers');
const D = ['fox17', 'fox17', 'fox17', 'fox17', 'fox17', 'fox17'];
const S = (p0, p1) => scen({ factions: ['逐光者', '白狐神社'], players: [Object.assign({ deck: D }, p0), Object.assign({ deck: D }, p1)] });
const snap = g => JSON.stringify({ a: g.actionsLeft, f: g.P[0].flags, z: g.P.map(p => ['hand', 'field', 'discard', 'exile', 'under', 'conspiracy'].map(z => p[z].map(c => c.id + (c.guilty ? '*' : '')))) });

test('襲擊取消：選信徒時可取消，回到行動選擇，沒有任何改變；之後可以正常襲擊', () => {
  const g = S({ field: ['mot05', 'mot07'] }, { field: ['fox18'] });
  const before = snap(g);
  choose(g, '襲擊 稻原');
  assert.equal(g.pending.info, 'attackers');
  assert.equal(g.pending.cancel, true);
  assert.equal(g.view(0).choice.cancel, true);
  assert.ok(!g.view(1).choice || g.view(1).choice.player !== 1); // 選擇只屬於襲擊方
  assert.deepEqual(g.answer(0, 'cancel'), { ok: true });
  assert.ok(isAction(g, 0));
  assert.equal(snap(g), before);
  assert.match(g.logs.slice(-1)[0].text || g.logs.slice(-1)[0], /取消了對 《?稻原/);
  // 再次正常襲擊
  choose(g, '襲擊 稻原'); pick(g, ['mot05']);
  assert.deepEqual(zone(g, 1, 'discard'), ['fox18']);
  assert.equal(card(g, 0, 'mot05').guilty, true);
  assert.equal(g.actionsLeft, JSON.parse(before).a - 1);
  assert.equal(g.P[0].flags.attacks, 1);
});

test('襲擊取消：對手不能代為取消；一般選擇（非襲擊）不能送 cancel', () => {
  const g = S({ field: ['mot05'], hand: ['mot10'] }, { field: ['fox18'] });
  choose(g, '襲擊 稻原');
  assert.equal(g.answer(1, 'cancel').ok, false);
  g.answer(0, 'cancel');
  choose(g, '打出 蠟人');
  assert.ok(g.pending && !g.pending.cancel);
  assert.equal(g.answer(0, 'cancel').ok, false);
});

test('襲擊取消：漆黑樹洞的「第一次襲擊免費」不會因取消而用掉；誘蛾林道等「襲擊時」效果不觸發', () => {
  const g = S({ field: ['mot16', 'mot20', 'mot09', 'mot12', 'mot17', 'mot07', 'mot18', 'mot02'], discard: ['fox19'] }, { field: ['fox17', 'fox18'] });
  const a0 = g.actionsLeft;
  choose(g, '襲擊 神隱之森');
  g.answer(0, 'cancel');
  assert.ok(isAction(g));
  assert.ok(hasOption(g, '不花費行動'));
  assert.equal(card(g, 0, 'fox19').zone, 'discard'); // 誘蛾林道沒有觸發
  assert.equal(g.logs.some(l => /漆黑樹洞/.test(l.text || l)), false);
  choose(g, '襲擊 神隱之森'); pick(g, ['mot12']);
  assert.equal(g.actionsLeft, a0);
});

test('聖戰也可以取消；確定信徒後就不能再取消', () => {
  const g = S({ field: ['mot08'] }, { field: [{ id: 'fox08', guilty: true }, 'fox18'] });
  const opt = labels(g).find(l => l.startsWith('聖戰'));
  assert.ok(opt);
  choose(g, opt);
  assert.equal(g.pending.cancel, true);
  g.answer(0, 'cancel');
  assert.ok(isAction(g));
  assert.equal(card(g, 0, 'mot08').guilty, false);
  choose(g, opt); pick(g, ['mot08']);
  assert.ok(!g.pending || !g.pending.cancel);
  assert.equal(card(g, 0, 'mot08').guilty, true);
});

test('效果造成的襲擊（非回合行動）不能取消', () => {
  const g = S({ field: ['mot05'] }, { field: ['fox18'] });
  // 直接以效果發起襲擊：attack() 不帶 onCommit
  const it = g.attack(0, card(g, 1, 'fox18'), 0, true, false);
  const r = it.next();
  assert.equal(r.value.type, 'pick');
  assert.equal(r.value.cancel, false);
});

test('重播：含取消的事件序列重播後狀態相同', () => {
  const mk = () => S({ field: ['mot05', 'mot07'] }, { field: ['fox18', 'fox17'] });
  const evs = [];
  const g = mk();
  const ans = (p, sel) => { evs.push([p, sel]); assert.equal(g.answer(p, sel).ok, true); };
  const idx = t => g.pending.options.findIndex(o => o.label.includes(t));
  ans(0, [idx('襲擊 稻原')]); ans(0, 'cancel'); ans(0, [idx('襲擊 稻原')]); ans(0, [g.pending.options.findIndex(o => o.cardId === 'mot05')]);
  const g2 = mk(); for (const [p, s] of evs) assert.equal(g2.answer(p, s).ok, true);
  assert.equal(snap(g2), snap(g));
});
