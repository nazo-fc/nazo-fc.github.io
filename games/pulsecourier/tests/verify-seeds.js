// T19 到達検証: node tests/verify-seeds.js 1 2 3（シードを並べる。省略すると標準シード）
const P = require('../core.js');
const seeds = process.argv.slice(2).map(Number);
let failed = 0;
for(const seed of seeds.length ? seeds : [P.CONFIG.seed]){
  const course = P.generate(seed), { ok, broken } = P.verify(course);
  console.log(ok ? 'ok' : 'NG', seed, `区間${course.sections.length}`, `作り直し${course.retries}`, broken.join());
  if(!ok) failed++;
}
process.exit(failed ? 1 : 0);
