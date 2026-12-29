module.exports = {
  key: 'orbitRelay', best: { highScore: 777 }, boxes: ['#view', '#pause', '#switch'],
  async play({ open, ok, state, shot, devices }){
    const p = await open(); await p.click('[data-do=start]'); await p.keyboard.press('Space'); await state(p, 'play');
    const n = () => p.evaluate(() => GAME.sim.switches); ok('カウント中の入力は無視', await n() === 0);
    await p.keyboard.press('Space'); await p.waitForTimeout(60); ok('Spaceで切替', await n() === 1); ok('初回の案内は切替後に消える', await p.evaluate(() => GAME.kit.data.tutorialCompleted));
    await p.waitForTimeout(350); await p.keyboard.down('Space'); for(let i = 0; i < 20; i++){ await p.keyboard.down('Space'); await p.waitForTimeout(50); } await p.keyboard.up('Space'); ok('T04 長押しでくり返さない', await n() === 2);
    const m = await open(devices['iPhone 13']); await m.tap('[data-tier="4"]'); await state(m, 'play'); await m.tap('#switch'); await m.waitForTimeout(60); ok('ボタンで切替・練習モード', await m.evaluate(() => GAME.sim.switches === 1 && GAME.sim.practice === 4));
    await m.evaluate(() => { GAME.speed = 12; }); await m.waitForFunction(() => GAME.sim.tick > 1500 && GAME.sim.hazards.length > 3 && GAME.sim.pickups.length > 1); await m.evaluate(() => { GAME.speed = 0; }); await shot(m, 'busy'); ok('練習は耐久が減らない', await m.evaluate(() => GAME.sim.hp) === 3);
  }
};
