/* CARD & CAPITAL のルール（大富豪、契約、景気、入札、シーズン進行）とCPU。画面には触らない。
   状態 G は JSON にそのまま書けるので、保存・復元はそのまま行える。 */
const CapitalCore = (() => {
  const Random = typeof NazoRandom !== 'undefined' ? NazoRandom : require('../common/random.js');
  const RULES = Object.freeze({
    version: 1, rounds: 12, cash: 1500, slots: 3, offers: 4, step: 50, premium: 0.2, rewards: [1000, 750, 500, 350],
    // 収益の係数は 10000 = 1.0 倍
    contracts: {
      public: { name: '公共サービス', role: '安全・少額', price: 600, term: 2, yield: 75, back: 600, rate: { boom: 10000, normal: 10000, slump: 10000 } },
      food: { name: '食料供給', role: '守り', price: 900, term: 2, yield: 130, back: 900, rate: { boom: 11000, normal: 10000, slump: 9000 } },
      transit: { name: '都市物流', role: '中期の主力', price: 1200, term: 3, yield: 185, back: 1200, rate: { boom: 13000, normal: 10000, slump: 6000 } },
      tech: { name: '技術開発', role: '高変動', price: 1200, term: 2, yield: 260, back: 1100, rate: { boom: 18000, normal: 10000, slump: 1500 } },
      tour: { name: '観光事業', role: '景気に敏感', price: 800, term: 2, yield: 170, back: 750, rate: { boom: 17000, normal: 10000, slump: 2500 } },
      renew: { name: '再生設備', role: '資本を集中', price: 1500, term: 3, yield: 240, back: 1500, rate: { boom: 11500, normal: 10000, slump: 8000 } }
    },
    forecasts: { bull: { name: '強気', odds: { boom: 60, normal: 30, slump: 10 } }, flat: { name: '中立', odds: { boom: 25, normal: 50, slump: 25 } }, bear: { name: '弱気', odds: { boom: 10, normal: 30, slump: 60 } } },
    // 大富豪のローカルルール。on は最初から入れておくもの
    local: {
      trade: { name: 'カード交換', on: true, text: '2期目から、前の期の4位は強い2枚を1位に、3位は強い1枚を2位に渡す。勝った方は好きなカードを同じ枚数返す' },
      fall: { name: '都落ち', on: true, text: '前の期の1位は、ほかの人に先に上がられたら、その場で4位になる' },
      eight: { name: '8切り', on: true, text: '8を出すと場が流れ、出した人からもう一度始まる' },
      jack: { name: 'イレブンバック', on: true, text: 'Jを出すと、場が流れるまで強さが逆になる' },
      five: { name: '5飛ばし', on: false, text: '5を出した枚数だけ、次の人を飛ばす' },
      lock: { name: 'しばり', on: false, text: '場と同じマークで出すと、場が流れるまでそのマークしか出せない' }
    },
    economies: { boom: '好況', normal: '平常', slump: '不況' },
    ai: { count: 0.44, keep: 2.94, take: -0.22, finish: 7.67, strong: 3.57, revolution: 0.69, pass: -3.59, cut: 1, easyPass: 0.1, reserve: 500, reservePenalty: 8, spread: 120, chance: { open: 0.5, above: 0.7, more: 0.1, same: 0.5, sameRich: 1, below: 0.02 }, style: { careful: 1.5, standard: 1, bold: 0.4 } }
  });
  const R = RULES, STATES = ['boom', 'normal', 'slump'];
  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'], SUITS = ['♣', '♦', '♥', '♠'];
  const rankOf = (id) => Math.floor(id / 4), suitOf = (id) => id % 4;
  const power = (rank, revolution) => revolution ? 12 - rank : rank;

  // 用途ごとに分けた乱数。続きの位置は G に残る
  function draw(G, stream, use){ const r = new Random(G.random[stream]); const v = use(r); G.random[stream] = r.a; return v; }

  /* ---------- 大富豪 ---------- */
  const suitsOf = (cards) => cards.map(suitOf).sort().join('');
  // 上がったか、都落ちで抜けたか
  const isOut = (c, i) => c.finished.includes(i) || c.fallen === i;
  // いま強さが逆か。革命とイレブンバックが重なると元に戻る
  const flipped = (c) => c.revolution !== !!c.back;
  // 出せない理由。出せるなら null。revolution は「いま逆か」、lock はしばりのマーク（なければ null）
  function refuse(hand, trick, revolution, cards, lock = null){
    if(!cards.length) return 'カードを選んでください';
    if(new Set(cards).size !== cards.length || cards.some((c) => !hand.includes(c))) return '手札にないカードです';
    if(cards.some((c) => rankOf(c) !== rankOf(cards[0]))) return '同じ数字だけを組にできます';
    if(!trick) return null;
    if(cards.length !== trick.length) return `場と同じ${trick.length}枚で出します`;
    if(power(rankOf(cards[0]), revolution) <= power(rankOf(trick[0]), revolution)) return `場の${RANKS[rankOf(trick[0])]}より強い数字が必要です`;
    if(lock && suitsOf(cards) !== lock) return `しばり中です。${[...lock].map((s) => SUITS[s]).join('')}で出します`;
    return null;
  }
  function groups(hand){ const m = new Map(); for(const c of [...hand].sort((a, b) => a - b)) m.set(rankOf(c), [...(m.get(rankOf(c)) || []), c]); return m; }
  function legalSets(hand, trick, revolution, lock = null){
    const list = [];
    for(let cards of groups(hand).values()){
      if(lock) cards = cards.filter((c) => lock.includes(String(suitOf(c))));
      for(let n = 1; n <= cards.length; n++){ const set = cards.slice(0, n); if(!refuse(hand, trick, revolution, set, lock)) list.push(set); }
    }
    return list;
  }
  // いまの場での「出せる組」と「出せない理由」
  const setsFor = (G, who) => legalSets(G.players[who].hand, G.card.trick, flipped(G.card), G.card.lock);
  const whyNot = (G, who, cards) => refuse(G.players[who].hand, G.card.trick, flipped(G.card), cards, G.card.lock);
  const after = (i) => (i + 1) % 4;
  function nextOf(from, ok){ for(let i = after(from), n = 0; n < 4; i = after(i), n++) if(ok(i)) return i; return null; }

  function deal(G){
    const deck = [...Array(52).keys()];
    draw(G, 'deck', (r) => { for(let i = 51; i > 0; i--){ const j = r.int(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; } });
    G.players.forEach((p, i) => { p.hand = deck.slice(i * 13, i * 13 + 13).sort((a, b) => a - b); });
    const lead = G.round === 1 ? G.players.findIndex((p) => p.hand.includes(1)) : G.players.findIndex((p) => p.rank === 4); // 1 = 3♦
    G.card = { turn: lead, trick: null, last: null, passed: [], finished: [], revolution: false, back: false, lock: null, fallen: null, gone: [], played: [], log: [] };
    G.trade = [];
    if(!(G.local || {}).trade || G.round === 1){ G.phase = 'CARD_PLAY'; return; }
    // 負けた方の強いカードは自動で渡る。勝った方がCPUなら、お返しもその場で決める
    const who = (rank) => G.players.findIndex((p) => p.rank === rank);
    G.trade = [[who(1), who(4), 2], [who(2), who(3), 1]].map(([winner, loser, count]) => {
      const gift = [...G.players[loser].hand].sort((a, b) => b - a).slice(0, count); move(G, loser, winner, gift);
      return { winner, loser, count, gift, back: null };
    });
    for(const t of G.trade) if(G.players[t.winner].cpu) giveBack(G, t.winner, chooseGift(G, t.winner));
    G.phase = 'CARD_TRADE';
  }
  function move(G, from, to, cards){
    G.players[from].hand = G.players[from].hand.filter((c) => !cards.includes(c));
    G.players[to].hand = [...G.players[to].hand, ...cards].sort((a, b) => a - b);
  }
  function refuseGift(G, who, cards){
    const t = (G.trade || []).find((e) => e.winner === who && !e.back);
    if(!t) return '今は渡せません';
    if(new Set(cards).size !== cards.length || cards.some((c) => !G.players[who].hand.includes(c))) return '手札にないカードです';
    return cards.length === t.count ? null : `渡すカードを${t.count}枚選んでください`;
  }
  function giveBack(G, who, cards){
    const why = refuseGift(G, who, cards); if(why) return why;
    const t = G.trade.find((e) => e.winner === who); t.back = [...cards]; move(G, who, t.loser, t.back); return null;
  }
  // CPUのお返し: 弱いカードから。組になっているカードと、8切りの8は残したい
  function chooseGift(G, who){
    const hand = G.players[who].hand, own = groups(hand), cost = (c) => rankOf(c) + (own.get(rankOf(c)).length - 1) * 2.5 + (G.local.eight && RANKS[rankOf(c)] === '8' ? 5 : 0);
    return [...hand].sort((a, b) => cost(a) - cost(b) || a - b).slice(0, G.trade.find((e) => e.winner === who).count);
  }
  function moveOn(G, skip = 0, cut = false){
    const c = G.card, waiting = [1, 2, 3].map((n) => (c.turn + n) % 4).filter((i) => i !== c.last && !c.passed.includes(i) && !isOut(c, i));
    if(!cut && waiting.length > skip){ c.turn = waiting[skip]; return; }
    // 場が流れる
    const lead = c.finished.includes(c.last) ? nextOf(c.last, (i) => !isOut(c, i)) : c.last;
    c.trick = null; c.last = null; c.passed = []; c.back = false; c.lock = null; c.turn = lead; c.log.push({ clear: true, lead });
  }
  function play(G, who, cards){
    const c = G.card;
    if(G.phase !== 'CARD_PLAY' || c.turn !== who) return '今は出せません';
    const p = G.players[who], why = whyNot(G, who, cards), local = G.local || {}, rank = RANKS[rankOf(cards[0])];
    if(why) return why;
    p.hand = p.hand.filter((x) => !cards.includes(x));
    const lock = !!local.lock && !!c.trick && !c.lock && suitsOf(c.trick) === suitsOf(cards), cut = !!local.eight && rank === '8', back = !!local.jack && rank === 'J', skip = local.five && rank === '5' ? cards.length : 0;
    if(lock) c.lock = suitsOf(cards);
    if(back) c.back = !c.back;
    c.trick = [...cards]; c.last = who; c.played.push(...cards);
    if(cards.length === 4) c.revolution = !c.revolution;
    c.log.push({ who, cards: [...cards], revolution: cards.length === 4, cut, back, lock, skip });
    if(!p.hand.length){
      c.finished.push(who);
      const king = G.round > 1 ? G.players.findIndex((x) => x.rank === 1) : -1; // rank はまだ前の期の順位
      if(local.fall && c.finished.length === 1 && king >= 0 && king !== who){ // 残した手札は伏せたまま抜く（CPUにも見せない）
        c.fallen = king; c.gone = G.players[king].hand; G.players[king].hand = []; c.log[c.log.length - 1].fall = king;
      }
    }
    const rest = [0, 1, 2, 3].filter((i) => !isOut(c, i));
    if(rest.length === 1){ c.finished.push(rest[0]); if(c.finished.length === 3) c.finished.push(c.fallen); settleCards(G); }
    else moveOn(G, skip, cut);
    return null;
  }
  function pass(G, who){
    const c = G.card;
    if(G.phase !== 'CARD_PLAY' || c.turn !== who) return '今はパスできません';
    if(!c.trick) return '場が空のときはパスできません';
    c.passed.push(who); c.log.push({ who, pass: true }); moveOn(G);
    return null;
  }
  function settleCards(G){
    G.phase = 'CARD_RESULT';
    G.card.finished.forEach((who, i) => {
      const p = G.players[who]; p.rank = i + 1; p.ranks.push(i + 1); if(i === 0) p.firsts++;
      pay(G, who, 'reward', R.rewards[i]);
    });
  }

  /* ---------- お金 ---------- */
  function pay(G, who, type, amount, contract = null){
    const p = G.players[who], before = p.cash;
    p.cash += amount; p.totals[type] += amount;
    G.ledger.push({ id: G.ledger.length + 1, round: G.round, player: who, type, amount, before, after: p.cash, contract });
  }
  const assets = (p) => p.cash + p.contracts.reduce((sum, c) => sum + R.contracts[c.def].back, 0);
  const yieldOf = (def, economy) => Math.floor(R.contracts[def].yield * R.contracts[def].rate[economy] / 10000);
  const maxBid = (def) => { const c = R.contracts[def]; return c.price + Math.floor(c.price * R.premium / R.step) * R.step; };
  const expected = (def, odds) => STATES.reduce((sum, s) => sum + yieldOf(def, s) * odds[s], 0) / STATES.reduce((sum, s) => sum + odds[s], 0);
  const average = STATES.reduce((o, s) => { o[s] = Object.values(R.forecasts).reduce((sum, f) => sum + f.odds[s], 0); return o; }, {});
  // 次期は予報の確率、その先は予報3種類の平均で見積もる
  function outlook(def, forecast, bid){
    const c = R.contracts[def], income = expected(def, R.forecasts[forecast].odds) + expected(def, average) * (c.term - 1);
    return { income, profit: income + c.back - bid, worst: yieldOf(def, 'slump') * c.term + c.back - bid, best: yieldOf(def, 'boom') * c.term + c.back - bid };
  }

  /* ---------- 期の進行 ---------- */
  function newGame(seed, difficulty = 'normal', styles = ['standard', 'careful', 'standard', 'bold'], human = true, local = Object.fromEntries(Object.entries(R.local).map(([k, v]) => [k, v.on]))){
    const names = ['あなた', 'CPU A', 'CPU B', 'CPU C'];
    const G = {
      version: R.version, seed, difficulty, local: { ...local }, round: 0, phase: 'NEW', economy: 'normal', forecast: null,
      random: Object.fromEntries(['deck', 'market', 'forecast', 'economy', 'cpu', 'tie'].map((k, i) => [k, Random.mix(seed, i + 1)])),
      players: names.map((name, i) => ({ name, cpu: !(human && i === 0), style: styles[i], cash: R.cash, contracts: [], hand: [], rank: null, ranks: [], firsts: 0, totals: { reward: 0, yield: 0, back: 0, bid: 0 }, history: [] })),
      card: null, offers: [], orders: [], report: [], result: [], rivals: {}, ledger: [], serial: 0
    };
    enterRound(G); return G;
  }
  // 景気の確定、収益、満期をまとめて一度だけ行う
  function enterRound(G){
    G.round++; G.offers = []; G.orders = []; G.result = []; G.card = null;
    if(G.round > 1){
      const odds = R.forecasts[G.forecast].odds;
      G.economy = draw(G, 'economy', (r) => { let n = r.next() * 100; for(const s of STATES){ n -= odds[s]; if(n < 0) return s; } return 'slump'; });
    }
    G.report = [];
    G.players.forEach((p, who) => {
      for(const c of p.contracts){
        const income = yieldOf(c.def, G.economy); pay(G, who, 'yield', income, c.id); c.earned += income; c.left--;
        const done = c.left === 0; if(done) pay(G, who, 'back', R.contracts[c.def].back, c.id);
        G.report.push({ who, def: c.def, income, back: done ? R.contracts[c.def].back : 0, left: c.left, profit: done ? c.earned + R.contracts[c.def].back - c.paid : null });
      }
      p.contracts = p.contracts.filter((c) => c.left > 0);
    });
    G.phase = 'ROUND_START';
  }
  function openMarket(G){
    G.forecast = draw(G, 'forecast', (r) => r.pick(Object.keys(R.forecasts)));
    const list = Object.keys(R.contracts).filter((k) => R.contracts[k].term <= R.rounds - G.round);
    if(!list.length){ closeRound(G); enterRound(G); return; }
    G.offers = draw(G, 'market', (r) => { const rest = [...list], out = []; while(rest.length && out.length < R.offers) out.push(rest.splice(r.int(0, rest.length - 1), 1)[0]); return out; });
    G.phase = 'MARKET_SELECT';
    // CPUの注文は、人の入力より先に決めて動かさない
    G.orders = G.players.map((p, i) => p.cpu ? draw(G, 'cpu', (r) => chooseBid(marketView(G, i), r)) : undefined).map((o) => o === undefined ? 'waiting' : o);
    if(!G.orders.includes('waiting')) resolve(G);
  }
  function refuseBid(G, who, order){
    if(order === null) return null;
    const p = G.players[who];
    if(!order || !G.offers.includes(order.def)) return 'その契約は出ていません';
    const c = R.contracts[order.def];
    if(p.contracts.length >= R.slots) return `契約は${R.slots}件までです`;
    if(!Number.isInteger(order.bid) || order.bid < c.price || (order.bid - c.price) % R.step) return `入札は${c.price} Crから${R.step} Cr単位です`;
    if(order.bid > maxBid(order.def)) return `上限は${maxBid(order.def)} Crです`;
    if(order.bid > p.cash) return '現金が足りません';
    return null;
  }
  function submit(G, who, order){
    if(G.phase !== 'MARKET_SELECT' || G.orders[who] !== 'waiting') return '今は入札できません';
    const why = refuseBid(G, who, order); if(why) return why;
    G.orders[who] = order && { def: order.def, bid: order.bid };
    if(!G.orders.includes('waiting')) resolve(G);
    return null;
  }
  function resolve(G){
    const before = G.players.map((p) => ({ cash: p.cash, assets: assets(p) }));
    G.result = G.offers.map((def) => {
      const bids = G.orders.map((o, who) => ({ who, o })).filter((b) => b.o && b.o.def === def).map((b) => ({ who: b.who, bid: b.o.bid }));
      G.rivals[def] = { count: bids.length, top: bids.length ? Math.max(...bids.map((b) => b.bid)) - R.contracts[def].price : 0, winner: null };
      if(!bids.length) return { def, bids, winner: null, tie: null };
      const top = Math.max(...bids.map((b) => b.bid)); let last = bids.filter((b) => b.bid === top), tie = null;
      if(last.length > 1){
        const poor = Math.min(...last.map((b) => before[b.who].assets)); last = last.filter((b) => before[b.who].assets === poor); tie = 'assets';
        if(last.length > 1){ last = [draw(G, 'tie', (r) => r.pick(last))]; tie = 'draw'; }
      }
      const { who, bid } = last[0]; G.rivals[def].winner = who; pay(G, who, 'bid', -bid, G.serial + 1);
      G.players[who].contracts.push({ id: ++G.serial, def, round: G.round, paid: bid, left: R.contracts[def].term, earned: 0 });
      return { def, bids, winner: who, tie };
    });
    G.before = before; G.phase = 'MARKET_RESULT';
  }
  const closeRound = (G) => G.players.forEach((p) => p.history.push(assets(p)));
  // 「次へ」。人の入力を待つ場面では何もしない
  function proceed(G){
    if(G.phase === 'ROUND_START') deal(G);
    else if(G.phase === 'CARD_TRADE'){ if(G.trade.some((t) => !t.back)) return false; G.phase = 'CARD_PLAY'; }
    else if(G.phase === 'CARD_RESULT'){
      if(G.round < R.rounds) openMarket(G);
      else{
        G.players.forEach((p, who) => { // 普通は残らない。残っていたら返戻額で清算する
          for(const c of p.contracts){ console.warn('最終期に契約が残っていました', c); pay(G, who, 'back', R.contracts[c.def].back, c.id); }
          p.contracts = [];
        });
        closeRound(G); G.phase = 'FINAL';
      }
    }else if(G.phase === 'MARKET_RESULT'){ closeRound(G); enterRound(G); }
    else return false;
    return true;
  }
  function standings(G){ // 総資産 → カード1位の回数。両方同じなら同順位
    const list = G.players.map((p, who) => ({ who, assets: assets(p), firsts: p.firsts })).sort((a, b) => b.assets - a.assets || b.firsts - a.firsts);
    list.forEach((e, i) => { const up = list[i - 1]; e.place = up && up.assets === e.assets && up.firsts === e.firsts ? up.place : i + 1; });
    return list;
  }

  /* ---------- CPU ----------
     CPUに渡すのは下の「見えているもの」だけ。他人の手札、先の乱数、人の未確定の入札は入れない。 */
  function cardView(G, who){
    const c = G.card;
    return { hand: [...G.players[who].hand], trick: c.trick && [...c.trick], revolution: c.revolution, back: !!c.back, lock: c.lock || null, local: { ...G.local }, played: [...c.played], counts: G.players.map((p) => p.hand.length), others: [0, 1, 2, 3].filter((i) => i !== who && !isOut(c, i) && !c.passed.includes(i)).length, difficulty: G.difficulty };
  }
  function chooseCards(view, r){
    const { hand, trick, revolution, local } = view, now = flipped(view), sets = legalSets(hand, trick, now, view.lock), W = R.ai;
    if(!sets.length) return null;
    if(view.difficulty === 'easy'){
      if(trick && r.next() < W.easyPass) return null;
      const low = (s) => power(rankOf(s[0]), now);
      return sets.sort((a, b) => trick ? low(a) - low(b) : b.length - a.length || low(a) - low(b))[0];
    }
    const left = Array(13).fill(4); for(const c of [...view.played, ...hand]) left[rankOf(c)]--; // 他の3人が持つ枚数
    const own = groups(hand), strength = (cards, rev) => cards.length ? cards.reduce((s, c) => s + power(rankOf(c), rev), 0) / cards.length / 12 : 0;
    let best = trick ? { value: W.pass, set: null } : { value: -Infinity, set: null };
    for(const set of sets){
      const rank = rankOf(set[0]), n = set.length, rev = n === 4 ? !revolution : revolution, cut = local.eight && RANKS[rank] === '8', turned = rev !== (view.back !== !!(local.jack && RANKS[rank] === 'J')), rest = hand.filter((c) => !set.includes(c));
      const above = cut ? 0 : left.filter((k, i) => k >= n && power(i, turned) > power(rank, turned)).length;
      const kinds = groups(rest).size, str = power(rank, revolution) / 12;
      const value = n * W.count + (own.get(rank).length === n ? W.keep : 0) + W.take / (1 + above) + W.finish * (kinds === 0 ? 1 : kinds === 1 ? 0.6 : kinds === 2 ? 0.3 : 0)
        + (cut ? W.cut : 0) - W.strong * str * (kinds <= 1 ? 0 : 1) + (n === 4 ? W.revolution * (strength(rest, rev) - strength(rest, revolution)) : 0);
      if(value > best.value + 1e-9 || (Math.abs(value - best.value) <= 1e-9 && r.next() < 0.5)) best = { value, set };
    }
    return best.set;
  }
  function marketView(G, who){
    const p = G.players[who];
    return { cash: p.cash, held: p.contracts.length, style: p.style, offers: [...G.offers], forecast: G.forecast, rivals: Object.fromEntries(Object.entries(G.rivals).map(([k, v]) => [k, { count: v.count, top: v.top, richer: v.winner !== null && assets(G.players[v.winner]) > assets(p) }])) };
  }
  /* 1期に買えるのは1件だけなので、利回りより「1件で増える額」を見る。
     評価 = 落札できる見込み × (期待利益 - 現金が減りすぎる不安 - 不況が続いたときの損 × 性格)
     見込みは、同じ契約が前に出たときの公開結果（入札した人数と落札額）から見積もる。
     同額なら総資産の少ない方が勝つので、前の落札者が自分より金持ちなら同額でも見込みがある。
     全員が同じ契約に集まらないよう、評価の高いものほど選ばれやすいくじで決める */
  function winChance(extra, last){
    const W = R.ai.chance;
    if(!last || !last.count) return Math.min(0.95, W.open + extra / R.step * W.more);
    return extra > last.top ? Math.min(0.95, W.above + (extra - last.top) / R.step * W.more) : extra === last.top ? (last.richer ? W.sameRich : W.same) : W.below;
  }
  function chooseBid(view, r){
    const W = R.ai; if(view.held >= R.slots) return null;
    const list = [];
    for(const def of view.offers){
      let best = null;
      for(let bid = R.contracts[def].price; bid <= Math.min(maxBid(def), view.cash); bid += R.step){
        const o = outlook(def, view.forecast, bid); if(o.profit <= 0) break;
        const value = winChance(bid - R.contracts[def].price, view.rivals[def]) * (o.profit - (view.cash - bid < W.reserve ? bid * W.reservePenalty / 100 : 0) - Math.max(0, -o.worst) * W.style[view.style]);
        if(value > 0 && (!best || value > best.value)) best = { value, order: { def, bid } };
      }
      if(best) list.push(best);
    }
    if(!list.length) return null;
    const top = Math.max(...list.map((e) => e.value)), weight = (e) => Math.exp((e.value - top) / W.spread);
    let n = r.next() * list.reduce((sum, e) => sum + weight(e), 0);
    for(const e of list){ n -= weight(e); if(n < 0) return e.order; }
    return list[list.length - 1].order;
  }
  function cpuTurn(G){ // 手番がCPUなら1手進める
    if(G.phase !== 'CARD_PLAY' || !G.players[G.card.turn].cpu) return false;
    const who = G.card.turn, cards = draw(G, 'cpu', (r) => chooseCards(cardView(G, who), r));
    if(cards) play(G, who, cards); else pass(G, who);
    return true;
  }

  // おかしな状態を見つける（保存データの検査とテストで使う）。問題なければ null
  function check(G){
    try{
      if(G.version !== R.version || !['ROUND_START', 'CARD_TRADE', 'CARD_PLAY', 'CARD_RESULT', 'MARKET_SELECT', 'MARKET_RESULT', 'FINAL'].includes(G.phase)) return '版か場面が違います';
      if(!Number.isInteger(G.round) || G.round < 1 || G.round > R.rounds || G.players.length !== 4) return '期か人数が違います';
      if(!R.economies[G.economy] || Object.values(G.random).length !== 6 || !Object.values(G.random).every(Number.isInteger)) return '景気か乱数が違います';
      for(const p of G.players){
        if(!Number.isInteger(p.cash) || p.cash < 0) return '現金が正しくありません';
        if(p.contracts.length > R.slots || p.contracts.some((c) => !R.contracts[c.def] || c.left < 1 || c.left > R.contracts[c.def].term)) return '契約が正しくありません';
        if(p.cash !== R.cash + Object.values(p.totals).reduce((a, b) => a + b, 0)) return '収支が合いません';
        if(typeof p.cpu !== 'boolean' || !R.ai.style[p.style] || !Array.isArray(p.history) || p.ranks.length !== G.round - (['ROUND_START', 'CARD_TRADE', 'CARD_PLAY'].includes(G.phase) ? 1 : 0)) return '記録が足りません';
      }
      if(G.card){
        const all = [...G.players.flatMap((p) => p.hand), ...G.card.played, ...(G.card.gone || [])];
        if(all.length !== 52 || new Set(all).size !== 52 || all.some((c) => !Number.isInteger(c) || c < 0 || c > 51)) return 'カードが正しくありません';
        if(G.phase === 'CARD_PLAY' && !G.players[G.card.turn].hand.length) return '手番が正しくありません';
      }
      if(G.phase === 'CARD_TRADE' && !(Array.isArray(G.trade) && G.trade.length === 2 && G.card && G.trade.every((t) => t.gift.length === t.count && (!t.back || t.back.length === t.count)))) return 'カード交換が正しくありません';
      if(['MARKET_SELECT', 'MARKET_RESULT'].includes(G.phase) && (!R.forecasts[G.forecast] || !G.offers.every((d) => R.contracts[d]) || G.orders.length !== 4)) return '市場が正しくありません';
      return null;
    }catch{ return '中身が足りません'; }
  }
  return { RULES, RANKS, SUITS, rankOf, suitOf, power, refuse, groups, legalSets, flipped, setsFor, whyNot, refuseGift, giveBack, chooseGift, play, pass, assets, yieldOf, maxBid, expected, outlook, newGame, enterRound, openMarket, refuseBid, submit, resolve, proceed, standings, cardView, chooseCards, marketView, chooseBid, cpuTurn, check };
})();
if(typeof module !== 'undefined') module.exports = CapitalCore;
