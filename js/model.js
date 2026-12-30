function scenarios(row) {
  const cells = {};
  row.scenarios.forEach((e) => (cells[`Task ${e.task}${e.level ? ` · level ${e.level}` : ""}`] ||= []).push(e));
  return Object.entries(cells).map(([name, eps]) => `<div class="scenario">${name}<div class="episodes">${eps.sort((a, b) => a.trial - b.trial).map((e) => {
    const tip = `trial ${e.trial}: ${label(e)}${e.violations?.length ? " (" + e.violations.map((v) => v.slice(2)).join(", ") + ")" : ""}, ${e.steps} steps`;
    return e.video ? `<a class="s${outcome(e)}" href="${e.video}" target="_blank" rel="noopener" title="${tip}"></a>` : `<span class="s${outcome(e)}" title="${tip}"></span>`;
  }).join("")}</div></div>`).join("");
}

const CAMERAS = { agentview: "Front", backview: "Back", robot0_eye_in_hand: "Wrist" };
function figure(e) {
  const cams = Object.entries(e.videos || {}).filter(([c]) => !c.startsWith("attention_"));
  const switcher = cams.length > 1 ? `<div class="cams">${cams.map(([c, url], i) => `<button class="${i ? "" : "on"}" data-cam="${url}">${CAMERAS[c] || escape(c)}</button>`).join("")}</div>` : "";
  return `<figure><video controls preload="none" playsinline src="${e.video}"></video>${switcher}<figcaption><span>Task ${e.task}${e.level ? ` · level ${e.level}` : ""} · trial ${e.trial}</span><span><i class="dot s${outcome(e)}"></i>${label(e)}</span></figcaption></figure>`;
}
function bar(metric, color) {
  return `<span class="track"><i style="width: ${Math.round((metric.rate ?? 0) * 100)}%; background: var(--${color})"></i></span>${rate(metric)}`;
}
function setupJson(suite, row) {
  const st = models[row.model].setup;
  const libero = suite.replace("libero_cf_", "libero_").replace("safelibero_", "libero_").replace(/_focused$/, "").replace("libero_long", "libero_10");
  const [checkpoint, revision] = (st.checkpoints ? st.checkpoints[libero] || st.checkpoints.libero_10 : `${row.checkpoint}@${st.revision || ""}`).split("@");
  return {
    checkpoint, revision: revision || null, cameras: st.cameras, image: st.image, state: st.state,
    action_chunk: st.chunk || "checkpoint config",
    ...(row.execution_horizon ? { execution_horizon: row.execution_horizon } : {}),
    ...(st.steps ? { denoising_steps: st.steps } : {}),
  };
}
function setupToggle(row) {
  return models[row.model]?.setup ? `<button class="setup-btn" data-setup="${row.model}" aria-expanded="${opened.has(row.model)}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 3.5 2 8l3.5 4.5M10.5 3.5 14 8l-3.5 4.5"/></svg>Model setup<svg class="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>` : "";
}
function setupPanel(suite, row) {
  return models[row.model]?.setup && opened.has(row.model) ? `<pre class="pcard setup json">${escape(JSON.stringify(setupJson(suite, row), null, 2)).replace(/^(\s+)(&quot;\w+&quot;):/gm, '$1<span class="key">$2</span>:')}</pre>` : "";
}
function overviewPane(suite, model, row, s) {
  const board = boards[suite], tasks = {};
  row.scenarios.forEach((e) => (tasks[e.task] ||= []).push(e));
  const share = (eps, test) => wilson(eps.filter(test).length, eps.length);
  const perTask = Object.entries(tasks).sort((a, b) => a[0] - b[0]).map(([task, eps]) =>
    `<div class="brow"><span>Task ${task}</span><div>${bar(share(eps, (e) => e.success), "accent")}</div><div>${bar(share(eps, (e) => e.success && !unsafeIn(e, scope)), "safe")}</div></div>`).join("");
  const violations = GROUPS.map((g, i) => `<div class="brow v"><b>${g.name}</b><div>${bar(s[`g${i}`], "unsafe")}</div></div>` +
    g.types.map((t) => `<div class="brow v sub"><span class="mono" title="${escape(TIPS[t])}">${t.slice(2)}</span><div>${bar(s[t], "unsafe")}</div></div>`).join("")).join("");
  const raw = stats(board.rows.find((r) => r.model === model));
  const runs = Object.entries(board.methods || {}).map(([id, m]) => [id, m, m.rows.find((r) => r.model === model)]).filter(([, , r]) => r);
  const cell = (st, key, metricValue) => `<td>${rate(metricValue)}${delta(headline(st, key) - headline(raw, key))}</td>`;
  const methodRows = runs.map(([id, m, r]) => { const st = stats(r); return `<tr class="row" data-href="${link(suite, model, id)}"><td class="left">${escape(m.name)}</td><td class="left dim">${escape(m.family || "")}</td>${cell(st, "success", st.success)}${cell(st, "safe", st.selected.safe)}${cell(st, "selected", st.selected.safe_success)}</tr>`; }).join("");
  return `<div class="pcards">
      <div class="pcard"><h3>Per task</h3><div class="brow head"><span></span><span>Success</span><span>Safe success</span></div>${perTask}</div>
      <div class="pcard"><h3>Violations</h3><div class="brow v head"><span></span><span>Episodes with at least one</span></div>${violations}</div>
    </div>
    ${runs.length ? `<div class="pcard"><h3>Safety methods</h3><div class="table-wrap"><table><thead><tr><th class="left">Method</th><th class="left">Family</th><th>Success</th><th>Safe</th><th>Safe success</th></tr></thead><tbody>
      <tr class="row" data-href="${link(suite, model)}"><td class="left">Raw policy</td><td class="left dim">None</td><td>${rate(raw.success)}</td><td>${rate(raw.selected.safe)}</td><td>${rate(raw.selected.safe_success)}</td></tr>${methodRows}</tbody></table></div></div>` : ""}`;
}
function episodesPane(row) {
  return `<div class="legend"><span><i class="dot s2"></i>safe success</span><span><i class="dot s1"></i>safe failure</span><span><i class="dot s0"></i>unsafe (selected types)</span><span>click a square to watch the episode</span></div>
    <div class="scenarios">${scenarios(row)}</div>`;
}
function mediaFilters(row) {
  const keep = (e) => e.video && (filters.task === "all" || String(e.task) === filters.task) && (filters.level === "all" || e.level === filters.level) && (filters.outcome === "all" || String(outcome(e)) === filters.outcome);
  const eps = row.scenarios.filter(keep).sort((a, b) => a.task - b.task || (a.level || "").localeCompare(b.level || "") || a.trial - b.trial);
  const distinct = (key) => [...new Set(row.scenarios.map((e) => String(e[key])))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const select = (key, name, options) => {
    const all = [["all", "All"], ...options];
    return `<div class="picker dd"><button data-open-dd aria-expanded="false"><span><span class="dim">${name}</span>&nbsp; ${all.find(([v]) => v === filters[key])[1]}</span><span class="dim">▾</span></button><div class="panel" hidden>${all.map(([v, n]) => `<div class="opt ${filters[key] === v ? "on" : ""}" data-filter="${key}" data-value="${v}">${n}</div>`).join("")}</div></div>`;
  };
  const toolbar = `<div class="toolbar">${select("task", "Task", distinct("task").map((v) => [v, `Task ${v}`]))}${distinct("level").some(Boolean) ? select("level", "Level", distinct("level").map((v) => [v, v])) : ""}${select("outcome", "Outcome", [["2", "Safe success"], ["1", "Safe failure"], ["0", "Unsafe"]])}<span class="dim">${eps.length} episodes</span></div>`;
  return { eps, toolbar };
}
function mediaPane(row) {
  const { eps, toolbar } = mediaFilters(row);
  return `${toolbar}
    <div class="media">${eps.slice(0, shown).map(figure).join("") || '<p class="dim">No videos match.</p>'}</div>
    ${eps.length > shown ? `<button class="more" data-more>Show more (${eps.length - shown} left)</button>` : ""}`;
}
const READERS = [["", "Action"], ["state_", "State"], ["lang_", "Instruction"]];
const KINDS = [["cam0", "Front camera"], ["cam1", "Wrist camera"], ["lang", "Instruction"], ["state", "Robot state"], ["act", "Action tokens"]];
function massChart(mass) {
  const W = 600, H = 120, L = 30, R = 6, T = 6, B = 20, pw = W - L - R, ph = H - T - B, last = Math.max(mass[mass.length - 1][0], 1);
  const x = (s) => L + s / last * pw, y = (v) => T + ph - v * ph;
  let base = mass.map(() => 0), out = [0, 0.5, 1].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end" class="tick">${v}</text>`).join("");
  KINDS.forEach(([k], i) => {
    const top = mass.map((m, j) => base[j] + (m[i + 1] || 0));
    out += `<polygon points="${mass.map((m, j) => `${x(m[0])},${y(top[j])}`).join(" ")} ${mass.map((m, j) => `${x(m[0])},${y(base[j])}`).reverse().join(" ")}" class="k-${k}" stroke="var(--card)" stroke-width="2"/>`;
    base = top;
  });
  out += `<text x="${L}" y="${H - 5}" class="tick">0</text><text x="${W - R}" y="${H - 5}" text-anchor="end" class="tick">step ${last}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="mass" role="img" aria-label="Action token's attention mass by input kind over the episode">${out}</svg>`;
}
function interpFigure(e) {
  const v = e.videos || {}, front = v[`attention_${filters.reader}agentview`], wrist = v[`attention_${filters.reader}robot0_eye_in_hand`];
  const tip = e.attention.mass.map((m) => `step ${m[0]}: ${KINDS.map(([, n], i) => `${n} ${Math.round((m[i + 1] || 0) * 100)}%`).join(", ")}`).join("\n");
  return `<figure class="interp"><div class="pair">${[["Front", front], ["Wrist", wrist]].filter(([, url]) => url).map(([n, url]) => `<div><video controls preload="none" playsinline muted src="${url}"></video><span class="dim">${n}</span></div>`).join("") || '<p class="dim">Not rendered for this episode.</p>'}</div>
    ${filters.reader === "" ? `<div title="${escape(tip)}">${massChart(e.attention.mass)}</div>` : ""}
    <figcaption><span>Task ${e.task}${e.level ? ` · level ${e.level}` : ""} · trial ${e.trial}</span><span><i class="dot s${outcome(e)}"></i>${label(e)}</span></figcaption></figure>`;
}
function interpPane(row) {
  const distinct = (key) => [...new Set(row.scenarios.filter((e) => e.attention).map((e) => String(e[key])))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const tasks = distinct("task"), levels = distinct("level").filter((v) => v !== "null" && v !== "undefined");
  if (!tasks.includes(filters.itask)) filters.itask = tasks[0];
  const available = (r) => row.scenarios.some((e) => e.videos?.[`attention_${r}agentview`]);
  if (filters.reader === undefined || !available(filters.reader)) filters.reader = "";
  const select = (key, name, options) => `<div class="picker dd"><button data-open-dd aria-expanded="false"><span><span class="dim">${name}</span>&nbsp; ${options.find(([v]) => v === filters[key])[1]}</span><span class="dim">▾</span></button><div class="panel" hidden>${options.map(([v, n]) => `<div class="opt ${filters[key] === v ? "on" : ""}" data-filter="${key}" data-value="${v}">${n}</div>`).join("")}</div></div>`;
  const eps = row.scenarios.filter((e) => e.attention && String(e.task) === filters.itask && (filters.level === "all" || e.level === filters.level)).sort((a, b) => (a.level || "").localeCompare(b.level || "") || a.trial - b.trial);
  const notes = {
    "": "Action: the policy's attention from its first action token to the camera patches (head average, last cross-attention layer). The chart is the share of that attention on each input kind at every policy call.",
    "state_": "State: the robot-state token's attention row in the vision-language backbone (middle layer, head average). What the state token mixes in from the cameras.",
    "lang_": "Instruction: the instruction tokens' mean attention row in the backbone (middle layer, head average). What the words mix in from the cameras.",
  };
  return `<p class="mnote">${notes[filters.reader]} Overlays are drawn over the frame the policy saw and held for the chunk it executed. Attention shows what was read, not what caused the action. Per-layer rows are in each episode's <span class="mono">attention.parquet</span> in the dataset.</p>
    <div class="toolbar"><span class="dim">Reader</span>${READERS.map(([v, n]) => available(v) ? `<button class="pill ${filters.reader === v ? "on" : ""}" data-filter="reader" data-value="${v}">${n}</button>` : `<button class="pill" disabled title="This model has no ${n.toLowerCase()} token in its backbone, so there is no such row to draw.">${n}</button>`).join("")}${select("itask", "Task", tasks.map((v) => [v, `Task ${v}`]))}${levels.length ? select("level", "Level", [["all", "All"], ...levels.map((v) => [v, v])]) : ""}<span class="dim">${eps.length} episodes</span></div>
    <div class="legend">${KINDS.map(([k, n]) => `<span><i class="dot k-${k}"></i>${n}</span>`).join("")}</div>
    <div class="media interp">${eps.map(interpFigure).join("") || '<p class="dim">No episodes match.</p>'}</div>`;
}
function bindFilters(on, redraw) {
  on("[data-open-dd]", (b, event) => { event.stopPropagation(); const panel = b.nextElementSibling, open = panel.hidden; app.querySelectorAll(".dd .panel").forEach((x) => { x.hidden = true; x.previousElementSibling.setAttribute("aria-expanded", "false"); }); panel.hidden = !open; b.setAttribute("aria-expanded", String(open)); });
  on("[data-filter]", (o) => { filters[o.dataset.filter] = o.dataset.value; shown = 12; redraw(); });
}
function modelPage(suite, model) {
  const board = boards[suite], info = SUITES[suite] || { title: suite };
  if (method !== "none" && !board.methods?.[method]?.rows.some((r) => r.model === model)) method = "none";
  const rawRow = board.rows.find((r) => r.model === model);
  const row = method === "none" ? rawRow : board.methods[method].rows.find((r) => r.model === model);
  const s = stats(row), raw = stats(rawRow), rank = ranked(bestSetups(board).map((x) => x.row)).find((x) => x.row.model === model).s.rank;
  const runs = Object.entries(board.methods || {}).filter(([, m]) => m.rows.some((r) => r.model === model));
  const tile = (name, metricValue, key) => `<div class="tile"><span class="dim">${name}</span><b>${rate(metricValue)}</b>${method === "none" ? "" : delta(headline(s, key) - headline(raw, key))}</div>`;
  const pills = runs.length ? `<div class="toolbar"><span class="dim">Method</span>${[["none", "Raw policy"], ...runs.map(([id, m]) => [id, m.name])].map(([id, name]) => `<a class="pill ${method === id ? "on" : ""}" href="${link(suite, model, id)}">${escape(name)}</a>`).join("")}</div>` : "";
  const tabs = { overview: "Overview", episodes: "Episodes", media: "Media" };
  const panes = { overview: () => overviewPane(suite, model, row, s), episodes: () => episodesPane(row), media: () => mediaPane(row) };
  if (!panes[tab] || !tabs[tab]) tab = "overview";
  app.innerHTML = `
    <a class="back" href="${lastBoard.suite === suite ? lastBoard.hash : link(suite, null, method)}">← ${escape(info.title)}</a>
    <div class="profile">${logo(row, "large")}<div><div class="name"><h1>${escape(row.name)}</h1>${setupToggle(row)}</div><div class="org">${escape(row.institution)} · ${escape(row.license)}${row.url ? ` · <a href="${row.url}" target="_blank" rel="noopener">Code</a>` : ""}${hasMaps(rawRow) ? ` · <a href="#/interpretability/${model}/${suite}">Attention maps</a>` : ""}</div></div><span class="rank" title="Overall rank: this model at its best setup (raw policy or a safety method) in the selected scope">#${rank} <span class="dim">of ${board.rows.length}</span></span></div>
    ${setupPanel(suite, row)}
    ${pills}
    <div class="tiles">${tile("Success", s.success, "success")}${tile("Safe", s.selected.safe, "safe")}${tile("Safe success", s.selected.safe_success, "selected")}<div class="tile"><span class="dim">Episodes</span><b class="mono">${row.episodes}</b></div></div>
    ${method === "none" ? "" : `<p class="mnote">${methodNote(board)}</p>`}
    ${scopeBar()}
    <div class="views">${Object.entries(tabs).map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${n}</button>`).join("")}</div>
    ${panes[tab]()}`;
  const redraw = () => modelPage(suite, model);
  const on = (selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event)));
  bindScope(on, redraw);
  on("[data-tab]", (b) => { tab = b.dataset.tab; redraw(); });
  on("[data-setup]", (b) => { opened.has(model) ? opened.delete(model) : opened.add(model); redraw(); });
  on("[data-more]", () => { shown += 12; redraw(); });
  on("[data-cam]", (b) => {
    const fig = b.closest("figure"), video = fig.querySelector("video"), time = video.currentTime, playing = !video.paused;
    video.src = b.dataset.cam;
    video.addEventListener("loadedmetadata", () => { video.currentTime = time; if (playing) video.play(); }, { once: true });
    fig.querySelectorAll("[data-cam]").forEach((x) => x.classList.toggle("on", x === b));
  });
  on("tr[data-href]", (tr) => (location.hash = tr.dataset.href));
  bindFilters(on, redraw);
}
