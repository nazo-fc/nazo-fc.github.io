/* SHATTER DRIVE の数値。長さは論理px、時間は秒、角度は度。ルールは core.js */
const ShatterData = {
  schemaVersion: 1, hz: 120, left: 240, right: 1040, top: 64, loss: 680,
  pad: { y: 628, w: 136, h: 18, speed: 1600, keys: 1100, maxW: 220, angle: 68, swing: 30, swingRate: 0.08 },
  ball: { r: 8, start: 490, cap: 930, driveCap: 1150, launch: 18, perStage: 12, perReturn: 5, boost: 1.08, boostTime: 0.6 },
  extra: { r: 6, life: 2.5, max: 11, speed: 560 },
  perfect: { center: 0.12, low: 0.62, high: 0.78 }, // 中央帯と、左右の肩帯（中心からの割合）
  energy: { start: 45, max: 100, cost: 60, normal: 4, perfect: 12, direct: 3, other: 1, cell: 10, skip: 15 },
  drive: { time: 3.5, lock: 0.15, speed: 1.2, wide: 0.12, radius: 62, targets: 5 },
  chain: { depth: 6, hits: 48, delay: 4, close: 0.45, maxRadius: 180 }, // delay は物理刻み（4 = 約33ms）
  blast: { radius: 76, damage: 2, targets: 8 }, prism: 28, relay: { radius: 160, targets: 2 },
  combo: 2.4, lost: 0.45, lives: 3, clear: 1500, boss: 3000, flawless: 2000, elite: 1.15,
  assist: { left: 3, wait: 4, turn: 18, nudge: 6, angle: 15, calm: 0.4 }, rescue: { idle: 8, wait: 12 }, easy: { speed: 0.85, wide: 0.2, lives: 1 },
  cell: { w: 72, h: 30, gap: 6, x: 253, y: 108, cols: 10, rows: 12 },
  level: { normal: { name: 'ふつう', score: 1, speed: 1 }, hard: { name: 'むずかしい', score: 1.25, speed: 1.12 }, challenge: { name: '鬼', score: 1.5, speed: 1.22 } },
  block: {
    B01: { name: 'レンガ', hp: 1, score: 100 }, B02: { name: '二重レンガ', hp: 2, score: 180 }, B03: { name: '金庫', hp: 4, score: 350, armor: true }, B04: { name: '爆弾', hp: 1, score: 220 }, B05: { name: 'ミラーボール', hp: 2, score: 250 },
    B06: { name: '電波塔', hp: 1, score: 200 }, B07: { name: '乾電池', hp: 1, score: 200 }, B08: { name: 'カギ', hp: 1, score: 150 }, O01: { name: '鉄板', hp: 1, score: 0, solid: true },
    SEG: { name: '外装', hp: 3, score: 350, armor: true }, SHELL: { name: '殻', hp: 2, score: 180, armor: true }, NODE: { name: '電波塔', hp: 1, score: 200 }, CORE: { name: '弱点', hp: 16, score: 0 }
  },
  legend: { 1: 'B01', 2: 'B02', 3: 'B03', B: 'B04', P: 'B05', R: 'B06', C: 'B07', a: 'B08', b: 'B08', x: 'O01', y: 'O01', '#': 'O01' }, gates: { x: 'a', y: 'b' }, // x は a、y は b を壊すと開く
  crucible: { hp: 16, need: 6, open: 4, close: 3, speed: 60, sway: 66, warn: 0.8, turn: 8 },
  heart: { hp: 30, need: 4, second: 20, third: 8, open: 5, swap: 3, back: 8, speed: 80, range: 250, calm: 0.35, indirect: 2 },
  weights: { normal: 70, rare: 25, fusion: 5 }, attack: ['F01', 'F02', 'F03', 'T01', 'K01', 'K02', 'K03'],
  ability: {
    F01: { name: '爆裂装填', kind: '炎', rare: 'normal', max: 3, text: ['爆弾の範囲 +20%', '爆弾の範囲 +35%', '爆弾の範囲 +50%'] },
    F02: { name: '余熱', kind: '炎', rare: 'normal', max: 3, text: ['鉄球で壊すと20%で隣も1ダメージ', '同 30%', '同 40%'] },
    F03: { name: '焼灼', kind: '炎', rare: 'rare', max: 2, text: ['鉄球が当たると1秒後にもう1ダメージ', '0.5秒後に早まる'] },
    T01: { name: '導電路', kind: '雷', rare: 'normal', max: 3, text: ['鉄球が当たると25%で近くの2個に1ダメージ', '同 35%', '同 45%'] },
    T02: { name: '過充電', kind: '雷', rare: 'normal', max: 3, text: ['乾電池のエネルギー +4', '同 +7', '同 +10'] },
    T03: { name: '稲妻分岐', kind: '雷', rare: 'rare', max: 2, text: ['電波塔の届く距離 +60', '同 +120'] },
    I01: { name: '精密工学', kind: '氷', rare: 'normal', max: 3, text: ['ジャスト返球の幅が広がる', 'さらに広がる', 'もっと広がる'] },
    I02: { name: '長い冬', kind: '氷', rare: 'normal', max: 2, text: ['板の幅 +18%', '板の幅 +30%'] },
    I03: { name: '白霜', kind: '氷', rare: 'rare', max: 2, text: ['ジャスト返球のあと3回 ダメージ+1', '4回に増える'] },
    M01: { name: '吸引軌道', kind: '磁力', rare: 'normal', max: 2, text: ['残り5個から鉄球が寄っていく。強さ+20%', '強さ +40%'] },
    M02: { name: '反磁場', kind: '磁力', rare: 'normal', max: 3, text: ['1面に1回、落ちた鉄球を跳ね返す', '1面に2回', '1面に3回'] },
    M03: { name: '軌道固定', kind: '磁力', rare: 'rare', max: 2, text: ['発射の予告線が伸び、ジャスト返球で速くならない', 'ドライブ中の最高速も -10%'] },
    K01: { name: '削岩針', kind: '機構', rare: 'normal', max: 3, text: ['金庫と外装へのダメージ +1', '同 +2', '同 +3'] },
    K02: { name: '分裂機構', kind: '機構', rare: 'normal', max: 2, text: ['ジャスト返球3回ごとに子球1個', '2回ごとに1個'] },
    K03: { name: '大容量ドライブ', kind: '機構', rare: 'rare', max: 2, text: ['ドライブ +0.8秒', 'ドライブ +1.6秒'] },
    X01: { name: 'フレア・ストーム', kind: '融合', rare: 'fusion', max: 1, needs: ['F01', 'T01'], text: ['導電路の落ちた先でも小爆発'] },
    X02: { name: 'ダイヤモンド・ランス', kind: '融合', rare: 'fusion', max: 1, needs: ['I03', 'K01'], text: ['ジャスト返球後の3回、ドライブ中なら金庫も一撃'] },
    X03: { name: 'オービット・バースト', kind: '融合', rare: 'fusion', max: 1, needs: ['M01', 'K02'], text: ['子球が獲物へ向かい、壊すと増える（3秒に1回）'] }
  },
  stages: [
    { name: 'IGNITION', place: '空き家', lead: '爆弾を狙え。まわりごと吹き飛ぶ', kind: 'normal', grid: ['..111111..', '1211BB1121', '11C1111C11', '111B11B111', '..11BB11..'] },
    { name: 'VEIN', place: '商店街', lead: '電波塔は近くの塔へ電気を飛ばす', kind: 'normal', grid: ['R11111111R', '1R111111R1', '11R1221R11', '111R11R111', '1C11RR11C1', '11.1BB1.11'] },
    { name: 'PRESSURE', place: '信用金庫', lead: '金庫の裏にお宝。すき間から入れろ', kind: 'normal', grid: ['1C1BCCB1C1', '1111111111', '111B11B111', '33.3333.33', '1.11..11.1'] },
    { name: 'PRISM FIELD', place: 'ディスコ', lead: 'ミラーボールを割ると子球が飛ぶ', kind: 'normal', grid: ['11P1111P11', '1121111211', '1P11BB11P1', '1111CC1111', '211P11P112', '11......11', '..1P11P1..'] },
    { name: 'CRUCIBLE', place: '巨大金庫', lead: '外装を6つはがすと、弱点が開く', kind: 'boss', boss: 'crucible' },
    { name: 'LOCKSTEP', place: '立体駐車場', lead: 'カギを壊すと、同じ色の鉄板が開く', kind: 'normal', grid: ['11CB11BC11', '1111111111', '12R1111R21', '11R1BB1R11', 'xxx1111yyy', '11......11', '1a1.11.1b1'] },
    { name: 'THUNDER GRID', place: '電気街', lead: '電波塔と爆弾をつなげろ', kind: 'elite', grid: ['2R1B11B1R2', 'R11R22R11R', '11C1331C11', '1R1111111R', '12RB11BR21', 'R112RR211R', '1B111111B1', '2.11..11.2'] },
    { name: 'CASCADE', place: '団地', lead: 'ななめに並んだ爆弾を一気にいけ', kind: 'normal', grid: ['B111R11111', '1B111R1112', '11B111R111', '211B111R11', '1211B111R1', '11211B111C', 'C11211B211', '1C112.1B12', '2.11.2.1.1'] },
    { name: 'COLLAPSE', place: '市役所', lead: '左右の電池でためて、金庫をぶち抜け', kind: 'elite', grid: ['C113BB311C', '1C133331C1', '1113PP3111', '2R113311R2', '12R1111R21', '112RBBR211', '1111331111', '3.11..11.3'] },
    { name: 'HEART OF GLASS', place: '城', lead: '最後の大物。片側の殻を4つはがせ', kind: 'boss', boss: 'heart' }
  ]
};
if(typeof module !== 'undefined') module.exports = ShatterData;
