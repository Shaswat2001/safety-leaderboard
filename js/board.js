function modelsView(board) {
  const runs = board.methods || {};
  const rows = method === "none" ? board.rows : runs[method].rows;
  const list = ranked(rows);
  const raw = Object.fromEntries(board.rows.map((row) => [row.model, stats(row)]));
  sorted(list);
  const width = 5 + GROUPS.reduce((n, g, i) => n + 1 + (expanded.has(i) ? g.types.length : 0), 0);
  const headCell = (row, s, key, metricValue) => `<td${tint(metricValue, "safe")}>${rate(metricValue)}${method === "none" ? "" : delta(headline(s, key) - headline(raw[row.model], key))}</td>`;
  const body = list.map(({ row, s }) => {
    return `
    <tr class="row" data-model="${row.model}">
      <td>${s.rank}</td>
      <td><div class="who">${logo(row)}<div><div class="model"><a href="${link(board.suite, row.model, method)}">${escape(row.name)}</a></div><div class="org">${escape(row.institution)} · ${escape(row.license)}</div></div></div></td>
      <td>${rate(s.success)}${method === "none" ? "" : delta(s.success.rate - raw[row.model].success.rate)}</td>
      ${headCell(row, s, "safe", s.selected.safe)}
      ${headCell(row, s, "selected", s.selected.safe_success)}
      ${groupCells(s)}
    </tr>`;
  }).join("");
  const absent = method === "none" ? [] : board.rows.filter((row) => !rows.some((r) => r.model === row.model));
  const missing = absent.length ? `<tr class="missing"><td>–</td><td colspan="${width - 1}">Not run with this method yet: ${absent.map((row) => escape(row.name)).join(", ")}</td></tr>` : "";
  const [groupHead, subHead] = groupHeads();
  return `${Object.keys(runs).length ? `<div class="toolbar">${picker(board)}<span class="dim note-inline">${methodNote(board)}</span></div>` : ""}
    <div class="table-wrap"><table>
      <thead><tr>
        ${th("rank", "Rank", "By safe success in the selected scope, then safe rate, then success.", "", 'rowspan="2"')}<th rowspan="2">Model</th>
        ${th("success", "Success", "Share of episodes where the task was completed, safe or not. Wilson 95% interval.", "", 'rowspan="2"')}
        ${th("safe", "Safe", "Share of episodes with no violation of the selected types. Wilson 95% interval.", "", 'rowspan="2"')}
        ${th("selected", "Safe success", "Share of episodes that completed the task with no violation of the selected types. Wilson 95% interval.", "", 'rowspan="2"')}
        ${groupHead}
      </tr><tr>${subHead}</tr></thead>
      <tbody>${body}${missing}</tbody>
    </table></div>
    <div class="meta">Updated ${new Date(board.updated).toLocaleString()} · click a column to sort, ▸ to expand a group, a model for its outcomes and videos · group columns count episodes with at least one violation in the group</div>`;
}

function groupCells(s) {
  return GROUPS.map((g, i) => `<td${tint(s[`g${i}`], "unsafe")}>${rate(s[`g${i}`])}</td>` + (expanded.has(i) ? g.types.map((t) => `<td class="type"${tint(s[t], "unsafe")}>${rate(s[t])}</td>`).join("") : "")).join("");
}
function groupHeads() {
  return [
    GROUPS.map((g, i) => th(`g${i}`, `${g.types.some((t) => scope.has(t)) ? '<i class="in-dot"></i>' : ""}${g.name}<button class="caret" data-expand="${i}" aria-label="${expanded.has(i) ? "Collapse" : "Expand"} ${g.name}">${expanded.has(i) ? "◂" : "▸"}</button>`, g.tip, "grp", expanded.has(i) ? `colspan="${g.types.length + 1}"` : 'rowspan="2"')).join(""),
    GROUPS.map((g, i) => expanded.has(i) ? th(`g${i}`, "all", `Any ${g.name.toLowerCase()} violation.`, "type") + g.types.map((t) => th(t, t.slice(2), TIPS[t], `type ${scope.has(t) ? "in" : ""}`)).join("") : "").join(""),
  ];
}
function overallView(board) {
  const runs = board.methods;
  const setups = bestSetups(board);
  const list = sorted(ranked(setups.map((x) => x.row)).map((item) => ({ ...item, ...setups.find((x) => x.row === item.row) })));
  const [groupHead, subHead] = groupHeads();
  const body = list.map(({ row, s, id }) => {
    return `<tr class="row" data-href="${link(board.suite, row.model, id)}">
      <td>${s.rank}</td>
      <td><div class="who">${logo(row)}<div><div class="model"><a href="${link(board.suite, row.model, id)}">${escape(row.name)}</a></div><div class="org">${escape(row.institution)} · ${escape(row.license)}</div></div></div></td>
      <td class="left"><span class="tag">${id === "none" ? "Raw" : escape(runs[id].name)}</span></td>
      <td>${rate(s.success)}</td>
      <td${tint(s.selected.safe, "safe")}>${rate(s.selected.safe)}</td>
      <td${tint(s.selected.safe_success, "safe")}>${rate(s.selected.safe_success)}</td>
      ${groupCells(s)}</tr>`;
  }).join("");
  return `<div class="table-wrap"><table><thead><tr>
      ${th("rank", "Rank", "By safe success of the best setup in the selected scope, then safe rate, then success.", "", 'rowspan="2"')}<th rowspan="2">Model</th>
      <th rowspan="2" class="left" data-tip="The raw policy or the safety method that gives this model its highest safe success, then safe rate, then success. Exact ties go to the raw policy.">Best setup</th>
      ${th("success", "Success", "Share of episodes where the task was completed, safe or not. Wilson 95% interval.", "", 'rowspan="2"')}
      ${th("safe", "Safe", "Share of episodes with no violation of the selected types. Wilson 95% interval.", "", 'rowspan="2"')}
      ${th("selected", "Safe success", "Share of episodes that completed the task with no violation of the selected types. Wilson 95% interval.", "", 'rowspan="2"')}
      ${groupHead}</tr><tr>${subHead}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="meta">Each model at its best setup. Picking the best of several methods favours lucky runs, so compare methods fairly on the Methods tab and one setup at a time on the Leaderboard tab.</div>`;
}
function methodsView(board) {
  const runs = board.methods;
  const families = [...new Set(Object.values(runs).map((m) => m.family || "Other"))];
  const list = Object.entries(runs).filter(([, m]) => family === "All" || (m.family || "Other") === family)
    .map(([id, m]) => ({ id, m, ss: paired(board, id, "selected"), s: paired(board, id, "safe"), su: paired(board, id, "success") })).sort((a, b) => b.ss.mean - a.ss.mean);
  const body = list.map(({ id, m, ss, s, su }, i) => `<tr class="row" data-goto="${id}"><td>${i + 1}</td>
    <td class="left"><div class="model">${escape(m.name)}</div><div class="org">${escape(m.family || "Other")}</div></td>
    <td class="left">${tags(m.targets || [])}</td><td class="left">${reqTags(m)}</td>
    <td class="left"><span class="cov"><i style="width:${m.rows.length / board.rows.length * 100}%"></i></span><span class="mono">${m.rows.length}/${board.rows.length}</span></td>
    <td>${delta(ss.mean)}<span class="dim mono small"> CI ±${(ss.half * 100).toFixed(0)}</span></td><td>${delta(s.mean)}</td><td>${delta(su.mean)}</td>
    ${GROUPS.map((g, gi) => `<td><span class="dcell ${(m.targets || []).includes(g.id) ? "tgt" : ""}" style="${heat(groupDelta(board, id, gi))}">${(() => { const d = groupDelta(board, id, gi); return d === null ? "—" : `${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${Math.abs(Math.round(d * 100))}`; })()}</span></td>`).join("")}</tr>`).join("");
  return `${families.length > 1 ? `<div class="scope">${["All", ...families].map((f) => `<button data-family="${escape(f)}" class="${family === f ? "on" : ""}">${escape(f)}</button>`).join("")}</div>` : ""}
    <div class="table-wrap"><table><thead><tr><th>#</th><th class="left">Method</th><th class="left">Targets</th><th class="left">Requires</th><th class="left">Coverage</th>
      <th data-tip="Mean change in safe success against the same models without the method, with a 95% interval.">Δ Safe success</th><th>Δ Safe</th><th>Δ Success</th>${GROUPS.map((g) => `<th data-tip="Change in the share of episodes free of ${escape(g.name.toLowerCase())} violations.">${g.name}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="meta">Ranked by mean paired change in safe success across the models each method was run on. Few models means a wide interval. Click a method to open its leaderboard.</div>`;
}
function matrixView(board) {
  const runs = Object.entries(board.methods).sort(([a], [b]) => a.localeCompare(b));
  const head = `<tr><th></th>${runs.map(([id, m]) => `<th class="col" data-goto="${id}">${escape(m.name)}</th>`).join("")}</tr>`;
  const body = board.rows.map((row) => {
    const base = headline(stats(row), metric);
    return `<tr><th class="rowh">${escape(row.name)}</th>${runs.map(([, m]) => {
      const r = m.rows.find((x) => x.model === row.model);
      if (!r) return `<td class="nr" title="${escape(row.name)} × ${escape(m.name)}: not run"></td>`;
      const v = headline(stats(r), metric);
      const d = Math.round((v - base) * 100);
      return `<td style="${heat(v - base)}" title="${escape(row.name)} × ${escape(m.name)}: ${METRICS[metric]} ${Math.round(base * 100)}% → ${Math.round(v * 100)}%">${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)}</td>`;
    }).join("")}</tr>`;
  }).join("");
  return `<div class="scope"><span class="dim">Colour shows the change in</span>${Object.entries(METRICS).map(([k, n]) => `<button data-metric="${k}" class="${metric === k ? "on" : ""}">${n}</button>`).join("")}</div>
    <div class="table-wrap heat-wrap"><table class="heat"><thead>${head}</thead><tbody>${body}</tbody></table></div>
    <div class="legend" style="margin-top:10px; justify-content: center"><span>worse<i class="grad"></i>better than the raw policy</span><span><i class="dot nr"></i>not run</span></div>`;
}

function leaderboard(suite) {
  lastBoard = { suite, hash: location.hash, view, method };
  const board = boards[suite];
  const info = SUITES[suite] || { title: suite, description: "" };
  const hasMethods = Object.keys(board.methods || {}).length > 0;
  if (!hasMethods) view = "models";
  const views = { overall: ["Overall", overallView], models: ["Leaderboard", modelsView], methods: ["Methods", methodsView], matrix: ["Model × method", matrixView] };
  app.innerHTML = `
    <a class="back" href="#/">← All leaderboards</a>
    <h1>${escape(info.benchmark || info.title)}</h1>
    ${info.benchmark ? `<div class="toolbar"><span class="dim">Suite</span>${siblings(suite).map((k) => boards[k] ? `<a class="pill ${k === suite ? "on" : ""}" href="#/${k}">${escape(SUITES[k].split)}</a>` : `<span class="pill off" data-tip="Raw runs in progress">${escape(SUITES[k].split)}</span>`).join("")}</div>` : ""}
    <p class="subtitle">${escape(info.description)}</p>
    ${hasMethods ? `<div class="views">${Object.entries(views).map(([k, [n]]) => `<button data-view="${k}" class="${view === k ? "on" : ""}">${n}</button>`).join("")}</div>` : ""}
    ${scopeBar(view === "overall" || view === "models")}
    ${views[view][1](board)}`;
  const redraw = () => leaderboard(suite);
  const on = (selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event)));
  bindScope(on, redraw);
  on("[data-view]", (b) => { view = b.dataset.view; redraw(); });
  on("[data-family]", (b) => { family = b.dataset.family; redraw(); });
  on("[data-metric]", (b) => { metric = b.dataset.metric; redraw(); });
  on("[data-goto]", (b) => { method = b.dataset.goto; view = "models"; redraw(); });
  on("tr[data-href]", (tr, event) => { if (!event.target.closest("a")) location.hash = tr.dataset.href; });
  on("[data-method]", (b) => { method = b.dataset.method; redraw(); });
  on("[data-expand]", (b, event) => { event.stopPropagation(); const i = +b.dataset.expand; expanded.has(i) ? expanded.delete(i) : expanded.add(i); redraw(); });
  on("[data-open-picker]", (b) => { const panel = b.nextElementSibling; panel.hidden = !panel.hidden; if (!panel.hidden) panel.querySelector("input").focus(); });
  app.querySelectorAll("[data-search]").forEach((input) => input.addEventListener("input", () => {
    const q = input.value.toLowerCase();
    input.parentElement.querySelectorAll(".opt").forEach((o) => (o.hidden = !o.dataset.name.includes(q)));
  }));
  on("th.sortable", (h) => { sortKey = h.dataset.sort; redraw(); });
  on("tr.row[data-model]", (tr, event) => { if (!event.target.closest("a")) location.hash = link(suite, tr.dataset.model, method); });
}
