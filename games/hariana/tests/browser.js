// 共通の画面テスト（../common/tests/browser.test.js）から呼ばれる、このゲームだけの確認
module.exports = {
  key: 'hariana', best: { best: { score: 777, passed: 1 } }, boxes: ['#view', '#pause'], hp: null,
  async play({ open, ok, state, shot, devices }){
    const q = (p) => p.evaluate(() => ({ y: GAME.sim.y, vy: GAME.sim.vy, tick: GAME.sim.tick, started: GAME.sim.started })), auto = (p, n) => p.evaluate((to) => { GAME.auto = true; GAME.speed = 6; GAME.until = to; }, n);
    const p = await open(); await p.click('[data-do=start]'); await state(p, 'play'); await p.waitForTimeout(250); ok('押すまで落ちない', !(await q(p)).started);
    await p.keyboard.down('Space'); await p.waitForFunction(() => GAME.sim.vy < -60); ok('Space長押しで上がる', true); await p.keyboard.up('Space'); await p.waitForFunction(() => GAME.sim.vy > 0); ok('離すと下がる', true);
    await p.mouse.move(640, 400); await p.mouse.down(); await p.waitForFunction(() => GAME.sim.vy < 0); ok('マウス長押しで上がる', true); await p.evaluate(() => dispatchEvent(new Event('blur'))); await state(p, 'paused'); await p.mouse.up(); ok('画面を離れると押しっぱなしにならない', !await p.evaluate(() => GAME.held)); 
    const m = await open(devices['iPhone 13']); await m.tap('[data-do=start]'); await state(m, 'play'); const t = (type, id) => m.evaluate(([y, i]) => document.getElementById('view').dispatchEvent(new PointerEvent(y, { bubbles: true, pointerId: i, button: 0 })), [type, id]);
    await t('pointerdown', 11); await t('pointerdown', 12); await t('pointerup', 12); ok('2本目の指を離しても上がり続ける', await m.evaluate(() => GAME.held)); await t('pointercancel', 11); ok('指の取り消しで止まる', !await m.evaluate(() => GAME.held)); await auto(m, 16); await m.waitForFunction(() => GAME.sim.passed >= 16, null, { timeout: 30000 }); await shot(m, 'play'); ok('続けて通せる', true);
    const r = await open(); const old = new URL('../pulsecourier/index.html', r.url()).href; await r.goto(old); await r.waitForURL(/hariana/); ok('前のURLから移動する', true);
  }
};
