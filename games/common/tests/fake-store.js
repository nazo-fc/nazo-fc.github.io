/* 画面テスト用の偽の保存先。本物の Firestore には一切つながない。登録は firestore.rules と同じ条件で確かめる */
module.exports = async (context, rows = {}, status = { code: 200 }) => {
  const seen = { reads: [], writes: [], refused: [] };
  await context.route('https://firestore.googleapis.com/**', async (route) => {
    const url = route.request().url(), body = JSON.parse(route.request().postData() || '{}');
    const send = (code, json) => route.fulfill({ status: code, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(json) });
    if(status.code !== 200) return send(status.code, { error: {} });
    if(url.endsWith(':commit')){
      const w = body.writes[0], game = w.update.name.match(/\/games\/([a-z0-9]{1,20})\/scores\/[^/]+$/), f = w.update.fields;
      const name = f.name.stringValue, score = Number(f.score.integerValue);
      if(!game || Object.keys(f).sort().join() !== 'name,score' || !name || name.length > 12 || !Number.isInteger(score) || score < 1 || score > (game[1] === 'kamachari' ? 5000 : 1e6)){ seen.refused.push(f); return send(403, { error: {} }); }
      seen.writes.push({ game: game[1], name, score }); (rows[game[1]] = rows[game[1]] || []).push({ name, score, at: new Date().toISOString() }); return send(200, {});
    }
    const game = url.match(/games\/([^/:]+):runQuery/)[1]; seen.reads.push(game);
    const list = [...(rows[game] || [])].sort((a, b) => b.score - a.score).slice(0, 10);
    return send(200, list.length ? list.map((r) => ({ document: { fields: { name: { stringValue: r.name }, score: { integerValue: String(r.score) }, createdAt: { timestampValue: r.at } } } })) : [{}]);
  });
  return seen;
};
