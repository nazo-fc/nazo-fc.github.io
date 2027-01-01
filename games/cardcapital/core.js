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
      revolution: { name: '革命', group: '定番', on: true, text: '同じ数字4枚以上で、その期の間ずっと強さが逆になる。もう一度起きると戻る' },
      trade: { name: 'カード交換', group: '定番', on: true, text: '2期目から、前の期の4位は強い2枚を1位に、3位は強い1枚を2位に渡す。勝った方は好きなカードを同じ枚数返す' },
      fall: { name: '都落ち', group: '定番', on: true, text: '前の期の1位は、ほかの人に先に上がられたら、その場で4位になる' },
      eight: { name: '8切り', group: '定番', on: true, text: '8を出すと場が流れ、出した人からもう一度始まる' },
      jack: { name: 'イレブンバック', group: '定番', on: true, text: 'Jを出すと、場が流れるまで強さが逆になる' },
      joker: { name: 'ジョーカー', group: 'カードと出し方', on: false, text: '2枚入れる。1枚ならいちばん強く、同じ数字の組に混ぜると代わりになる。階段には使えない' },
      spade: { name: 'スペ3返し', group: 'カードと出し方', on: false, text: 'ジョーカー1枚には♠3で勝てて、場が流れる（ジョーカー入りのときだけ）' },
      run: { name: '階段', group: 'カードと出し方', on: false, text: '同じマークの続き番号3枚以上を1組で出せる。場の階段には同じ枚数の強い階段で。数字の効果は付かない' },
      storm: { name: '砂嵐', group: 'カードと出し方', on: false, text: '3の3枚組は、どんな3枚組（階段以外）にも勝てて、場が流れる' },
      lock: { name: 'しばり', group: 'カードと出し方', on: false, text: '場と同じマークで出すと、場が流れるまでそのマークしか出せない' },
      step: { name: '数しば', group: 'カードと出し方', on: false, text: '場の次の数字を出すと、場が流れるまで次の数字しか出せない（階段以外）' },
      five: { name: '5飛ばし', group: '数字の効果', on: false, text: '5を出した枚数だけ、次の人を飛ばす' },
      seven: { name: '7渡し', group: '数字の効果', on: false, text: '7を出した枚数だけ、手札を次の人に渡す' },
      nine: { name: '9リバース', group: '数字の効果', on: false, text: '9を出すと、順番が逆回りになる（その期の間）' },
      ten: { name: '10捨て', group: '数字の効果', on: false, text: '10を出した枚数だけ、手札を捨てられる' },
      queen: { name: 'Qボンバー', group: '数字の効果', on: false, text: 'Qを出して数字を1つ言うと、全員がその数字を全部捨てる' },
      ambulance: { name: '救急車', group: '数字の効果', on: false, text: '9の2枚組で場が流れる' },
      neck: { name: 'ろくろ首', group: '数字の効果', on: false, text: '6の2枚組で場が流れる' },
      nana: { name: 'ナナサン革命', group: '革命と上がり', on: false, text: '7の3枚組でも革命になる' },
      coup: { name: 'クーデター', group: '革命と上がり', on: false, text: '9の3枚組でも革命になる' },
      omen: { name: 'オーメン', group: '革命と上がり', on: false, text: '6の3枚組で革命になり、その期はもう革命が起きない' },
      foul: { name: '反則上がり', group: '革命と上がり', on: false, text: '2（革命中は3）・8・ジョーカーで上がると、最下位になる' }
    },
    economies: { boom: '好況', normal: '平常', slump: '不況' },
    ai: { count: 0.44, keep: 2.94, take: -0.22, finish: 7.67, strong: 3.57, revolution: 0.69, pass: -3.59, cut: 1, joker: 2.5, easyPass: 0.1, reserve: 500, reservePenalty: 8, spread: 120, chance: { open: 0.5, above: 0.7, more: 0.1, same: 0.5, sameRich: 1, below: 0.02 }, style: { careful: 1.5, standard: 1, bold: 0.4 } }
  });
  const R = RULES, STATES = ['boom', 'normal', 'slump'];
  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'], SUITS = ['♣', '♦', '♥', '♠'];
  const JOKER = 13, isJoker = (id) => id >= 52; // 52 と 53 がジョーカー
  const rankOf = (id) => Math.floor(id / 4), suitOf = (id) => id % 4;
  const power = (rank, revolution) => rank === JOKER ? JOKER : revolution ? 12 - rank : rank;
  // 組の種類。同じ数字（ジョーカー込み）なら { rank }、階段なら { rank: いちばん小さい数字, run: true }、どちらでもなければ null
  function shape(cards){
    const real = cards.filter((c) => !isJoker(c)).sort((a, b) => a - b);
    if(!real.length) return { rank: JOKER, run: false };
    if(real.every((c) => rankOf(c) === rankOf(real[0]))) return { rank: rankOf(real[0]), run: false };
    if(real.length === cards.length && cards.length >= 3 && real.every((c, i) => c === real[0] + i * 4)) return { rank: rankOf(real[0]), run: true };
    return null;
  }

  // 用途ごとに分けた乱数。続きの位置は G に残る
  function draw(G, stream, use){ const r = new Random(G.random[stream]); const v = use(r); G.random[stream] = r.a; return v; }

  /* ---------- 大富豪 ---------- */
  const suitsOf = (cards) => cards.map(suitOf).sort().join('');
  // 上がったか、都落ちで抜けたか
  const isOut = (c, i) => c.finished.includes(i) || c.fallen === i || (c.sunk || []).includes(i);
  // いま強さが逆か。革命とイレブンバックが重なると元に戻る
  const flipped = (c) => c.revolution !== !!c.back;
  const suitOk = (cards, lock) => { const real = cards.filter((c) => !isJoker(c)).map((c) => String(suitOf(c))); return real.every((s) => lock.includes(s)) && (real.length < cards.length || suitsOf(cards) === lock); };
  // 出せない理由。出せるなら null。revolution は「いま逆か」、lock はしばりのマーク（なければ null）、x は階段などの追加ルール
  function refuse(hand, trick, revolution, cards, lock = null, x = {}){
    if(!cards.length) return 'カードを選んでください';
    if(new Set(cards).size !== cards.length || cards.some((c) => !hand.includes(c))) return '手札にないカードです';
    const s = shape(cards);
    if(!s || (s.run && !x.run)) return x.run ? '同じ数字か、同じマークの続き番号3枚以上です' : '同じ数字だけを組にできます';
    if(!trick) return null;
    if(cards.length !== trick.length) return `場と同じ${trick.length}枚で出します`;
    const t = shape(trick);
    if(t.run !== s.run) return t.run ? '場は階段です。階段で返します' : '場は同じ数字の組です。階段では返せません';
    if(!s.run && x.storm && cards.length === 3 && s.rank === 0 && !cards.some(isJoker)) return null;
    if(x.spade && trick.length === 1 && t.rank === JOKER && cards[0] === 3) return null;
    if(power(s.rank, revolution) <= power(t.rank, revolution)) return `場の${t.rank === JOKER ? 'ジョーカー' : RANKS[t.rank]}より強い${s.run ? '階段' : '数字'}が必要です`;
    if(x.chain && s.rank !== JOKER && power(s.rank, revolution) !== power(t.rank, revolution) + 1) return '数しば中です。場の次の数字だけ出せます';
    if(lock && !suitOk(cards, lock)) return `しばり中です。${[...lock].map((s) => SUITS[s]).join('')}で出します`;
    return null;
  }
  function groups(hand){ const m = new Map(); for(const c of [...hand].sort((a, b) => a - b)) m.set(rankOf(c), [...(m.get(rankOf(c)) || []), c]); return m; }
  function legalSets(hand, trick, revolution, lock = null, x = {}){
    const list = [], jokers = hand.filter(isJoker), add = (set) => { if(!refuse(hand, trick, revolution, set, lock, x)) list.push(set); };
    for(let cards of groups(hand).values()){
      if(lock && !isJoker(cards[0])) cards = cards.filter((c) => lock.includes(String(suitOf(c))));
      for(let n = 1; n <= cards.length; n++) add(cards.slice(0, n));
      if(cards.length && !isJoker(cards[0])) for(let j = 1; j <= jokers.length; j++) for(let n = 1; n <= cards.length; n++) add([...cards.slice(0, n), ...jokers.slice(0, j)]);
    }
    if(x.spade && trick && hand.includes(3) && hand.some((c) => c < 3)) add([3]);
    if(x.run) for(const c of hand) if(!isJoker(c)) for(let set = [c]; hand.includes(set[set.length - 1] + 4) && !isJoker(set[set.length - 1] + 4);){ set = [...set, set[set.length - 1] + 4]; if(set.length >= 3) add(set); }
    return list;
  }
  // 追加ルールのうち、出せる組に関わるもの
  const extras = (c, local) => ({ run: !!local.run, storm: !!local.storm, spade: !!local.spade && !!local.joker, chain: !!c.chain });
  // いまの場での「出せる組」と「出せない理由」
  const setsFor = (G, who) => legalSets(G.players[who].hand, G.card.trick, flipped(G.card), G.card.lock, extras(G.card, G.local || {}));
  const whyNot = (G, who, cards) => refuse(G.players[who].hand, G.card.trick, flipped(G.card), cards, G.card.lock, extras(G.card, G.local || {}));
  // 出せる組のどれかに入るカード（画面で薄くしないもの）
  function usable(G, who){
    const hand = G.players[who].hand, ok = new Set();
    for(const set of setsFor(G, who)){ const s = shape(set); for(const c of hand) if(set.includes(c) || (!s.run && !isJoker(c) && rankOf(c) === s.rank && (!G.card.lock || G.card.lock.includes(String(suitOf(c)))))) ok.add(c); }
    return ok;
  }
  // from の次から、いまの回り方で順に調べる
  function nextOf(c, from, ok){ for(let n = 1; n <= 4; n++){ const i = (from + n * (c.dir || 1) + 8) % 4; if(ok(i)) return i; } return null; }

  function deal(G){
    const size = (G.local || {}).joker ? 54 : 52, deck = [...Array(size).keys()];
    draw(G, 'deck', (r) => { for(let i = size - 1; i > 0; i--){ const j = r.int(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; } });
    G.players.forEach((p, i) => { p.hand = deck.slice(i * 13, i * 13 + 13).sort((a, b) => a - b); });
    for(let i = 52; i < size; i++){ const p = G.players[G.round === 1 ? i - 52 : G.players.findIndex((q) => q.rank === i - 51)]; p.hand = [...p.hand, deck[i]].sort((a, b) => a - b); } // 余りの2枚は前の期の上位へ
    const lead = G.round === 1 ? G.players.findIndex((p) => p.hand.includes(1)) : G.players.findIndex((p) => p.rank === 4); // 1 = 3♦
    G.card = { turn: lead, trick: null, last: null, passed: [], finished: [], revolution: false, back: false, lock: null, chain: false, dir: 1, omen: false, ask: null, fallen: null, fouls: [], sunk: [], gone: [], played: [], log: [] };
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
  // 手放してよい順。弱いカードから。組になっているカードと、8切りの8は残したい
  function unwanted(hand, local){
    const own = groups(hand), cost = (c) => rankOf(c) + (own.get(rankOf(c)).length - 1) * 2.5 + (local.eight && RANKS[rankOf(c)] === '8' ? 5 : 0);
    return [...hand].sort((a, b) => cost(a) - cost(b) || a - b);
  }
  function chooseGift(G, who){
    return unwanted(G.players[who].hand, G.local).slice(0, G.trade.find((e) => e.winner === who).count);
  }
  function moveOn(G, skip = 0, cut = false){
    const c = G.card, waiting = [1, 2, 3].map((n) => (c.turn + n * (c.dir || 1) + 4) % 4).filter((i) => i !== c.last && !c.passed.includes(i) && !isOut(c, i));
    if(!cut && waiting.length > skip){ c.turn = waiting[skip]; return; }
    // 場が流れる
    const lead = isOut(c, c.last) ? nextOf(c, c.last, (i) => !isOut(c, i)) : c.last;
    c.trick = null; c.last = null; c.passed = []; c.back = false; c.lock = null; c.chain = false; c.turn = lead; c.log.push({ clear: true, lead });
  }
  function play(G, who, cards){
    const c = G.card;
    if(G.phase !== 'CARD_PLAY' || c.turn !== who || c.ask) return '今は出せません';
    const p = G.players[who], why = whyNot(G, who, cards), local = G.local || {}; if(why) return why;
    const s = shape(cards), t = c.trick && shape(c.trick), n = cards.length, rank = s.run || s.rank === JOKER ? '' : RANKS[s.rank], is = (key, r, size) => !!local[key] && rank === r && (!size || n === size);
    p.hand = p.hand.filter((x) => !cards.includes(x));
    const plain = !cards.some(isJoker), lock = !!local.lock && !!c.trick && !c.lock && plain && !c.trick.some(isJoker) && suitsOf(c.trick) === suitsOf(cards);
    const chain = !!local.step && !!t && !c.chain && !s.run && s.rank !== JOKER && t.rank !== JOKER && power(s.rank, flipped(c)) === power(t.rank, flipped(c)) + 1;
    const spade = !!t && t.rank === JOKER && n === 1 && cards[0] === 3 && !!local.spade, storm = is('storm', '3', 3) && plain;
    const by = is('eight', '8') ? 'eight' : is('ambulance', '9', 2) ? 'ambulance' : is('neck', '6', 2) ? 'neck' : storm ? 'storm' : spade ? 'spade' : null, cut = !!by;
    const back = is('jack', 'J'), skip = is('five', '5') ? n : 0, turned = is('nine', '9'), omen = is('omen', '6', 3);
    const revolution = !c.omen && ((local.revolution !== false && n >= 4) || is('nana', '7', 3) || is('coup', '9', 3) || omen);
    if(lock) c.lock = suitsOf(cards);
    if(chain) c.chain = true;
    if(back) c.back = !c.back;
    if(turned) c.dir = -(c.dir || 1);
    c.trick = [...cards]; c.last = who; c.played.push(...cards);
    if(revolution) c.revolution = !c.revolution;
    if(omen) c.omen = true;
    c.log.push({ who, cards: [...cards], revolution, cut, back, lock, skip, by, chain, turned, omen: omen && revolution });
    const kind = is('seven', '7') ? 'give' : is('ten', '10') ? 'drop' : is('queen', 'Q') ? 'bomb' : null;
    if(!p.hand.length) goOut(G, who, !!local.foul && cards.some((x) => isJoker(x) || RANKS[rankOf(x)] === '8' || RANKS[rankOf(x)] === (c.revolution ? '3' : '2')));
    else if(kind) c.ask = { who, kind, count: kind === 'bomb' ? 1 : Math.min(n, p.hand.length), skip, cut };
    if(!c.ask) advance(G, skip, cut);
    return null;
  }
  // 7渡し・10捨て・Qボンバーの続き。value は渡す（捨てる）カードの配列か、Qボンバーの数字（RANKS の番号）
  function refuseChoice(G, who, value){
    const a = G.card && G.card.ask;
    if(G.phase !== 'CARD_PLAY' || !a || a.who !== who) return '今は選べません';
    if(a.kind === 'bomb') return Number.isInteger(value) && value >= 0 && value < 13 ? null : '数字を1つ選んでください';
    if(!Array.isArray(value) || new Set(value).size !== value.length || value.some((c) => !G.players[who].hand.includes(c))) return '手札にないカードです';
    return value.length === a.count ? null : `カードを${a.count}枚選んでください`;
  }
  function choose(G, who, value){
    const why = refuseChoice(G, who, value); if(why) return why;
    const c = G.card, a = c.ask, l = c.log[c.log.length - 1]; c.ask = null;
    if(a.kind === 'give'){ const to = nextOf(c, who, (i) => i !== who && !isOut(c, i)); move(G, who, to, value); l.gave = { to, count: value.length, cards: [...value] }; }
    else if(a.kind === 'drop'){ G.players[who].hand = G.players[who].hand.filter((x) => !value.includes(x)); c.played.push(...value); l.dropped = [...value]; }
    else{ l.bomb = value; l.hit = [0, 1, 2, 3].map((i) => { const hit = G.players[i].hand.filter((x) => rankOf(x) === value && !isJoker(x)); G.players[i].hand = G.players[i].hand.filter((x) => !hit.includes(x)); c.played.push(...hit); return hit.length; }); }
    for(let n = 0; n < 4; n++){ const i = (who + n * (c.dir || 1) + 4) % 4; if(!isOut(c, i) && !G.players[i].hand.length) goOut(G, i); } // 一度に上がったら、出した人から順に
    advance(G, a.skip, a.cut); return null;
  }
  // 上がり。反則なら下から埋まる。都落ちは、最初の人が正しく上がったときに起きる
  function goOut(G, who, foul = false){
    upgrade(G); const c = G.card, l = c.log[c.log.length - 1];
    if(foul){ c.sunk.push(who); c.fouls.push(who); l.foul = true; return; }
    c.finished.push(who);
    const king = G.round > 1 ? G.players.findIndex((x) => x.rank === 1) : -1; // rank はまだ前の期の順位
    if((G.local || {}).fall && c.finished.length === 1 && king >= 0 && king !== who && !isOut(c, king)){ // 残した手札は伏せたまま抜く（CPUにも見せない）
      c.fallen = king; c.sunk.push(king); c.gone = G.players[king].hand; G.players[king].hand = []; l.fall = king;
    }
  }
  // 前の版で保存した勝負には、あとから増えた項目がない
  const upgrade = (G) => { const c = G.card; c.fouls = c.fouls || []; c.sunk = c.sunk || (c.fallen === null || c.fallen === undefined ? [] : [c.fallen]); };
  function advance(G, skip, cut){
    upgrade(G); const c = G.card, rest = [0, 1, 2, 3].filter((i) => !isOut(c, i));
    if(rest.length > 1) return moveOn(G, skip, cut);
    c.finished = [...c.finished, ...rest, ...[...c.sunk].reverse()]; settleCards(G);
  }
  function pass(G, who){
    const c = G.card;
    if(G.phase !== 'CARD_PLAY' || c.turn !== who || c.ask) return '今はパスできません';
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
    return { hand: [...G.players[who].hand], trick: c.trick && [...c.trick], revolution: c.revolution, back: !!c.back, lock: c.lock || null, omen: !!c.omen, extra: extras(c, G.local || {}), local: { ...G.local }, played: [...c.played], counts: G.players.map((p) => p.hand.length), others: [0, 1, 2, 3].filter((i) => i !== who && !isOut(c, i) && !c.passed.includes(i)).length, difficulty: G.difficulty };
  }
  function chooseCards(view, r){
    const { hand, trick, revolution, local } = view, now = flipped(view), sets = legalSets(hand, trick, now, view.lock, view.extra), W = R.ai;
    if(!sets.length) return null;
    if(view.difficulty === 'easy'){
      if(trick && r.next() < W.easyPass) return null;
      const low = (s) => power(shape(s).rank, now) + (s.some(isJoker) ? 13 : 0);
      return sets.sort((a, b) => trick ? low(a) - low(b) : b.length - a.length || low(a) - low(b))[0];
    }
    const left = [...Array(13).fill(4), local.joker ? 2 : 0]; for(const c of [...view.played, ...hand]) left[rankOf(c)]--; // 他の3人が持つ枚数
    const own = groups(hand), strength = (cards, rev) => cards.length ? cards.reduce((s, c) => s + power(rankOf(c), rev), 0) / cards.length / 12 : 0;
    let best = trick ? { value: W.pass, set: null } : { value: -Infinity, set: null };
    for(const set of sets){
      const { rank, run } = shape(set), n = set.length, name = run ? '' : RANKS[rank], jokers = rank === JOKER ? 0 : set.filter(isJoker).length, real = n - jokers;
      const turns = !view.omen && ((local.revolution !== false && n >= 4) || (n === 3 && ((local.nana && name === '7') || (local.coup && name === '9') || (local.omen && name === '6'))));
      const rev = turns ? !revolution : revolution, rest = hand.filter((c) => !set.includes(c));
      const cut = (local.eight && name === '8') || (n === 2 && ((local.ambulance && name === '9') || (local.neck && name === '6'))) || (local.storm && name === '3' && n === 3 && !jokers) || (view.extra.spade && trick && isJoker(trick[0]) && set[0] === 3);
      const turned = rev !== (view.back !== !!(local.jack && name === 'J'));
      const above = cut ? 0 : run ? 1 : left.filter((k, i) => k >= n && power(i, turned) > power(rank, turned)).length;
      const shed = (local.seven && name === '7') || (local.ten && name === '10') ? Math.min(n, rest.length) : local.queen && name === 'Q' && rest.length ? 1 : 0; // 続けて手放せる枚数
      const foul = local.foul && !rest.length && set.some((c) => isJoker(c) || RANKS[rankOf(c)] === '8' || RANKS[rankOf(c)] === (rev ? '3' : '2'));
      const kinds = groups(rest).size, str = run ? 0.3 : power(rank, revolution) / 12;
      const value = (n + shed) * W.count + (run || own.get(rank).length === real ? W.keep : 0) + W.take / (1 + above) + W.finish * (kinds === 0 ? 1 : kinds === 1 ? 0.6 : kinds === 2 ? 0.3 : 0)
        + (cut ? W.cut : 0) - W.strong * str * (kinds <= 1 ? 0 : 1) + (turns ? W.revolution * (strength(rest, rev) - strength(rest, revolution)) : 0) - (kinds > 1 ? jokers * W.joker : 0) - (foul ? 100 : 0);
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
    const who = G.card.turn, ask = G.card.ask;
    if(ask){ const list = unwanted(G.players[who].hand, G.local); choose(G, who, ask.kind === 'bomb' ? Math.min(12, rankOf(list[0])) : list.slice(0, ask.count)); return true; }
    const cards = draw(G, 'cpu', (r) => chooseCards(cardView(G, who), r));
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
        const size = (G.local || {}).joker ? 54 : 52;
        if(all.length !== size || new Set(all).size !== size || all.some((c) => !Number.isInteger(c) || c < 0 || c >= size)) return 'カードが正しくありません';
        if(G.phase === 'CARD_PLAY' && !G.players[G.card.turn].hand.length) return '手番が正しくありません';
        if(G.card.ask && (G.card.ask.who !== G.card.turn || !['give', 'drop', 'bomb'].includes(G.card.ask.kind))) return '選択の途中が正しくありません';
      }
      if(G.phase === 'CARD_TRADE' && !(Array.isArray(G.trade) && G.trade.length === 2 && G.card && G.trade.every((t) => t.gift.length === t.count && (!t.back || t.back.length === t.count)))) return 'カード交換が正しくありません';
      if(['MARKET_SELECT', 'MARKET_RESULT'].includes(G.phase) && (!R.forecasts[G.forecast] || !G.offers.every((d) => R.contracts[d]) || G.orders.length !== 4)) return '市場が正しくありません';
      return null;
    }catch{ return '中身が足りません'; }
  }
  return { RULES, RANKS, SUITS, rankOf, suitOf, power, JOKER, isJoker, shape, refuse, groups, legalSets, flipped, usable, setsFor, refuseChoice, choose, unwanted, whyNot, refuseGift, giveBack, chooseGift, play, pass, assets, yieldOf, maxBid, expected, outlook, newGame, enterRound, openMarket, refuseBid, submit, resolve, proceed, standings, cardView, chooseCards, marketView, chooseBid, cpuTurn, check };
})();
if(typeof module !== 'undefined') module.exports = CapitalCore;
