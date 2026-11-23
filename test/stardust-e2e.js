'use strict';
// 星塵發動詢問 E2E（390×844）：單人對 AI，優先打出魔法，直到出現星塵詢問；截圖並選擇發動
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787';
const SHOTS = process.argv[3] || '/workspace/accusation/shots';
(async () => {
  const b = await chromium.launch();
  const out = { games: 0, sdSeen: 0, yes: 0, no: 0, errors: [] };
  for (let game = 0; game < 4 && out.sdSeen < 2; game++) {
    out.games++;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(f => { localStorage.setItem('accusation.tutorialDone', '1'); localStorage.setItem('accusation.anim', 'fast'); localStorage.setItem('accusation.faction', f); }, ['鴉教團', '白狐神社', '瘋人院', '門教團'][game]);
    const p = await ctx.newPage();
    p.on('pageerror', e => out.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') out.errors.push(m.text()); });
    await p.goto(BASE); await p.fill('#nm', 'Lian'); await p.click('#ai'); await p.waitForSelector('.game');
    for (let steps = 0; steps < 700 && out.sdSeen < 2; steps++) {
      await p.waitForTimeout(100);
      try {
        if (await p.$('.over')) break;
        if (await p.$('body.busy')) continue;
        if (await p.$('.sheet.stardust')) {
          out.sdSeen++;
          if (out.sdSeen === 1) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/stardust-prompt.png` }); }
          const yes = out.sdSeen === 1;
          const txt = await p.textContent('.sheet.stardust');
          if (!/星塵條件達成/.test(txt) || !/發動星塵效果/.test(txt) || !/不發動/.test(txt)) throw new Error('ASSERT stardust sheet text: ' + txt);
          await p.click(yes ? '[data-ask="0"]' : '[data-ask="1"]'); yes ? out.yes++ : out.no++;
          await p.waitForTimeout(400);
          let log; try { log = await p.evaluate(() => { const v = window.__dbg.view(); return (v.log || []).slice(-10).map(l => l.text || l).join('\n'); }); } catch (e) { throw new Error('ASSERT cannot read log: ' + e.message); }
          if (!(yes ? /發動 《.+》 的星塵效果/ : /選擇不發動/).test(log)) throw new Error('ASSERT stardust log: ' + log);
          continue;
        }
        const ask = await p.$$('[data-ask]'); if (ask.length) { await p.click(`[data-ask="${ask.length - 1}"]`, { timeout: 1500 }); continue; }
        if (await p.$('[data-pick]')) { if (await p.$('#suggestBtn')) await p.click('#suggestBtn'); if (await p.$('#confirm:not([disabled])')) { await p.click('#confirm'); continue; } const o = await p.$('[data-pick]:not(.on)'); if (o) await o.click(); continue; }
        if (!(await p.$('#endBtn'))) continue;
        // 魔法優先；否則先出信徒（累積星塵）
        const ids = await p.$$eval('.hand .c.playable', els => els.map(e => [e.dataset.uid, e.dataset.id, e.dataset.ty]));
        const mag = ids.find(x => x[2] === '魔法'), fol = ids.find(x => x[2] === '信徒');
        const followers = await p.$$eval('.side.me .c[data-ty="信徒"]:not(.guilty)', e => e.length);
        const pickc = (mag && followers >= 2) ? mag : (fol || mag);
        if (pickc) { await p.click(`.hand .c[data-uid="${pickc[0]}"]`); const m = await p.$('[data-mact]'); if (m) await m.click(); else await p.click('[data-close]').catch(() => {}); continue; }
        await p.click('#endBtn');
      } catch (e) { if (/ASSERT/.test(e.message)) throw e; }
    }
    await ctx.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
  process.exit(out.errors.length || !out.sdSeen ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
