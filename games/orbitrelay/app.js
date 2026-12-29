/* ORBIT RELAY の画面側 */
(() => {
  const O = OrbitCore, C = O.CONFIG, $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug');
  const fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  const stage = KitStage($('stage'), C.width, C.height), g = stage.g;
  const names = { H01: '隕石', H02: '逆走ロケット', H03: '爆弾' };
  let sim = O.createSim(1), owed = 0, pressed = false, speed = 1, clock = 0;
  let trail = [], pops = [], glow = 0, hurt = 0, full = 0;

  const kit = Kit({
    ranking: 'orbitrelay', key: 'orbitRelay', title: ['ORBIT', 'RELAY'], billing: '～宇宙人、地球へ出稼ぎ～', hero: ['ufo', 5], lead: '2つの軌道を切り替えて、人工衛星を直しまくれ',
    help: [
      '円盤は勝手に回る。<b>下の大きなボタンかSpaceで、内と外の軌道を切り替える。</b>',
      '<b>金色の人工衛星</b>を取ると得点とゲージ。続けて取ると倍率が上がる。6秒空くと切れる。旗つきは2倍。',
      '<b>オレンジの物</b>に触れると耐久が1減る。点線の輪は予告で、まだ当たらない。',
      '隕石＝漂う、ロケット＝逆走してくる、爆弾＝一瞬だけ実体化。',
      'ゲージが100になると、耐久が1戻って500点。'
    ],
    best: (d) => `自己ベスト ${d.highScore}`,
    defaults: { highScore: 0, tutorialCompleted: false, settings: { reducedEffects: false } },
    flags: [['reducedEffects', '演出をひかえめにする']],
    sounds: {
      pick: (t, up) => t(up ? 990 : 760, up ? 1700 : 1300, 0.12, 'triangle', 0.4), switch: (t) => t(300, 520, 0.07, 'square', 0.12), warn: (t) => t(230, 230, 0.06, 'square', 0.08),
      hit: (t) => t(200, 60, 0.28, 'sawtooth', 0.4), repair: (t) => [523, 784, 1047].forEach((f, i) => t(f, f, 0.14, 'triangle', 0.35, i * 0.07)), over: (t) => t(260, 50, 0.5, 'triangle', 0.4),
      record: (t) => [784, 988, 1175].forEach((f, i) => t(f, f, 0.15, 'triangle', 0.3, i * 0.1)), count: (t) => t(440, 440, 0.06, 'triangle')
    },
    count: { start: 3, resume: 3 }, endDelay: 500,
    begin(practice = null){
      sim = O.createSim(fixed ?? (Math.random() * 2 ** 31 | 0), practice);
      owed = 0; pressed = false; trail = []; pops = []; glow = hurt = full = 0;
    },
    hide(){ pressed = false; },
    tick(dt){
      owed += dt * speed * O.HZ;
      while(owed >= 1 && !sim.over){ owed--; O.step(sim, pressed); pressed = false; sim.events.forEach(react); if(sim.tick % 2 === 0){ trail.push(me()); if(trail.length > 9) trail.shift(); } }
    },
    draw
  });
  const me = () => O.playerAt(sim.tick, sim.lane, sim.switched, sim.practice);

  function react(e){
    kit.sound(e.type, e.up);
    if(e.type === 'switch' && !kit.data.tutorialCompleted){ kit.data.tutorialCompleted = true; kit.save(); }
    if(e.type === 'pick') pops.push({ text: `+${e.gain}`, x: e.at[0], y: e.at[1], life: 0.6 });
    if(e.type === 'repair'){ glow = 0.7; full = 0.4; pops.push({ text: '修復 +500', x: C.cx, y: C.cy, life: 1 }); }
    if(e.type === 'hit'){ hurt = 0.4; kit.buzz(60); }
    if(e.type === 'over') finish();
  }
  function finish(){
    const d = kit.data, record = sim.score > d.highScore;
    if(record) d.highScore = sim.score;
    kit.finish({
      ranked: fixed === null, headline: `${names[sim.lastHit]}に衝突`, score: sim.score, record, note: record ? '新記録！' : `自己ベスト ${d.highScore}`,
      stats: [['生存時間', `${(sim.tick / O.HZ).toFixed(1)}秒`], ['回収', sim.collected], ['最大コンボ', sim.bestCombo], ['修復', sim.repairs]]
    });
  }

  /* ---------- 描画 ---------- */
  const stars = Array.from({ length: 60 }, () => [Math.random() * 360, Math.random() * 640, Math.random() < 0.2 ? 2 : 1]);
  function poly(x, y, points, turn = 0){
    g.beginPath();
    points.forEach(([r, a], i) => { const t = (a + turn) * Math.PI / 180; g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(t), y + r * Math.sin(t)); });
    g.closePath();
  }
  const spikes = [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => [i % 2 ? 10 : 15, a + 45]);
  const star = Array.from({ length: 10 }, (_, i) => [i % 2 ? 7 : 16, i * 36]);
  const chevron = [[15, 0], [13, 130], [5, 180], [13, 230]];
  const T = stage.t, text = (t, x, y, size, color, align) => Retro.text(T, t, x, y, size, color, align);
  const looks = { H01: 'inseki', H02: 'rocket', H03: 'bakudan' };

  function hazard(h){
    const [x, y] = O.hazardAt(h, sim.tick), warn = sim.tick < h.active;
    // 逆走デブリは反時計回りへ進むので、その向きに矢じりを向ける
    const turn = h.type === 'H02' ? Math.atan2(y - C.cy, x - C.cx) * 180 / Math.PI - 90 : 0;
    const shape = h.type === 'H01' ? spikes : h.type === 'H02' ? chevron : star;
    if(warn){
      const p = (h.active - sim.tick) / (h.active - h.born);
      g.strokeStyle = '#ff9a4d'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(x, y, 15 + p * 12, 0, 7); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 0.55; poly(x, y, shape, turn); g.stroke(); g.globalAlpha = 1;
      return;
    }
    Retro.put(g, looks[h.type], x, y, 1.2, h.type === 'H02' ? turn * Math.PI / 180 : h.type === 'H01' ? sim.tick / 60 : 0); g.strokeStyle = '#ffe3cf'; g.lineWidth = 2;
    if(h.type === 'H01'){ // 残り時間のぶんだけ輪が残る
      g.beginPath(); g.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (h.end - sim.tick) / (h.end - h.active)); g.stroke();
    }
  }
  function pickup(p){
    const [x, y] = O.xy(C.radius[p.lane], p.angle), left = (p.end - sim.tick) / C.pickupLife[p.type];
    g.strokeStyle = '#ffcf4d'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 15 + 9 * left, 0, 7); g.stroke();
    Retro.put(g, 'eisei', x, y, 1.2);
    if(p.type === 'C02') text('×2', x, y - 12, 15, '#ffe14a', 'center');
  }
  function draw(state, dt){
    clock += dt; stage.start();
    g.fillStyle = '#1a0f4a'; g.fillRect(0, 0, C.width, C.height); g.fillStyle = '#2c1868'; for(let i = 0; i < 9; i++) g.fillRect(0, i * 74, C.width, 6 + i * 4);
    stars.forEach(([x, y, s], i) => { g.fillStyle = Math.sin(clock * 3 + i) > 0.6 ? '#fff' : ['#8f7fd8', '#ffe14a', '#ff9ecb'][i % 3]; g.fillRect(x, y, s * 1.5, s * 1.5); });
    const title = state === 'title' || state === 'help';
    $('pause').hidden = $('switch').hidden = title;
    if(state === 'play'){ glow = Math.max(0, glow - dt); hurt = Math.max(0, hurt - dt); full = Math.max(0, full - dt); pops.forEach((p) => { p.life -= dt; }); pops = pops.filter((p) => p.life > 0); }

    // 施設
    if(glow > 0 && !kit.data.settings.reducedEffects){ g.globalAlpha = glow; g.fillStyle = '#9fdcff'; g.beginPath(); g.arc(C.cx, C.cy, 58, 0, 7); g.fill(); g.globalAlpha = 1; }
    Retro.put(g, 'chikyu', C.cx, C.cy, 1.2, Math.sin(clock * 1.5) * 0.1);
    g.strokeStyle = '#a898f0'; g.lineWidth = 2; g.setLineDash([6, 5]);
    for(const r of C.radius){ g.beginPath(); g.arc(C.cx, C.cy, r, 0, 7); g.stroke(); }
    g.setLineDash([]);
    if(title) return;

    sim.pickups.forEach(pickup); sim.hazards.forEach(hazard);
    const [x, y] = me();
    if(!kit.data.settings.reducedEffects) trail.forEach(([tx, ty], i) => { g.globalAlpha = i / trail.length * 0.4; g.fillStyle = '#9fdcff'; g.beginPath(); g.arc(tx, ty, 5, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    Retro.put(g, 'ufo', x, y, 1.2, Math.sin(clock * 6) * 0.12);
    if(sim.tick < sim.protectedUntil && sim.hits){ g.strokeStyle = '#fff'; g.setLineDash([7, 5]); g.beginPath(); g.arc(x, y, 22 + hurt * 14, 0, 7); g.stroke(); g.setLineDash([]); }
    for(const p of pops) text(p.text, p.x, p.y - 20 - (0.6 - p.life) * 20, 22, '#ffe14a', 'center');

    // 表示
    text(String(sim.score), 14, 42, 32, '#fff');
    for(let i = 0; i < C.hp; i++){ text(i < sim.hp ? '♥' : '♡', 13 + i * 26, 74, 24, i < sim.hp ? '#ff5a7a' : '#a898d8'); }
    if(sim.practice !== null) text('練習中（記録に残らない）', 14, 98, 15, '#fff');
    const n = sim.combo, m = O.multiplier(Math.max(1, n));
    if(n) text(`${n}連続 ×${m.toFixed(1)}`, 268, 38, m > 1 ? 20 : 16, m > 1 ? '#ffe14a' : '#fff', 'right');
    if(n){ g.fillStyle = '#ffcf4d'; g.fillRect(168, 46, 100 * Math.max(0, 1 - (sim.tick - sim.lastPick) / C.comboLife), 3); }
    g.fillStyle = '#fff'; g.fillRect(115, 57, 156, 16); g.fillStyle = '#1b1020'; g.fillRect(117, 59, 152, 12); g.fillStyle = '#6fdc4a'; g.fillRect(118, 60, 150 * (full > 0 ? 1 : sim.gauge / 100), 10);
    text(`修復 ${full > 0 ? 100 : sim.gauge}`, 268, 92, 16, '#fff', 'right');
    if(!kit.data.tutorialCompleted) text('タップで軌道切替', C.cx, 508, 20, '#ffe14a', 'center');
    $('switch').classList.toggle('wait', sim.tick - sim.switched < C.cooldown);
    if(DEBUG){
      g.strokeStyle = '#f0f'; g.lineWidth = 1;
      const ring = ([a, b], r) => { g.beginPath(); g.arc(a, b, r, 0, 7); g.stroke(); };
      ring([x, y], C.playerR); sim.hazards.filter((h) => O.isActive(h, sim.tick)).forEach((h) => ring(O.hazardAt(h, sim.tick), C.hazardR[h.type])); sim.pickups.forEach((p) => ring(O.xy(C.radius[p.lane], p.angle), C.pickupR));
      text(`seed ${sim.seed} tick ${sim.tick}`, 8, 634, 11, '#fff');
    }
  }

  /* ---------- 入力 ---------- */
  const press = () => { if(kit.state === 'play') pressed = true; };
  $('switch').addEventListener('pointerdown', (e) => { if(e.isPrimary && e.button === 0){ e.preventDefault(); press(); } });
  document.addEventListener('keydown', (e) => { if(e.code === 'Space' && ['play', 'count', 'ending'].includes(kit.state)){ e.preventDefault(); if(!e.repeat) press(); } });
  $('pause').addEventListener('click', kit.pause);
  // 練習: 難しさを3段階から選ぶ。耐久は減らず、記録に残らない
  const row = document.createElement('div'); row.className = 'buttons';
  row.innerHTML = '<span class="dim" style="align-self:center">練習</span><button type="button" data-tier="0">ゆっくり</button><button type="button" data-tier="2">ふつう</button><button type="button" data-tier="4">最速</button>';
  row.addEventListener('click', (e) => { const b = e.target.closest('[data-tier]'); if(b){ kit.unlock(); kit.begin(Number(b.dataset.tier)); } });

  if(DEBUG) window.GAME = { kit, get sim(){ return sim; }, set speed(v){ speed = v; }, kill(){ sim.hp = 1; sim.protectedUntil = 0; sim.hazards = [{ id: -1, type: 'H01', lane: sim.lane, angle: O.thetaAt(sim.tick + 5, sim.practice), speed: 0, born: 0, active: 0, end: 1e9 }]; } };
  document.querySelector('.extra').after(row);
  kit.run();
})();
