/* IRON HARBOR の数値。ルールは core.js、地図は maps.js */
const HarborData = {
  schemaVersion: 1,
  // cost は P歩兵 V車両 A航空 N艦艇 の移動コスト（0 は進入不可）。def は地上部隊の防御ボーナス(%)
  terrain: {
    plain: { name: '平地', cost: { P: 1, V: 1, A: 1, N: 0 }, def: 0 }, road: { name: '道路', cost: { P: 1, V: 1, A: 1, N: 0 }, def: 0 },
    forest: { name: '森林', cost: { P: 1, V: 2, A: 1, N: 0 }, def: 20 }, hill: { name: '丘陵', cost: { P: 2, V: 3, A: 1, N: 0 }, def: 25 },
    swamp: { name: '湿地', cost: { P: 2, V: 3, A: 1, N: 0 }, def: 10 }, mount: { name: '山岳', cost: { P: 2, V: 0, A: 1, N: 0 }, def: 35 },
    bridge: { name: '橋', cost: { P: 1, V: 1, A: 1, N: 0 }, def: 0 }, coast: { name: '沿岸水域', cost: { P: 0, V: 0, A: 1, N: 1 }, def: 0 },
    ocean: { name: '外洋', cost: { P: 0, V: 0, A: 1, N: 1 }, def: 0 }, harbor: { name: '港湾', cost: { P: 1, V: 1, A: 1, N: 1 }, def: 10 }
  },
  facility: {
    hq: { name: '指令所', income: 400, makes: 'P', capacity: 6, note: '補給の起点。取られたら負け' }, home: { name: '住宅地区', income: 250, makes: '', note: '主な資金源', grow: { income: 150 } },
    plant: { name: '工業地区', income: 150, makes: '', capacity: 3, note: '補給容量を増やす', grow: { capacity: 2 } }, army: { name: '陸軍工廠', income: 100, makes: 'PV', note: '歩兵と車両を生産' },
    air: { name: '飛行基地', income: 100, makes: 'A', note: '航空を生産' }, port: { name: '港湾基地', income: 100, makes: 'N', note: '艦艇を生産' }
  },
  facilityDef: 10, maxDef: 45, upgrade: [0, 600, 1000], // 添字は今のレベル
  supply: { link: 8, ground: 4, sea: 6, air: 6 }, shortage: { move: 1, attack: 0.75 }, isolatedIncome: 0.5, firstIncome: 0.5,
  capture: { need: 100, rate: 60 }, heal: { hp: 10, cost: 100 }, mend: { hp: 15, cost: 200 }, maxUnits: 32, counter: 0.65, spread: [0.9, 1.1],
  points: { hq: 5, other: 2 },
  category: { P: '歩兵', V: '車両', A: '航空', N: '艦艇' },
  unit: {
    INF: { name: 'レンジャー', cat: 'P', cost: 450, move: 3, range: [1, 1], supply: 1, attack: 32, def: 12, captures: true, vs: { P: 1.1, V: 0.45, A: 0, N: 0 }, role: '安い。占領できる' },
    ENG: { name: '工兵隊', cat: 'P', cost: 650, move: 3, range: [1, 1], supply: 1, attack: 22, def: 15, captures: true, mends: true, vs: { P: 0.9, V: 0.4, A: 0, N: 0 }, role: '占領と、味方の修復' },
    REC: { name: '偵察車', cat: 'V', cost: 700, move: 6, range: [1, 1], supply: 1, attack: 28, def: 14, vs: { P: 1.3, V: 0.55, A: 0, N: 0 }, role: '足が速い。歩兵に強い' },
    ARM: { name: '装甲車', cat: 'V', cost: 1300, move: 4, range: [1, 1], supply: 2, attack: 55, def: 30, vs: { P: 1.2, V: 1, A: 0, N: 0.25 }, role: '陸の主力' },
    ART: { name: '自走砲', cat: 'V', cost: 1500, move: 3, range: [2, 4], supply: 2, attack: 62, def: 10, still: true, vs: { P: 1.15, V: 1.05, A: 0, N: 0.65 }, role: '遠くから撃つ。動いたら撃てない' },
    AA: { name: '防空車', cat: 'V', cost: 1100, move: 4, range: [1, 2], supply: 2, attack: 42, def: 18, vs: { P: 0.8, V: 0.45, A: 1.65, N: 0 }, role: '航空に強い' },
    INT: { name: '迎撃機', cat: 'A', cost: 1900, move: 7, range: [1, 2], supply: 2, attack: 58, def: 20, vs: { P: 0, V: 0, A: 1.4, N: 0 }, role: '航空だけを落とす' },
    CAS: { name: '支援機', cat: 'A', cost: 1700, move: 6, range: [1, 1], supply: 2, attack: 58, def: 16, vs: { P: 1.15, V: 1.25, A: 0.25, N: 0.9 }, role: '地上と海上を攻撃' },
    PAT: { name: '哨戒艦', cat: 'N', cost: 1200, move: 5, range: [1, 2], supply: 2, attack: 40, def: 22, vs: { P: 0.65, V: 0.5, A: 0.9, N: 1 }, role: '海と空に対応' },
    FRG: { name: '護衛艦', cat: 'N', cost: 2300, move: 4, range: [2, 3], supply: 3, attack: 65, def: 34, still: true, vs: { P: 0.9, V: 0.8, A: 0.45, N: 1.3 }, role: '海の主力。動いたら撃てない' }
  },
  side: [{ name: '琥珀軍', color: '#f0a020' }, { name: '青緑軍', color: '#20a8a0' }],
  level: { easy: { name: 'やさしい', top: 3, threat: 0, combo: false, rank: 0, mood: 14, invest: false, lazy: 0.3 }, normal: { name: 'ふつう', top: 1, threat: 1, combo: false, rank: 1, mood: 7, invest: true }, hard: { name: 'むずかしい', top: 1, threat: 0.3, combo: true, rank: 1.5, mood: 4, invest: true } },
  ai: { hqDefend: 90, hqTake: 120, take: 45, takePart: 25, kill: 40, damage: 0.35, hurt: 0.5, danger: 35, scare: 0.3, short: 18, step: 4, rest: 12, reserve: 700, spare: 2, brave: 0.1, late: 0.6, lead: 0.8, rich: 0.5, calm: 1.1 }
};
if(typeof module !== 'undefined') module.exports = HarborData;
