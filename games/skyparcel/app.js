/* SKY PARCEL の画面側 */
(() => {
  const K = SkyCore, C = K.CONFIG, $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug');
  const fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  const stage = KitStage($('stage'), C.width, C.height), g = stage.g;
  let sim = K.createSim(1), owed = 0, inputs = [], speed = 1, clock = 0, pops = [], rings = [], full = 0;

  const kit = Kit({
    ranking: 'skyparcel', key: 'skyParcel', title: ['SKY', 'PARCEL'], lead: '溜めて、離して、風の門へ荷物を届けろ',
    help: [
      '画面かSpaceを<b>押して溜め、離すと上昇</b>。溜めるほど高く上がる。',
      '溜めている間も落ちていく。短く押すだけの方がいい場面もある。',
      '<b>門の間</b>を通れば配送成功で100点。<b>真ん中の帯</b>を通るとパーフェクトで150点から。続けるほど増え、5回ごとに耐久が1戻る。',
      '門を外すか、空の上端・下端に触れると耐久が1減る。3回で終わり。',
      '矢印の帯は風。矢印の向きに流される。'
    ],
    best: (d) => `自己ベスト ${d.best.score}`,
    defaults: { best: { score: 0, deliveries: 0, distancePx: 0, seed: 0 }, stats: { runs: 0, bestCombo: 0 }, settings: { showHelp: true } },
    flags: [['showHelp', '最初の2回は操作のヒントを出す']],
    sounds: {
      perfect: (t, n) => { const f = 700 * 2 ** (Math.min(n || 1, 9) / 12); t(f, f * 1.5, 0.14, 'triangle', 0.4); }, good: (t) => t(560, 640, 0.09, 'triangle', 0.3), charge: (t) => t(180, 260, 0.05, 'sine', 0.2), release: (t, n) => t(260, 420 + (n || 0), 0.1, 'sine', 0.28),
      miss: (t) => t(220, 90, 0.25, 'sawtooth', 0.3), damage: (t) => t(160, 60, 0.25, 'sawtooth', 0.25), heal: (t) => [660, 880].forEach((f, i) => t(f, f, 0.14, 'triangle', 0.35, 0.1 + i * 0.08)), over: (t) => t(300, 60, 0.5, 'triangle', 0.4),
      record: (t) => [784, 988, 1175].forEach((f, i) => t(f, f, 0.15, 'triangle', 0.3, i * 0.1)), count: (t) => t(440, 440, 0.06, 'triangle')
    },
    count: { start: 2, resume: 1 }, endDelay: 500,
    begin(){ sim = K.createSim(fixed ?? (Math.random() * 2 ** 31 | 0)); owed = 0; inputs = []; pops = []; rings = []; full = 0; pointer = null; },
    hide(){ sim.q.held = null; inputs = []; pointer = null; owed = 0; },
    change(state){ if(state === 'play') pops.push({ text: 'GO', x: 180, y: 250, life: 0.45, big: true }); },
    tick(dt){
      sim.course.work(); sim.course.work(); // 先のコースを少しずつ作っておく
      owed += dt * speed * K.HZ;
      if(owed > 15 * speed) return kit.pause(); // 大きく固まったら、飛ばさず止める
      for(let n = 0; n < 5 * speed && owed >= 1 && !sim.over; n++){ owed--; K.step(sim, inputs); inputs = []; sim.events.forEach(react); }
    },
    draw
  });

  function react(e){
    kit.sound(e.type, e.type === 'perfect' ? sim.combo : e.type === 'release' ? -e.vy : 0);
    if(e.type === 'perfect') pops.push({ text: `PERFECT +${e.gain}`, x: 180, y: 104, life: 0.45, big: true });
    if(e.type === 'good') pops.push({ text: `+${e.gain}`, x: 180, y: 104, life: 0.45 });
    if(e.type === 'heal') pops.push({ text: '耐久 +1', x: 60, y: 104, life: 0.8 });
    if(e.type === 'damage'){ rings.push({ y: sim.q.y, life: 0.35 }); kit.buzz(70); }
    if(e.type === 'over') finish();
  }
  function finish(){
    const d = kit.data, run = { score: sim.score, deliveries: sim.delivered, distancePx: Math.floor(sim.x), seed: sim.seed };
    const record = !sim.broken && K.better(run, d.best);
    if(record) d.best = run;
    d.stats.runs++; d.stats.bestCombo = Math.max(d.stats.bestCombo, sim.bestCombo);
    kit.finish({
      ranked: fixed === null, headline: sim.causes.join('・'), score: sim.score, record: record && sim.score > 0, note: record && sim.score ? '新記録！' : `自己ベスト ${d.best.score}`,
      stats: [['距離', `${Math.floor(sim.x / C.meters)}m`], ['配送', sim.delivered], ['パーフェクト', sim.perfects], ['最高コンボ', sim.bestCombo], ['精度', sim.passed ? `${Math.round(sim.delivered / sim.passed * 100)}%` : '—']]
    });
  }

  /* ---------- 描画 ---------- */
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: i * 90 + Math.random() * 60, y: 110 + Math.random() * 270, s: 0.6 + Math.random() * 0.8 }));
  const isles = Array.from({ length: 5 }, (_, i) => ({ x: i * 170 + Math.random() * 90, w: 60 + Math.random() * 70, h: 16 + Math.random() * 26 }));
  const text = (t, x, y, size, color, align = 'left') => { g.font = `700 ${size}px system-ui,sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(t, x, y); };
  const sky = g.createLinearGradient(0, 80, 0, 560);
  sky.addColorStop(0, '#4f9cc9'); sky.addColorStop(0.65, '#a9d3e2'); sky.addColorStop(1, '#ffe0b8');

  function scenery(x){
    g.fillStyle = sky; g.fillRect(0, 0, C.width, C.height);
    g.fillStyle = '#c3e1ea';
    for(const c of clouds){
      const cx = ((c.x - x * 0.15 * c.s) % 810 + 810) % 810 - 90;
      for(const [dx, dy, r] of [[0, 0, 16], [18, -7, 20], [40, 0, 15]]){ g.beginPath(); g.arc(cx + dx * c.s, c.y + dy * c.s, r * c.s, 0, 7); g.fill(); }
      g.fillRect(cx, c.y, 40 * c.s, 15 * c.s);
    }
    g.fillStyle = '#7fb4c4'; g.fillRect(0, 528, C.width, 40);
    g.fillStyle = '#6fa39f';
    for(const i of isles){ const ix = ((i.x - x * 0.3) % 850 + 850) % 850 - 140; g.beginPath(); g.ellipse(ix + i.w / 2, 530, i.w / 2, i.h, 0, Math.PI, 0); g.fill(); }
  }
  function wind(w, x){
    const left = C.planeX + w.x - x, up = w.power < 0, strong = Math.abs(w.power) > 150;
    if(left > C.width || left + w.width < 0) return;
    g.fillStyle = strong ? 'rgba(23,52,77,.26)' : 'rgba(23,52,77,.14)'; g.fillRect(left, C.top, w.width, C.bottom - C.top);
    g.strokeStyle = strong ? '#fff' : 'rgba(255,255,255,.75)'; g.lineWidth = strong ? 4 : 2.5;
    const flow = kit.state === 'play' ? clock * (strong ? 70 : 40) % 80 : 0;
    for(let ax = left + w.width / 4; ax < left + w.width; ax += w.width / 2) for(let i = -1; i < 7; i++){
      const ay = C.top + i * 80 + (up ? 80 - flow : flow) + 20, s = up ? -1 : 1;
      if(ay < C.top + 14 || ay > C.bottom - 14) continue;
      g.beginPath(); g.moveTo(ax, ay - 12 * s); g.lineTo(ax, ay + 12 * s); g.moveTo(ax - 7, ay + 4 * s); g.lineTo(ax, ay + 12 * s); g.lineTo(ax + 7, ay + 4 * s); g.stroke();
    }
  }
  function gate(e, x){
    const at = C.planeX + e.x - x; if(at < -40 || at > C.width + 40) return;
    const top = e.y - e.open / 2, bottom = e.y + e.open / 2, done = e.state !== 'ahead';
    g.globalAlpha = done ? 0.45 : 1;
    g.fillStyle = '#17344d'; g.fillRect(at - 5, C.top, 10, top - C.top); g.fillRect(at - 5, bottom, 10, C.bottom - bottom);
    g.fillStyle = e.state === 'miss' ? '#e2502a' : '#fff';
    g.fillRect(at - 13, top - 8, 26, 8); g.fillRect(at - 13, bottom, 26, 8);
    // 真ん中の帯（パーフェクトの範囲）と、少し手前の荷札
    g.strokeStyle = '#17344d'; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(at, top); g.lineTo(at, bottom); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e8641b'; g.fillRect(at - 3, e.y - C.perfect, 6, C.perfect * 2);
    if(!done){ g.fillStyle = '#fff'; g.fillRect(at - 28, e.y - 7, 16, 14); g.strokeStyle = '#e8641b'; g.strokeRect(at - 28, e.y - 7, 16, 14); g.beginPath(); g.moveTo(at - 20, e.y - 7); g.lineTo(at - 20, e.y + 7); g.stroke(); }
    g.globalAlpha = 1;
    if(e.state === 'perfect') text('◎', at, top - 14, 16, '#17344d', 'center');
    if(e.state === 'miss') text('×', at, top - 14, 18, '#a82c0d', 'center');
  }
  function plane(x, y, vy, charge){
    g.save(); g.translate(x, y); g.rotate(Math.max(-0.4, Math.min(0.35, vy / 700)));
    g.lineJoin = 'round'; g.strokeStyle = '#17344d'; g.lineWidth = 2;
    const face = (color, ...p) => { g.fillStyle = color; g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a, b)); g.closePath(); g.fill(); g.stroke(); };
    face('#ff8a3c', [16, 0], [-14, 12], [-8, 2]); face('#fff', [16, 0], [-15, -11], [-8, 2]);
    g.restore();
    if(charge > 0){ g.strokeStyle = '#e8641b'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge); g.stroke(); }
  }

  function draw(state, dt){
    clock += dt; stage.start();
    const title = state === 'title' || state === 'help', q = sim.q, x = title ? clock * 40 : sim.x;
    $('pause').hidden = title;
    scenery(x);
    if(title){ plane(180, 120 + Math.sin(clock * 2) * 8, Math.cos(clock * 2) * 80, 0); return; }
    if(state === 'play'){ for(const l of [pops, rings]) l.forEach((p) => { p.life -= dt; }); pops = pops.filter((p) => p.life > 0); rings = rings.filter((r) => r.life > 0); full = Math.max(0, full - dt); }
    sim.course.winds.forEach((w) => wind(w, x)); sim.course.gates.forEach((e) => gate(e, x));
    const charge = q.held === null ? 0 : Math.min(1, (sim.tick - q.held) / C.chargeTicks);
    if(charge === 1 && !draw.full) full = 0.12; draw.full = charge === 1;
    g.fillStyle = '#17344d'; g.fillRect(0, 0, C.width, C.top); g.fillRect(0, C.bottom, C.width, C.height - C.bottom);
    g.fillStyle = '#fff'; g.fillRect(0, C.top - 2, C.width, 2); g.fillRect(0, C.bottom, C.width, 2);
    plane(C.planeX, q.y, q.vy, charge);
    for(const r of rings){ g.strokeStyle = '#d63a10'; g.lineWidth = 5; g.beginPath(); g.arc(C.planeX, r.y, 20 + (0.35 - r.life) * 90, 0, 7); g.stroke(); }

    text('SCORE', 12, 22, 12, '#bcd3e4'); text(String(sim.score).padStart(6, '0'), 12, 44, 24, '#fff');
    text('BEST', 160, 22, 12, '#bcd3e4'); text(String(Math.max(kit.data.best.score, sim.score)).padStart(6, '0'), 160, 42, 17, '#fff');
    for(let i = 0; i < C.hp; i++){ g.strokeStyle = '#ffb067'; g.lineWidth = 2; g.strokeRect(13 + i * 20, 54, 13, 13); if(i < sim.hp){ g.fillStyle = '#ffb067'; g.fillRect(13 + i * 20, 54, 13, 13); } }
    if(sim.combo) text(`PERFECT × ${sim.combo}`, 160, 67, 15, '#ffe08a');
    for(const p of pops) text(p.text, p.x, p.y, p.big ? 20 : 16, '#17344d', 'center');

    // 溜めゲージ
    const locked = sim.tick - q.released < C.lockTicks;
    text('充填', 14, 599, 14, locked ? '#7f99ab' : '#fff');
    g.fillStyle = '#0e2234'; g.fillRect(54, 584, 292, 20);
    g.fillStyle = full > 0 ? '#fff' : locked ? '#7f99ab' : '#ffb067'; g.fillRect(54, 584, 292 * (locked ? 1 - (sim.tick - q.released) / C.lockTicks : charge), 20);
    g.fillStyle = '#17344d'; for(const p of [1 / 3, 2 / 3]) g.fillRect(54 + 292 * p, 584, 2, 20);
    if(kit.data.settings.showHelp && kit.data.stats.runs < 2) text('押して溜めて、離す', 180, 628, 16, '#ffe08a', 'center');
    if(DEBUG){
      g.strokeStyle = '#f0f'; g.lineWidth = 1; g.beginPath(); g.arc(C.planeX, q.y, C.radius, 0, 7); g.stroke();
      text(`seed ${sim.seed} t ${(sim.tick / 60).toFixed(1)} vy ${q.vy.toFixed(0)}`, 8, 574, 11, '#fff');
    }
  }

  /* ---------- 入力 ---------- */
  let pointer = null; // 最初に触れた指（またはキー）だけを見る
  const down = (id) => { if(kit.state === 'play' && pointer === null){ pointer = id; inputs.push('press'); } };
  const up = (id, how = 'release') => { if(pointer !== id) return; pointer = null; if(kit.state === 'play') inputs.push(how); };
  $('stage').addEventListener('pointerdown', (e) => { if(e.target.closest('button') || e.button !== 0) return; e.preventDefault(); down(e.pointerId); });
  addEventListener('pointerup', (e) => up(e.pointerId));
  addEventListener('pointercancel', (e) => up(e.pointerId, 'cancel'));
  document.addEventListener('keydown', (e) => { if(e.code === 'Space' && ['play', 'count', 'ending'].includes(kit.state)){ e.preventDefault(); if(!e.repeat) down('Space'); } });
  document.addEventListener('keyup', (e) => { if(e.code === 'Space') up('Space'); });
  $('pause').addEventListener('click', kit.pause);

  if(DEBUG) window.GAME = { kit, get sim(){ return sim; }, set speed(v){ speed = v; }, kill(){ sim.hp = 1; sim.wall = null; sim.wallSafe = 0; sim.q.y = 548; sim.q.vy = 200; } };
  kit.run();
})();
