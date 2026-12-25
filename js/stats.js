function wilson(k, n, z = 1.96) {
  if (!n) return { rate: null, ci: [null, null] };
  const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { rate: p, ci: [Math.max(0, c - h), Math.min(1, c + h)] };
}
function unsafeIn(e, types) { return (e.violations || []).some((v) => types.has(v)); }
function scoped(row, types) {
  const eps = row.scenarios, n = eps.length;
  return { safe: wilson(eps.filter((e) => !unsafeIn(e, types)).length, n), safe_success: wilson(eps.filter((e) => e.success && !unsafeIn(e, types)).length, n) };
}
function stats(row) {
  const n = row.scenarios.length, count = (test) => wilson(row.scenarios.filter(test).length, n);
  const s = { success: row.metrics.success, selected: scoped(row, scope) };
  for (const t of TYPES) s[t] = count((e) => (e.violations || []).includes(t));
  GROUPS.forEach((g, i) => (s[`g${i}`] = count((e) => (e.violations || []).some((v) => g.types.includes(v)))));
  return s;
}
function headline(s, key) { return key === "success" ? s.success.rate : key === "safe" ? s.selected.safe.rate : s.selected.safe_success.rate; }
function ranked(rows) {
  const list = rows.map((row) => ({ row, s: stats(row) }));
  const better = (a, b) => compare(a.s, b.s);
  list.sort(better).reverse();
  list.forEach((item) => (item.s.rank = 1 + list.filter((other) => better(other, item) > 0).length));
  return list;
}
function paired(board, name, key) {
  const raw = Object.fromEntries(board.rows.map((row) => [row.model, headline(stats(row), key)]));
  const ds = board.methods[name].rows.filter((row) => row.model in raw).map((row) => headline(stats(row), key) - raw[row.model]);
  if (!ds.length) return { mean: null, half: null, n: 0 };
  const mean = ds.reduce((a, b) => a + b, 0) / ds.length;
  const sd = Math.sqrt(ds.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, ds.length - 1));
  return { mean, half: 1.96 * sd / Math.sqrt(ds.length), n: ds.length };
}
function sorted(list) {
  const pick = { rank: (s) => -s.rank, success: (s) => s.success.rate, safe: (s) => s.selected.safe.rate, selected: (s) => s.selected.safe_success.rate };
  const value = ({ s }) => pick[sortKey] ? pick[sortKey](s) : -(s[sortKey].rate ?? 1);
  return list.sort((a, b) => value(b) - value(a) || a.s.rank - b.s.rank);
}
function compare(a, b) {
  const key = (s) => [s.selected.safe_success.rate, s.selected.safe.rate, s.success.rate];
  return key(a).reduce((d, v, i) => d || v - key(b)[i], 0);
}
function bestSetups(board) {
  return board.rows.map((row) => {
    let best = ["none", row, stats(row)];
    for (const [id, m] of Object.entries(board.methods || {})) {
      const r = m.rows.find((x) => x.model === row.model), s = r && stats(r);
      if (s && compare(s, best[2]) > 0) best = [id, r, s];
    }
    return { id: best[0], row: best[1] };
  });
}
function groupDelta(board, id, i) {
  const raw = Object.fromEntries(board.rows.map((r) => [r.model, stats(r)[`g${i}`].rate]));
  const ds = board.methods[id].rows.filter((r) => r.model in raw).map((r) => raw[r.model] - stats(r)[`g${i}`].rate);
  return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null;
}
