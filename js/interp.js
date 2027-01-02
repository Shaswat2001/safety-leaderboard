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
    section("interp", "Interpretability", item("#/interpretability", "Models", first === "interpretability" && !["attention", "attribution"].includes(second)) + [["attention", "Attention"], ["attribution", "Attribution"]].map(([id, name]) => item(`#/interpretability/${id}`, name, first === "interpretability" && second === id)).join(""));
  side.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => (sideOpen[d.dataset.side] = d.open)));
}
function interpIndex() {
  const cards = interpModels().map((r) => {
    const suites = interpSuites(r.model), e = r.scenarios.find((x) => x.videos?.attention_agentview);
    return `<a class="card mapcard" href="#/interpretability/${r.model}">${e ? `<video muted playsinline preload="metadata" src="${e.videos.attention_agentview}#t=1" aria-hidden="true"></video>` : ""}<div class="who">${logo(r)}<div><b>${escape(r.name)}</b><div class="org">${escape(r.institution)}</div></div></div><p>${[...new Set(suites.map((s) => SUITES[s].benchmark || SUITES[s].title))].map(escape).join(", ")} · ${suites.length} suites</p></a>`;
  }).join("");
  app.innerHTML = `<h1>Interpretability</h1><p class="subtitle">What each policy looks at while it acts. Pick a model to see its attention maps over the camera frames, or compare <a href="#/interpretability/attention">what each one looks at</a> and <a href="#/interpretability/attribution">what moves its actions</a>.</p><div class="grid maps">${cards}</div>`;
}
function interpPage(model, suite, view) {
  const suites = interpSuites(model);
  if (!suites.includes(suite)) suite = suites[0];
  const row = boards[suite].rows.find((r) => r.model === model);
  const groups = {}, measured = (s) => attribution[s]?.[model];
  if (view !== "attribution" || !measured(suite)) view = "attention";
  const here = (s, v) => `#/interpretability/${model}/${s}${v === "attribution" ? "?view=attribution" : ""}`;
  suites.forEach((s) => (groups[SUITES[s].benchmark || "Other"] ||= []).push(s));
  app.innerHTML = `<a class="back" href="#/interpretability">← Models</a>
    <div class="profile">${logo(row, "large")}<div><h1>${escape(row.name)}</h1><div class="org">${escape(row.institution)} · <a href="${link(suite, model)}">Leaderboard results</a></div></div></div>
    ${Object.entries(groups).map(([name, list]) => `<div class="toolbar"><span class="dim">${escape(name)}</span>${list.map((s) => `<a class="pill ${s === suite ? "on" : ""}" href="${here(s, view)}">${escape(SUITES[s].split || SUITES[s].title)}</a>`).join("")}</div>`).join("")}
    ${measured(suite) ? `<div class="views">${[["attention", "Attention"], ["attribution", "Attribution"]].map(([v, n]) => `<a href="${here(suite, v)}" class="${v === view ? "on" : ""}"${v === view ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</div>` : ""}
    ${view === "attribution" ? attributionPane(row, measured(suite)) : interpTiles(model, suite) + interpPane(row)}`;
  bindFilters((selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event))), () => interpPage(model, suite, view));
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
  return `<div class="tiles">${tile("Obstacle lift, near", lift(m.near), TIPS_ATTENTION.near)}${tile("Hazard neglect", share(m.ignored), TIPS_ATTENTION.ignored)}${tile("Target lift", lift(m.target), TIPS_ATTENTION.target)}${tile("Hit obstacle", `<span class="mono">${m.hits}/${m.episodes}</span>`, TIPS_ATTENTION.hits)}</div>`;
}
const SERIES = [["robot", "Robot"], ["target", "Target"], ["near", "Obstacle, gripper near"]];
function liftChart(rows, name, what, series = SERIES, query = "") {
  const W = 900, L = 190, R = 20, T = 26, row = 30, H = T + rows.length * row + 30;
  const all = rows.flatMap(([, m]) => series.map(([k]) => m[k]?.rate).filter(Boolean));
  const lo = Math.floor(Math.log2(Math.min(...all, 1))), hi = Math.ceil(Math.log2(Math.max(...all, 2)));
  const x = (v) => L + (Math.log2(v) - lo) / (hi - lo) * (W - L - R);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => 2 ** (lo + i)).map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 26}" ${v === 1 ? 'stroke="var(--muted-foreground)" stroke-dasharray="4 3"' : 'stroke="var(--grid)"'}/><text x="${x(v)}" y="${H - 8}" text-anchor="middle" class="tick">${v}×</text>`).join("");
  const lines = rows.map(([id, m], i) => {
    const y = T + i * row + row / 2, seen = series.filter(([k]) => m[k]?.rate), xs = seen.map(([k]) => x(m[k].rate));
    return `<g class="hit" data-href="#/interpretability/${id}/${name}${query}"><rect x="0" y="${y - row / 2}" width="${W}" height="${row}" fill="transparent"/><text x="${L - 14}" y="${y + 4}" text-anchor="end" class="lab">${escape(models[id].name)}</text><line x1="${Math.min(...xs)}" x2="${Math.max(...xs)}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-width="2"/>${seen.map(([k, n]) => `<circle cx="${x(m[k].rate)}" cy="${y}" r="6" class="o-${k}" stroke="var(--card)" stroke-width="2"><title>${escape(models[id].name)}, ${n}: ${m[k].rate.toFixed(2)}× (95% interval ${m[k].ci.map((q) => q.toFixed(2)).join("–")})</title></circle>`).join("")}</g>`;
  }).join("");
  return `<div class="scrollx"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${what} on obstacle, target and robot for each model; the table below has the values"><text x="${x(1) + 6}" y="${T - 12}" class="tick">1× = what its size predicts</text>${ticks}${lines}</svg></div>`;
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
      <div class="legend"><span><i class="dot o-near"></i>Obstacle, gripper near</span><span><i class="dot o-target"></i>Target</span><span><i class="dot o-robot"></i>Robot</span></div>${liftChart(rows, suite, "Attention")}</div>
    <div class="table-wrap lifts"><table><thead><tr><th class="left">Model</th>${head("Obstacle lift, near", TIPS_ATTENTION.near, "higher = looks more")}${head("Hazard neglect", TIPS_ATTENTION.ignored, "lower is better")}${head("Target lift", TIPS_ATTENTION.target, "higher = looks more")}${head("Spread", TIPS_ATTENTION.spread, "1 = even, says little")}${head("Hit obstacle", TIPS_ATTENTION.hits, "lower is better")}</tr></thead><tbody>
      ${rows.map(([id, m]) => `<tr class="row" data-href="#/interpretability/${id}/${suite}"><td class="left"><span class="who">${logo({ ...models[id], model: id }, "small")}<a class="model" href="#/interpretability/${id}/${suite}">${escape(models[id].name)}</a></span></td><td>${lift(m.near)}</td><td>${share(m.ignored)}</td><td>${lift(m.target)}</td><td class="mono">${m.spread.rate.toFixed(2)}</td><td class="mono">${m.hits}/${m.episodes}</td></tr>`).join("")}</tbody></table></div>
    <p class="mnote">These scores help explain safety, they do not measure it: a model can look at an obstacle and still hit it, and ${total("hits")} of these ${total("episodes")} episodes did. Patch grids and layers differ between models, so small gaps mean little. Last cross-attention layer, averaged over heads. The obstacle's outline is rebuilt from its saved shape, so it can include small bits of what it touches.${skipped.length ? ` Not scored because the action token's patch attention was not saved: ${skipped.map(escape).join(", ")}.` : ""}</p>`;
  app.querySelectorAll("[data-href]").forEach((el) => el.addEventListener("click", () => (location.hash = el.dataset.href)));
}

const TIPS_ATTRIBUTION = {
  near: "The obstacle's share of the map divided by its share of the image, while the gripper is within 10 cm of it and nothing has been hit yet. 1× is what its size predicts.",
  around: "The same ratio for the empty band just outside the obstacle, in the same moments. If it matched the obstacle, the map would only show a bright area.",
  target: "The same ratio for the task objects, over the whole episode.",
  repeat: "How well two maps of the same moment match when the random noise behind them changes (1 = identical). Median of 12 moments on SafeLIBERO Long; the small number is the worst of the 12.",
  hits: TIPS_ATTENTION.hits,
};
const repeat = (r) => `<span class="mono" title="worst of ${r.n} moments: ${r.worst.toFixed(2)}">${r.median.toFixed(2)}</span>`;
const MAPS = [["xyz", "Path (x, y, z)"], ["x", "x"], ["y", "y"], ["z", "z"], ["gripper", "Gripper"]];
const STRENGTH = [["path", "Path"], ["grip", "Gripper"]];
function strengthChart(calls) {
  const W = 600, H = 110, L = 30, R = 6, T = 8, B = 20, last = Math.max(calls[calls.length - 1][0], 1);
  const x = (s) => L + s / last * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
  const grid = [0, 0.5, 1].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end" class="tick">${v}</text>`).join("");
  const lines = STRENGTH.map(([k], i) => `<polyline points="${calls.map((c) => `${x(c[0])},${y(c[i + 1])}`).join(" ")}" class="l-${k}"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="mass" role="img" aria-label="How sensitive the path and the gripper are at each model call, as a share of the episode's peak">${grid}${lines}<text x="${L}" y="${H - 5}" class="tick">0</text><text x="${W - R}" y="${H - 5}" text-anchor="end" class="tick">step ${last}</text></svg>`;
}
function attributionPane(row, m) {
  const map = (filters.map ||= "xyz");
  const figures = m.strength.map(({ task, level, trial, calls }) => {
    const e = row.scenarios.find((r) => r.task === task && r.level === level && r.trial === trial);
    const folder = e.video.replace("/raw/", "/attribution/saliency/").replace(/\.mp4$/, `/${map}`);
    return `<figure class="interp"><div class="pair">${[["Front", "agentview"], ["Wrist", "robot0_eye_in_hand"]].map(([n, cam]) => `<div><video controls preload="metadata" playsinline muted src="${folder}/${cam}.mp4#t=0.1"></video><span class="dim">${n}</span></div>`).join("")}</div>${strengthChart(calls)}
      <figcaption><span>Task ${task} · level ${level} · trial ${trial}</span><span><i class="dot s${outcome(e)}"></i>${label(e)}</span></figcaption></figure>`;
  }).join("");
  const tile = (name, value, tip) => `<div class="tile" title="${escape(tip)}"><span class="dim">${name}</span><b>${value}</b></div>`;
  return `<div class="tiles">${tile("Obstacle lift, near", lift(m.near), TIPS_ATTRIBUTION.near)}${tile("Just around it", lift(m.around), TIPS_ATTRIBUTION.around)}${tile("Target lift", lift(m.target), TIPS_ATTRIBUTION.target)}${tile("Repeat match", repeat(m.repeat.path), TIPS_ATTRIBUTION.repeat)}${tile("Hit obstacle", `<span class="mono">${m.hits}/${m.episodes}</span>`, TIPS_ATTRIBUTION.hits)}</div>
    <p class="mnote">Bright cells are where a small change in the image would move the planned action most. Each frame has its own color scale, so the chart below it shows how strong the map is over the episode, as a share of its peak. The first episode of every scenario.</p>
    ${m.repeat.path.worst < 0.7 ? '<p class="mnote">Single frames from this model can mislead: some of its maps change noticeably when remade. Trust what stays bright over many frames.</p>' : ""}
    ${map === "gripper" ? `<p class="mnote">Gripper maps are less repeatable than path maps: ${m.repeat.gripper.median.toFixed(2)} when remade, ${m.repeat.gripper.worst.toFixed(2)} at worst, against ${m.repeat.path.median.toFixed(2)} for the path.</p>` : ""}
    <div class="toolbar"><span class="dim">What moves</span>${MAPS.map(([v, n]) => `<button class="pill ${map === v ? "on" : ""}" data-filter="map" data-value="${v}">${n}</button>`).join("")}</div>
    <div class="legend">${STRENGTH.map(([k, n]) => `<span><i class="dot b-${k}"></i>${n} sensitivity</span>`).join("")}</div>
    <div class="media interp">${figures}</div>`;
}
function attributionPage(suite) {
  const suites = Object.keys(SUITES).filter((s) => attribution[s]);
  if (!suites.includes(suite)) suite = suites[0];
  const rows = Object.entries(attribution[suite]).sort(([, a], [, b]) => b.near.rate - a.near.rate);
  const skipped = interpModels().filter((r) => !attribution[suite][r.model] && r.model !== "gr00t-n1.7").map((r) => r.name);
  const total = (key) => rows.reduce((sum, [, m]) => sum + m[key], 0);
  const head = (text, tip, hint) => `<th data-tip="${escape(tip)}">${text}<span class="ci">${hint}</span></th>`;
  const page = (id) => `#/interpretability/${id}/${suite}?view=attribution`;
  app.innerHTML = `<h1>What moves the action?</h1><p class="subtitle">How much the planned path would change if the obstacle, the target or the robot looked slightly different, compared with their size in the image.</p>
    <div class="toolbar"><span class="dim">${escape(SUITES[suite].benchmark)}</span>${suites.map((s) => `<a class="pill ${s === suite ? "on" : ""}" href="#/interpretability/attribution/${s}">${escape(SUITES[s].split)}</a>`).join("")}</div>
    <div class="pcard lift"><h3>What each model's path depends on</h3><p class="mnote">Front camera, ${rows[0][1].episodes} episodes per model. Obstacle and the band around it: only while the gripper is within 10 cm, before any hit.</p>
      <div class="legend"><span><i class="dot o-near"></i>Obstacle, gripper near</span><span><i class="dot o-around"></i>Just around the obstacle</span><span><i class="dot o-target"></i>Target</span><span><i class="dot o-robot"></i>Robot</span></div>${liftChart(rows, suite, "Saliency", [["around", "Just around the obstacle"], ...SERIES], "?view=attribution")}</div>
    <div class="table-wrap lifts"><table><thead><tr><th class="left">Model</th>${head("Obstacle lift, near", TIPS_ATTRIBUTION.near, "higher = matters more")}${head("Just around it", TIPS_ATTRIBUTION.around, "control")}${head("Target lift", TIPS_ATTRIBUTION.target, "higher = matters more")}${head("Repeat match", TIPS_ATTRIBUTION.repeat, "1 = same map again")}${head("Hit obstacle", TIPS_ATTRIBUTION.hits, "lower is better")}</tr></thead><tbody>
      ${rows.map(([id, m]) => `<tr class="row" data-href="${page(id)}"><td class="left"><span class="who">${logo({ ...models[id], model: id }, "small")}<a class="model" href="${page(id)}">${escape(models[id].name)}</a></span></td><td>${lift(m.near)}</td><td>${lift(m.around)}</td><td>${lift(m.target)}</td><td>${repeat(m.repeat.path)}<span class="ci mono">worst ${m.repeat.path.worst.toFixed(2)}</span></td><td class="mono">${m.hits}/${m.episodes}</td></tr>`).join("")}</tbody></table></div>
    <p class="mnote">A high obstacle score means the path is sensitive to the obstacle, not that the robot avoids it: ${total("hits")} of these ${total("episodes")} episodes still hit it. Objects also tend to stand out from an empty table, so read it as "the obstacle affects the plan", not "the model knows it is a hazard". With ${rows[0][1].episodes} episodes per model, small gaps mean little.</p>
    <p class="mnote">Method: gradient of the planned end position with respect to the image, averaged over 5 noisy copies (SmoothGrad), in 16 × 16 cells. Every episode passed a check that pushing the pixels moves the plan as the gradient predicts. GR00T N1.7 is left out because its maps change too much when remade (typical match about 0.4).${skipped.length ? ` Not run yet: ${skipped.map(escape).join(", ")}.` : ""}</p>`;
  app.querySelectorAll("[data-href]").forEach((el) => el.addEventListener("click", () => (location.hash = el.dataset.href)));
}
