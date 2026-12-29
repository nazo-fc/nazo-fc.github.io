/* SKY PARCEL の画面側 */
(() => {
  const K = SkyCore, C = K.CONFIG, $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug');
  const fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  const stage = KitStage($('stage'), C.width, C.height), g = stage.g;
  let sim = K.createSim(1), owed = 0, inputs = [], speed = 1, clock = 0, pops = [], rings = [], full = 0;

  const kit = Kit({
    ranking: 'skyparcel', key: 'skyParcel', title: ['SKY', 'PARCEL'], billing: '～おばちゃん、空を飛ぶ～', hero: ['obachan', 4], lead: 'ためて、はなして、ネギの間をくぐり抜けろ',
    help: [
      '画面かSpaceを<b>押して溜め、離すと上昇</b>。溜めるほど高く上がる。',
      '溜めている間も落ちていく。短く押すだけの方がいい場面もある。',
      '<b>ネギの間</b>を通れば配送成功で100点。<b>真ん中の帯</b>を通るとパーフェクトで150点から。続けるほど増え、5回ごとに耐久が1戻る。',
      'ネギに当たるか、空の上端・下端に触れると耐久が1減る。3回で終わり。',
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
    if(e.type === 'perfect') pops.push({ text: `お見事！ +${e.gain}`, x: 180, y: 104, life: 0.45, big: true });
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
  const T = stage.t, text = (t, x, y, size, color, align) => Retro.text(T, t, x, y, size, color, align);
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: i * 116 + Math.random() * 60, y: 110 + Math.random() * 210, s: 0.7 + Math.random() * 0.7 }));
  const flats = Array.from({ length: 9 }, (_, i) => ({ x: i * 95 + Math.random() * 20, w: 56 + Math.floor(Math.random() * 3) * 12, h: 60 + Math.floor(Math.random() * 5) * 16, color: ['#d98a7a', '#c97a92', '#e0a070'][i % 3], shop: i % 4 === 1 }));
  const SKY = ['#4f7fe0', '#6f8fe8', '#9a94e6', '#c99ad8', '#f0a0b8', '#ffb48c', '#ffd07a'];

  // 夕焼けの団地
  function scenery(x){
    SKY.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, 80 + i * 66, C.width, 70); });
    g.fillStyle = '#ff6a4a'; g.beginPath(); g.arc(270, 440, 46, 0, 7); g.fill(); g.fillStyle = '#ffb48c'; for(let i = 0; i < 4; i++) g.fillRect(220, 440 + i * 12, 100, 2 + i);
    for(const c of clouds){
      const cx = ((c.x - x * 0.15 * c.s) % 812 + 812) % 812 - 90;
      for(const [color, down] of [['#e8b8e0', 5], ['#fff', 0]]){ g.fillStyle = color; for(const [dx, dy, r] of [[0, 0, 13], [17, -8, 17], [38, 0, 13]]){ g.beginPath(); g.arc(cx + dx * c.s, c.y + down + dy * c.s, r * c.s, 0, 7); g.fill(); } g.fillRect(cx, c.y + down, 38 * c.s, 13 * c.s); }
    }
    for(const f of flats){
      const fx = Math.round(((f.x - x * 0.35) % 855 + 855) % 855 - 100), top = C.bottom - f.h;
      g.fillStyle = f.color; g.fillRect(fx, top, f.w, f.h); g.fillStyle = 'rgba(60,20,60,.35)'; g.fillRect(fx, top, f.w, 5);
      for(let wy = top + 12; wy < C.bottom - 8; wy += 16) for(let wx = fx + 6; wx < fx + f.w - 8; wx += 13){ g.fillStyle = (wx - fx + wy) % 3 ? '#ffe9a0' : '#7a4a70'; g.fillRect(wx, wy, 8, 8); }
      if(f.shop){ g.fillStyle = '#e02a3a'; g.fillRect(fx + 4, top - 16, 34, 16); g.fillStyle = '#fff'; g.fillRect(fx + 8, top - 12, 26, 8); }
    }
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
  // 門は巨大なネギ。白い根元が画面の端、青い葉の先が隙間の側
  function negi(at, from, to, miss){
    const dir = Math.sign(to - from), long = Math.abs(to - from), y = (n) => dir > 0 ? from + n : from - n, box = (dx, n, w, h, color) => { g.fillStyle = color; g.fillRect(at + dx, Math.min(y(n), y(n + h)), w, h); };
    const body = long - 34, green = Math.min(body, 60);
    box(-8, 0, 16, body, '#1b1020'); box(-6, 0, 12, body, '#fbfff0'); box(2, 0, 3, body, '#cfe0b8');
    box(-6, body - green, 12, green, '#c8ec90'); box(-6, body - green * 0.55, 12, green * 0.55, '#7fd058');
    // 葉は3枚に割れて、先がちょうど隙間の端に届く
    const leaf = (tip, end, w, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(at - w, y(body - 14)); g.lineTo(at + tip - 3, y(end)); g.lineTo(at + tip + 3, y(end)); g.lineTo(at + w, y(body - 14)); g.fill(); };
    const colors = miss ? ['#a01818', '#e8302a'] : ['#1f8038', '#38b24a'];
    for(const [tip, end] of [[-14, long - 7], [14, long - 7], [0, long]]){ leaf(tip, end, 9, '#1b1020'); leaf(tip, end - 3, 6, colors[tip ? 0 : 1]); }
  }
  function gate(e, x){
    const at = C.planeX + e.x - x; if(at < -40 || at > C.width + 40) return;
    const top = e.y - e.open / 2, bottom = e.y + e.open / 2, done = e.state !== 'ahead';
    g.globalAlpha = done ? 0.5 : 1;
    negi(at, C.top, top, e.state === 'miss'); negi(at, C.bottom, bottom, e.state === 'miss');
    // 真ん中の帯（パーフェクトの範囲）
    g.fillStyle = '#fff'; for(let y = top + 4; y < bottom - 4; y += 9) g.fillRect(at - 1, y, 2, 4);
    g.fillStyle = '#1b1020'; g.fillRect(at - 6, e.y - C.perfect - 2, 12, C.perfect * 2 + 4); g.fillStyle = '#ffe14a'; g.fillRect(at - 4, e.y - C.perfect, 8, C.perfect * 2); g.fillStyle = '#e8302a'; g.fillRect(at - 4, e.y - 2, 8, 4);
    g.globalAlpha = 1;
    if(e.state === 'perfect') text('◎', at, top - 16, 22, '#ffe14a', 'center');
    if(e.state === 'miss') text('×', at, top - 16, 24, '#ff7a6a', 'center');
  }
  function plane(x, y, vy, charge){
    Retro.put(g, 'obachan', x, y, 1.2, Math.max(-0.4, Math.min(0.35, vy / 700)));
    if(charge > 0){ g.strokeStyle = '#1b1020'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge); g.stroke(); g.strokeStyle = charge === 1 ? '#fff' : '#ffe14a'; g.lineWidth = 4; g.stroke(); }
  }

  function draw(state, dt){
    clock += dt; stage.start();
    const title = state === 'title' || state === 'help', q = sim.q, x = title ? clock * 40 : sim.x;
    $('pause').hidden = title;
    scenery(x);
    if(title){ g.fillStyle = '#ffd07a'; g.fillRect(0, C.bottom, C.width, 90); g.fillStyle = SKY[0]; g.fillRect(0, 0, C.width, 80); return; }
    if(state === 'play'){ for(const l of [pops, rings]) l.forEach((p) => { p.life -= dt; }); pops = pops.filter((p) => p.life > 0); rings = rings.filter((r) => r.life > 0); full = Math.max(0, full - dt); }
    sim.course.winds.forEach((w) => wind(w, x)); sim.course.gates.forEach((e) => gate(e, x));
    const charge = q.held === null ? 0 : Math.min(1, (sim.tick - q.held) / C.chargeTicks);
    if(charge === 1 && !draw.full) full = 0.12; draw.full = charge === 1;
    g.fillStyle = '#5a1f78'; g.fillRect(0, 0, C.width, C.top); g.fillRect(0, C.bottom, C.width, C.height - C.bottom);
    g.fillStyle = '#1b1020'; g.fillRect(0, C.top - 6, C.width, 6); g.fillRect(0, C.bottom, C.width, 6); g.fillStyle = '#ffe14a'; g.fillRect(0, C.top - 4, C.width, 2); g.fillRect(0, C.bottom + 2, C.width, 2);
    plane(C.planeX, q.y, q.vy, charge);
    for(const r of rings){ g.strokeStyle = '#d63a10'; g.lineWidth = 5; g.beginPath(); g.arc(C.planeX, r.y, 20 + (0.35 - r.life) * 90, 0, 7); g.stroke(); }

    text('とくてん', 12, 20, 14, '#ffb8e0'); text(String(sim.score).padStart(6, '0'), 12, 45, 26, '#fff');
    text('ベスト', 160, 20, 14, '#ffb8e0'); text(String(Math.max(kit.data.best.score, sim.score)).padStart(6, '0'), 160, 42, 17, '#fff');
    for(let i = 0; i < C.hp; i++){ text(i < sim.hp ? '♥' : '♡', 11 + i * 23, 69, 21, i < sim.hp ? '#ff5a7a' : '#c8a0d8'); }
    if(sim.combo) text(`${sim.combo}連続！`, 160, 68, 18, '#ffe14a');
    for(const p of pops) text(p.text, p.x, p.y, p.big ? 28 : 22, p.big ? '#ffe14a' : '#fff', 'center');

    // 溜めゲージ
    const locked = sim.tick - q.released < C.lockTicks;
    text('ため', 14, 601, 17, locked ? '#c8a0d8' : '#fff');
    g.fillStyle = '#fff'; g.fillRect(50, 580, 300, 28); g.fillStyle = '#1b1020'; g.fillRect(52, 582, 296, 24);
    g.fillStyle = full > 0 ? '#fff' : locked ? '#8a6a9a' : charge > 0.66 ? '#f4483c' : charge > 0.33 ? '#ff9a2a' : '#ffe14a'; g.fillRect(54, 584, 292 * (locked ? 1 - (sim.tick - q.released) / C.lockTicks : charge), 20);
    g.fillStyle = '#1b1020'; for(const p of [1 / 3, 2 / 3]) g.fillRect(54 + 292 * p, 584, 2, 20);
    if(kit.data.settings.showHelp && kit.data.stats.runs < 2) text('押してためて、はなす！', 180, 631, 18, '#ffe14a', 'center');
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
