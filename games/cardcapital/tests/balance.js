/* 仕様5.3: node tests/balance.js 開始 個数 [席1の戦法 cash|max|ai] [難易度] [json]   CPU4人（全員標準）でシーズンを回して集計する */
const K = require('../core.js'), R = K.RULES;
const [from, count, plan = 'ai', level = 'normal', json] = process.argv.slice(2);
if(process.env.LOCAL) for(const [k, v] of Object.entries(JSON.parse(process.env.LOCAL))) R.local[k].on = v; // 例: LOCAL='{"trade":false}'
K.chooseGift0 = (G) => G.trade.some((t) => t.winner === 0 && !t.back) ? K.chooseGift(G, 0) : [];
if(process.env.AI) Object.assign(R.ai, JSON.parse(process.env.AI));
if(from === 'merge'){ // node tests/balance.js merge a.json b.json …  分けて走らせた結果（json 付き）をまとめる
  const all = process.argv.slice(3).map((f) => JSON.parse(require('fs').readFileSync(f))), sum = (k) => all.reduce((s, d) => s + d[k], 0), join = (k) => all.flatMap((d) => d[k]), buys = {};
  all.forEach((d) => Object.entries(d.buys).forEach(([k, v]) => { buys[k] = (buys[k] || 0) + v; }));
  report({ N: sum('N'), wins: [0, 1, 2, 3].map((i) => all.reduce((s, d) => s + d.wins[i], 0)), buys, card: join('card'), money: join('money'), ratio: join('ratio'), last1win: sum('last1win') }); process.exit();
}
const N = Number(count), wins = [0, 0, 0, 0], buys = {}, card = [], money = [], ratio = [], seat0 = [], share = []; let last1 = 0, last1win = 0, passes = 0, plays = 0, spend = 0, prem = 0;
for(let seed = Number(from); seed < Number(from) + N; seed++){
  const G = K.newGame(seed, level === 'mixed' ? 'normal' : level, Array(4).fill('standard'), plan !== 'ai');
  let first4 = null;
  while(G.phase !== 'FINAL'){
    if(G.phase === 'MARKET_SELECT'){
      const p = G.players[0]; let o = null;
      if(plan === 'max' && p.contracts.length < 3){ const a = G.offers.filter((d) => K.maxBid(d) <= p.cash).sort((a, b) => K.maxBid(b) - K.maxBid(a))[0]; if(a) o = { def: a, bid: K.maxBid(a) }; }
      K.submit(G, 0, o);
    }else if(G.phase === 'CARD_PLAY'){
      G.players[0].cpu = true; const easy = level === 'mixed' && G.card.turn !== 0; if(easy) G.difficulty = 'easy'; const n = G.card.log.length; K.cpuTurn(G); G.difficulty = level === 'mixed' ? 'normal' : level; const l = G.card.log[n]; l.pass ? passes++ : plays++; G.players[0].cpu = plan === 'ai';
    }else if(G.phase === 'CARD_TRADE' && !K.refuseGift(G, 0, K.chooseGift0(G))){ K.giveBack(G, 0, K.chooseGift0(G));
    }else{
      if(G.phase === 'CARD_RESULT' && G.round === 1) first4 = G.players.findIndex((p) => p.rank === 4);
      if(G.phase === 'MARKET_RESULT') for(const r of G.result) if(r.winner !== null){ buys[r.def] = (buys[r.def] || 0) + 1; prem += Math.max(...r.bids.map((b) => b.bid)) - R.contracts[r.def].price; }
      K.proceed(G);
    }
  }
  const top = K.standings(G).filter((e) => e.place === 1); top.forEach((e) => { wins[e.who] += 1 / top.length; }); if(top.some((e) => e.who === first4)) last1win++;
  const a = G.players.map((p) => p.cash); a.forEach((v, i) => { money.push(v); card.push(G.players[i].totals.reward); share.push((v - R.cash - G.players[i].totals.reward) / (v - R.cash)); }); seat0.push(a[0]); ratio.push(a.reduce((x, y) => Math.max(x, y)) , Math.min(...a));
}
if(json){ console.log(JSON.stringify({ N, wins, buys, card, money, ratio, last1win })); process.exit(); }
report({ N, wins, buys, card, money, ratio, last1win });
function report(d){
  if(from === 'merge') console.log('落札の割合', Object.entries(d.buys).map(([k, v]) => `${R.contracts[k].name}${(v / Object.values(d.buys).reduce((a, b) => a + b, 0) * 100).toFixed(0)}%`).join(' '));
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ranks = (a) => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = []; for(let i = 0; i < o.length;){ let j = i; while(j < o.length && o[j][0] === o[i][0]) j++; for(let k = i; k < j; k++) r[o[k][1]] = (i + j - 1) / 2; i = j; } return r; };
  const x = ranks(d.card), y = ranks(d.money), m = (x.length - 1) / 2; let xy = 0, xx = 0, yy = 0; x.forEach((v, i) => { xy += (v - m) * (y[i] - m); xx += (v - m) ** 2; yy += (y[i] - m) ** 2; });
  const total = Object.values(d.buys).reduce((a, b) => a + b, 0);
  console.log(`席ごとの勝率 ${d.wins.map((w) => (w / d.N * 100).toFixed(1) + '%').join(' ')} / 1期目4位の優勝 ${(d.last1win / d.N * 100).toFixed(1)}% / 相関 ${(xy / Math.sqrt(xx * yy)).toFixed(2)} / 1位と4位の中央値比 ${(med(d.ratio.filter((_, i) => i % 2 === 0)) / med(d.ratio.filter((_, i) => i % 2))).toFixed(2)}`);
  if(from !== 'merge') console.log('  落札の割合', Object.entries(d.buys).map(([k, v]) => `${R.contracts[k].name}${(v / total * 100).toFixed(0)}%`).join(' '), `/ 1シーズンの落札${(total / d.N).toFixed(1)}件 平均上乗せ ${total ? (prem / total).toFixed(0) : 0} / 席1の平均資産 ${(seat0.reduce((a, b) => a + b, 0) / (seat0.length || 1)).toFixed(0)} 全体 ${(d.money.reduce((a, b) => a + b, 0) / d.money.length).toFixed(0)} / 利益に占める投資 ${(share.reduce((a, b) => a + b, 0) / (share.length || 1) * 100).toFixed(0)}% / パス率 ${(passes / (passes + plays) * 100).toFixed(0)}%`);
}
