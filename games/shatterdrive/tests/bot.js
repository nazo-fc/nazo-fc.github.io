// 板を動かす自動プレイヤー。skill は狙いのずれ（px）、aim は狙って返す割合
const K = require('../core.js'), Random = require('../../common/random.js'), D = K.D;
function Bot({ seed = 1, miss = 14, aim = 0.6, react = 1, drive = true } = {}){
  const r = new Random(seed), noise = () => (r.next() + r.next() + r.next() - 1.5) * 2; let goal = 640, until = -1;
  return (W) => {
    if(W.phase === 'READY') return { x: 640 + (W.tick % 7 - 3) * 40, launch: true };
    const b = W.balls.find((e) => e.main); if(!b) return {};
    if(b.vy > 0 && b.y > 250 && until !== W.stats.returns * 1000 + W.stats.breaks){ // 落ちる場所を読む
      const line = K.trace(W, b.x, b.y, K.angleOf(b), b.r, 6).line; let land = null; for(let i = 1; i < line.length; i++) if(line[i][1] >= 611){ const [a, z] = [line[i - 1], line[i]]; land = a[0] + (z[0] - a[0]) * (611 - a[1]) / (z[1] - a[1]); break; }
      if(land !== null){
        let u = (r.next() * 2 - 1) * 0.6; if(r.next() < aim){ const n = []; for(const v of [0, 0.7, -0.7, 0.35, -0.35, 0.2, -0.2, 0.55, -0.55]){ const k = K.trace(W, land, 611, v * 68).block; if(k && !K.shut(W, k)) n.push([v, k.type === 'CORE' ? 9 : k.type === 'B04' ? 4 : k.type === 'B06' ? 3 : k.target ? 2 : 1.5]); } n.sort((p, q) => q[1] - p[1]); if(n.length) u = n[0][0]; }
        goal = land - u * W.pad.w / 2 + noise() * miss; until = W.stats.returns * 1000 + W.stats.breaks;
      }
    }else if(b.vy < 0) goal = b.x * 0.5 + 320;
    const far = 1600 * react / 120; return { x: W.pad.x + Math.max(-far, Math.min(far, goal - W.pad.x)), drive: drive && W.energy >= 60 && !W.drive && b.vy < 0 && (!W.boss || W.boss.open) };
  };
}
function play(opt = {}, bot = {}){ // 1ラン。結果と面ごとの時間
  const run = K.createRun(opt), r = new Random(run.seed + 5), log = [];
  while(!['OVER', 'WIN', 'PRACTICE'].includes(run.phase)){
    if(run.phase === 'REWARD'){ const pick = opt.pick ? opt.pick(run) : r.int(0, 2); K.choose(run, pick); continue; } if(run.phase === 'ROUTE'){ K.route(run, opt.route || 'normal'); continue; }
    const W = K.createStage(run), think = Bot({ seed: run.seed + run.stage, ...bot }); let first = 0, last3 = 0, chain = 0; while(!W.result){ K.step(W, think(W)); if(!first && W.stats.breaks) first = W.tick; if(!chain && W.stats.chain >= 3) chain = W.tick; if(!last3 && !W.boss && K.remain(W) <= 3) last3 = W.tick; if(W.tick > 120 * 600) throw new Error(`終わらない 面${run.stage} seed${run.seed} 残り${K.remain(W)} ${JSON.stringify(W.boss)}`); }
    log.push({ stage: run.stage, time: W.tick / 120, first: first / 120, chain: chain / 120, tail: last3 ? (W.tick - last3) / 120 : 0, drops: W.drops, drives: W.stats.drives, result: W.result, stuck: W.stuck }); K.finishStage(run, W);
  }
  return { run, log };
}
module.exports = { Bot, play };
if(require.main === module){ // node tests/bot.js 30 [miss] [aim] [react]
  const [n = 20, miss = 14, aim = 0.6, react = 1] = process.argv.slice(2).map(Number), mid = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)] || 0, rows = {}; let win = 0, score = [], time = [], perfect = 0, returns = 0;
  for(let s = 1; s <= n; s++){ const { run, log } = play({ seed: s * 31 }, { miss, aim, react }); if(run.phase === 'WIN') win++; score.push(run.score); time.push(run.stats.time); perfect += run.stats.perfects; returns += run.stats.returns; for(const l of log) (rows[l.stage] = rows[l.stage] || []).push(l); }
  console.log(`勝ち ${win}/${n} 得点の中央値 ${mid(score)} 最高 ${Math.max(...score)} 時間 ${(mid(time) / 60).toFixed(1)}分 ジャスト ${(perfect / returns * 100).toFixed(0)}%`);
  for(const [k, l] of Object.entries(rows)) console.log(`面${k} n${l.length} クリア${Math.round(l.filter((e) => e.result === 'clear').length / l.length * 100)}% 時間${mid(l.map((e) => e.time)).toFixed(0)}秒(最長${Math.max(...l.map((e) => e.time)).toFixed(0)}) 初破壊${mid(l.map((e) => e.first)).toFixed(1)} 3連鎖${mid(l.map((e) => e.chain)).toFixed(0)} 残3から${mid(l.map((e) => e.tail)).toFixed(1)} 落下${(l.reduce((s, e) => s + e.drops, 0) / l.length).toFixed(2)} ドライブ${mid(l.map((e) => e.drives))} 詰まり${l.reduce((s, e) => s + e.stuck, 0)}`);
}
