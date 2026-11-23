'use strict';
// 襲擊取消 E2E（390×844）：按到襲擊→取消（按鈕／Esc／點空白處）→行動數不變→再正常襲擊；拖曳襲擊放在空白處不送出
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787';
const SHOTS = process.argv[3] || '/workspace/accusation/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const out = { games: 0, cancelBtn: 0, cancelEsc: 0, cancelOutside: 0, dragNothing: 0, attackAfter: 0, errors: [] };
  const A = (c, m) => { if (!c) throw new Error('ASSERT ' + m); };
  for (let game = 0; game < 4 && !out.attackAfter; game++) {
    out.games++;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(f => { localStorage.setItem('accusation.tutorialDone', '1'); localStorage.setItem('accusation.anim', 'fast'); localStorage.setItem('accusation.faction', f); }, ['鴉教團', '逐光者', '白狐神社', '瘋人院'][game]);
    const p = await ctx.newPage();
    p.on('dialog', d => d.accept().catch(() => {}));
    p.on('pageerror', e => out.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') out.errors.push(m.text()); });
    await p.goto(BASE); await p.fill('#nm', 'Lian'); await p.click('#ai'); await p.waitForSelector('.game');
    const V = () => p.evaluate(() => { const v = window.__dbg.view(); return { ch: v.choice ? { info: v.choice.info, type: v.choice.type, cancel: !!v.choice.cancel, seq: v.choice.seq, labels: v.choice.options.map(o => o.label) } : null, left: v.actionsLeft, log: (v.log || []).slice(-6).map(l => l.text || l).join('\n') }; });
    const waitInfo = async (info, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await V(); if (v.ch && v.ch.info === info && !(await p.$('body.busy'))) return v; await sleep(100); } return null; };
    const openAttack = async () => {
      const v = await V(); const i = v.ch.labels.findIndex(l => /^襲擊 |^聖戰/.test(l)); if (i < 0) return null;
      await p.click('#actsBtn'); await p.click(`[data-act="${i}"]`);
      const w = await waitInfo('attackers'); A(w && w.ch.cancel, 'attackers pick is cancellable'); return { before: v, w };
    };
    for (let steps = 0; steps < 600 && !out.attackAfter; steps++) {
      await sleep(100);
      try {
        if (await p.$('.over')) break;
        if (await p.$('body.busy')) continue;
        const v = await V(); if (!v.ch) continue;
        if (v.ch.info === 'action') {
          if (v.ch.labels.some(l => /^襲擊 |^聖戰/.test(l))) {
            // 1) 取消按鈕
            let o = await openAttack();
            if (SHOTS && !out.cancelBtn) { await sleep(250); await p.screenshot({ path: `${SHOTS}/attack-cancel.png` }); }
            A(await p.$('#cancelPick'), 'cancel button visible');
            await p.click('#cancelPick');
            let a = await waitInfo('action'); A(a && a.left === o.before.left, `actions unchanged after cancel (${o.before.left} → ${a && a.left})`); A(/取消了對/.test(a.log), 'cancel logged'); out.cancelBtn++;
            // 2) Esc
            o = await openAttack(); await p.keyboard.press('Escape');
            a = await waitInfo('action'); A(a && a.left === o.before.left, 'Esc cancel keeps actions'); out.cancelEsc++;
            // 3) 點空白處（場上空白區）
            o = await openAttack();
            const pt = await p.evaluate(() => { const els = [...document.querySelectorAll('.game *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 100 && r.height > 20 && !e.closest('.sheet,.c,button,.opt,.hand') && e.children.length === 0; }); const sh = document.querySelector('.sheet').getBoundingClientRect().top; for (const e of els) { const r = e.getBoundingClientRect(); const x = r.right - 10, y = r.top + r.height / 2; if (y < 90 || y > sh - 10) continue; const h = document.elementFromPoint(x, y); if (h && !h.closest('.sheet,.c,button,.opt,.hand,[data-zone],.lastlog')) return { x, y }; } return { x: 380, y: 200 }; });
            out.outsideAt = await p.evaluate(pt => { const e = document.elementFromPoint(pt.x, pt.y); return e ? e.tagName + '.' + e.className + ' > ' + (e.parentElement && e.parentElement.className) : null; }, pt);
            await p.mouse.click(pt.x, pt.y);
            a = await waitInfo('action', 4000);
            if (a) { A(a.left === o.before.left, 'tap-outside cancel keeps actions'); out.cancelOutside++; }
            else { await p.click('#cancelPick'); await waitInfo('action'); }
            // 4) 拖曳襲擊放在空白處：不送出
            const atk = await p.$('.side.me .c.canatk, .side.me .c[data-ty="信徒"]:not(.guilty)');
            if (atk) {
              const s0 = (await V()).ch.seq; const bb = await atk.boundingBox();
              await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + 5, bb.y - 120, { steps: 8 }); await p.mouse.move(20, 760, { steps: 8 }); await p.mouse.up();
              await sleep(500); const v2 = await V(); A(v2.ch && v2.ch.info === 'action' && v2.ch.seq === s0, 'drag released on nothing sends nothing'); out.dragNothing++;
            }
            // 5) 再正常襲擊
            o = await openAttack();
            if (await p.$('#suggestBtn')) await p.click('#suggestBtn');
            if (!(await p.$('#confirm:not([disabled])'))) { const opts = await p.$$('[data-pick]'); for (const e of opts) { await e.click(); if (await p.$('#confirm:not([disabled])')) break; } }
            await p.click('#confirm');
            await sleep(800); const after = await V(); A(/⚔/.test(after.log), 'attack resolved after cancel: ' + after.log); out.attackAfter++;
            continue;
          }
          // 準備：出信徒或地點，否則結束回合
          const ids = await p.$$eval('.hand .c.playable', els => els.map(e => [e.dataset.uid, e.dataset.ty]));
          const pc = ids.find(x => x[1] === '信徒') || ids.find(x => x[1] === '地點');
          if (pc) { await p.click(`.hand .c[data-uid="${pc[0]}"]`); const m = await p.$('[data-mact]'); if (m) await m.click(); else await p.click('[data-close]').catch(() => {}); continue; }
          await p.click('#endBtn'); const dlg = 0; continue;
        }
        const ask = await p.$$('[data-ask]'); if (ask.length) { await p.click(`[data-ask="${ask.length - 1}"]`, { timeout: 1500 }); continue; }
        if (await p.$('[data-pick]')) { if (await p.$('#suggestBtn')) await p.click('#suggestBtn'); if (await p.$('#confirm:not([disabled])')) { await p.click('#confirm'); continue; } const o = await p.$('[data-pick]:not(.on)'); if (o) await o.click(); continue; }
      } catch (e) { if (/ASSERT/.test(e.message)) throw e; }
    }
    await ctx.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
  process.exit(out.errors.length || !out.attackAfter || !out.cancelBtn ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
