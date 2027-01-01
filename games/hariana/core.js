/* 針穴通しの中身。毎秒60回の固定きざみ。画面には触らない */
const HariCore = (() => {
  const Random = typeof NazoRandom !== 'undefined' ? NazoRandom : require('../common/random.js');
  const HZ = 60, C = Object.freeze({
    width: 480, height: 600, tipX: 150, top: 70, bottom: 530, startY: 290,
    lift: 560, fall: 500, maxUp: 230, maxDown: 240, radius: 3,
    speed: 150, maxSpeed: 360, open: 108, minOpen: 42, first: 420, gap: 200, beat: 0.95, // beat: 針と針のあいだは最低この秒数
    low: 155, high: 400, hangFrom: 12, center: 0.3, point: 10, centerPoint: 20, comboPoint: 5, comboMax: 10
  });
  const speedAt = (n) => Math.min(C.maxSpeed, C.speed + n * 3.4 + n * n * 0.035), openAt = (n) => Math.max(C.minOpen, C.open - n * 1.3);
  function createSim(seed){
    const sim = { seed, random: new Random(seed), tick: 0, x: 0, y: C.startY, vy: 0, speed: C.speed, started: false, over: false, cause: '', score: 0, passed: 0, centers: 0, combo: 0, bestCombo: 0, needles: [], made: 0, line: [[-400, C.startY], [0, C.startY]], events: [] };
    supply(sim); return sim;
  }
  function supply(sim){
    while(!sim.needles.length || sim.needles.at(-1).x < sim.x + 900){
      const n = sim.made++, last = sim.needles.at(-1), r = sim.random, speed = speedAt(n), gap = Math.max(C.gap, speed * C.beat) * r.range(1, 1.25), time = gap / speed;
      const reach = last ? Math.min(210, (60 + n * 5) * 1, 150 * time) : 40, from = last ? last.y : C.startY; // 届く高さの範囲でずらす
      const y = Math.max(C.low, Math.min(C.high, from + r.range(-reach, reach)));
      sim.needles.push({ n: n + 1, x: last ? last.x + gap : C.first, y, open: openAt(n), hang: n >= C.hangFrom && r.next() < 0.35, state: 'ahead' });
    }
  }
  function end(sim, cause){ sim.over = true; sim.cause = cause; sim.combo = 0; sim.events.push({ type: 'over' }); }
  function step(sim, held){
    sim.events = []; if(sim.over) return; sim.tick++; if(held) sim.started = true;
    const x0 = sim.x, y0 = sim.y; sim.speed += Math.max(-1, Math.min(1, speedAt(sim.passed) - sim.speed)); sim.x += sim.speed / HZ;
    if(sim.started || sim.needles[0].x - sim.x < 120){ sim.started = true; sim.vy = Math.max(-C.maxUp, Math.min(C.maxDown, sim.vy + (held ? -C.lift : C.fall) / HZ)); sim.y += sim.vy / HZ; } // 最初に押すまでは、まっすぐ進む
    sim.line.push([sim.x, sim.y]); while(sim.line[1][0] < sim.x - C.tipX - 20) sim.line.shift();
    const e = sim.needles.find((k) => k.state === 'ahead');
    if(e && e.x <= sim.x){
      const y = y0 + (sim.y - y0) * (e.x - x0) / (sim.x - x0), off = Math.abs(y - e.y);
      if(off > e.open / 2 - C.radius){ e.state = 'miss'; sim.x = e.x; sim.y = y; sim.line[sim.line.length - 1] = [e.x, y]; return end(sim, off < e.open / 2 + 16 ? '針のふちに当たった' : '穴に通らなかった'); }
      const center = off <= Math.max(6, e.open / 2 * C.center); e.state = center ? 'center' : 'pass'; sim.passed++; sim.combo = center ? sim.combo + 1 : 0; sim.bestCombo = Math.max(sim.bestCombo, sim.combo); if(center) sim.centers++;
      const gain = center ? C.centerPoint + C.comboPoint * Math.min(C.comboMax, sim.combo - 1) : C.point; sim.score += gain; sim.events.push({ type: center ? 'center' : 'pass', gain, n: sim.passed });
    }
    if(sim.y - C.radius <= C.top) return end(sim, '天井にぶつかった'); if(sim.y + C.radius >= C.bottom) return end(sim, 'たたみに落ちた');
    while(sim.needles[0].x < sim.x - C.tipX - 60) sim.needles.shift(); supply(sim);
  }
  return { C, HZ, createSim, step, speedAt, openAt };
})();
if(typeof module !== 'undefined') module.exports = HariCore;
