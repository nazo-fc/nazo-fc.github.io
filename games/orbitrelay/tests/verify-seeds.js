/* T16: node tests/verify-seeds.js 開始 個数
   180秒ずつ自動で走らせ、脅威が出るたびに「あるはずの道」を本番の step でたどって無傷か確かめる。 */
const O = require('../core.js');
const [from, count] = process.argv.slice(2).map(Number);
let spawned = 0, skipped = 0, broken = 0, hits = 0, score = 0, most = 0, runs = 0;
for(let seed = from; seed < from + count; seed++){
  const s = O.createSim(seed); let plan = [];
  while(!s.over && s.tick < 180 * O.HZ){
    O.step(s, plan.includes(s.tick));
    most = Math.max(most, s.hazards.length);
    for(const e of s.events){
      if(e.type === 'skip') skipped++;
      if(e.type !== 'warn') continue;
      spawned++; plan = e.path; // 生成側が保証した道をそのままたどる
      const c = { ...s, hazards: s.hazards.map((h) => ({ ...h })), pickups: [], events: [], nextHazard: 1e9, nextPickup: 1e9, protectedUntil: 0, hits: 0 };
      for(let i = 0; i < O.CONFIG.horizon; i++) O.step(c, e.path.includes(c.tick));
      if(c.hits) broken++;
    }
  }
  if(s.hits) runs++; hits += s.hits; score += s.score;
}
console.log(`種${from}〜${from + count - 1}: 出現${spawned} 見送り${skipped} 道が嘘${broken} 自動走行の被弾${hits}（${runs}回のプレイで） 同時最大${most} 平均点${Math.round(score / count)}`);
process.exit(broken ? 1 : 0);
