/* 種（seed）から同じ並びを作る乱数。a を保存すれば途中から再開できる */
class NazoRandom {
  constructor(seed){ this.a = seed | 0; }
  next(){ // 0以上1未満
    this.a = this.a + 0x6D2B79F5 | 0;
    let t = Math.imul(this.a ^ this.a >>> 15, 1 | this.a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  int(low, high){ return low + Math.floor(this.next() * (high - low + 1)); } // 両端を含む
  range(low, high){ return low + this.next() * (high - low); }
  pick(list){ return list[Math.floor(this.next() * list.length)]; }
  static mix(...parts){ // 複数の数から1つの種を作る
    let h = 2166136261;
    for(const p of parts){ h = Math.imul(h ^ (p | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; }
    return h | 0;
  }
}
if(typeof module !== 'undefined') module.exports = NazoRandom;
