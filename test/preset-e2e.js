'use strict';
// 官方預組：疫病中心可選擇、顯示為官方預組（不是不合法），用原始牌表開 AI 對局
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787';
const SHOTS = process.argv[3] || '/workspace/accusation/shots';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { localStorage.setItem('accusation.tutorialDone', '1'); localStorage.setItem('accusation.anim', 'fast'); localStorage.setItem('accusation.faction', '疫病中心'); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE);
  await p.waitForFunction(() => document.querySelector('#decks') || document.querySelector('.lobby'), null, { timeout: 15000 });
  // wait cards + presets
  await p.waitForTimeout(800);
  const presets = await p.evaluate(async () => {
    const r = await fetch('/presets.json').then(x => x.json());
    return r['疫病中心'] || null;
  });
  const A = (c, m) => { if (!c) throw new Error('ASSERT ' + m); };
  A(presets && presets.includes('fox17') && presets.includes('fox18') && presets.includes('fox12'), 'preset has original 白狐: ' + JSON.stringify(presets));
  A(!(presets.includes('exi10') || presets.includes('exi13') || presets.includes('exi04')), 'preset must not use the substituted 放逐者');
  await p.click('#decks');
  await p.waitForTimeout(400);
  const info = await p.evaluate(() => {
    const el = [...document.querySelectorAll('.deckpick')].find(e => e.textContent.includes('疫病中心') && e.textContent.includes('預設'));
    if (!el) return null;
    return { text: el.textContent, hasUse: !!el.querySelector('[data-use]'), illegal: /不合法/.test(el.textContent) };
  });
  A(info, 'found 疫病中心 preset in list');
  A(!info.illegal, 'no illegal warning: ' + info.text);
  A(/官方預組/.test(info.text), 'official tag: ' + info.text);
  A(info.hasUse, 'use button present');
  await p.screenshot({ path: `${SHOTS}/preset-plague-legal.png` });
  await p.click('.deckpick:has-text("疫病中心（預設）") [data-use]');
  await p.waitForTimeout(400);
  await p.click('#ai');
  await p.waitForSelector('.game', { timeout: 20000 });
  const lobby = await p.evaluate(() => {
    // already in game; inspect last selected via localStorage + view
    return { started: !!document.querySelector('.game') };
  });
  // confirm in-game we're playing the official list: 神隱之森 fox17 may appear later; check handshake via debug if possible
  const used = await p.evaluate(() => {
    try {
      const v = window.__dbg && window.__dbg.view && window.__dbg.view();
      return { started: true, faction: (v && v.players && v.players[0] && v.players[0].faction) || null };
    } catch { return { started: true }; }
  });
  console.log(JSON.stringify({ ok: true, presets: presets.filter(id => /^(fox|exi|vir)/.test(id) && ['fox17','fox18','fox12','exi01','exi02','exi03','exi10','exi13','exi04'].includes(id)), info, used, errors }));
  await b.close();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
