'use strict';
// 設計者轉來的社群回報（t24）：聖戰／供品、鴉司祭聲量、調度洗牌、被控訴詠頌的駐守解構、失眠掘墓人墓園詠頌、構築規則模式
const test = require('node:test');
const { Game, validateDeck, presetDeck, DATA, DEFS, CARD_FIXES } = require('../engine/engine');
const { scen, choose, pick, zone, card, isAction, hasOption, labels, assert } = require('./helpers');
const D = ['fox17', 'fox17', 'fox17', 'fox17', 'fox17', 'fox17'];
const lastLogs = (g, n = 8) => g.logs.slice(-n).map(l => l.text || l).join('\n');

// ---------- 1. 聖戰／供品 ----------
test('聖戰：只有聖戰信徒能參與；非聖戰信徒（鳥語者）不能湊聲量', () => {
  // 逐星霧蹄(聖戰,2) + 鳥語者(非聖戰,2) vs 罪惡縱火犯(3)：2 < 3，不能聖戰
  const g = scen({ factions: ['逐光者', '鴉教團'], players: [{ field: ['mot11', 'mot14'], deck: D }, { field: [{ id: 'mot05', guilty: true }], deck: D }] });
  assert.equal(labels(g).some(l => l.startsWith('聖戰')), false);
  // 再多一個聖戰信徒（貓修女 5）就可以；選信徒的清單只有聖戰信徒
  const g2 = scen({ factions: ['逐光者', '鴉教團'], players: [{ field: ['mot11', 'mot14', 'mot08'], deck: D }, { field: [{ id: 'mot05', guilty: true }], deck: D }] });
  choose(g2, '聖戰');
  assert.deepEqual(g2.pending.options.map(o => o.cardId).sort(), ['mot08', 'mot11']);
  assert.equal(g2.answer(0, [99]).ok, false);
  pick(g2, ['mot08']);
  assert.match(lastLogs(g2), /以 《貓修女》 聖戰 《縱火犯》（罪惡信徒）/);
  assert.equal(card(g2, 0, 'mot14').guilty, false);
});

test('聖戰：AI 選聖戰信徒時只會選聖戰信徒', () => {
  const { aiAnswer } = require('../engine/bots');
  const g = scen({ factions: ['逐光者', '鴉教團'], players: [{ field: ['mot11', 'mot14', 'mot08', 'mot07'], deck: D }, { field: [{ id: 'mot05', guilty: true }], deck: D }] });
  choose(g, '聖戰');
  const sel = aiAnswer(g, g.pending, 0, () => 0.5);
  for (const i of sel) assert.ok(g.isCrusader(g.findAny(g.pending.options[i].uid)));
});

test('被寄生成「荒野」的信徒是地點：可由任何信徒襲擊，介面與日誌標示為荒野', () => {
  // 回報中的《縱火犯》其實已被《原始樣本-寄生》改為地點「荒野」（守護 = 原始聲量 3）
  const g = scen({ factions: ['逐光者', '疫病中心'], players: [{ field: ['mot11', 'mot14'], deck: D }, { field: ['mot05'], deck: D }], active: 1 });
  g.morphToWild(card(g, 1, 'mot05'));
  choose(g, '結束回合'); if (g.pending && g.pending.info === 'ritual') choose(g, '不執行');
  const opt = labels(g).find(l => l.includes('縱火犯'));
  assert.match(opt, /^襲擊 縱火犯（被寄生的「荒野」地點）（守護 3）/);
  choose(g, '襲擊 縱火犯'); pick(g, ['mot11', 'mot14']);
  assert.match(lastLogs(g), /以 《逐星霧蹄》、《鳥語者》 襲擊 《縱火犯》（地點「荒野」）（襲擊聲量 4 ≥ 3）/);
});

test('供品：非罪惡信徒都可襲擊供品信徒；供品信徒不能襲擊、不能控訴', () => {
  const off = DATA.find(c => /^供品/.test(c.effect || '') && c.type === '信徒');
  assert.ok(off, 'has an offering card');
  const g = scen({ factions: ['逐光者', off.faction], players: [{ field: ['mot14', 'mot07', off.id], deck: D }, { field: [off.id], deck: D }] });
  const t = labels(g).find(l => l.startsWith('襲擊') && l.includes(off.name));
  assert.ok(t, '供品信徒是襲擊目標');
  choose(g, t);
  const ids = g.pending.options.map(o => o.cardId);
  assert.ok(ids.includes('mot14')); // 非聖戰信徒也能襲擊供品
  assert.equal(ids.includes(off.id), false); // 供品信徒不能襲擊
  assert.equal(g.canCounterWith(card(g, 0, off.id)), false);
});

// ---------- 2. 鴉司祭聲量 ----------
test('鴉司祭：卡面聲量 1（新房間）；舊房間維持原資料 3；cards.json 套用修正', () => {
  const g = scen({ players: [{ field: ['cro06'], deck: D }, { deck: D }] });
  assert.equal(g.vol(card(g, 0, 'cro06')), 1);
  assert.equal(g.def(card(g, 0, 'cro06')).calamity, 3);
  const old = scen({ opts: { rules4: false }, players: [{ field: ['cro06'], deck: D }, { deck: D }] });
  assert.equal(old.vol(card(old, 0, 'cro06')), 3);
  assert.equal(CARD_FIXES.cro06.volume, 1);
  // 襲擊選單顯示（1）
  const g2 = scen({ players: [{ field: ['cro06', 'cro05'], deck: D }, { field: ['fox18'], deck: D }] });
  choose(g2, '襲擊 稻原');
  assert.ok(labels(g2).includes('鴉司祭'));
  assert.equal(g2.pending.options.find(o => o.cardId === 'cro06').val, 1);
});

// ---------- 3. 調度後洗牌 ----------
test('起手調度：放回牌庫底、抽回後整個牌庫重新洗牌（舊房間不洗）', () => {
  let shuffledSomewhere = false;
  for (const seed of [3, 5, 8, 13]) {
    const g = new Game({ seed, factions: ['白狐神社', '鴉教團'] }).start();
    const f = g.firstPlayer, pl = g.P[f];
    const back = pl.hand.filter(c => g.def(c).type !== '儀式').slice(0, 3);
    pick(g, back.map(c => c.id));
    assert.match(g.logs.map(l => l.text || l).join('\n'), /牌庫重新洗牌/);
    const tail = pl.deck.slice(0, 3).map(c => c.uid).sort().join();
    if (tail !== back.map(c => c.uid).sort().join()) shuffledSomewhere = true;
    const old = new Game({ seed, factions: ['白狐神社', '鴉教團'], rules4: false }).start();
    const of = old.P[old.firstPlayer], ob = of.hand.filter(c => old.def(c).type !== '儀式').slice(0, 3);
    pick(old, ob.map(c => c.id));
    assert.deepEqual(of.deck.slice(0, 3).map(c => c.uid).sort(), ob.map(c => c.uid).sort()); // 舊規則：仍在牌庫底
  }
  assert.ok(shuffledSomewhere);
});

// ---------- 4. 詠頌被控訴仍可駐守／解構 ----------
test('詠頌被控訴：只取消詠頌效果，駐守信徒仍可駐守', () => {
  const F = ['白狐神社', '鴉教團'];
  const g = scen({ factions: F, players: [{ hand: ['fox11'], field: ['fox19'], deck: D }, { hand: ['cro05'], deck: D }] });
  choose(g, '打出 燈籠巡遊'); choose(g, '鴉仕女', 1);
  assert.match(lastLogs(g), /被控訴：詠頌不結算（信徒仍可啟動駐守／解構）/);
  assert.equal(g.pending.info, 'guard');
  choose(g, '駐守');
  assert.equal(card(g, 0, 'fox11').guardAt, card(g, 0, 'fox19').uid);
  assert.equal(g.P[1].cannotAttackTurn === g.turnNo + 1, false); // 詠頌（下一回合無法襲擊）沒有結算
});

test('詠頌被控訴：主治醫師仍可解構儀式（詠頌的拿回手不結算）', () => {
  const g = scen({ factions: ['瘋人院', '鴉教團'], players: [{ hand: ['asy14'], field: ['asy02'], discard: ['asy05'], deck: D }, { hand: ['cro05'], deck: D }] });
  choose(g, '打出 主治醫師'); choose(g, '鴉仕女', 1);
  assert.equal(g.pending.info, 'decon');
  choose(g, '解構');
  assert.equal(card(g, 0, 'asy14').deconAt, card(g, 0, 'asy02').uid);
  assert.deepEqual(zone(g, 0, 'discard'), ['asy05']);
});

// ---------- 5. 失眠掘墓人 ----------
test('失眠掘墓人：你場上有「墓園」時，觸發拿回手的信徒的詠頌；沒有墓園不觸發', () => {
  const g = scen({ players: [{ hand: ['cro09'], field: ['cro20'], discard: ['cro10'], deck: D }, { field: ['fox02'], deck: D }] });
  choose(g, '打出 失眠掘墓人'); pick(g, ['cro10']);
  assert.match(lastLogs(g), /你場上有「墓園」，觸發 《迷路的亡魂》 的詠頌效果/);
  pick(g, ['fox02']);
  assert.deepEqual(zone(g, 1, 'discard'), ['fox02']);
  assert.deepEqual(zone(g, 0, 'hand'), ['cro10']); // 信徒留在手上
  const g2 = scen({ players: [{ hand: ['cro09'], discard: ['cro10'], deck: D }, { field: ['fox02'], deck: D }] });
  choose(g2, '打出 失眠掘墓人'); pick(g2, ['cro10']);
  assert.ok(isAction(g2));
  assert.deepEqual(zone(g2, 1, 'field'), ['fox02']);
  // 對手場上的墓園不算（卡面：你場上）
  const g3 = scen({ players: [{ hand: ['cro09'], discard: ['cro10'], deck: D }, { field: ['fox02', 'cro20'], deck: D }] });
  choose(g3, '打出 失眠掘墓人'); pick(g3, ['cro10']);
  assert.ok(isAction(g3));
});

// ---------- 6. 構築規則 ----------
const ids = f => DATA.filter(c => c.faction === f && !['教主', '儀式'].includes(c.type)).map(c => c.id);
const head = f => DATA.filter(c => c.faction === f && ['教主', '儀式'].includes(c.type)).map(c => c.id);
test('構築規則：單一教團＝主教團＋放逐者；多教團＝主 ≤12、次 ≤8、放逐者不計', () => {
  const fox = ids('白狐神社'), cro = ids('鴉教團'), exi = ids('放逐者'), dor = ids('門教團');
  const H = head('白狐神社');
  // 8 個官方預組一律合法（疫病中心官方預組含 3 張白狐，張數超出多教團上限，但仍可用）
  for (const f of ['白狐神社', '鴉教團', '逐光者', '禁忌廚房', '門教團', '瘋人院', '疫病中心', '紫靈山']) {
    const d = presetDeck(f), v = validateDeck(d);
    assert.ok(v.ok, f + ': ' + v.errors.join());
    assert.equal(v.official, f);
  }
  const vir = presetDeck('疫病中心');
  assert.deepEqual(['fox17', 'fox18', 'fox12'].every(id => vir.includes(id)), true);
  assert.equal(vir.includes('exi10') || vir.includes('exi13') || vir.includes('exi04'), false);
  assert.ok(validateDeck(vir, 'multi').ok);
  const g0 = new Game({ seed: 1, decks: [vir, presetDeck('白狐神社')] });
  assert.equal(g0.P[0].faction, '疫病中心');
  // 改過一張的複製：不再是官方預組，走一般規則（14 主教團不合法）
  const edited = vir.slice();
  edited[edited.indexOf('fox17')] = 'fox19';
  const ev = validateDeck(edited);
  assert.equal(ev.official, undefined);
  assert.equal(ev.ok, false);
  assert.match(ev.errors.join(), /主教團「疫病中心」最多 12 張/);
  // 純主教團 20 = 官方預組：兩種指定模式都合法；自行改成 13 主＋7 放逐者的多教團則不合法
  const pure = [...H, ...fox.slice(0, 20)];
  assert.equal(validateDeck(pure, 'single').ok, true);
  assert.equal(validateDeck(pure, 'multi').ok, true);
  assert.ok(validateDeck(pure).official);
  const over = [...H, ...fox.slice(0, 13), ...exi.slice(0, 7)];
  assert.ok(validateDeck(over, 'single').ok);
  assert.match(validateDeck(over, 'multi').errors.join(), /主教團「白狐神社」最多 12 張/);
  // 12 主 + 8 放逐者：兩種模式都合法（放逐者不算次教團）
  const exi8 = [...H, ...fox.slice(0, 12), ...exi.slice(0, 8)];
  assert.ok(validateDeck(exi8, 'single').ok);
  assert.ok(validateDeck(exi8, 'multi').ok);
  assert.equal(validateDeck(exi8, 'multi').secondaryCount, 0);
  // 14 主 + 6 放逐者：單一教團合法（以前的 ≥12 規則與現在的 ≤12 不衝突）
  assert.ok(validateDeck([...H, ...fox.slice(0, 14), ...exi.slice(0, 6)]).ok);
  // 多教團：12 主 + 8 次 合法；12 主 + 4 次 + 4 放逐者 合法；10 主 + 8 次 + 2 放逐者 合法
  assert.ok(validateDeck([...H, ...fox.slice(0, 12), ...cro.slice(0, 8)], 'multi').ok);
  assert.ok(validateDeck([...H, ...fox.slice(0, 12), ...cro.slice(0, 4), ...exi.slice(0, 4)], 'multi').ok);
  assert.ok(validateDeck([...H, ...fox.slice(0, 10), ...cro.slice(0, 8), ...exi.slice(0, 2)], 'multi').ok);
  // 多教團：次教團 9 張、主教團 13 張、第三教團都不合法
  assert.match(validateDeck([...H, ...fox.slice(0, 10), ...cro.slice(0, 9), ...exi.slice(0, 1)], 'multi').errors.join(), /次教團「鴉教團」最多 8 張/);
  assert.match(validateDeck([...H, ...fox.slice(0, 13), ...cro.slice(0, 7)], 'multi').errors.join(), /主教團「白狐神社」最多 12 張/);
  assert.match(validateDeck([...H, ...fox.slice(0, 12), ...cro.slice(0, 4), ...dor.slice(0, 4)], 'multi').errors.join(), /次教團只能選 1 個/);
  // 單一教團不能有其他教團
  assert.match(validateDeck([...H, ...fox.slice(0, 12), ...cro.slice(0, 8)], 'single').errors.join(), /單一教團模式/);
  // 未指定模式：自動判斷
  assert.equal(validateDeck(pure).mode, 'single');
  assert.equal(validateDeck([...H, ...fox.slice(0, 12), ...cro.slice(0, 8)]).mode, 'multi');
});
