/* カマチャリ走
   前半: ゲームの計算だけ（画面に触らない）。後半: 描画と操作。
   距離の単位はドット。高さは上がプラス。1秒 = 60コマで固定。 */
const KamaRun = (() => {
  const GRAVITY = 0.28;
  const JUMP = 4.6;
  const JUMP2 = 4.1;
  const COYOTE = 5;  // 崖から出た直後でも普通のジャンプにする猶予
  const BUFFER = 6;  // 着地直前に押したジャンプを覚えておく時間
  const speedAt = (x) => Math.min(10, 2.4 * Math.exp(x / 6500)); // 進むほど加速が強くなる

  // コース。x が進むほど先を作り足す。
  function createCourse(rand = Math.random){
    const course = { ground: [], obstacles: [], balls: [] };
    let x = -200;
    let h = 20;
    const between = (a, b) => a + rand() * (b - a);
    const land = (length, to = h) => {
      course.ground.push({ a: x, b: x + length, ya: h, yb: to });
      x += length; h = to;
    };
    const obstacle = (at) => {
      const kind = ['cone', 'rock', 'tower'][Math.floor(rand() * 3)];
      const [w, tall] = { cone: [8, 10], rock: [14, 11], tower: [10, 19] }[kind];
      course.obstacles.push({ x: at, y: h, w, h: tall, kind });
    };
    const ball = (at, up) => course.balls.push({ x: at, y: h + up, got: false });
    land(620);

    function addFeature(){
      const v = speedAt(x);
      const hard = Math.min(1, x / 7000);
      const kinds = ['gap', 'gap', 'obstacle', 'obstacle', 'up', 'down', 'ramp'];
      if(hard > 0.15) kinds.push('island', 'double');
      const kind = kinds[Math.floor(rand() * kinds.length)];
      if(kind === 'gap'){
        const w = v * between(9, 17 + 14 * hard);
        if(rand() < 0.4) ball(x + w / 2, 38);
        x += w;
        h = Math.max(8, Math.min(70, h + Math.round(between(-14, 10) * hard)));
      }else if(kind === 'obstacle'){
        land(30); obstacle(x);
        if(rand() < 0.3) ball(x, 40);
      }else if(kind === 'double'){
        land(30); obstacle(x);
        land(v * between(48, 60)); obstacle(x);
      }else if(kind === 'up' && h < 50){
        h += Math.round(between(12, 24));
      }else if(kind === 'ramp' && h < 50){
        land(between(55, 90), h + Math.round(between(14, 26)));
        if(rand() < 0.5) ball(x + v * 12, 30);
        if(rand() < 0.5) x += v * between(8, 16);
        h = Math.max(8, h - Math.round(between(6, 22)));
      }else if(kind === 'island'){
        x += v * between(10, 18); land(v * between(26, 36)); x += v * between(10, 18);
      }else{
        h = Math.max(8, h - Math.round(between(12, 26)));
      }
      land(v * between(52 - 14 * hard, 84 - 24 * hard));
      if(rand() < 0.15) ball(x - 20, 12);
    }

    course.extend = (to) => { while(x < to) addFeature(); };
    course.forget = (before) => {
      course.ground = course.ground.filter((g) => g.b > before);
      course.obstacles = course.obstacles.filter((o) => o.x > before);
      course.balls = course.balls.filter((b) => b.x > before);
    };
    course.heightAt = (at) => {
      const g = course.ground.find((p) => at >= p.a && at < p.b);
      return g ? g.ya + (g.yb - g.ya) * (at - g.a) / (g.b - g.a) : null;
    };
    return course;
  }

  const start = () => ({ x: 0, y: 20, vy: 0, grounded: true, used: 0, air: 0, want: 0, dead: '', balls: 0, event: '' });

  // 1コマ進める。press はこのコマでジャンプが押されたか。
  function step(s, course, press){
    s.event = '';
    s.want = press ? BUFFER : Math.max(0, s.want - 1);
    if(!s.grounded && s.used === 0 && ++s.air > COYOTE) s.used = 1;
    if(s.want && s.used < 2){
      s.vy = s.used ? JUMP2 : JUMP;
      s.event = s.used ? 'jump2' : 'jump';
      s.used++; s.grounded = false; s.want = 0;
    }

    s.x += speedAt(s.x);
    course.extend(s.x + 500);
    const floor = course.heightAt(s.x);
    const front = course.heightAt(s.x + 6);
    if(s.grounded){
      if(floor !== null && floor > s.y - 4 && floor < s.y + 7){ s.vy = floor - s.y; s.y = floor; }
      else{ s.grounded = false; s.air = 0; s.vy = Math.max(0, Math.min(2.5, s.vy)); }
    }
    if(!s.grounded){
      s.vy -= GRAVITY;
      s.y += s.vy;
      if(floor !== null && s.y <= floor && s.y > floor - 14){
        s.y = floor; s.vy = 0; s.grounded = true; s.used = 0; s.air = 0;
      }
    }
    if(front !== null && s.y < front - 7) s.dead = 'wall';
    if(s.y < -50) s.dead = 'fall';
    for(const o of course.obstacles){
      if(Math.abs(o.x - s.x) < o.w / 2 + 6 && s.y < o.y + o.h - 2) s.dead = 'hit';
    }
    return s;
  }

  function collect(s, course){
    for(const b of course.balls){
      if(!b.got && Math.abs(b.x - s.x) < 13 && b.y > s.y - 5 && b.y < s.y + 38){ b.got = true; s.balls++; s.event = 'ball'; }
    }
  }

  const metres = (s) => Math.floor(s.x / 20);
  const score = (s) => metres(s) + s.balls * 10;
  return { createCourse, start, step, collect, metres, score };
})();

if(typeof module !== 'undefined') module.exports = KamaRun;
else (() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('screen');
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, BIKE_X = 40;
  const BEST = 'nazoKamachariBest';
  const load = () => { try{ return Number(localStorage.getItem(BEST)) || 0; }catch{ return 0; } };
  const save = (n) => { try{ localStorage.setItem(BEST, n); }catch{ /* 保存できない設定でも遊べる */ } };

  let mode = 'title'; // title → play → crash → over。途中で離れたら pause
  let course, bike, press = false, angle = 0, camera = 0, crashTime = 0, best = load(), sound = false, audio;

  /* ---------- 音 ---------- */
  function beep(from, to, time, type = 'square'){
    if(!sound) return;
    audio = audio || new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    v.gain.setValueAtTime(0.06, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + time);
    o.connect(v).connect(audio.destination);
    o.start(t); o.stop(t + time);
  }
  const sounds = {
    jump: () => beep(300, 620, 0.12), jump2: () => beep(450, 900, 0.12),
    ball: () => beep(900, 1500, 0.1), crash: () => beep(260, 40, 0.5, 'sawtooth')
  };

  /* ---------- ドットで描く道具 ---------- */
  const dot = (x, y, w = 1, h = 1) => g.fillRect(Math.round(x), Math.round(y), w, h);
  function line(x0, y0, x1, y1){
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for(let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  }
  function ring(x, y, r){
    const n = r * 8;
    for(let i = 0; i < n; i++) dot(x + r * Math.cos(i / n * 6.283), y + r * Math.sin(i / n * 6.283));
  }

  function disc(x, y, r){
    for(let i = -Math.floor(r); i <= r; i++){
      const half = Math.round(Math.sqrt(r * r - i * i));
      dot(Math.round(x) - half, Math.round(y) + i, half * 2 + 1, 1);
    }
  }

  function drawBike(px, py, turn, travel){
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (x, y) => [px + x * c - y * s, py - (x * s + y * c)];
    const draw = (color, ...points) => {
      g.fillStyle = color;
      for(let i = 1; i < points.length; i++) line(...at(...points[i - 1]), ...at(...points[i]));
    };
    const spin = -travel / 5;
    for(const wheel of [-8, 8]){
      g.fillStyle = '#fff';
      ring(...at(wheel, 5), 5);
      draw('#777', [wheel - 4 * Math.cos(spin), 5 - 4 * Math.sin(spin)], [wheel + 4 * Math.cos(spin), 5 + 4 * Math.sin(spin)]);
    }
    draw('#f33', [-8, 5], [-2, 5], [5, 13], [-4, 13], [-8, 5]);
    draw('#f33', [-2, 5], [-5, 16]);
    draw('#f33', [8, 5], [4, 17]);
    draw('#fff', [-8, 16], [-3, 16]);
    draw('#ff0', [4, 17], [8, 24], [6, 26], [1, 25]); // カマキリハンドル
    const turnPedal = -travel / 9;
    const pedal = [-2 + 3 * Math.cos(turnPedal), 5 + 3 * Math.sin(turnPedal)];
    draw('#6cf', [-5, 17], [pedal[0] / 2 + 1.5, 13], pedal);
    draw('#6cf', [-5, 17], [-4, 27]);
    draw('#6cf', [-4, 26], [-1, 22], [1, 25]);
    g.fillStyle = '#fc9';
    disc(...at(-3, 31), 3.4);
    draw('#fff', [-6, 33], [1, 33]);
  }

  function drawObstacle(o, x, y){
    if(o.kind === 'cone'){
      g.fillStyle = '#f80';
      for(let i = 0; i < 9; i++) dot(x - i / 3, y - 10 + i, 1 + Math.round(i * 2 / 3), 1);
      g.fillStyle = '#fff'; dot(x - 1, y - 6, 3, 2);
      g.fillStyle = '#f80'; dot(x - 4, y - 1, 9, 1);
    }else if(o.kind === 'rock'){
      g.fillStyle = '#999';
      [6, 9, 11, 12, 13, 14, 14, 14, 14, 14, 14].forEach((w, i) => dot(x - w / 2, y - 11 + i, w, 1));
      g.fillStyle = '#ccc'; dot(x - 3, y - 9, 3, 2);
    }else{
      g.fillStyle = '#c84';
      dot(x - 5, y - 9, 10, 9); dot(x - 5, y - 19, 10, 9);
      g.fillStyle = '#fd9'; dot(x - 5, y - 6, 10, 1); dot(x - 5, y - 16, 10, 1);
    }
  }

  function draw(){
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const left = bike.x - BIKE_X;
    const toY = (y) => H - 56 - (y - camera);
    g.fillStyle = '#556';
    for(let i = 0; i < 26; i++) dot(((i * 97 - left * 0.12) % W + W) % W, (i * 53) % 110 + 4);

    for(const p of course.ground){
      if(p.b < left || p.a > left + W) continue;
      for(let x = Math.max(p.a, left); x < Math.min(p.b, left + W); x++){
        const y = toY(p.ya + (p.yb - p.ya) * (x - p.a) / (p.b - p.a));
        g.fillStyle = '#0a4a0a'; dot(x - left, y + 2, 2, H);
        g.fillStyle = '#3f3'; dot(x - left, y, 2, 2);
      }
    }
    for(const o of course.obstacles) if(o.x > left - 20 && o.x < left + W + 20) drawObstacle(o, o.x - left, toY(o.y));
    for(const b of course.balls){
      if(b.got || b.x < left - 10 || b.x > left + W + 10) continue;
      const x = b.x - left, y = toY(b.y);
      g.fillStyle = '#fff'; disc(x, y, 5.2);
      g.fillStyle = '#000'; dot(x - 1, y - 1, 3, 3); dot(x - 5, y, 1, 2); dot(x + 5, y, 1, 2); dot(x - 1, y - 5, 2, 1); dot(x - 1, y + 5, 2, 1);
    }
    drawBike(BIKE_X, toY(bike.y), angle, bike.x);
  }

  /* ---------- 進行 ---------- */
  function reset(){
    course = KamaRun.createCourse(); course.extend(600);
    bike = KamaRun.start(); angle = 0; camera = 20; press = false;
  }
  function panel(html){ $('panel').innerHTML = html; $('panel').hidden = !html; }
  function hud(){
    $('score').textContent = `${KamaRun.score(bike)}点`;
    $('detail').textContent = `${KamaRun.metres(bike)}m ＋ ボール${bike.balls}個`;
    $('best').textContent = `自己ベスト ${best}点`;
  }

  function update(){
    if(mode === 'play'){
      KamaRun.step(bike, course, press);
      press = false;
      KamaRun.collect(bike, course);
      if(sounds[bike.event]) sounds[bike.event]();
      course.forget(bike.x - 120);
      let target = bike.vy * 0.07;
      if(bike.grounded){
        const back = course.heightAt(bike.x - 7) ?? bike.y, front = course.heightAt(bike.x + 7) ?? bike.y;
        target = Math.abs(front - back) < 12 ? Math.atan2(front - back, 14) : 0;
      }
      angle += (target - angle) * 0.25;
      camera += (Math.max(20, bike.y * 0.7) - camera) * 0.08;
      if(bike.dead){ mode = 'crash'; crashTime = 0; bike.vy = 3; sounds.crash(); }
      hud();
    }else if(mode === 'crash'){
      crashTime++;
      bike.vy -= 0.28; bike.y += bike.vy; angle -= 0.22;
      if(crashTime > 45){
        mode = 'over';
        document.body.classList.remove('playing');
        const now = KamaRun.score(bike), record = now > best;
        if(record){ best = now; save(best); }
        hud();
        panel(`<b class="big">${bike.dead === 'fall' ? '落ちた！！' : 'ガシャーン！！'}</b><br />${now}点${record ? '<br /><b class="record">★自己ベスト更新★</b>' : ''}<br />タップでもう一回`);
        document.dispatchEvent(new CustomEvent('gameover', { detail: { score: now } }));
      }
    }
  }

  function act(){
    if(mode === 'play') press = true;
    else if(mode === 'title' || mode === 'over'){
      reset(); mode = 'play'; panel(''); hud();
      document.body.classList.add('playing');
      document.dispatchEvent(new CustomEvent('gamestart'));
    }
    else if(mode === 'pause'){ mode = 'play'; panel(''); }
  }
  document.addEventListener('pointerdown', (e) => {
    // 走っている間はどこを押してもジャンプ。それ以外は画面の中だけ（下のランキングを触れるように）
    if(e.button !== 0 || e.target.closest('a,button,form')) return;
    if(document.activeElement.tagName === 'INPUT') return; // 名前の入力中に押し間違えても始めない
    if(mode === 'play' || e.target.closest('.stage')) act();
  });
  document.addEventListener('keydown', (e) => {
    if(!['Space', 'ArrowUp', 'Enter'].includes(e.code) || e.target.closest('a,button,input')) return;
    e.preventDefault();
    if(!e.repeat) act();
  });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden && mode === 'play'){ mode = 'pause'; panel('<b class="big">一時停止</b><br />タップで再開'); }
  });
  $('sound').addEventListener('click', (e) => {
    sound = !sound;
    e.target.textContent = `音 ${sound ? 'ON' : 'OFF'}`;
    e.target.blur();
    sounds.jump();
  });

  let last = 0, owed = 0;
  function frame(now){
    owed = Math.min(100, owed + now - last); last = now;
    while(owed >= 1000 / 60){ update(); owed -= 1000 / 60; }
    draw();
    requestAnimationFrame(frame);
  }
  reset(); hud();
  panel('<b class="big">カマチャリ走</b><br />タップでジャンプ<br />空中でもう1回とべる<br /><br />タップでスタート');
  requestAnimationFrame((t) => { last = t; frame(t); });
})();
