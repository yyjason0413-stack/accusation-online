'use strict';
// 組牌畫面：先選構築規則（多教團）→ 建立混搭牌組（白狐 12 + 鴉 4 + 放逐者 4）、上限檢查、儲存、用它開 AI 對局（含調度後洗牌）；舊牌組（無模式）仍可載入
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787';
const SHOTS = process.argv[3] || '/workspace/accusation/shots';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('accusation.tutorialDone', '1'); localStorage.setItem('accusation.anim', 'fast');
    if (!localStorage.getItem('accusation.decks')) localStorage.setItem('accusation.decks', JSON.stringify([{ id: 'legacy1', name: '舊牌組', cards: ['fox01','fox02','fox03','fox04','fox05','fox06','fox07','fox08','fox09','fox10','fox11','fox12','fox13','fox14','fox15','fox16','exi01','exi02','exi03','exi04','exi05','exi06','exi07','exi08'] }])); } catch {} });
    const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.click('#decks');
  await page.screenshot({ path: `${SHOTS}/deck-list-390x844.png` });
  const legacy = await page.evaluate(() => { const el = [...document.querySelectorAll('.deckpick')].find(e => e.textContent.includes('舊牌組')); return el ? el.textContent : null; });
  const A = (c, m) => { if (!c) { errors.push('ASSERT ' + m); } };
  A(legacy && legacy.includes('單一教團') && legacy.includes('使用'), 'legacy deck loads, tagged 單一教團 and usable: ' + legacy);
  await page.click('#newDeck');
  await page.waitForSelector('[data-newmode]');
  await page.screenshot({ path: `${SHOTS}/deck-mode-choose.png` });
  await page.click('[data-newmode="multi"]');
  await page.click('[data-leader="fox01"]');
  const fox = ['fox05', 'fox06', 'fox07', 'fox08', 'fox09', 'fox10', 'fox11', 'fox12', 'fox13', 'fox14', 'fox15', 'fox16'];
  for (const id of fox) await page.click(`[data-card="${id}"]`);
  // 多教團：主教團第 13 張被拒絕
  await page.click('[data-card="fox17"]');
  A(!(await page.$('[data-card="fox17"].chosen')), '13th primary card denied in multi mode');
  A(/已達 12 張上限/.test(await page.textContent('body')), 'limit toast shown');
  await page.click('[data-tab="鴉教團"]');
  for (const id of ['cro05', 'cro13', 'cro21', 'cro24']) await page.click(`[data-card="${id}"]`);
  await page.click('[data-tab="放逐者"]');
  for (const id of ['exi03', 'exi11', 'exi31']) await page.click(`[data-card="${id}"]`);
  await page.screenshot({ path: `${SHOTS}/deck-builder-invalid-390x844.png` });
  await page.click(`[data-card="exi33"]`);
  await page.fill('#dname', '狐鴉放逐');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/deck-builder-390x844.png` });
  const ok = await page.$('.okline');
  const stat = await page.textContent('.bstat');
  A(/主教團 12（≤12）/.test(stat) && /次教團「鴉教團」 4（≤8）/.test(stat) && /放逐者 4（不限）/.test(stat), 'multi stats: ' + stat);
  // 切到單一教團：鴉教團的卡不合法
  await page.click('[data-mode="single"]');
  A(/單一教團模式/.test(await page.textContent('.errline').catch(() => '')), 'single mode flags other faction');
  await page.click('[data-mode="multi"]');
  await page.click('#save');
  await page.click('#back');
  const lobbyName = await page.textContent('.deckpick .ztitle');
  const tag = await page.evaluate(() => { const el = [...document.querySelectorAll('.deckpick')].find(e => e.textContent.includes('狐鴉放逐')); return el ? el.textContent : ''; });
  await page.click('#ai');
  await page.waitForSelector('.game');
  // 起手調度：換 2 張 → 日誌出現「牌庫重新洗牌」
  let mull = false;
  for (let i = 0; i < 60 && !mull; i++) {
    await page.waitForTimeout(200);
    const ch = await page.evaluate(() => { const v = window.__dbg.view(); return v.choice && v.choice.info; });
    if (ch === 'mulligan') {
      await page.click('[data-pick="0"]'); await page.click('[data-pick="1"]'); await page.click('#confirm');
      await page.waitForTimeout(800);
      const log = await page.evaluate(() => (window.__dbg.view().log || []).map(l => l.text || l).join('\n'));
      A(/Lian|調度了 2 張/.test(log) && /牌庫重新洗牌/.test(log), 'mulligan reshuffle logged');
      mull = true;
    }
  }
  A(mull, 'saw mulligan');
  const cro06 = await page.evaluate(() => fetch('/cards.json').then(r => r.json()).then(l => l.find(c => c.id === 'cro06').volume));
  A(cro06 === 1, '鴉司祭 volume 1 in cards.json: ' + cro06);
  console.log(JSON.stringify({ valid: !!ok, lobbyName, multiTag: /多教團/.test(tag), legacy: !!legacy, mull, cro06, errors }));
  await browser.close();
  process.exit(ok && /多教團/.test(tag) && !errors.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
