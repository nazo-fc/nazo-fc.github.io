module.exports = {
  key: 'signalShift', best: { bestScore: 777 }, boxes: ['.hud', '#grid', '#info', '.pad', '#pause', '[data-dir=up]', '[data-dir=left]', '[data-dir=down]', '[data-dir=right]'],
  async play({ open, ok, state, shot, devices }){
    const p = await open(); await p.click('[data-do=start]'); await state(p, 'play');
    const pos = () => p.evaluate(() => GAME.sim.move ? GAME.sim.move.to : GAME.sim.pos);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(160); ok('矢印キー', await pos() === 8); await p.keyboard.press('KeyA'); await p.waitForTimeout(160); ok('WASD', await pos() === 7);
    await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.keyboard.up('ArrowLeft'); await p.keyboard.press('Escape'); await state(p, 'play'); const a = await pos(); await p.waitForTimeout(500); ok('ポーズ明けに押しっぱなしが残らない', await pos() === a);
    const m = await open(devices['iPhone 13']); await m.tap('[data-do=start]'); await state(m, 'play'); await m.tap('[data-dir=up]'); await m.waitForTimeout(160); ok('方向ボタン', await m.evaluate(() => GAME.sim.pos) === 2);
    await m.evaluate(() => { GAME.sim.wave = 34; GAME.sim.hp = 3; GAME.sim.phaseEnd = GAME.sim.t; GAME.sim.phase = 'break'; }); await m.waitForTimeout(250); await shot(m, 'warn'); await m.waitForFunction(() => GAME.sim.phase === 'active'); await shot(m, 'pulse');
    await m.evaluate(() => { GAME.kit.data.settings.highContrast = true; }); await m.tap('#pause'); await m.click('[data-do=resume]'); await state(m, 'play'); await m.waitForTimeout(200); await shot(m, 'contrast');
  }
};
