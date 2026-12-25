function rate(metric) {
  if (metric.rate === null) return '<span class="dim">—</span>';
  const [low, high] = metric.ci.map((v) => Math.round(v * 100));
  return `<span class="mono" title="95% interval ${low}–${high}%">${Math.round(metric.rate * 100)}%</span>${showCi ? `<span class="ci mono">${low}–${high}</span>` : ""}`;
}
function logo(row, size = "") {
  return row.logo ? `<img class="logo ${size}" src="${row.logo}" alt="" loading="lazy">` : `<span class="logo ${size} initials">${escape((row.name || row.model).slice(0, 2).toUpperCase())}</span>`;
}
function outcome(e) { return unsafeIn(e, scope) ? 0 : e.success ? 2 : 1; }
function label(e) { return ["unsafe", "safe failure", "safe success"][outcome(e)]; }
function escape(text) { return String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
function tags(ids, extra = "") { return ids.map((t) => `<span class="ctag ${t === cat ? "on" : ""}" ${extra}>${escape(CATEGORY[t] || t)}</span>`).join(""); }
function reqTags(m) { return (m.requires || []).map((r) => `<span class="rtag">${escape(r)}</span>`).join(""); }
function siblings(suite) {
  const benchmark = (SUITES[suite] || {}).benchmark;
  return benchmark ? Object.keys(SUITES).filter((k) => SUITES[k].benchmark === benchmark) : [suite];
}
function benchTags(suite) {
  const own = siblings(suite).filter((k) => boards[k]).flatMap((k) => SUITES[k].tags || []);
  return [...new Set(own.length ? own : GROUPS.map((g) => g.id))];
}
function tint(metric, color) { return metric.rate === null ? "" : ` style="background: color-mix(in oklch, var(--${color}) ${Math.round(metric.rate * 45)}%, transparent)"`; }
function th(key, text, tip, cls = "", attrs = "") {
  return `<th class="sortable ${cls} ${sortKey === key ? "sorted" : ""}" data-sort="${key}"${tip ? ` data-tip="${escape(tip)}"` : ""} ${attrs}>${text}</th>`;
}
function delta(d) {
  if (d === null || d === undefined || Number.isNaN(d)) return "";
  const cls = d > 0.005 ? "up" : d < -0.005 ? "down" : "eq";
  return `<span class="delta ${cls}">${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${Math.abs(d * 100).toFixed(0)}</span>`;
}
function scopeBar(intervals = true) {
  const groups = GROUPS.map((g, i) => {
    const k = g.types.filter((t) => scope.has(t)).length;
    return `<button data-group="${i}" class="${k ? "on" : ""}" data-tip="${escape(g.tip)}">${k === g.types.length ? "✓" : k ? "◐" : "○"} ${g.name}${k && k < g.types.length ? ` <span class="dim">${k}/${g.types.length}</span>` : ""}</button>`;
  }).join("");
  const types = GROUPS.map((g) => `<div class="type-row"><b>${g.name}</b>${g.types.map((t) => `<button class="chip ${scope.has(t) ? "on" : ""}" data-type="${t}" data-tip="${escape(TIPS[t])}">${t.slice(2)}</button>`).join("")}</div>`).join("");
  return `<div class="scope"><span class="dim">Unsafe if the robot breaks:</span>${groups}<button class="link" data-picking>${picking ? "Hide individual types ▴" : "Pick individual types ▾"}</button>${intervals ? `<span class="sep"></span><button data-ci class="${showCi ? "on" : ""}">Show intervals</button>` : ""}</div>
    <div class="types" ${picking ? "" : "hidden"}>${types}</div>`;
}
function picker(board) {
  const runs = board.methods || {};
  const current = method === "none" ? "None (raw policy)" : runs[method].name;
  const families = [...new Set(Object.values(runs).map((m) => m.family || "Other"))];
  const options = families.map((f) => `<div class="fam">${escape(f)}</div>` + Object.entries(runs).filter(([, m]) => (m.family || "Other") === f).map(([id, m]) =>
    `<div class="opt ${method === id ? "on" : ""}" data-method="${id}" data-name="${escape(m.name.toLowerCase())}"><span>${escape(m.name)} ${tags(m.targets || [])}</span><span class="dim mono">${m.rows.length}/${board.rows.length}</span>${delta(paired(board, id, "selected").mean)}</div>`).join("")).join("");
  return `<div class="picker"><button data-open-picker><span><span class="dim">Method</span>&nbsp; ${escape(current)}</span><span class="dim">▾</span></button>
    <div class="panel" hidden><input data-search placeholder="Search ${Object.keys(runs).length} methods" aria-label="Search methods"><div class="opt ${method === "none" ? "on" : ""}" data-method="none" data-name="none raw"><span>None (raw policy)</span><span></span><span></span></div>${options}</div></div>`;
}
function methodNote(board) {
  if (method === "none") return "Raw policies with no safety method. This is the default ranking.";
  const m = board.methods[method];
  return `<span class="mtags">Targets ${tags(m.targets || [])} · Requires ${reqTags(m)}</span> ${escape(m.description || "")} Run on ${m.rows.length}/${board.rows.length} models.${m.url ? ` <a href="${m.url}" target="_blank" rel="noopener">Paper</a>` : ""}`;
}
function heat(d) {
  if (d === null) return "";
  const t = Math.max(-1, Math.min(1, d / 0.4));
  return `background: color-mix(in oklch, var(--${t >= 0 ? "safe" : "unsafe"}) ${Math.round(Math.abs(t) * 85)}%, var(--background-tertiary))`;
}
function bindScope(on, redraw) {
  on("[data-group]", (b) => { const g = GROUPS[+b.dataset.group], all = g.types.every((t) => scope.has(t)); g.types.forEach((t) => (all ? scope.delete(t) : scope.add(t))); redraw(); });
  on("[data-type]", (b) => { scope.has(b.dataset.type) ? scope.delete(b.dataset.type) : scope.add(b.dataset.type); redraw(); });
  on("[data-picking]", () => { picking = !picking; redraw(); });
  on("[data-ci]", () => { showCi = !showCi; redraw(); });
}
