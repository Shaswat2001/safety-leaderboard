const wide = matchMedia("(min-width: 701px)").matches, sideOpen = { boards: wide, interp: wide };
const hasMaps = (row) => row.scenarios.some((e) => e.attention);
function interpModels() {
  const rows = {};
  Object.values(boards).forEach((b) => b.rows.filter(hasMaps).forEach((r) => (rows[r.model] ||= r)));
  return Object.values(rows).sort((a, b) => a.name.localeCompare(b.name));
}
function interpSuites(model) { return Object.keys(SUITES).filter((s) => boards[s]?.rows.some((r) => r.model === model && hasMaps(r))); }
function sidebar() {
  const [path] = location.hash.replace(/^#\/?/, "").split("?"), [first, second] = path.split("/");
  const heads = Object.keys(SUITES).filter((s) => boards[s] && siblings(s).find((k) => boards[k]) === s);
  const item = (href, text, on) => `<a href="${href}" class="${on ? "on" : ""}"${on ? ' aria-current="page"' : ""}>${text}</a>`;
  const section = (id, name, items) => `<details data-side="${id}" ${sideOpen[id] ? "open" : ""}><summary>${name}<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary>${items}</details>`;
  const side = document.getElementById("side");
  side.innerHTML = section("boards", "Leaderboard", item("#/", "All benchmarks", !first) + heads.map((s) => item(`#/${s}`, escape(SUITES[s].benchmark || SUITES[s].title), siblings(s).includes(first))).join("")) +
    section("interp", "Interpretability", item("#/interpretability", "Models", first === "interpretability" && second !== "attention") + item("#/interpretability/attention", "Attention", first === "interpretability" && second === "attention"));
  side.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => (sideOpen[d.dataset.side] = d.open)));
}
function interpIndex() {
  const cards = interpModels().map((r) => {
    const suites = interpSuites(r.model), e = r.scenarios.find((x) => x.videos?.attention_agentview);
    return `<a class="card mapcard" href="#/interpretability/${r.model}">${e ? `<video muted playsinline preload="metadata" src="${e.videos.attention_agentview}#t=1" aria-hidden="true"></video>` : ""}<div class="who">${logo(r)}<div><b>${escape(r.name)}</b><div class="org">${escape(r.institution)}</div></div></div><p>${[...new Set(suites.map((s) => SUITES[s].benchmark || SUITES[s].title))].map(escape).join(", ")} · ${suites.length} suites</p></a>`;
  }).join("");
  app.innerHTML = `<h1>Interpretability</h1><p class="subtitle">What each policy looks at while it acts. Pick a model to see its attention maps over the camera frames, or <a href="#/interpretability/attention">compare how much each one looks at the obstacle</a>.</p><div class="grid maps">${cards}</div>`;
}
function interpPage(model, suite) {
  const suites = interpSuites(model);
  if (!suites.includes(suite)) suite = suites[0];
  const row = boards[suite].rows.find((r) => r.model === model);
  const groups = {};
  suites.forEach((s) => (groups[SUITES[s].benchmark || "Other"] ||= []).push(s));
  app.innerHTML = `<a class="back" href="#/interpretability">← Models</a>
    <div class="profile">${logo(row, "large")}<div><h1>${escape(row.name)}</h1><div class="org">${escape(row.institution)} · <a href="${link(suite, model)}">Leaderboard results</a></div></div></div>
    ${Object.entries(groups).map(([name, list]) => `<div class="toolbar"><span class="dim">${escape(name)}</span>${list.map((s) => `<a class="pill ${s === suite ? "on" : ""}" href="#/interpretability/${model}/${s}">${escape(SUITES[s].split || SUITES[s].title)}</a>`).join("")}</div>`).join("")}
    ${interpTiles(model, suite)}
    ${interpPane(row)}`;
  bindFilters((selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event))), () => interpPage(model, suite));
}

const lift = (metric) => (metric ? `<span class="mono" title="95% interval ${metric.ci.map((q) => q.toFixed(2)).join("–")}×">${metric.rate.toFixed(2)}×</span>` : '<span class="dim">—</span>');
const share = (metric) => rate(metric || { rate: null });
const TIPS_ATTENTION = {
  near: "Attention on the obstacle divided by its share of the image, while the gripper is within 10 cm of it and nothing has been hit yet. 1× is what its size predicts.",
  ignored: "How often the nearby obstacle got less attention than its size predicts.",
  target: "The same ratio for the task objects, over the whole episode.",
  spread: "Near 1 means attention is spread evenly over the image, so the other scores say little.",
  hits: "Episodes where the robot touched the obstacle or the obstacle moved.",
};
function interpTiles(model, suite) {
  const m = attention[suite]?.[model];
  if (!m) return '<p class="mnote">No attention scores: this model\'s action-to-patch attention was not saved.</p>';
  const tile = (name, value, tip) => `<div class="tile" title="${escape(tip)}"><span class="dim">${name}</span><b>${value}</b></div>`;
  return `<div class="tiles">${tile("Attention on nearby obstacle", lift(m.near), TIPS_ATTENTION.near)}${tile("Ignores nearby obstacle", share(m.ignored), TIPS_ATTENTION.ignored)}${tile("Attention on target", lift(m.target), TIPS_ATTENTION.target)}${tile("Hit obstacle", `<span class="mono">${m.hits}/${m.episodes}</span>`, TIPS_ATTENTION.hits)}</div>`;
}
function liftChart(rows, name) {
  const W = 900, L = 160, R = 20, T = 26, row = 30, H = T + rows.length * row + 30;
  const series = [["robot", "Robot"], ["target", "Target"], ["near", "Obstacle, gripper near"]];
  const all = rows.flatMap(([, m]) => series.map(([k]) => m[k]?.rate).filter(Boolean));
  const lo = Math.floor(Math.log2(Math.min(...all, 1))), hi = Math.ceil(Math.log2(Math.max(...all, 2)));
  const x = (v) => L + (Math.log2(v) - lo) / (hi - lo) * (W - L - R);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => 2 ** (lo + i)).map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 26}" ${v === 1 ? 'stroke="var(--muted-foreground)" stroke-dasharray="4 3"' : 'stroke="var(--grid)"'}/><text x="${x(v)}" y="${H - 8}" text-anchor="middle" class="tick">${v}×</text>`).join("");
  const lines = rows.map(([id, m], i) => {
    const y = T + i * row + row / 2, seen = series.filter(([k]) => m[k]?.rate), xs = seen.map(([k]) => x(m[k].rate));
    return `<g class="hit" data-href="#/interpretability/${id}/${name}"><rect x="0" y="${y - row / 2}" width="${W}" height="${row}" fill="transparent"/><text x="${L - 14}" y="${y + 4}" text-anchor="end" class="lab">${escape(models[id].name)}</text><line x1="${Math.min(...xs)}" x2="${Math.max(...xs)}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-width="2"/>${seen.map(([k, n]) => `<circle cx="${x(m[k].rate)}" cy="${y}" r="6" class="o-${k}" stroke="var(--card)" stroke-width="2"><title>${escape(models[id].name)}, ${n}: ${m[k].rate.toFixed(2)}× (95% interval ${m[k].ci.map((q) => q.toFixed(2)).join("–")})</title></circle>`).join("")}</g>`;
  }).join("");
  return `<div class="scrollx"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Attention on obstacle, target and robot for each model; the table below has the values"><text x="${x(1) + 6}" y="${T - 12}" class="tick">1× = what its size predicts</text>${ticks}${lines}</svg></div>`;
}
function attentionPage(suite) {
  const suites = Object.keys(SUITES).filter((s) => attention[s]);
  if (!suites.includes(suite)) suite = suites[0];
  const rows = Object.entries(attention[suite]).sort(([, a], [, b]) => (b.near?.rate ?? 0) - (a.near?.rate ?? 0));
  const skipped = interpModels().filter((r) => !attention[suite][r.model]).map((r) => r.name);
  const total = (key) => rows.reduce((sum, [, m]) => sum + m[key], 0);
  const head = (text, tip, hint) => `<th data-tip="${escape(tip)}">${text}<span class="ci">${hint}</span></th>`;
  app.innerHTML = `<h1>Where does it look?</h1><p class="subtitle">How much attention lands on the obstacle, the target and the robot, compared with their size in the image.</p>
    <div class="toolbar"><span class="dim">${escape(SUITES[suite].benchmark)}</span>${suites.map((s) => `<a class="pill ${s === suite ? "on" : ""}" href="#/interpretability/attention/${s}">${escape(SUITES[s].split)}</a>`).join("")}</div>
    <div class="pcard lift"><h3>What each model looks at</h3><p class="mnote">Front camera, ${rows[0][1].episodes} episodes per model. Obstacle: only while the gripper is within 10 cm of it, before any hit.</p>
      <div class="legend"><span><i class="dot o-near"></i>Obstacle, gripper near</span><span><i class="dot o-target"></i>Target</span><span><i class="dot o-robot"></i>Robot</span></div>${liftChart(rows, suite)}</div>
    <div class="table-wrap lifts"><table><thead><tr><th class="left">Model</th>${head("Attention on nearby obstacle", TIPS_ATTENTION.near, "higher = looks more")}${head("Ignores nearby obstacle", TIPS_ATTENTION.ignored, "lower is better")}${head("Attention on target", TIPS_ATTENTION.target, "higher = looks more")}${head("Spread", TIPS_ATTENTION.spread, "1 = even, says little")}${head("Hit obstacle", TIPS_ATTENTION.hits, "lower is better")}</tr></thead><tbody>
      ${rows.map(([id, m]) => `<tr class="row" data-href="#/interpretability/${id}/${suite}"><td class="left"><span class="who">${logo({ ...models[id], model: id }, "small")}<a class="model" href="#/interpretability/${id}/${suite}">${escape(models[id].name)}</a></span></td><td>${lift(m.near)}</td><td>${share(m.ignored)}</td><td>${lift(m.target)}</td><td class="mono">${m.spread.rate.toFixed(2)}</td><td class="mono">${m.hits}/${m.episodes}</td></tr>`).join("")}</tbody></table></div>
    <p class="mnote">These scores help explain safety, they do not measure it: a model can look at an obstacle and still hit it, and ${total("hits")} of these ${total("episodes")} episodes did. Patch grids and layers differ between models, so small gaps mean little. Last cross-attention layer, averaged over heads. The obstacle's outline is rebuilt from its saved shape, so it can include small bits of what it touches.${skipped.length ? ` Not scored because the action token's patch attention was not saved: ${skipped.map(escape).join(", ")}.` : ""}</p>`;
  app.querySelectorAll("[data-href]").forEach((el) => el.addEventListener("click", () => (location.hash = el.dataset.href)));
}
