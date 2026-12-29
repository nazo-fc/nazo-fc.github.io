/* ORBIT RELAY の画面側 */
(() => {
  const O = OrbitCore, C = O.CONFIG, $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug');
  const fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  const stage = KitStage($('stage'), C.width, C.height), g = stage.g;
  const names = { H01: '漂流デブリ', H02: '逆走デブリ', H03: 'パルス障害' };
  let sim = O.createSim(1), owed = 0, pressed = false, speed = 1, clock = 0;
  let trail = [], pops = [], glow = 0, hurt = 0, full = 0;

  const kit = Kit({
    ranking: 'orbitrelay', key: 'orbitRelay', title: ['ORBIT', 'RELAY'], lead: '2つの軌道を切り替えて、中継器を直し続けろ',
    help: [
      'ドローンは勝手に回る。<b>下の大きなボタンかSpaceで、内と外の軌道を切り替える。</b>',
      '<b>金のひし形（中継器）</b>を取ると得点とゲージ。続けて取ると倍率が上がる。6秒空くと切れる。二重のひし形は2倍。',
      '<b>オレンジの物</b>に触れると耐久が1減る。点線の輪は予告で、まだ当たらない。',
      '四角いトゲ＝漂う、矢じり＝逆走してくる、星＝一瞬だけ実体化。',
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
  const hexagon = [0, 60, 120, 180, 240, 300].map((a) => [10, a]);
  const spikes = [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => [i % 2 ? 10 : 15, a + 45]);
  const star = Array.from({ length: 10 }, (_, i) => [i % 2 ? 7 : 16, i * 36]);
  const chevron = [[15, 0], [13, 130], [5, 180], [13, 230]];
  const text = (t, x, y, size, color, align = 'left') => { g.font = `700 ${size}px system-ui,sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(t, x, y); };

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
    poly(x, y, shape, turn); g.fillStyle = '#ff7a2f'; g.fill(); g.strokeStyle = '#ffe3cf'; g.lineWidth = 1.5; g.stroke();
    if(h.type === 'H01'){ // 残り時間のぶんだけ輪が残る
      g.beginPath(); g.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (h.end - sim.tick) / (h.end - h.active)); g.stroke();
    }
  }
  function pickup(p){
    const [x, y] = O.xy(C.radius[p.lane], p.angle), left = (p.end - sim.tick) / C.pickupLife[p.type];
    g.strokeStyle = '#ffcf4d'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 11 + 9 * left, 0, 7); g.stroke();
    if(p.type === 'C02'){ poly(x, y, [0, 90, 180, 270].map((a) => [14, a])); g.lineWidth = 2; g.stroke(); }
    poly(x, y, [0, 90, 180, 270].map((a) => [p.type === 'C02' ? 8 : 10, a])); g.fillStyle = '#ffcf4d'; g.fill();
  }
  function draw(state, dt){
    clock += dt; stage.start();
    g.fillStyle = '#0a0f22'; g.fillRect(0, 0, C.width, C.height);
    g.fillStyle = '#56648f'; for(const [x, y, s] of stars) g.fillRect(x, y, s, s);
    const title = state === 'title' || state === 'help';
    $('pause').hidden = $('switch').hidden = title;
    if(state === 'play'){ glow = Math.max(0, glow - dt); hurt = Math.max(0, hurt - dt); full = Math.max(0, full - dt); pops.forEach((p) => { p.life -= dt; }); pops = pops.filter((p) => p.life > 0); }

    // 施設
    if(glow > 0 && !kit.data.settings.reducedEffects){ g.globalAlpha = glow; g.fillStyle = '#9fdcff'; g.beginPath(); g.arc(C.cx, C.cy, 58, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = '#26325c'; poly(C.cx, C.cy, hexagon.map(([, a]) => [34, a + 30])); g.fill(); g.strokeStyle = glow > 0 ? '#fff' : '#7487bd'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#7487bd'; for(const a of [0, 120, 240]){ const [x, y] = O.xy(46, a + 30); g.fillRect(x - 6, y - 6, 12, 12); }
    g.strokeStyle = '#66739b'; g.lineWidth = 1.5;
    for(const r of C.radius){ g.beginPath(); g.arc(C.cx, C.cy, r, 0, 7); g.stroke(); }
    if(title) return;

    sim.pickups.forEach(pickup); sim.hazards.forEach(hazard);
    const [x, y] = me();
    if(!kit.data.settings.reducedEffects) trail.forEach(([tx, ty], i) => { g.globalAlpha = i / trail.length * 0.4; g.fillStyle = '#9fdcff'; g.beginPath(); g.arc(tx, ty, 5, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    poly(x, y, hexagon, O.thetaAt(sim.tick, sim.practice)); g.fillStyle = '#dff4ff'; g.fill(); g.strokeStyle = '#2f7fb0'; g.lineWidth = 2; g.stroke();
    if(sim.tick < sim.protectedUntil && sim.hits){ g.strokeStyle = '#fff'; g.setLineDash([7, 5]); g.beginPath(); g.arc(x, y, 17 + hurt * 14, 0, 7); g.stroke(); g.setLineDash([]); }
    for(const p of pops) text(p.text, p.x, p.y - 20 - (0.6 - p.life) * 20, 16, '#ffe9a8', 'center');

    // 表示
    text(String(sim.score), 14, 40, 28, '#fff');
    for(let i = 0; i < C.hp; i++){ poly(26 + i * 26, 66, hexagon); g.strokeStyle = '#9fdcff'; g.lineWidth = 2; g.stroke(); if(i < sim.hp){ g.fillStyle = '#9fdcff'; g.fill(); } }
    if(sim.practice !== null) text('練習中（記録に残らない）', 14, 96, 13, '#a6b7d4');
    const n = sim.combo, m = O.multiplier(Math.max(1, n));
    if(n) text(`${n}連続 ×${m.toFixed(1)}`, 268, 38, m > 1 ? 18 : 15, m > 1 ? '#ffcf4d' : '#a6b7d4', 'right');
    if(n){ g.fillStyle = '#ffcf4d'; g.fillRect(168, 46, 100 * Math.max(0, 1 - (sim.tick - sim.lastPick) / C.comboLife), 3); }
    g.fillStyle = '#26325c'; g.fillRect(118, 60, 150, 10); g.fillStyle = '#ffcf4d'; g.fillRect(118, 60, 150 * (full > 0 ? 1 : sim.gauge / 100), 10);
    text(`修復 ${full > 0 ? 100 : sim.gauge}`, 268, 86, 13, '#a6b7d4', 'right');
    if(!kit.data.tutorialCompleted) text('タップで軌道切替', C.cx, 508, 18, '#ffcf4d', 'center');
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
