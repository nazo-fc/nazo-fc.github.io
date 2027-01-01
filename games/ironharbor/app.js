/* IRON HARBOR の画面側。盤面を描き、操作を命令にして core.js に渡す */
(() => {
  const K = HarborCore, D = K.D, Art = HarborArt, $ = (q) => document.querySelector(q), app = $('#app'), ranking = $('#ranking'), dialog = $('#dialog');
  const { TW, TH, ROW, half } = Art, params = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const num = (n) => n.toLocaleString('en-US'), c$ = (n) => `${num(n)}C`, esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  /* ---------- 保存 ---------- */
  const KEY = 'ironHarbor', AUTO = `${KEY}.save`, SLOTS = [1, 2, 3].map((n) => `${KEY}.slot${n}`);
  let works = true;
  const get = (k) => { try{ return localStorage.getItem(k); }catch{ works = false; return null; } };
  const put = (k, v) => { try{ localStorage.setItem(k, v); works = true; return true; }catch{ works = false; return false; } };
  const drop = (k) => { try{ localStorage.removeItem(k); }catch{ works = false; } };
  const parse = (t) => { try{ return JSON.parse(t); }catch{ return null; } };
  const load = (k) => { const t = get(k); if(!t) return { state: 'none' }; const g = parse(t); return K.check(g) ? { state: 'broken' } : { state: 'ok', g }; };
  const prefs = { volume: 0.6, speed: 260, taught: false, level: 'normal', map: 'A', wins: {} };
  { const p = parse(get(KEY)); if(p && typeof p === 'object') for(const k of Object.keys(prefs)) if(typeof p[k] === typeof prefs[k] && p[k] !== null) prefs[k] = p[k]; }
  if(!(prefs.volume >= 0 && prefs.volume <= 1)) prefs.volume = 0.6;
  if(![520, 260, 90, 0].includes(prefs.speed)) prefs.speed = 260;
  if(!Object.hasOwn(D.level, prefs.level)) prefs.level = 'normal';
  if(!K.MAPS.some((m) => m.id === prefs.map)) prefs.map = 'A';
  const savePrefs = () => put(KEY, JSON.stringify(prefs)), save = () => put(AUTO, JSON.stringify(G));

  const audio = KitAudio(() => prefs.volume, {
    tap: (t) => t(880, 990, 0.04, 'square', 0.12), move: (t) => [0, 0.06, 0.12].forEach((d) => t(180, 150, 0.05, 'square', 0.14, d)), hit: (t) => { t(320, 60, 0.18, 'sawtooth', 0.3); t(120, 40, 0.22, 'square', 0.2, 0.03); }, boom: (t) => { t(260, 30, 0.45, 'sawtooth', 0.35); t(90, 25, 0.5, 'square', 0.25, 0.05); },
    cash: (t) => [988, 1319].forEach((f, i) => t(f, f, 0.09, 'square', 0.16, i * 0.08)), take: (t) => [523, 659, 784, 1047].forEach((f, i) => t(f, f, 0.1, 'square', 0.16, i * 0.08)), cap: (t) => t(440, 660, 0.12, 'triangle', 0.25), turn: (t) => [659, 880].forEach((f, i) => t(f, f, 0.12, 'triangle', 0.28, i * 0.1)), no: (t) => t(200, 160, 0.1, 'square', 0.14),
    win: (t) => [523, 523, 523, 698, 880, 1047].forEach((f, i) => t(f, f, 0.16, 'square', 0.18, i * 0.13)), lose: (t) => [392, 349, 294, 196].forEach((f, i) => t(f, f * 0.97, 0.26, 'triangle', 0.28, i * 0.22))
  });

  /* ---------- 状態 ---------- */
  let G = null, screen = 'title', sel = null, ask = null, undo = null, supply = false, timer = 0, notice = '', cursor = null, lastSlot = null;
  const mine = () => G && screen === 'war' && G.phase === 'PLAY' && !G.sides[G.turn].cpu;
  const picked = () => sel && sel.id ? K.byId(G, sel.id) : null, cellOf = (u) => K.at(G, u.q, u.r);
  const idle = () => K.army(G, 0).filter((u) => !u.acted);
  const makers = () => K.facilities(G, 0).filter((c) => D.facility[c.f].makes && Object.keys(D.unit).some((unit) => !K.refuse(G, { type: 'PRODUCE', q: c.q, r: c.r, unit })));

  function act(cmd){
    const before = JSON.stringify(G), r = K.apply(G, cmd);
    if(r.error){ say(r.error); audio.sound('no'); return r; }
    undo = cmd.type === 'MOVE' ? before : null; ask = null; show(cmd, r, prefs.speed || 90); settle(); return r;
  }
  function settle(){
    save(); if(G.phase === 'OVER'){ render(); clearTimeout(timer); timer = setTimeout(over, calm.matches ? 200 : 1100); return; }
    render(); schedule();
  }
  function schedule(){
    clearTimeout(timer); if(!G || screen !== 'war' || G.phase !== 'PLAY' || !G.sides[G.turn].cpu || dialog.open || document.hidden) return;
    timer = setTimeout(() => {
      if(!prefs.speed){ const end = performance.now() + 30; while(G.phase === 'PLAY' && G.sides[G.turn].cpu && performance.now() < end) K.cpuStep(G); }
      else{ const done = K.cpuStep(G); let wait = 0; for(const { cmd, r } of done){ show(cmd, r, prefs.speed, wait); if(cmd.type === 'MOVE') wait = prefs.speed; } }
      if(mine()) begin(); settle();
    }, prefs.speed ? prefs.speed * (busy() ? 2 : 1) : 0);
  }
  function begin(){ sel = ask = undo = null; audio.sound('turn'); say(`第${G.round}ラウンド 琥珀軍のターン`); }

  /* ---------- 動き ---------- */
  const slides = new Map(); let floats = [];
  const busy = () => slides.size > 0 || floats.length > 0;
  const float = (q, r, text, color, delay = 0, boom = false) => floats.push({ q, r, text, color, boom, at: performance.now() + delay, life: 900 });
  function show(cmd, r, speed, delay = 0){
    const t = performance.now() + delay, u = cmd.id === undefined ? null : K.byId(G, cmd.id);
    if(cmd.type === 'MOVE' && u){ if(!calm.matches) slides.set(u.id, { path: r.path, at: t, life: Math.max(120, speed) }); audio.sound('move'); look(u); }
    if(cmd.type === 'ATTACK'){ float(r.target.q, r.target.r, `-${r.hit}`, '#ffe14a', delay, r.killed); if(r.back) float(r.from.q, r.from.r, `-${r.back}`, '#ff9a86', delay + 180, r.died); audio.sound(r.killed || r.died ? 'boom' : 'hit'); look(r.target); }
    if(cmd.type === 'CAPTURE' && u){ float(u.q, u.r, r.taken ? '占領！' : `${r.progress}%`, '#fff', delay); audio.sound(r.taken ? 'take' : 'cap'); look(u); }
    if(cmd.type === 'REPAIR'){ const b = K.byId(G, cmd.target); float(b.q, b.r, '修理', '#a8ffb0', delay); audio.sound('cap'); }
    if(cmd.type === 'PRODUCE' || cmd.type === 'UPGRADE'){ float(cmd.q, cmd.r, cmd.type === 'PRODUCE' ? '生産' : 'Lv UP', '#ffe14a', delay); audio.sound('cash'); }
    paint();
  }
  const spot = (q, r) => ({ x: (q + r / 2) * TW + TW / 2, y: r * ROW + TH / 2 });
  function where(u, now){ // すべり中の部隊の位置
    const s = slides.get(u.id); if(!s) return spot(u.q, u.r);
    const t = Math.max(0, Math.min(1, (now - s.at) / s.life)) * (s.path.length - 1), i = Math.min(s.path.length - 2, Math.floor(t)), a = spot(s.path[i].q, s.path[i].r), b = spot(s.path[i + 1].q, s.path[i + 1].r), k = t - i;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  /* ---------- 地図 ---------- */
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), cam = { x: 0, y: 0, z: 2 };
  canvas.tabIndex = 0; canvas.setAttribute('aria-label', '作戦地図。矢印キーでマスを選び、Zで決定'); canvas.setAttribute('role', 'application');
  let view = { w: 1, h: 1, d: 1 }, land = null, frame = 0, board = null;
  const world = () => ({ w: (G.w + (G.h - 1) / 2) * TW, h: (G.h - 1) * ROW + TH });
  const fit = () => { const w = world(); return Math.min(view.w / (w.w + 16), view.h / (w.h + 16)); };
  const limits = () => [Math.min(fit(), 1.9), 5];
  function clamp(){
    const w = world(), [lo, hi] = limits(); cam.z = Math.max(lo, Math.min(hi, cam.z));
    for(const [a, size, room] of [['x', w.w, view.w], ['y', w.h, view.h]]){ const see = room / cam.z, pad = 20; cam[a] = see >= size + 14 ? size / 2 : Math.max(see / 2 - pad, Math.min(size + pad - see / 2, cam[a])); }
  }
  function resize(){
    const box = canvas.parentElement; if(!box || !G) return; const w = box.clientWidth, h = box.clientHeight, d = Math.min(3, window.devicePixelRatio || 1);
    if(w !== view.w || h !== view.h || d !== view.d || canvas.width !== Math.round(w * d)){ view = { w, h, d }; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); } clamp(); paint();
  }
  const watcher = new ResizeObserver(resize);
  function home(){ const hq = G.cells.find((c) => c.f === 'hq' && c.owner === 0) || G.cells[0], p = spot(hq.q, hq.r); cam.z = Math.max(fit(), 1.9); cam.x = p.x; cam.y = p.y; clamp(); }
  function look(c){ // 画面の外なら寄せる
    const p = spot(c.q, c.r), mx = Math.max(0, view.w / cam.z / 2 - 40), my = Math.max(0, view.h / cam.z / 2 - 40);
    cam.x = Math.max(p.x - mx, Math.min(p.x + mx, cam.x)); cam.y = Math.max(p.y - my, Math.min(p.y + my, cam.y)); clamp();
  }
  function zoom(k, px = view.w / 2, py = view.h / 2){ const wx = cam.x + (px - view.w / 2) / cam.z, wy = cam.y + (py - view.h / 2) / cam.z; cam.z *= k; clamp(); cam.x = wx - (px - view.w / 2) / cam.z; cam.y = wy - (py - view.h / 2) / cam.z; clamp(); paint(); }
  function cellAt(px, py){
    const x = cam.x + (px - view.w / 2) / cam.z, y = cam.y + (py - view.h / 2) / cam.z, r0 = Math.floor(y / ROW);
    for(const r of [r0, r0 - 1]){ const q = Math.floor(x / TW - r / 2), dx = Math.abs(x - (q + r / 2) * TW - TW / 2), dy = Math.floor(y - r * ROW); if(K.at(G, q, r) && dy >= 0 && dy < TH && dx <= half(dy)) return K.at(G, q, r); }
    return null;
  }
  function ground(){ // 地形は変わらないので1枚にしておく
    if(land && board === G.mapId) return land; const w = world(); land = document.createElement('canvas'); land.width = Math.ceil(w.w); land.height = w.h; board = G.mapId; const l = land.getContext('2d');
    for(const c of G.cells) l.drawImage(Art.tile(c.t, c.q, c.r), (c.q + c.r / 2) * TW, c.r * ROW);
    for(const c of G.cells) if(c.t === 'road') for(const d of K.around(G, c)) if(d.t === 'road' || d.t === 'bridge'){ const a = spot(c.q, c.r), b = spot(d.q, d.r); l.strokeStyle = '#e8d8a8'; l.lineWidth = 6; l.beginPath(); l.moveTo(a.x, a.y); l.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2); l.stroke(); l.fillStyle = '#e8d8a8'; l.fillRect(a.x - 3, a.y - 3, 6, 6); }
    return land;
  }
  function hex(c, inset = 1){ const { x, y } = spot(c.q, c.r), a = TW / 2 - inset, b = TH / 2 - inset; g.beginPath(); [[0, -b], [a, -b / 2], [a, b / 2], [0, b], [-a, b / 2], [-a, -b / 2]].forEach(([dx, dy], i) => g[i ? 'lineTo' : 'moveTo'](x + dx, y + dy)); g.closePath(); }
  function paint(){ if(!frame) frame = requestAnimationFrame(draw); }
  function draw(now){
    frame = 0; if(!G || screen !== 'war' || !canvas.isConnected) return;
    for(const [id, s] of slides) if(now > s.at + s.life || !K.byId(G, id)) slides.delete(id); floats = floats.filter((f) => now < f.at + f.life);
    const { d } = view; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f3068'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#123a78'; for(let y = 0; y < canvas.height; y += 32 * d) for(let x = (y / 32 / d % 2) * 16 * d; x < canvas.width; x += 32 * d) g.fillRect(x, y, 16 * d, 2 * d);
    const z = cam.z * d, ox = Math.round(canvas.width / 2 - cam.x * z), oy = Math.round(canvas.height / 2 - cam.y * z); g.setTransform(z, 0, 0, z, ox, oy); g.imageSmoothingEnabled = false; g.drawImage(ground(), 0, 0);
    g.lineWidth = 1 / 3; g.strokeStyle = 'rgba(10,20,50,.35)'; for(const c of G.cells){ hex(c, 0); g.stroke(); }
    const u = picked(), my = mine() && u && u.side === 0, todo = my ? K.actionsOf(G, u) : null;
    if(supply){ const f = K.forecast(G, 0), all = new Set([...f.net.reach.land, ...f.net.reach.sea, ...f.net.reach.air]); for(const c of G.cells) if(!all.has(c)){ hex(c, 0); g.fillStyle = 'rgba(10,14,40,.62)'; g.fill(); }else{ g.fillStyle = 'rgba(255,240,120,.9)'; const p = spot(c.q, c.r); g.fillRect(p.x - 1, p.y + 10, 2, 2); } }
    if(u && !(my && u.moved)){ // 移動候補は青い面と白い点、敵の届く範囲は赤い縁
      for(const [key, v] of K.reachable(G, u)){ if(!v.stop || (key === u.r * G.w + u.q)) continue; if(my && (u.acted || ask)) break; const c = G.cells[key], p = spot(c.q, c.r); hex(c, 1.5); if(my){ g.fillStyle = 'rgba(40,90,255,.5)'; g.fill(); g.strokeStyle = '#d0e4ff'; g.lineWidth = 1; g.stroke(); g.fillStyle = '#fff'; g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }else if(u.side === 1){ g.strokeStyle = '#ff4030'; g.lineWidth = 1; g.stroke(); } }
    }
    for(const c of G.cells) if(c.f){ const p = spot(c.q, c.r), b = Art.build(c.f, c.owner); g.drawImage(b, Math.round(p.x - b.width / 2), Math.round(p.y - b.height / 2 - 2)); for(let i = 1; i < c.lv; i++){ g.fillStyle = Retro.INK; g.fillRect(p.x + 3 + i * 3, p.y - 12, 3, 4); g.fillStyle = '#ffe14a'; g.fillRect(p.x + 3.5 + i * 3, p.y - 11, 2, 2); } }
    if(my && todo.capture){ hex(cellOf(u), 1); g.setLineDash([3, 2]); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
    for(const c of G.cells) if(c.cap){ const p = spot(c.q, c.r); g.fillStyle = Retro.INK; g.fillRect(p.x - 9, p.y - 14, 18, 4); g.fillStyle = '#fff'; g.fillRect(p.x - 8, p.y - 13, 16 * Math.min(1, c.cap / 100), 2); }
    const short = supply ? new Set(K.forecast(G, 0).short) : null;
    for(const e of [...G.units].sort((a, b) => a.r - b.r)){
      const p = where(e, now), s = Art.unit(e.type, e.side), low = e.short || (short && short.has(e.id)), fac = cellOf(e).f ? 3 : 0, y = p.y + fac;
      g.fillStyle = 'rgba(10,14,40,.45)'; if(e.side === 0){ g.beginPath(); g.ellipse(p.x, y + 7, 10, 3.5, 0, 0, 7); g.fill(); }else{ g.beginPath(); g.moveTo(p.x - 11, y + 7); g.lineTo(p.x, y + 3); g.lineTo(p.x + 11, y + 7); g.lineTo(p.x, y + 11); g.fill(); }
      if(e.acted && e.side === G.turn) g.globalAlpha = 0.55; g.drawImage(s, Math.round(p.x - s.width / 2), Math.round(y - 9 + (D.unit[e.type].cat === 'A' ? -2 : 0))); g.globalAlpha = 1;
      g.fillStyle = Retro.INK; g.fillRect(p.x - 8, y + 8, 16, 4); g.fillStyle = e.hp > 60 ? '#58e060' : e.hp > 30 ? '#ffd21a' : '#ff5040'; g.fillRect(p.x - 7, y + 9, 14 * e.hp / 100, 2);
      if(low){ g.fillStyle = '#fff'; g.fillRect(p.x + 5, y - 11, 6, 7); g.fillStyle = '#d8203a'; g.fillRect(p.x + 7, y - 10, 2, 3); g.fillRect(p.x + 7, y - 6, 2, 1); } if(e.prio){ g.fillStyle = Retro.INK; g.fillRect(p.x - 11, y - 11, 5, 5); g.fillStyle = '#ffe14a'; g.fillRect(p.x - 10, y - 10, 3, 3); }
    }
    for(const [list, color] of todo ? [[todo.targets, '#ff8a20'], [todo.mend, '#58ff78']] : []) for(const b of list){ hex(cellOf(b), 1); g.strokeStyle = color; g.lineWidth = 2; g.stroke(); const p = spot(b.q, b.r); g.fillStyle = color; for(const [dx, dy] of [[0, -11], [0, 8], [-10, -1], [8, -1]]) g.fillRect(p.x + dx - 1, p.y + dy, 2 + (dx ? 2 : 0), 2 + (dx ? 0 : 2)); }
    for(const [c, color] of [[sel && (u ? cellOf(u) : K.at(G, sel.q, sel.r)), '#ffe14a'], [cursor, '#fff'], [ask && ask.target && cellOf(K.byId(G, ask.target)), '#ff3020']]) if(c){ hex(c, 0.5); g.strokeStyle = Retro.INK; g.lineWidth = 3; g.stroke(); g.strokeStyle = color; g.lineWidth = 1.5; g.stroke(); }
    for(const f of floats){ const t = (now - f.at) / f.life; if(t < 0) continue; const p = spot(f.q, f.r); if(f.boom && t < 0.5) for(let i = 0; i < 8; i++){ const a = i * 0.785, k = 4 + t * 26; g.fillStyle = ['#ff5020', '#ffd21a', '#fff'][i % 3]; g.fillRect(p.x + Math.cos(a) * k - 2, p.y + Math.sin(a) * k - 2, 4, 4); } Retro.text(g, f.text, p.x, p.y - 4 - t * 10, 11, f.color, 'center'); }
    if(busy()) paint();
  }

  /* ---------- 操作 ---------- */
  function tap(c){
    cursor = null; if(!c){ sel = ask = null; render(); return; } audio.sound('tap');
    const u = picked(), on = K.unitAt(G, c.q, c.r);
    if(mine() && u && u.side === 0){
      const todo = K.actionsOf(G, u);
      if(on && todo.targets.includes(on)){ ask = { type: 'ATTACK', target: on.id }; render(); return; }
      if(on && todo.mend.includes(on)){ ask = { type: 'REPAIR', target: on.id }; render(); return; }
      if(!on && !u.moved && !u.acted && !ask){ const m = K.reachable(G, u).get(c.r * G.w + c.q); if(m && m.stop){ act({ type: 'MOVE', id: u.id, q: c.q, r: c.r }); return; } }
    }
    ask = null; sel = on && !(u === on && c.f) ? { id: on.id } : { q: c.q, r: c.r }; render(); // 同じ部隊をもう一度で、足もとの施設
  }
  function next(){ const list = idle(); if(!mine() || !list.length){ say('未行動の部隊はいません'); return; } const i = list.findIndex((u) => sel && u.id === sel.id), u = list[(i + 1) % list.length]; sel = { id: u.id }; ask = null; cursor = null; look(u); audio.sound('tap'); render(); }
  function cancel(){ if(ask) ask = null; else if(undo) return back(); else sel = cursor = null; render(); }
  function back(){ if(!undo) return; G = JSON.parse(undo); undo = null; slides.clear(); save(); render(); }
  const fingers = new Map(); let drag = null;
  canvas.addEventListener('pointerdown', (e) => { audio.unlock(); canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); drag = fingers.size === 1 ? { x: e.offsetX, y: e.offsetY, moved: false } : { moved: true }; });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId); if(!p || !G) return; const now = { x: e.offsetX, y: e.offsetY };
    if(fingers.size === 2){ const o = [...fingers].find(([k]) => k !== e.pointerId)[1], was = Math.hypot(p.x - o.x, p.y - o.y), is = Math.hypot(now.x - o.x, now.y - o.y); cam.x -= (now.x - p.x) / 2 / cam.z; cam.y -= (now.y - p.y) / 2 / cam.z; if(was > 8) zoom(is / was, (now.x + o.x) / 2, (now.y + o.y) / 2); }
    else if(drag){ if(!drag.moved && Math.hypot(now.x - drag.x, now.y - drag.y) < 9) return; drag.moved = true; cam.x -= (now.x - p.x) / cam.z; cam.y -= (now.y - p.y) / cam.z; clamp(); paint(); }
    fingers.set(e.pointerId, now);
  });
  const lift = (e) => { const was = fingers.delete(e.pointerId); if(was && e.type === 'pointerup' && drag && !drag.moved && !fingers.size && G) tap(cellAt(e.offsetX, e.offsetY)); if(!fingers.size) drag = null; };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.offsetX, e.offsetY); }, { passive: false });
  addEventListener('keydown', (e) => {
    if(screen !== 'war' || dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,select')) return; const key = e.key;
    if(key === 'Escape') cancel(); else if(key === ' ') next(); else if(key === '+' || key === '=' || key === ';') zoom(1.25); else if(key === '-') zoom(0.8);
    else if(key === 'Enter'){ if(e.target.matches('button,a')) return; if(mine()) open('end'); }
    else if(key.startsWith('Arrow')){ const u = picked(), c = cursor || (u ? cellOf(u) : sel ? K.at(G, sel.q, sel.r) : G.cells.find((a) => a.f === 'hq' && a.owner === 0)) || G.cells[0], [q, r] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: c.r % 2 ? [-1, 1] : [0, 1], ArrowUp: c.r % 2 ? [0, -1] : [1, -1] }[key] || [0, 0]; cursor = K.at(G, c.q + q, c.r + r) || c; look(cursor); paint(); }
    else if(key === 'z' || key === 'Z'){ const c = cursor; if(c){ tap(c); cursor = c; paint(); } } else return;
    e.preventDefault();
  });

  /* ---------- 戦場の部品 ---------- */
  const btn = (act, text, more = '', cls = '') => `<button type="button" data-do="${act}" ${more} class="${cls}">${text}</button>`;
  const icon = (src, scale = 2, cls = 'chara') => `<img class="${cls}" src="${src.toDataURL()}" width="${src.width * scale}" height="${src.height * scale}" alt="" />`;
  const stat = (pairs) => `<dl class="stat">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const reach = (d) => d.range[0] === d.range[1] ? d.range[0] : d.range.join('〜');
  const good = (d) => { const w = Object.entries(d.vs).filter(([, v]) => v >= 1).map(([k]) => D.category[k]), n = Object.entries(d.vs).filter(([, v]) => !v).map(([k]) => D.category[k]); return `${w.length ? `◎${w.join('・')}` : ''}${n.length ? ` ×${n.join('・')}` : ''}`; };
  const land$ = (c) => { const t = D.terrain[c.t], cost = Object.entries(t.cost).map(([k, v]) => `${D.category[k]}${v || '×'}`).join(' '); return `<p>${t.name}${c.f ? `（${D.facility[c.f].name} Lv${c.lv}）` : ''} 防御+${Math.min(D.maxDef, t.def + (c.f ? D.facilityDef : 0))}%</p><p class="dim">移動 ${cost}</p>`; };
  function unitPanel(u){
    const d = K.def(u), c = cellOf(u), my = u.side === 0, todo = mine() && my ? K.actionsOf(G, u) : null, low = u.short;
    const head = `<h3>${d.name}（${D.side[u.side].name}）</h3><div class="face">${icon(Art.unit(u.type, u.side))}<div><p>HP <b>${u.hp}</b>/100 ${low ? '<span class="warn">補給不足</span>' : ''}</p><p class="dim">${d.role}</p></div></div>`;
    if(ask && ask.type === 'ATTACK'){
      const b = K.byId(G, ask.target), p = K.preview(G, u, b), span = (l) => { const [a, z] = [...l].sort((x, y) => x - y); return a === z ? a : `${a}〜${z}`; };
      return `<h3>戦闘予測</h3><p>${d.name} → <b>${K.def(b).name}</b></p>${stat([['ダメージ', span(p.hit)], ['敵HP', `${b.hp}→${span(p.left)}`], ['反撃', p.back[1] ? span(p.back) : 'なし'], ['自分HP', `${u.hp}→${span(p.mine)}`]])}${p.kill === 'sure' ? '<p class="good">必ず撃破！</p>' : p.kill === 'maybe' ? '<p class="good">撃破できるかも</p>' : ''}<p class="dim">相手の防御 +${Math.round(K.cover(G, b) * 100)}%</p><div class="row">${btn('attack', '攻撃する', '', 'main')}${btn('cancel', 'やめる')}</div>`;
    }
    if(ask && ask.type === 'REPAIR'){ const b = K.byId(G, ask.target); return `<h3>修理</h3><p>${K.def(b).name} HP ${b.hp} → <b>${Math.min(100, b.hp + D.mend.hp)}</b></p><p>費用 ${c$(D.mend.cost)}</p><div class="row">${btn('mend', '修理する', '', 'main')}${btn('cancel', 'やめる')}</div>`; }
    let help = ''; if(todo && !u.acted) help = [!u.moved ? '青いマスへ移動' : '', todo.targets.length ? 'オレンジの敵をタップで攻撃' : u.moved && d.still ? '動いたので撃てない' : '', todo.mend.length ? '緑の味方を修理' : ''].filter(Boolean).join('。');
    const gain = todo && todo.capture ? Math.min(100, (c.capBy === u.id ? c.cap : 0) + Math.ceil(D.capture.rate * u.hp / 100)) : 0;
    return `${head}${help ? `<p class="good">${help}</p>` : ''}${todo ? `<div class="row">${todo.capture ? btn('capture', gain >= 100 ? '占領する！' : `占領 ${gain}%`, '', 'main') : ''}${undo ? btn('undo', '移動を戻す') : ''}${u.acted ? '<span class="dim">行動済み</span>' : btn('wait', '待機')}${btn('prio', `優先補給${u.prio ? '★' : ''}`, `aria-pressed="${u.prio}"`, u.prio ? 'on' : '')}${c.f ? btn('under', '施設を見る') : ''}</div>` : ''}${stat([['攻撃', d.attack], ['防御', d.def], ['移動', K.power(u)], ['射程', reach(d)], ['補給', d.supply], ['相性', good(d)]])}${land$(c)}`;
  }
  function cellPanel(c){
    if(!c.f) return `<h3>${D.terrain[c.t].name}</h3>${land$(c)}`;
    const f = D.facility[c.f], my = mine() && c.owner === 0, own = c.owner < 0 ? '中立' : D.side[c.owner].name;
    if(ask && ask.type === 'PRODUCE'){ const d = D.unit[ask.unit], now = K.forecast(G, 0); return `<h3>生産の確認</h3><div class="face">${icon(Art.unit(ask.unit, 0))}<div><p><b>${d.name}</b> ${c$(d.cost)}</p><p class="dim">${d.role}</p></div></div>${stat([['攻撃', d.attack], ['防御', d.def], ['移動', d.move], ['射程', reach(d)], ['補給', d.supply], ['相性', good(d)]])}<p>残り ${c$(G.sides[0].credits - d.cost)}、補給 ${now.need + d.supply}/${now.capacity}${now.need + d.supply > now.capacity ? ' <span class="warn">容量オーバー</span>' : ''}</p><p class="dim">次のターンから動けます</p><div class="row">${btn('make', '生産する', '', 'main')}${btn('cancel', 'やめる')}</div>`; }
    if(ask && ask.type === 'UPGRADE'){ const cost = D.upgrade[c.lv], g1 = f.grow; return `<h3>投資の確認</h3><p>${f.name} Lv${c.lv} → <b>Lv${c.lv + 1}</b></p><p>費用 ${c$(cost)}（残り ${c$(G.sides[0].credits - cost)}）</p>${g1.income ? `<p>収入 ${K.incomeOf(c)} → <b>${K.incomeOf(c) + g1.income}C</b></p><p>元が取れるまで約${Math.ceil(cost / g1.income)}ラウンド（残り${G.limit - G.round}）</p>` : `<p>補給容量 ${K.capacityOf(c)} → <b>${K.capacityOf(c) + g1.capacity}</b></p>`}<div class="row">${btn('invest', '投資する', '', 'main')}${btn('cancel', 'やめる')}</div>`; }
    const linked = c.owner < 0 ? '' : c.owner === 0 && !K.forecast(G, 0).net.linked.has(c) ? '<span class="warn">孤立中（収入半分）</span>' : '';
    const list = my && f.makes ? `<div class="made">${Object.entries(D.unit).filter(([, d]) => f.makes.includes(d.cat)).map(([unit, d]) => { const no = K.refuse(G, { type: 'PRODUCE', q: c.q, r: c.r, unit }); return `<button type="button" data-do="askmake" data-v="${unit}" ${no ? 'disabled' : ''}>${icon(Art.unit(unit, 0))}<span>${d.name}</span><span>${c$(d.cost)}</span><small>${no || d.role}</small></button>`; }).join('')}</div>` : '';
    const no = my && f.grow ? K.refuse(G, { type: 'UPGRADE', q: c.q, r: c.r }) : '';
    return `<h3>${f.name}（${own}）</h3><div class="face">${icon(Art.build(c.f, c.owner))}<div><p>Lv${c.lv} 収入${K.incomeOf(c)}C${K.capacityOf(c) ? ` 補給+${K.capacityOf(c)}` : ''}</p><p class="dim">${f.note}</p></div></div>${linked}${c.cap ? `<p class="warn">占領されかけ ${c.cap}%</p>` : ''}${my && f.grow ? btn('askup', c.lv >= 3 ? '最大レベル' : `投資 ${c$(D.upgrade[c.lv])}`, no ? 'disabled' : '') + (no ? `<p class="dim">${no}</p>` : '') : ''}${list || land$(c)}`;
  }
  function panel(){
    if(G.phase === 'OVER') return '<h3>作戦終了</h3><p>戦果を集計中…</p>';
    if(G.sides[G.turn].cpu) return `<h3>青緑軍のターン</h3><p>敵が作戦を進めています<span class="tap">…</span></p><div class="row">${btn('skip', 'とばす')}</div>`;
    const u = picked(), c = u ? null : sel && !sel.id && K.at(G, sel.q, sel.r);
    if(u) return unitPanel(u); if(c) return cellPanel(c);
    const n = idle().length, m = makers().length;
    return `<h3>提督の机</h3><div class="face">${icon(Art.admiral, 1.5)}<p>${n ? `動ける部隊が<b>${n}</b>つ。地図の部隊をタップだ！` : m ? `まだ買える。施設をタップして部隊を作れ！` : 'やることはやった。ターン終了だ！'}</p></div><div class="row">${btn('next', '次の部隊', n ? '' : 'disabled')}${btn('end', 'ターン終了', '', n ? '' : 'main')}</div>`;
  }
  const lines = (n) => G.log.filter((l) => l.kind !== 'end').slice(-n).reverse().map((l) => `<p>R${l.round} ${D.side[l.side].name.slice(0, -1)} ${esc(l.text)}</p>`).join('');
  function war(){
    if(!canvas.isConnected || !$('.map')){
      app.className = 'war'; app.innerHTML = `<div class="bar"></div><div class="map"><p class="goal"></p><div class="zoom">${btn('supply', '補給', 'aria-pressed="false"')}${btn('out', '−', 'aria-label="縮小"')}${btn('in', '＋', 'aria-label="拡大"')}</div><p class="tick" role="status"></p></div><div class="side"><div class="panel"></div><div class="log"></div></div>`;
      $('.map').prepend(canvas); view = { w: 1, h: 1, d: 1 }; watcher.disconnect(); watcher.observe($('.map')); resize(); home();
    }
    const s = G.sides[0], f = K.forecast(G, 0), on = mine(), active = document.activeElement, mark = active && active.dataset && active.dataset.do;
    $('.bar').innerHTML = `<b>R${G.round}/${G.limit}</b><span>${D.side[G.turn].name}</span><span><b>${c$(s.credits)}</b>（次+${num(f.income)}）</span><span class="${f.need > f.capacity ? 'low' : ''}">補給${f.need}/${f.capacity}</span><div class="tools">${btn('next', '次の部隊', on && idle().length ? '' : 'disabled')}${btn('end', 'ターン終了', on ? '' : 'disabled')}${btn('menu', 'メニュー')}</div>`;
    $('.goal').textContent = supply ? '暗いマスは補給が届かない。赤い！は次に補給不足' : `敵の指令所を占領しろ（${G.limit}Rまで）`;
    const sb = $('.zoom [data-do=supply]'); sb.setAttribute('aria-pressed', supply); sb.classList.toggle('on', supply);
    $('.panel').innerHTML = panel() + (works ? '' : '<p class="warn">このブラウザでは保存できません</p>'); $('.log').innerHTML = `${lines(5)}`; $('.tick').textContent = notice;
    if(mark && !document.activeElement.dataset.do){ const b = [...app.querySelectorAll(`[data-do="${mark}"]`)].find((e) => !e.disabled); if(b) b.focus({ preventScroll: true }); }
    paint();
  }
  let quiet = 0; function say(t){ notice = t; clearTimeout(quiet); quiet = setTimeout(() => { notice = ''; const e = $('.tick'); if(e) e.textContent = ''; }, 2600); const e = $('.tick'); if(e) e.textContent = t; }

  /* ---------- ほかの画面 ---------- */
  const logo = '<h1 class="logo">IRON HARBOR</h1>';
  function title(){
    const s = load(AUTO); app.className = 'page title';
    app.innerHTML = `${icon(Art.admiral, 3, 'hero')}<div>${logo}<p>〜ヒゲ提督、港を買い占める〜</p></div>${s.state === 'broken' ? '<p class="sheet">自動保存のデータが壊れていて読めません。新しく始めるか、手動保存から選んでください。</p>' : ''}<div class="row mid">${s.state === 'ok' ? btn('resume', `続きから（${K.MAPS.find((m) => m.id === s.g.mapId).name} R${s.g.round}）`, '', 'main') : ''}${btn('setup', '作戦を選ぶ', '', s.state === 'ok' ? '' : 'main')}${btn('slots', 'ロード')}</div><div class="row mid">${btn('help', '遊びかた')}${btn('config', '設定')}${btn('rank', '歴代トップ10')}<a class="link" href="../../game.html">ゲーセンへ</a></div>`;
  }
  function setup(){
    app.className = 'page'; const list = (name, items) => `<div class="pick">${items.map(([v, head, text]) => `<label><input type="radio" name="${name}" value="${v}" ${prefs[name] === v ? 'checked' : ''} /><span><b>${head}</b><br /><span class="dim">${text}</span></span></label>`).join('')}</div>`;
    app.innerHTML = `<section class="sheet"><h2>作戦</h2>${list('map', K.MAPS.map((m) => [m.id, `${m.name}${prefs.wins[m.id] ? ` ★${prefs.wins[m.id]}勝` : ''}`, `${m.lead}（${m.w}×${m.h}、${m.rounds}ラウンド、${c$(m.credits)}）`]))}</section><section class="sheet"><h2>敵の強さ</h2>${list('level', [['easy', 'やさしい', 'たまにぼーっとする。ランキングには載らない'], ['normal', 'ふつう', '危ない場所を避け、投資もする'], ['hard', 'むずかしい', '狙いを集めて攻めてくる。得点1.5倍']])}</section><div class="row mid">${btn('start', '出撃！', '', 'main')}${btn('title', 'もどる')}</div>`;
  }
  function result(){
    const r = G.result, win = r.winner === 0, draw = r.winner < 0, why = { hq: win ? '敵の指令所を占領した' : '指令所を取られた', wiped: win ? '敵を全滅させた' : '部隊が全滅した', rounds: '時間切れ。拠点と部隊の点で判定' }[r.why], s = G.sides, n = K.score(G);
    const row = (k, f) => `<tr><th>${k}</th><td>${f(0)}</td><td>${f(1)}</td></tr>`;
    app.className = 'page done'; app.innerHTML = `<section class="sheet"><h2>${draw ? '引き分け' : win ? '大勝利！！' : '敗北…'}</h2><div class="face">${icon(Art.admiral, 2)}<div><p>${why}（第${r.round}ラウンド）</p><p>${win ? '「この港、ぜんぶ買った！」' : draw ? '「まあ、今日のところは休戦だ」' : '「ヒゲが泣いておる…もう一度だ」'}</p></div></div>${win ? `<p class="mid row">得点 <b class="big">${num(n)}</b></p>${n ? '' : '<p class="dim">「やさしい」はランキングに載りません</p>'}` : ''}<div class="scroll"><table><tr><th></th><th>琥珀軍</th><th>青緑軍</th></tr>${row('判定の点', (i) => r.points[i])}${row('施設', (i) => r.left[i].facilities)}${row('撃破', (i) => s[i].kills)}${row('損失', (i) => s[i].losses)}${row('占領', (i) => s[i].taken)}${row('使った資金', (i) => c$(s[i].spent))}</table></div></section><div class="row mid">${btn('again', 'もう一度', '', 'main')}${btn('setup', '作戦を選ぶ')}${btn('title', 'タイトル')}</div>`;
  }
  function render(){ ranking.hidden = screen !== 'result' && !(screen === 'title' && ranking.dataset.on); ({ title, setup, war, result })[screen](); }
  function go(name){ clearTimeout(timer); screen = name; sel = ask = undo = cursor = null; delete ranking.dataset.on; if(name !== 'war'){ watcher.disconnect(); slides.clear(); floats = []; } render(); scrollTo(0, 0); }
  function over(){
    if(!G || screen !== 'war') return; drop(AUTO); const win = G.result.winner === 0; if(win){ prefs.wins[G.mapId] = (prefs.wins[G.mapId] || 0) + 1; savePrefs(); } audio.sound(win ? 'win' : 'lose'); go('result');
    document.dispatchEvent(new CustomEvent('gameover', { detail: { score: K.score(G) } }));
  }
  function enter(g){ G = g; supply = false; slides.clear(); floats = []; document.dispatchEvent(new Event('gamestart')); app.innerHTML = ''; go('war'); save(); if(G.phase === 'OVER') over(); else if(!prefs.taught){ prefs.taught = true; savePrefs(); open('help'); } else schedule(); }
  const start = () => enter(K.newGame(prefs.map, prefs.level, Math.floor(Math.random() * 2 ** 31)));

  /* ---------- 窓 ---------- */
  const close = '<div class="row end"><button type="button" class="main" data-do="close">とじる</button></div>';
  const sheets = {
    end: () => { const n = idle().length, m = makers().length; return `<h2>ターン終了？</h2><p>${n ? `まだ動いていない部隊が<b>${n}</b>つあります。` : '全部隊が行動しました。'}${m ? `<br />部隊を作れる施設が<b>${m}</b>つあります。` : ''}</p><div class="row end">${btn('close', 'もどる')}${btn('endturn', 'ターン終了', '', 'main')}</div>`; },
    menu: () => `<h2>メニュー</h2><div class="pick">${btn('close', '作戦にもどる', '', 'main')}${btn('slots', 'セーブ／ロード')}${btn('log', '作戦の記録')}${btn('help', '遊びかた')}${btn('config', '設定')}${btn('title', '中断してタイトルへ')}</div><p class="dim">1手ごとに自動で保存しています。</p>`,
    slots: () => `<h2>セーブ／ロード</h2>${SLOTS.map((k, i) => { const s = load(k), text = s.state === 'ok' ? `${K.MAPS.find((m) => m.id === s.g.mapId).name} R${s.g.round} ${D.level[s.g.level].name}` : s.state === 'broken' ? '<span class="warn">壊れていて読めません</span>' : '空き'; return `<div class="set"><span>${i + 1}. ${text}</span><span class="row">${G && screen === 'war' && mine() ? btn('store', lastSlot === i ? '上書きする' : 'セーブ', `data-v="${i}"`) : ''}${btn('load', 'ロード', `data-v="${i}" ${s.state === 'ok' ? '' : 'disabled'}`)}</span></div>`; }).join('')}${works ? '' : '<p class="warn">このブラウザでは保存できません</p>'}${close}`,
    log: () => `<h2>作戦の記録</h2><div class="scroll">${lines(80) || 'まだない'}</div>${close}`,
    config: () => `<h2>設定</h2><label class="set">音量<input type="range" name="volume" min="0" max="1" step="0.1" value="${prefs.volume}" /></label><label class="set">敵の動き<select name="speed">${[[520, 'ゆっくり'], [260, 'ふつう'], [90, 'はやい'], [0, 'とばす']].map(([v, t]) => `<option value="${v}" ${prefs.speed === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${close}`,
    help: () => `<h2>遊びかた</h2><div class="face">${icon(Art.admiral, 1.5)}<p>「金で港を買い、部隊で守る。それが提督よ」</p></div><ul><li><b>勝ち方</b>: 歩兵で敵の指令所を占領する。全滅させるか、時間切れのときに拠点と部隊が多くても勝ち。</li><li><b>動かす</b>: 部隊をタップ → 青いマスへ移動 → オレンジの敵を攻撃。1ターンに移動1回と行動1回。</li><li><b>占領</b>: レンジャーと工兵隊が施設の上で「占領」。元気なら2ターンかかる。離れるとやり直し。</li><li><b>金</b>: 施設の数だけ毎ターン収入。住宅地区に投資すると増える。</li><li><b>作る</b>: 空いている指令所、陸軍工廠、飛行基地、港湾基地をタップ。</li><li><b>補給</b>: 部隊は補給を使う。足りないか、補給網から離れると、移動と攻撃が落ちる。工業地区を取って増やそう。「補給」ボタンで届く範囲が見える。</li><li><b>地形</b>: 山、丘、森にいると固い。自走砲と護衛艦は、動いたターンは撃てない。</li></ul><p class="dim">PC: Space 次の部隊、Enter ターン終了、Esc 取り消し、＋− 拡大縮小、矢印とZでマスを選ぶ</p>${close}`
  };
  function open(name){ clearTimeout(timer); if(name !== 'slots') lastSlot = null; dialog.innerHTML = `<div>${sheets[name]()}</div>`; if(!dialog.open) dialog.showModal(); dialog.scrollTop = 0; const b = dialog.querySelector('button.main'); if(b) b.focus({ preventScroll: true }); }
  dialog.addEventListener('close', () => { if(screen === 'war') schedule(); });
  document.addEventListener('visibilitychange', () => { if(document.hidden) clearTimeout(timer); else if(screen === 'war' && G && G.phase === 'OVER') over(); else schedule(); });
  addEventListener('change', (e) => { const { name, value } = e.target; if(name === 'map' || name === 'level') prefs[name] = value; else if(name === 'volume' || name === 'speed') prefs[name] = Number(value); else return; savePrefs(); audio.unlock(); audio.sound('tap'); });

  const command = (type, more = {}) => () => { const u = picked(); act({ type, ...(u ? { id: u.id } : { q: sel.q, r: sel.r }), ...more }); };
  const does = {
    title: () => { dialog.close(); go('title'); }, setup: () => go('setup'), start, again: start, help: () => open('help'), config: () => open('config'), slots: () => open('slots'), log: () => open('log'), menu: () => open('menu'), close: () => dialog.close(),
    resume: () => { const s = load(AUTO); s.state === 'ok' ? enter(s.g) : render(); }, rank: () => { ranking.dataset.on = ranking.hidden ? '1' : ''; render(); if(!ranking.hidden){ document.dispatchEvent(new Event('rankingopen')); ranking.scrollIntoView({ block: 'start' }); } },
    store: (v) => { if(load(SLOTS[v]).state !== 'none' && lastSlot !== v){ lastSlot = v; open('slots'); return; } put(SLOTS[v], JSON.stringify(G)); lastSlot = null; open('slots'); }, load: (v) => { const s = load(SLOTS[v]); if(s.state !== 'ok') return; dialog.close(); enter(s.g); },
    next, cancel, undo: back, end: () => { if(mine()) open('end'); }, endturn: () => { dialog.close(); if(mine()){ sel = null; act({ type: 'END_TURN' }); } }, supply: () => { supply = !supply; render(); }, in: () => zoom(1.25), out: () => zoom(0.8),
    skip: () => { clearTimeout(timer); while(G.phase === 'PLAY' && G.sides[G.turn].cpu) K.cpuStep(G); slides.clear(); floats = []; if(mine()) begin(); settle(); },
    attack: () => command('ATTACK', { target: ask.target })(), mend: () => command('REPAIR', { target: ask.target })(), capture: command('CAPTURE'), wait: command('WAIT'), prio: command('SET_PRIORITY'), under: () => { const u = picked(); sel = { q: u.q, r: u.r }; render(); },
    askmake: (v, raw) => { ask = { type: 'PRODUCE', unit: raw }; render(); }, askup: () => { ask = { type: 'UPGRADE' }; render(); }, make: () => command('PRODUCE', { unit: ask.unit })(), invest: command('UPGRADE')
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if(!b || b.disabled) return; audio.unlock(); audio.sound('tap'); does[b.dataset.do](Number(b.dataset.v), b.dataset.v); });

  if(params.has('debug')) window.harbor = { get G(){ return G; }, set(g){ enter(g); }, tapCell: (q, r) => { const p = spot(q, r), b = canvas.getBoundingClientRect(); return { x: b.left + view.w / 2 + (p.x - cam.x) * cam.z, y: b.top + view.h / 2 + (p.y - cam.y) * cam.z }; }, look: (q, r) => { look({ q, r }); paint(); }, cam, render, get screen(){ return screen; }, settle };
  render();
})();
