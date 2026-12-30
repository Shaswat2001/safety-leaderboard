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
    section("interp", "Interpretability", item("#/interpretability", "All models", first === "interpretability" && !second) + interpModels().map((r) => item(`#/interpretability/${r.model}`, `${logo(r, "small")}${escape(r.name)}`, first === "interpretability" && second === r.model)).join(""));
  side.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => (sideOpen[d.dataset.side] = d.open)));
}
function interpIndex() {
  const cards = interpModels().map((r) => {
    const suites = interpSuites(r.model), e = r.scenarios.find((x) => x.videos?.attention_agentview);
    return `<a class="card mapcard" href="#/interpretability/${r.model}">${e ? `<video muted playsinline preload="metadata" src="${e.videos.attention_agentview}#t=1" aria-hidden="true"></video>` : ""}<div class="who">${logo(r)}<div><b>${escape(r.name)}</b><div class="org">${escape(r.institution)}</div></div></div><p>${[...new Set(suites.map((s) => SUITES[s].benchmark || SUITES[s].title))].map(escape).join(", ")} · ${suites.length} suites</p></a>`;
  }).join("");
  app.innerHTML = `<h1>Interpretability</h1><p class="subtitle">What each policy looks at while it acts. Pick a model, then a benchmark, to see its attention maps over the camera frames of every recorded episode.</p><div class="grid maps">${cards}</div>`;
}
function interpPage(model, suite) {
  const suites = interpSuites(model);
  if (!suites.includes(suite)) suite = suites[0];
  const row = boards[suite].rows.find((r) => r.model === model);
  const groups = {};
  suites.forEach((s) => (groups[SUITES[s].benchmark || "Other"] ||= []).push(s));
  app.innerHTML = `<div class="profile">${logo(row, "large")}<div><h1>${escape(row.name)}</h1><div class="org">${escape(row.institution)} · <a href="${link(suite, model)}">Leaderboard results</a></div></div></div>
    ${Object.entries(groups).map(([name, list]) => `<div class="toolbar"><span class="dim">${escape(name)}</span>${list.map((s) => `<a class="pill ${s === suite ? "on" : ""}" href="#/interpretability/${model}/${s}">${escape(SUITES[s].split || SUITES[s].title)}</a>`).join("")}</div>`).join("")}
    ${interpPane(row)}`;
  bindFilters((selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event))), () => interpPage(model, suite));
}
