/* 針穴通しの画面側 */
(() => {
  const K = HariCore, C = K.C, I = Retro.INK, $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search), DEBUG = query.has('debug'), fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  // 老眼鏡のおばあちゃん。針と赤い糸を持って目を細める
  Retro.art.baachan = Retro.make(56, 38, (p) => {
    p.e(20, 34, 15, 8, '#7a5ab0'); p.l(20, 27, 13, 37, '#fff', 2); p.l(20, 27, 27, 37, '#fff', 2); for(const [x, y] of [[9, 33], [30, 33], [7, 36], [33, 36], [12, 30]]) p.d('#d8c0f8', [x, y], [x + 1, y]);
    p.e(20, 4, 5, 3, '#d8d8e4'); p.l(13, 3, 27, 5, '#e03048'); p.e(20, 12, 11, 7, '#d8d8e4'); p.e(20, 17, 9, 9, '#ffd0a0');
    p.r(12, 14, 7, 6, '#fff'); p.r(21, 14, 7, 6, '#fff'); for(const x of [12, 21]){ p.r(x, 14, 7, 1, '#a06020'); p.r(x, 19, 7, 1, '#a06020'); p.r(x, 14, 1, 6, '#a06020'); p.r(x + 6, 14, 1, 6, '#a06020'); p.r(x + 2, 17, 3, 1, I); } p.r(19, 16, 2, 1, '#a06020');
    p.d('#e0a070', [15, 11], [16, 11], [17, 11], [23, 11], [24, 11], [25, 11], [12, 23], [28, 23]); p.e(13, 22, 1, 1, '#ff9a86'); p.e(27, 22, 1, 1, '#ff9a86'); p.r(18, 23, 5, 1, '#c03040');
    p.l(31, 33, 41, 25, '#7a5ab0', 5); p.r(40, 22, 5, 5, '#ffd0a0'); p.l(43, 32, 43, 7, '#e8ecf8', 2); p.r(41, 3, 5, 1, '#e8ecf8'); p.r(41, 3, 1, 8, '#e8ecf8'); p.r(45, 3, 1, 8, '#e8ecf8');
    p.l(32, 9, 53, 5, '#f02038'); p.l(32, 9, 29, 27, '#f02038'); p.d('#f02038', [54, 5]);
  });
  const stage = KitStage($('stage'), C.width, C.height, 1.5), g = stage.g, T = stage.t; let sim = K.createSim(1), owed = 0, speed = 1, clock = 0, pops = [], held = false, auto = false, until = Infinity;
  const kit = Kit({
    ranking: 'hariana', key: 'hariana', title: ['針穴通し', ''], billing: '～ばあちゃんの内職、終わらない～', hero: ['baachan', 4], lead: '長押しで上がる。はなすと下がる。それだけ', quick: true,
    help: ['画面かSpaceを<b>押しているあいだ糸が上がり、はなすと下がる</b>。', '赤い糸の先を、<b>針の穴</b>に通していく。1本10点。', '<b>穴のまん中</b>を通すと20点。続けるほど点が増える。', 'だんだん速く、穴は小さくなる。', '穴を外す、天井やたたみに触れる。<b>1回の失敗で終わり</b>。'],
    best: (d) => `自己ベスト ${d.best.score}（${d.best.passed}本）`, defaults: { best: { score: 0, passed: 0 }, stats: { runs: 0 }, settings: {} }, flags: [],
    sounds: { pass: (t, n) => { const f = 620 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12); t(f, f, 0.07, 'square', 0.18); }, center: (t, n) => { const f = 880 * 2 ** (Math.min(n || 1, 12) / 12); t(f, f, 0.06, 'square', 0.2); t(f * 1.5, f * 1.5, 0.12, 'triangle', 0.3, 0.06); }, ten: (t) => [784, 988, 1175, 1568].forEach((f, i) => t(f, f, 0.08, 'square', 0.16, 0.1 + i * 0.06)), over: (t) => { t(500, 90, 0.35, 'square', 0.25); t(120, 50, 0.3, 'triangle', 0.4, 0.1); }, record: (t) => [784, 988, 1175].forEach((f, i) => t(f, f, 0.15, 'triangle', 0.3, i * 0.1)), count: (t) => t(440, 440, 0.06, 'triangle') },
    count: { resume: 1 }, endDelay: 700,
    begin(){ sim = K.createSim(fixed ?? (Math.random() * 2 ** 31 | 0)); owed = 0; pops = []; fingers.clear(); held = false; }, hide(){ fingers.clear(); held = false; owed = 0; }, change(){},
    tick(dt){
      owed += dt * speed * K.HZ; if(owed > 8 * speed) owed = 2; // 固まった分は進めない
      while(owed >= 1 && !sim.over){ owed--; if(auto && sim.passed >= until) speed = 0; const e = sim.needles.find((k) => k.state === 'ahead'); K.step(sim, auto ? sim.y + sim.vy * 0.17 > e.y : held); sim.events.forEach(react); if(!speed) owed = 0; }
    }, draw
  });
  function react(e){
    if(e.type === 'over'){ kit.sound('over'); kit.buzz(80); return finish(); } kit.sound(e.type, e.type === 'center' ? sim.combo : e.n);
    pops.push({ text: e.type === 'center' ? `ど真ん中！ +${e.gain}` : `+${e.gain}`, x: 84, y: sim.y > 250 ? sim.y - 46 : sim.y + 66, life: 0.45, size: e.type === 'center' ? 20 : 18, color: e.type === 'center' ? '#ffe14a' : '#fff' }); if(e.n % 10 === 0){ kit.sound('ten'); pops.push({ text: `${e.n}本！！`, x: 240, y: 130, life: 0.9, size: 44, color: '#ffe14a' }); }
  }
  function finish(){
    const d = kit.data, record = fixed === null && sim.score > d.best.score; if(record) d.best = { score: sim.score, passed: sim.passed }; d.stats.runs++;
    kit.finish({ ranked: fixed === null, headline: sim.cause, score: sim.score, record, note: record ? '新記録！' : `自己ベスト ${d.best.score}`, stats: [['通した針', `${sim.passed}本`], ['ど真ん中', `${sim.centers}回`], ['最高連続', `${sim.bestCombo}回`], ['時間', `${Math.floor(sim.tick / 60)}秒`]] });
  }

  /* ---------- 描画 ---------- */
  const text = (t, x, y, size, color, align) => Retro.text(T, t, x, y, size, color, align), rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }, wrap = (v, n) => ((v % n) + n) % n;
  function room(x){ // ばあちゃんの和室。奥ほどゆっくり流れる
    rect(0, 0, C.width, C.height, '#7c6444'); for(let i = -1; i < 4; i++){ const l = i * 240 - wrap(x * 0.3, 240); rect(l, C.top, 150, 400, '#4c3018'); for(let a = 0; a < 3; a++) for(let b = 0; b < 6; b++) rect(l + 8 + a * 46, C.top + 8 + b * 52, 42, 48, '#a89878'); rect(l + 8, 400, 134, 62, '#684020'); rect(l + 172, 150, 48, 120, '#68523a'); rect(l + 178, 156, 36, 108, '#988866'); rect(l + 190, 176, 12, 60, '#5c4c38'); }
    rect(0, 466, C.width, 8, '#3c2412'); rect(0, 474, C.width, 70, '#6c7840'); for(let i = -1; i < 4; i++) rect(i * 200 - wrap(x * 0.6, 200), 474, 10, 70, '#34401c');
  }
  function needle(e, x, front){ // front: 糸より手前に来る、穴の右半分だけ
    const at = Math.round(C.tipX + e.x - x); if(at < -40 || at > C.width + 40) return; const h = e.open / 2, d = e.hang ? -1 : 1, foot = e.hang ? C.top : C.bottom, gold = e.n % 10 === 0, miss = e.state === 'miss', [dark, mid, light] = miss ? ['#801020', '#e83040', '#ffa0a0'] : gold ? ['#906008', '#f0b820', '#fff4a0'] : ['#586078', '#b8c0d4', '#ffffff'];
    g.save(); g.beginPath(); if(front) g.rect(at, 0, 40, C.height); else g.rect(at - 40, 0, 80, C.height); g.clip();
    if(!front){ const y0 = e.y + d * (h + 6), y1 = foot - d * 16; for(const [w, c] of [[16, I], [12, mid]]){ g.fillStyle = c; g.beginPath(); g.moveTo(at - w / 2, y0); g.lineTo(at + w / 2, y0); g.lineTo(at + (w - 9) / 2, y1); g.lineTo(at - (w - 9) / 2, y1); g.fill(); } rect(at - 3, Math.min(y0, y0 + d * 70), 3, 70, light);
      g.fillStyle = I; g.beginPath(); g.ellipse(at, foot, 34, 22, 0, d > 0 ? Math.PI : 0, d > 0 ? 0 : Math.PI); g.fill(); g.fillStyle = e.hang ? '#3868a8' : '#c83050'; g.beginPath(); g.ellipse(at, foot, 31, 19, 0, d > 0 ? Math.PI : 0, d > 0 ? 0 : Math.PI); g.fill(); for(const s of [-16, 0, 14]) rect(at + s, foot - d * (s ? 8 : 5) - 1, 4, 3, '#fff0b0'); }
    for(const [w, c] of [[11, I], [7, mid], [2, light]]){ g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(at, e.y, 13, h + 5, 0, 0, 7); g.stroke(); } if(!front && e.state === 'ahead'){ rect(at - 3, e.y - 3, 6, 6, I); rect(at - 2, e.y - 2, 4, 4, '#ffe14a'); } g.restore(); if(!front && !miss) rect(at - 2, e.y - d * (h + 8) - 1, 4, 2, dark);
  }
  function thread(line, x){ for(const [w, c] of [[9, I], [5, '#f02038'], [1.5, '#ff98a0']]){ g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); line.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](C.tipX + a - x, b)); g.stroke(); } const [a, b] = line.at(-1); rect(C.tipX + a - x - 1, b - 2, 6, 4, '#fff'); }
  function draw(state, dt){
    clock += dt; stage.start(); const title = ['title', 'help', 'ranking'].includes(state), x = title ? clock * 50 : sim.x; $('pause').hidden = title; room(x);
    if(!title){ if(state === 'play' || state === 'ending') pops = pops.filter((p) => (p.life -= dt) > 0); sim.needles.forEach((e) => needle(e, x)); thread(sim.line, x); sim.needles.forEach((e) => e.state !== 'miss' && needle(e, x, true)); }
    rect(0, 0, C.width, C.top, '#581428'); rect(0, C.top - 8, C.width, 8, I); rect(0, C.top - 6, C.width, 4, '#ffd21a'); rect(0, C.bottom, C.width, 70, '#581428'); rect(0, C.bottom, C.width, 8, I); rect(0, C.bottom + 2, C.width, 4, '#ffd21a'); if(title) return;
    text('とくてん', 12, 22, 16, '#ffb8c8'); text(String(sim.score), 12, 54, 30, '#fff'); text('通した針', 150, 22, 16, '#ffb8c8'); text(`${sim.passed}本`, 150, 54, 30, '#ffe14a'); text('ベスト', 290, 22, 16, '#ffb8c8'); text(String(Math.max(kit.data.best.score, sim.score)), 290, 52, 22, '#fff');
    text(sim.combo > 1 ? `ど真ん中 ${sim.combo}連続！` : '長押しで上がる　はなすと下がる', 240, 574, 22, sim.combo > 1 ? '#ffe14a' : '#f4dcc0', 'center'); for(const p of pops) text(p.text, p.x, p.y - (0.5 - p.life) * 30, p.size, p.color, 'center');
    if(state === 'play' && !sim.started) text('押してスタート！', 240, 210, 32, Math.floor(clock * 3) % 2 ? '#fff' : '#ffe14a', 'center'); if(DEBUG) text(`種${sim.seed} 速さ${sim.speed.toFixed(0)}`, 8, 594, 12, '#fff');
  }

  /* ---------- 入力 ---------- */
  const fingers = new Set(), down = (id) => { fingers.add(id); held = true; }, up = (id) => { fingers.delete(id); held = fingers.size > 0; }, live = () => ['play', 'count', 'ending'].includes(kit.state);
  $('stage').addEventListener('pointerdown', (e) => { if(e.target.closest('button') || e.button !== 0 || !live()) return; e.preventDefault(); down(e.pointerId); }); for(const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => up(e.pointerId));
  document.addEventListener('keydown', (e) => { if(e.code === 'Space' && live() && !e.target.closest('input')){ e.preventDefault(); if(!e.repeat) down('Space'); } }); document.addEventListener('keyup', (e) => { if(e.code === 'Space') up('Space'); }); $('pause').addEventListener('click', kit.pause);
  if(DEBUG) window.GAME = { kit, get sim(){ return sim; }, get held(){ return held; }, set speed(v){ speed = v; }, set auto(v){ auto = v; }, set until(v){ until = v; }, kill(){ sim.started = true; sim.needles.forEach((e) => { e.x += 9999; }); sim.y = C.bottom - 4; sim.vy = 200; } };
  kit.run();
})();
