// node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../core.js'), R = K.RULES;
const id = (rank, suit = 0) => K.RANKS.indexOf(rank) * 4 + suit;
const set = (rank, n) => Array.from({ length: n }, (_, i) => id(rank, i));
const copy = (x) => JSON.parse(JSON.stringify(x));
function table(hands, extra = {}){ // 手札を決めた対戦
  const G = K.newGame(1, 'normal', undefined, false); K.proceed(G);
  hands.forEach((h, i) => { G.players[i].hand = h; });
  Object.assign(G.card, { turn: 0, trick: null, last: null, passed: [], finished: [], revolution: false, played: [], log: [] }, extra); return G;
}
function market(orders, change = () => {}){
  const G = K.newGame(1, 'normal', undefined, false);
  Object.assign(G, { phase: 'MARKET_SELECT', round: 3, forecast: 'flat', offers: ['public', 'food', 'transit', 'tour'], orders: Array(4).fill('waiting') }); change(G);
  const why = orders.map((o, i) => K.submit(G, i, o)); return { G, why };
}
const auto = (G, stop = () => false) => { while(G.phase !== 'FINAL' && !stop(G)) if(G.phase === 'CARD_TRADE' && G.trade.some((t) => !t.back)) K.giveBack(G, 0, K.chooseGift(G, 0)); else if(!K.cpuTurn(G)) K.proceed(G) || K.submit(G, G.orders.indexOf('waiting'), null); return G; };

test('C01 配布', () => { for(let s = 0; s < 200; s++){ const G = K.newGame(s); K.proceed(G); const all = G.players.flatMap((p) => p.hand); assert.equal(new Set(all).size, 52); assert.ok(G.players.every((p) => p.hand.length === 13)); assert.ok(G.players[G.card.turn].hand.includes(id('3', 1))); } });
test('C02 C03 組の合法・拒否', () => {
  const trick = set('9', 2); assert.equal(K.refuse(set('10', 2), trick, false, set('10', 2)), null);
  const G = table([[...set('K', 1), ...set('10', 2)], set('4', 4), set('5', 4), set('6', 4)], { trick, last: 1 }), before = copy(G);
  assert.match(K.play(G, 0, set('K', 1)), /2枚/); assert.deepEqual(copy(G), before);
  assert.match(K.refuse(set('9', 4), trick, false, [id('9', 2), id('9', 3)]), /強い/); assert.match(K.refuse([id('9'), id('10')], null, false, [id('9'), id('10')]), /同じ/); assert.match(K.refuse([1], null, false, [2]), /手札/);
});
test('C04 C05 革命は場が流れても続き、もう一度で戻る', () => {
  const G = table([[...set('5', 4), ...set('4', 2)], [...set('6', 4), ...set('3', 1)], set('7', 3), set('8', 3)]);
  K.play(G, 0, set('5', 4)); assert.equal(G.card.revolution, true); for(const i of [1, 2, 3]) assert.equal(K.pass(G, i), null);
  assert.equal(G.card.trick, null); assert.equal(G.card.revolution, true); assert.equal(G.card.turn, 0);
  assert.equal(K.refuse(set('4', 1), set('5', 1), true, set('4', 1)), null); assert.ok(K.refuse(set('6', 1), set('5', 1), true, set('6', 1)));
  K.play(G, 0, set('4', 1)); K.play(G, 1, set('3', 1)); [2, 3, 0].forEach((i) => K.pass(G, i)); K.play(G, 1, set('6', 4)); assert.equal(G.card.revolution, false);
});
test('C06 先頭のパスは拒否', () => { const G = table([[1], [2], [3], [4]]); assert.match(K.pass(G, 0), /空/); });
test('C07 C09 上がった人の場が流れたら次の人が先手。パスは消える', () => {
  const G = table([set('2', 1), set('4', 2), set('5', 2), set('6', 2)]); K.play(G, 0, set('2', 1)); K.pass(G, 1); K.pass(G, 2); K.pass(G, 3);
  assert.equal(G.card.turn, 1); assert.deepEqual(G.card.passed, []); assert.equal(G.card.trick, null);
});
test('パスした人は場が流れるまで戻れない', () => { const G = table([set('4', 2), set('5', 2), set('6', 2), set('7', 2)]); K.play(G, 0, [id('4')]); K.pass(G, 1); K.play(G, 2, [id('6')]); K.play(G, 3, [id('7')]); assert.equal(G.card.turn, 0); K.pass(G, 0); assert.equal(G.card.turn, 2); });
test('C08 3人上がれば終わり、報酬は1回ずつ', () => {
  const G = table([set('9', 1), set('10', 1), set('J', 1), set('Q', 2)]); K.play(G, 0, set('9', 1)); K.play(G, 1, set('10', 1)); K.play(G, 2, set('J', 1));
  assert.deepEqual(G.players.map((p) => p.rank), [1, 2, 3, 4]); assert.deepEqual(G.players.map((p) => p.cash), [2500, 2250, 2000, 1850]); assert.ok(K.play(G, 3, set('Q', 2)));
});
test('2期目からは直前の4位が先手', () => { const G = auto(K.newGame(4, 'normal', undefined, false), (g) => g.round === 2 && g.phase === 'CARD_PLAY'); assert.equal(G.players[G.card.turn].rank, 4); });
test('E01 E02 E06 E12 入札の拒否と、状態が変わらないこと', () => {
  const { G } = market([], (g) => { g.players[0].cash = 599; g.players[1].contracts = Array(3).fill({ def: 'public', left: 1 }); }), before = copy(G);
  assert.match(K.submit(G, 0, { def: 'public', bid: 600 }), /現金/); assert.match(K.submit(G, 1, { def: 'public', bid: 600 }), /3件/); assert.match(K.submit(G, 2, { def: 'transit', bid: 1450 }), /上限/); assert.match(K.submit(G, 2, { def: 'transit', bid: 1225 }), /単位/); assert.match(K.submit(G, 2, { def: 'tech', bid: 1200 }), /出ていません/);
  assert.deepEqual(copy(G), before); assert.equal(K.submit(G, 2, null), null); assert.ok(K.submit(G, 2, null));
  assert.deepEqual(['public', 'food', 'transit', 'tech', 'tour', 'renew'].map(K.maxBid), [700, 1050, 1400, 1400, 950, 1800]);
});
test('E03 E05 同額なら総資産の少ない方。負けても減らない', () => {
  const { G } = market([{ def: 'food', bid: 950 }, { def: 'food', bid: 950 }, { def: 'food', bid: 900 }, null], (g) => { g.players[0].cash = 1600; });
  assert.equal(G.result[1].winner, 1); assert.deepEqual(G.players.map((p) => p.cash), [1600, 550, 1500, 1500]); assert.deepEqual(G.rivals.food, { count: 3, top: 50, winner: 1 });
});
test('E04 同額・同資産は種つき抽選で、再現でき、片寄らない', () => {
  const wins = [0, 0]; for(let s = 0; s < 400; s++){ const go = () => market([{ def: 'food', bid: 900 }, { def: 'food', bid: 900 }, null, null], (g) => { g.random.tie = s; }).G.result[1].winner; const w = go(); assert.equal(w, go()); wins[w]++; }
  assert.ok(Math.abs(wins[0] - 200) < 50, wins.join());
});
test('E07 食料供給・不況・残1期', () => {
  const G = K.newGame(1, 'normal', undefined, false); G.players[0].contracts = [{ id: 1, def: 'food', round: 1, paid: 900, left: 1, earned: 130 }];
  G.forecast = 'bear'; let s = 0; while(true){ const g = copy(G); g.random.economy = s++; K.enterRound(g); if(g.economy !== 'slump') continue; assert.equal(g.players[0].cash, 1500 + 117 + 900); assert.equal(g.players[0].contracts.length, 0); break; }
});
test('仕様4.6の計算例', () => {
  assert.deepEqual([K.yieldOf('food', 'slump'), K.yieldOf('food', 'boom'), K.yieldOf('tech', 'slump')], [117, 143, 39]); assert.equal(39 * 2 + 1100 - 1400, K.outlook('tech', 'bear', 1400).worst);
  assert.ok(Math.abs(K.expected('tour', R.forecasts.flat.odds) - (289 * 0.25 + 170 * 0.5 + 42 * 0.25)) < 1e-9);
});
test('E08 E10 満期が収まる契約だけ出品。11期は市場なし、12期のあとは決算', () => {
  for(let s = 0; s < 150; s++){ const seen = new Set(); const G = auto(K.newGame(s, 'normal', undefined, false), (g) => { if(g.phase === 'MARKET_SELECT' || g.phase === 'MARKET_RESULT'){ seen.add(g.round); for(const d of g.offers) assert.ok(R.contracts[d].term <= 12 - g.round); assert.equal(new Set(g.offers).size, 4); } return false; });
    assert.ok(!seen.has(11) && !seen.has(12) && seen.has(10)); assert.ok(G.players.every((p) => !p.contracts.length && p.history.length === 12 && p.ranks.length === 12)); }
});
test('E11 同順位', () => { const G = K.newGame(1); G.players.forEach((p, i) => { p.cash = [5000, 5000, 5000, 4000][i]; p.firsts = [2, 3, 2, 9][i]; }); assert.deepEqual(K.standings(G).map((e) => [e.who, e.place]), [[1, 1], [0, 2], [2, 2], [3, 4]]); });
test('E09 S01 どの時点で保存して戻しても、その後がまったく同じ', () => {
  for(let s = 0; s < 12; s++){ const straight = auto(K.newGame(s, s % 2 ? 'easy' : 'normal', undefined, false)); let G = K.newGame(s, s % 2 ? 'easy' : 'normal', undefined, false); while(G.phase !== 'FINAL'){ G = copy(G); if(!K.cpuTurn(G)) K.proceed(G); } assert.deepEqual(copy(G), copy(straight)); }
});
test('A01 CPUに渡す情報に、見えないものが入っていない', () => {
  const G = K.newGame(7); K.proceed(G); assert.deepEqual(Object.keys(K.cardView(G, 1)).sort(), ['back', 'counts', 'difficulty', 'extra', 'hand', 'local', 'lock', 'omen', 'others', 'played', 'revolution', 'trick']);
  const other = copy(G); other.players[0].hand = [...G.players[2].hand]; other.players[2].hand = [...G.players[0].hand]; other.random.deck = 5; assert.deepEqual(K.cardView(other, 1), K.cardView(G, 1));
  const m = K.newGame(7); m.phase = 'CARD_RESULT'; K.proceed(m); assert.equal(m.orders[0], 'waiting'); const fixed = copy(m.orders.slice(1)); assert.deepEqual(Object.keys(K.marketView(m, 1)).sort(), ['cash', 'forecast', 'held', 'offers', 'rivals', 'style']);
  K.submit(m, 0, { def: m.offers[0], bid: R.contracts[m.offers[0]].price }); assert.deepEqual(copy(m.orders.slice(1)), fixed);
});
test('いつ調べても壊れない（150シーズン、毎手検査）と、壊れた状態を見抜く', () => {
  for(let s = 0; s < 150; s++) auto(K.newGame(s + 900, s % 2 ? 'easy' : 'normal', undefined, false), (g) => { const why = K.check(g); assert.equal(why, null); return false; });
  const G = K.newGame(1); K.proceed(G); for(const hurt of [(g) => { g.players[0].cash = -1; }, (g) => { g.players[0].cash += 5; }, (g) => { g.players[1].hand[0] = g.players[2].hand[0]; }, (g) => { delete g.players[3].totals; }, (g) => { g.phase = 'X'; }, (g) => { g.random.cpu = null; }]){ const g = copy(G); hurt(g); assert.ok(K.check(g)); }
  assert.ok(K.check(null)); assert.ok(K.check([]));
});
const house = (hands, local) => { const G = table(hands); G.local = { trade: false, fall: false, eight: false, jack: false, five: false, lock: false, ...local }; return G; };
const pad = (...r) => [...r, id('3', 0), id('4', 0)]; // 上がらないように余分を足す
test('8切り: 場が流れて同じ人から。上がったら次の人から。切っていれば普通の8', () => {
  let G = house([pad(id('8')), pad(id('9')), pad(id('K')), pad(id('A'))], { eight: true }); K.play(G, 0, [id('8')]); assert.equal(G.card.trick, null); assert.equal(G.card.turn, 0);
  G = house([[id('8')], pad(id('9')), pad(id('K')), pad(id('A'))], { eight: true }); K.play(G, 0, [id('8')]); assert.deepEqual(G.card.finished, [0]); assert.equal(G.card.turn, 1);
  G = house([pad(id('8')), pad(id('9')), pad(id('K')), pad(id('A'))]); K.play(G, 0, [id('8')]); assert.equal(G.card.turn, 1); assert.equal(K.rankOf(G.card.trick[0]), K.RANKS.indexOf('8'));
  G = house([[...set('8', 4), id('3', 0)], pad(id('9')), pad(id('K')), pad(id('A'))], { eight: true }); K.play(G, 0, set('8', 4)); assert.equal(G.card.revolution, true); assert.equal(G.card.trick, null);
});
test('イレブンバック: 場が流れるまで逆。革命中は元の強さに戻る', () => {
  let G = house([pad(id('J')), pad(id('Q'), id('10')), pad(id('K')), pad(id('A'))], { jack: true }); K.play(G, 0, [id('J')]);
  assert.match(K.play(G, 1, [id('Q')]), /強い/); assert.equal(K.play(G, 1, [id('10')]), null); [2, 3, 0].forEach((i) => assert.equal(K.pass(G, i), null)); assert.equal(G.card.back, false); assert.equal(K.flipped(G.card), false); assert.equal(K.play(G, 1, [id('Q')]), null);
  G = house([pad(id('J')), pad(id('Q'), id('10')), pad(id('K')), pad(id('A'))], { jack: true }); G.card.revolution = true; K.play(G, 0, [id('J')]); assert.match(K.play(G, 1, [id('10')]), /強い/); assert.equal(K.play(G, 1, [id('Q')]), null);
  G = house([[...set('J', 4), id('3', 0)], pad(id('Q')), pad(id('K')), pad(id('A'))], { jack: true }); K.play(G, 0, set('J', 4)); assert.equal(G.card.revolution, true); assert.equal(K.flipped(G.card), false);
});
test('5飛ばし: 出した枚数だけ飛ばし、全員を飛ばせば場が流れる', () => {
  const all = [[...set('5', 3), id('3', 0)], pad(id('9')), pad(id('K')), pad(id('A'))];
  let G = house(copy(all), { five: true }); K.play(G, 0, set('5', 1)); assert.equal(G.card.turn, 2);
  G = house(copy(all), { five: true }); K.play(G, 0, set('5', 2)); assert.equal(G.card.turn, 3);
  G = house(copy(all), { five: true }); K.play(G, 0, set('5', 3)); assert.equal(G.card.turn, 0); assert.equal(G.card.trick, null);
});
test('しばり: 同じマークが続いたら、流れるまでそのマークだけ', () => {
  const G = house([pad(id('6', 2)), pad(id('7', 2)), pad(id('9', 1), id('9', 2)), pad(id('A', 3))], { lock: true }); K.play(G, 0, [id('6', 2)]); K.play(G, 1, [id('7', 2)]); assert.equal(G.card.lock, '2');
  assert.match(K.play(G, 2, [id('9', 1)]), /しばり/); assert.deepEqual(K.setsFor(G, 2), [[id('9', 2)]]); assert.equal(K.play(G, 2, [id('9', 2)]), null); assert.deepEqual(K.setsFor(G, 3), []); [3, 0, 1].forEach((i) => K.pass(G, i)); assert.equal(G.card.lock, null);
});
test('64通りのルールの組み合わせで壊れず、保存して戻しても同じ。前の版の保存も続けられる', () => {
  for(let m = 0; m < 64; m++) for(let s = 0; s < 2; s++){
    const local = { eight: !!(m & 1), jack: !!(m & 2), five: !!(m & 4), lock: !!(m & 8), trade: !!(m & 16), fall: !!(m & 32) }, G = K.newGame(s, s % 2 ? 'easy' : 'normal', undefined, false, local);
    let turns = 0, copyAt = null; while(G.phase !== 'FINAL'){ assert.equal(K.check(G), null); if(++turns === 200) copyAt = copy(G); assert.ok(turns < 20000); if(!K.cpuTurn(G)) K.proceed(G); }
    assert.deepEqual(auto(copyAt), G);
  }
  const old = K.newGame(3, 'normal', undefined, false); K.proceed(old); delete old.local; delete old.card.back; delete old.card.lock; delete old.card.fallen; delete old.card.gone; delete old.trade; assert.equal(K.check(old), null); assert.equal(auto(old).phase, 'FINAL');
});
// 2期目の配り終わりまで進める。rank は前の期の順位（あなた, A, B, C）
function second(rank, human = true, local){
  const G = K.newGame(9, 'normal', undefined, human, { ...Object.fromEntries(Object.entries(R.local).map(([k, v]) => [k, v.on])), ...local });
  G.round = 2; G.players.forEach((p, i) => { p.rank = rank[i]; p.ranks = [rank[i]]; }); K.proceed(G); return G;
}
test('カード交換: 1位と2位は好きなカード、4位と3位は強いカード。枚数は変わらない', () => {
  const G = second([1, 2, 3, 4]); assert.equal(G.phase, 'CARD_TRADE'); assert.equal(G.players[0].hand.length, 15); assert.equal(G.players[3].hand.length, 11); assert.equal(K.check(G), null);
  const gift = G.trade[0].gift; assert.equal(gift.length, 2); assert.ok(gift.every((c) => G.players[0].hand.includes(c) && G.players[3].hand.every((x) => x < c))); // 残った中にそれより強いものがない
  assert.equal(G.trade[1].gift.length, 1); assert.ok(G.players[2].hand.filter((c) => !G.trade[1].back.includes(c)).every((x) => x < G.trade[1].gift[0])); assert.equal(G.players[1].hand.length, 13); assert.equal(G.players[2].hand.length, 13);
  assert.equal(K.proceed(G), false); assert.match(K.giveBack(G, 0, gift.slice(0, 1)), /2枚/); assert.match(K.giveBack(G, 0, [gift[0], gift[0]]), /手札にない/); assert.match(K.giveBack(G, 0, [gift[0], G.players[1].hand[0]]), /手札にない/); assert.match(K.giveBack(G, 1, []), /渡せません/);
  const any = [gift[0], G.players[0].hand[3]]; assert.equal(K.giveBack(G, 0, any), null); assert.ok(any.every((c) => G.players[3].hand.includes(c))); assert.ok(G.players.every((p) => p.hand.length === 13)); assert.match(K.giveBack(G, 0, any), /渡せません/);
  assert.equal(K.proceed(G), true); assert.equal(G.phase, 'CARD_PLAY'); assert.equal(G.card.turn, 3); assert.equal(K.check(G), null);
});
test('カード交換: 負けた側は待たずに進める。1期目とルールなしでは起きない', () => {
  for(const rank of [[4, 1, 2, 3], [3, 1, 2, 4]]){ const G = second(rank); assert.ok(G.trade.every((t) => t.back)); assert.ok(G.players.every((p) => p.hand.length === 13)); assert.equal(K.proceed(G), true); assert.equal(G.phase, 'CARD_PLAY'); }
  assert.equal(second([1, 2, 3, 4], true, { trade: false }).phase, 'CARD_PLAY'); const G = K.newGame(1); K.proceed(G); assert.equal(G.phase, 'CARD_PLAY');
  const H = second([2, 1, 4, 3]); assert.deepEqual(JSON.parse(JSON.stringify(H)), H); assert.equal(K.giveBack(H, 0, [H.players[0].hand[0]]), null);
});
// 2期目の勝負に入り、手番の人の手札を1組だけにして上がらせる（余りは捨てた扱い）
function finish(G, who, size = 1){
  const c = G.card, p = G.players[who]; Object.assign(c, { turn: who, trick: null, last: null, passed: [], lock: null, back: false });
  const set = [...K.groups(p.hand).values()][0].slice(0, size); c.played.push(...p.hand.filter((x) => !set.includes(x))); p.hand = set; assert.equal(K.play(G, who, set), null);
}
const match = (rank, local) => { const G = second(rank, false, { trade: false, ...local }); assert.equal(G.phase, 'CARD_PLAY'); return G; };
test('都落ち: 前の期の1位は、先に上がられたらすぐ4位。残り2人で2位と3位を決める', () => {
  const G = match([1, 2, 3, 4]); finish(G, 2); const c = G.card;
  assert.equal(c.fallen, 0); assert.equal(G.players[0].hand.length, 0); assert.equal(c.gone.length, 13); assert.equal(c.log.at(-1).fall, 0); assert.ok([1, 3].includes(c.turn)); assert.equal(K.check(G), null);
  assert.equal(K.cardView(G, c.turn).others, 1); assert.ok(!('gone' in K.cardView(G, c.turn))); assert.deepEqual(copy(G), G);
  finish(G, 3); assert.equal(G.phase, 'CARD_RESULT'); assert.deepEqual(c.finished, [2, 3, 1, 0]); assert.deepEqual(G.players.map((p) => p.rank), [4, 3, 1, 2]); assert.equal(K.check(G), null);
  assert.deepEqual(G.ledger.filter((l) => l.type === 'reward').map((l) => [l.player, l.amount]), [[2, 1000], [3, 750], [1, 500], [0, 350]]);
});
test('都落ち: 1位が守れば起きない。1期目、2人目の上がり、ルールなしでも起きない', () => {
  let G = match([1, 2, 3, 4]); finish(G, 0); assert.equal(G.card.fallen, null); finish(G, 2); assert.equal(G.card.fallen, null); assert.equal(G.phase, 'CARD_PLAY'); finish(G, 1); assert.deepEqual(G.card.finished, [0, 2, 1, 3]);
  G = match([1, 2, 3, 4], { fall: false }); finish(G, 2); assert.equal(G.card.fallen, null); assert.equal(G.players[0].hand.length, 13);
  G = K.newGame(4, 'normal', undefined, false); K.proceed(G); finish(G, 2); assert.equal(G.card.fallen, null);
});
/* ---------- 選べるルール ---------- */
const only = (on, hands, extra) => { const G = table(hands.map((h) => [...h].sort((a, b) => a - b)), extra); G.local = Object.fromEntries(Object.keys(R.local).map((k) => [k, on.includes(k)])); return G; };
const J1 = 52, J2 = 53;
test('革命を切れる。ナナサン・クーデター・オーメン', () => {
  let G = only([], [[...set('5', 4), 50], [51], [47], [46]]); K.play(G, 0, set('5', 4)); assert.equal(G.card.revolution, false);
  for(const [key, r] of [['nana', '7'], ['coup', '9'], ['omen', '6']]){
    G = only([key], [[...set(r, 3), 50], [51], [47], [46]]); K.play(G, 0, set(r, 3)); assert.equal(G.card.revolution, true, key);
    G = only([], [[...set(r, 3), 50], [51], [47], [46]]); K.play(G, 0, set(r, 3)); assert.equal(G.card.revolution, false, key);
  }
  G = only(['omen', 'revolution'], [[...set('6', 3), ...set('5', 4), 50], [51], [47], [46]]); K.play(G, 0, set('6', 3)); for(const i of [1, 2, 3]) K.pass(G, i); K.play(G, 0, set('5', 4)); assert.equal(G.card.revolution, true); // もう動かない
});
test('ジョーカーとスペ3返し', () => {
  let G = only(['joker', 'spade', 'revolution'], [[J1, id('7'), id('7', 1), 50], [3, 0, 40], [id('9'), id('9', 1), 41], [J2, 42]]);
  assert.equal(K.shape([id('7'), J1]).rank, 4); assert.equal(K.play(G, 0, [J1]), null); assert.deepEqual(K.setsFor(G, 1), [[3]]); assert.match(K.whyNot(G, 1, [0]), /ジョーカーより強い/);
  assert.equal(K.play(G, 1, [3]), null); assert.equal(G.card.trick, null); assert.equal(G.card.turn, 1); assert.equal(G.card.log.at(-2).by, 'spade');
  G = only(['joker', 'revolution'], [[J1, id('7'), id('7', 1), 50], [3, 40], [id('9'), id('9', 1), 41], [J2, 42]]); assert.equal(K.play(G, 0, [id('7'), id('7', 1), J1]), null); assert.match(K.whyNot(G, 1, [40]), /3枚/);
  G = only(['joker', 'revolution'], [[J1, ...set('4', 3), 50], [3, 40], [41], [42]]); K.play(G, 0, [...set('4', 3), J1]); assert.equal(G.card.revolution, true);
  G = only(['joker'], [[J1, 50], [3, 40], [41], [42]]); K.play(G, 0, [J1]); assert.deepEqual(K.setsFor(G, 1), []); // スペ3返しなし
  for(let s = 0; s < 50; s++){ const D = K.newGame(s, 'normal', undefined, true, { joker: true }); K.proceed(D); assert.equal(new Set(D.players.flatMap((p) => p.hand)).size, 54); assert.equal(K.check(D), null); }
});
test('階段: 同じマークの3枚以上。同じ枚数の強い階段だけで返せる', () => {
  const run = (r, n, s = 0) => Array.from({ length: n }, (_, i) => id(r, s) + i * 4);
  let G = only(['run', 'eight', 'revolution'], [[...run('4', 3), 50], [...run('5', 3, 1), ...set('9', 3)], [...run('4', 3, 2), 47], [...run('7', 4, 3), 46]]);
  assert.match(K.whyNot(G, 0, run('4', 3).slice(0, 2)), /3枚以上/); assert.equal(K.play(G, 0, run('4', 3)), null);
  assert.match(K.whyNot(G, 1, set('9', 3)), /階段/); assert.equal(K.play(G, 1, run('5', 3, 1)), null); assert.match(K.whyNot(G, 2, run('4', 3, 2)), /より強い階段/);
  K.pass(G, 2); assert.equal(K.play(G, 3, run('7', 4, 3).slice(0, 3)), null); assert.notEqual(G.card.trick, null); // 8が入っていても流れない
  G = only([], [[...run('4', 3), 50], [51], [47], [46]]); assert.match(K.whyNot(G, 0, run('4', 3)), /同じ数字だけ/);
  G = only(['run', 'revolution'], [[...run('4', 4), 50], [51], [47], [46]]); K.play(G, 0, run('4', 4)); assert.equal(G.card.revolution, true);
  const wrap = [id('A'), id('2'), J1]; assert.equal(K.shape(wrap), null);
});
test('7渡し・10捨て: 選ぶまで進まない。渡し切っても上がれる', () => {
  let G = only(['seven'], [[...set('7', 2), 0, 1, 50], [51], [47], [46]]); K.play(G, 0, set('7', 2)); assert.equal(G.card.turn, 0); assert.deepEqual(G.card.ask, { who: 0, kind: 'give', count: 2, skip: 0, cut: false });
  assert.match(K.play(G, 0, [0]), /出せません/); assert.match(K.pass(G, 0), /パスできません/); assert.match(K.choose(G, 0, [0]), /2枚/); assert.match(K.choose(G, 0, [0, 51]), /手札にない/); assert.match(K.choose(G, 1, [51]), /選べません/);
  assert.deepEqual(copy(G), G); assert.equal(K.choose(G, 0, [0, 1]), null); assert.deepEqual(G.players[1].hand, [0, 1, 51]); assert.equal(G.card.turn, 1); assert.equal(G.card.ask, null);
  G = only(['seven'], [[...set('7', 2), 50], [51], [47], [46]]); K.play(G, 0, set('7', 2)); assert.equal(G.card.ask.count, 1); K.choose(G, 0, [50]); assert.deepEqual(G.card.finished, [0]); assert.equal(G.card.turn, 1);
  G = only(['ten'], [[id('10'), 0, 1], [51], [47], [46]]); K.play(G, 0, [id('10')]); K.choose(G, 0, [1]); assert.deepEqual(G.players[0].hand, [0]); assert.ok(G.card.played.includes(1));
  G = only(['seven'], [[id('7')], [51, 50], [47], [46]]); K.play(G, 0, [id('7')]); assert.equal(G.card.ask, null); assert.deepEqual(G.card.finished, [0]); // 7で上がったら渡さない
});
test('Qボンバー: 全員が捨て、同時に上がったら出した人から順', () => {
  let G = only(['queen'], [[id('Q'), ...set('5', 2), 50], [id('5', 2), 51], [47, 3], [id('5', 3)]]); K.play(G, 0, [id('Q')]); assert.match(K.choose(G, 0, 13), /数字/); assert.equal(K.choose(G, 0, 2), null);
  assert.deepEqual(G.card.log.at(-1).hit, [2, 1, 0, 1]); assert.deepEqual(G.card.finished, [3]); assert.equal(G.card.turn, 1);
  G = only(['queen'], [[id('Q'), id('5')], [51], [id('5', 2)], [id('5', 3)]]); K.play(G, 0, [id('Q')]); K.choose(G, 0, 2); assert.deepEqual(G.card.finished, [0, 2, 3, 1]); assert.equal(G.phase, 'CARD_RESULT');
});
test('9リバース・救急車・ろくろ首・砂嵐・数しば', () => {
  let G = only(['nine', 'five'], [[id('9'), 50], [51], [47], [id('A'), 46]]); K.play(G, 0, [id('9')]); assert.equal(G.card.turn, 3); K.play(G, 3, [id('A')]); assert.equal(G.card.turn, 2);
  for(const [key, r] of [['ambulance', '9'], ['neck', '6']]){ G = only([key], [[...set(r, 3), 50], [51], [47], [46]]); K.play(G, 0, set(r, 2)); assert.equal(G.card.trick, null); assert.equal(G.card.turn, 0); G = only([key], [[...set(r, 3), 50], [51], [47], [46]]); K.play(G, 0, set(r, 3)); assert.equal(G.card.turn, 1); }
  G = only(['storm'], [[...set('2', 3), 0], [...set('3', 3).map((x) => x + 1), 51], [47], [46]]); K.play(G, 0, set('2', 3)); assert.equal(K.play(G, 1, [1, 2, 3]), null); assert.equal(G.card.trick, null); assert.equal(G.card.turn, 1);
  G = only(['step'], [[id('5'), 50], [id('6'), 51], [id('7'), id('9'), 47], [46]]); K.play(G, 0, [id('5')]); K.play(G, 1, [id('6')]); assert.equal(G.card.chain, true); assert.match(K.whyNot(G, 2, [id('9')]), /数しば/); assert.equal(K.play(G, 2, [id('7')]), null);
});
test('反則上がり: 最下位から埋まる。都落ちと重なっても4人の順位が決まる', () => {
  let G = only(['foul'], [[51], [50, 0], [47, 1], [46, 2]]); K.play(G, 0, [51]); assert.deepEqual(G.card.fouls, [0]); assert.deepEqual(G.card.finished, []); assert.equal(G.card.turn, 1);
  G = only(['foul'], [[3], [50, 0], [47, 1], [46, 2]], { revolution: true }); K.play(G, 0, [3]); assert.deepEqual(G.card.fouls, [0]);
  G = only(['foul', 'fall'], [[51], [50, 0], [40], [46, 2]]); G.round = 2; G.players.forEach((p, i) => { p.rank = [2, 1, 3, 4][i]; p.ranks = [p.rank]; });
  K.play(G, 0, [51]); for(const i of [1, 2, 3]) K.pass(G, i); K.play(G, G.card.turn, [0]); K.play(G, 2, [40]); assert.equal(G.card.fallen, 1); assert.deepEqual(G.card.finished, [2, 3, 1, 0]); assert.equal(G.phase, 'CARD_RESULT');
});
test('すべてのルールを好きに混ぜても、壊れず終わる', () => {
  const keys = Object.keys(R.local); assert.deepEqual(keys.filter((k) => R.local[k].on), ['revolution', 'trade', 'fall', 'eight', 'jack']);
  for(let s = 0; s < 60; s++){
    const on = s === 0 ? () => true : (k) => (Math.imul(s, 2654435761) >>> keys.indexOf(k)) & 1, G = K.newGame(s, s % 3 ? 'normal' : 'easy', undefined, false, Object.fromEntries(keys.map((k) => [k, !!on(k)])));
    let turns = 0, half = null; while(G.phase !== 'FINAL'){ assert.equal(K.check(G), null); assert.ok(++turns < 20000); if(turns === 300) half = copy(G); if(!K.cpuTurn(G)) K.proceed(G); } assert.deepEqual(auto(half), G);
  }
});
