module.exports = {
  key: 'skyParcel', best: { best: { score: 777, deliveries: 1, distancePx: 1, seed: 1 } }, boxes: ['#view', '#pause'],
  async play({ open, ok, state, shot, devices }){
    const p = await open(); await p.click('[data-do=start]'); await p.keyboard.press('Space'); await state(p, 'play');
    const q = () => p.evaluate(() => ({ ...GAME.sim.q, x: GAME.sim.x, tick: GAME.sim.tick })); ok('カウント中の入力は無視', (await q()).released < 0);
    await p.keyboard.down('Space'); await p.waitForTimeout(200); ok('押すと溜まる', (await q()).held !== null); await p.keyboard.up('Space'); await p.waitForTimeout(40); let s = await q(); ok('離すと上がる', s.vy < 0 && s.released > 0);
    await p.waitForTimeout(200); await p.keyboard.down('Space'); await p.waitForTimeout(60); await p.evaluate(() => dispatchEvent(new Event('blur'))); const a = await q(); await p.keyboard.up('Space'); await p.waitForTimeout(200); const b = await q();
    ok('T17 溜め中に離れると取り消し', a.held === null && b.released === s.released && b.tick === a.tick);
    const m = await open(devices['iPhone 13']); await m.tap('[data-do=start]'); await state(m, 'play');
    const t = (type, id) => m.evaluate(([y, i]) => document.getElementById('view').dispatchEvent(new PointerEvent(y, { bubbles: true, pointerId: i, button: 0 })), [type, id]);
    const r = () => m.evaluate(() => [GAME.sim.q.held !== null, GAME.sim.q.released]);
    await t('pointerdown', 11); await t('pointerdown', 12); await t('pointerup', 12); await m.waitForTimeout(50); const x = await r(); ok('T05 2本目の指は無視', x[0] && x[1] < 0, x.join());
    await t('pointercancel', 11); await m.waitForTimeout(50); const y = await r(); ok('T25 指の取り消しで飛ばない', !y[0] && y[1] < 0, y.join());
    // 生成時に見つけた操作で自動操縦して、先の場面を見る
    await m.evaluate(() => { const s = GAME.sim; s.hp = 1e6; GAME.speed = 10; }); await m.waitForFunction(() => GAME.sim.tick > 3000 && GAME.sim.course.winds.some((w) => w.x > GAME.sim.x && w.x < GAME.sim.x + 120)); await m.evaluate(() => { GAME.kit.state = 'stopped'; GAME.sim.hp = 2; GAME.sim.q.y = 300; GAME.sim.q.vy = -120; GAME.sim.q.held = GAME.sim.tick - 15; GAME.sim.combo = 3; }); await m.waitForTimeout(60); await shot(m, 'wind');
  }
};
