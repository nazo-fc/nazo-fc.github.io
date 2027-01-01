/* AI同士の対戦: node tests/arena.js 試合数 [左の強さ] [右の強さ] [地図]   左右の偏りと長さを調べる */
const K = require('../core.js'); if(process.env.AI) Object.assign(K.D.ai, JSON.parse(process.env.AI)); if(process.env.D) Object.assign(K.D, JSON.parse(process.env.D)); const [n = 10, a = 'normal', b = a, only] = process.argv.slice(2);
for(const m of K.MAPS.filter((e) => !only || e.id === only)){
  const wins = [0, 0, 0], why = {}, len = []; let slow = 0, steps = 0, use = {}, t0 = Date.now(), turns = 0, ups = 0;
  for(let s = 0; s < Number(n); s++){
    const G = K.newGame(m.id, a, s + 1, [true, true], Number(process.env.FIRST || 0)); let guard = 0, began = Date.now(), side = 0;
    while(G.phase === 'PLAY'){
      G.level = G.turn ? b : a; const t = G.turn; for(const { cmd } of K.cpuStep(G)){ if(cmd.type === 'PRODUCE') use[cmd.unit] = (use[cmd.unit] || 0) + 1; if(cmd.type === 'UPGRADE') ups++; }
      if(G.turn !== t){ slow = Math.max(slow, Date.now() - began); began = Date.now(); turns++; } if(++guard > 9000) throw new Error('終わらない'); steps++;
      const bad = K.check(G); if(bad) throw new Error(bad);
    }
    wins[G.result.winner < 0 ? 2 : G.result.winner]++; why[G.result.why] = (why[G.result.why] || 0) + 1; len.push(G.result.round);
  }
  len.sort((x, y) => x - y); console.log(`${m.id} ${a} 対 ${b}: 左${wins[0]} 右${wins[1]} 引分${wins[2]} / ${JSON.stringify(why)} / 中央値${len[len.length >> 1]}R（${len[0]}〜${len[len.length - 1]}） / 1ターン最長${slow}ms / 生産 ${Object.entries(use).sort((x, y) => y[1] - x[1]).map(([k, v]) => k + v).join(' ')} 投資${ups}`);
}
