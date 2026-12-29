/* T19 T28: node tests/verify-chunks.js 開始 個数 [塊の数]
   各難易度から始めたコースを作り、「通れる」と判断した操作を本番の step で実行して、全部の門を通るか確かめる。 */
const K = require('../core.js'), C = K.CONFIG;
const [from, count, chunks = 10] = process.argv.slice(2).map(Number);
let total = 0, bad = 0; const rescued = [0, 0, 0, 0, 0], failed = [0, 0, 0, 0, 0], dead = [0, 0, 0, 0, 0];
for(let seed = from; seed < from + count; seed++) C.tiers.forEach((tier, t) => {
  const course = K.createCourse(seed, tier.from * K.HZ);
  for(let i = 0; i < chunks && !course.dead; i++){
    course.next(); if(course.dead) break;
    const p = course.proof, s = K.createSim(0, { gates: p.gates.map((g) => ({ ...g })), winds: p.winds, dead: false, lastX: 1e9, next(){} });
    Object.assign(s, { tick: p.from, x: K.distanceAt(p.from), q: { ...p.start } });
    const plan = new Map(p.plan.map(([k, press, release]) => [k, [press && 'press', release && 'release'].filter(Boolean)]));
    while(s.tick < p.to && !s.over) K.step(s, plan.get(s.tick) || []);
    total++; if(s.delivered !== 3 || s.hp !== 3) bad++;
    p.gates.forEach((g, j) => { if(g.y < C.top + g.open / 2 - .5 || g.y > C.bottom - g.open / 2 + .5) bad++; if(p.winds.some((w) => w.x < g.x && w.x + w.width > g.x)) bad++; });
  }
  rescued[t] += course.rescued; failed[t] += course.failed; if(course.dead) dead[t]++;
});
console.log(`種${from}〜: ${total}塊 道が嘘${bad} 作り直し${failed} 救済${rescued} 生成不能${dead}`);
process.exit(bad ? 1 : 0);
