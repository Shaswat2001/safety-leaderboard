function route() {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const [suite, model, mapSuite] = path.split("/");
  const inMaps = suite === "interpretability";
  sidebar();
  const board = boards[suite];
  const native = board && (SUITES[suite] || {}).native;
  GROUPS = ALL_GROUPS.filter((g) => !g.native);
  if (native) GROUPS.push({ ...ALL_GROUPS[4], tip: TIPS[native], types: [native] });
  scope = native ? scopes.native : scopes.physical;
  method = new URLSearchParams(query).get("method") || "none";
  if (!board?.methods?.[method]) method = "none";
  view = method === "none" && Object.keys(board?.methods || {}).length ? "overall" : "models";
  if (!model && location.hash === lastBoard.hash) ({ view, method } = lastBoard);
  tab = "overview";
  if (!inMaps || !location.hash.includes("/interpretability/")) filters = { task: "all", level: "all", outcome: "all" };
  shown = 12;
  if (inMaps && model === "attention") attentionPage(mapSuite);
  else if (inMaps && model === "attribution") attributionPage(mapSuite);
  else if (inMaps) interpModels().some((r) => r.model === model) ? interpPage(model, mapSuite, new URLSearchParams(query).get("view")) : interpIndex();
  else if (board && board.rows.some((r) => r.model === model)) modelPage(suite, model);
  else if (board) leaderboard(suite);
  else overview();
  window.scrollTo(0, 0);
}

document.addEventListener("click", (event) => { if (!event.target.closest(".picker")) app.querySelectorAll(".picker .panel").forEach((panel) => (panel.hidden = true)); });
document.getElementById("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch {}
});
try { const saved = localStorage.getItem("theme"); if (saved) document.documentElement.dataset.theme = saved; } catch {}

fetch("leaderboard/index.json", { cache: "no-cache" })
  .then((r) => r.json())
  .then((suites) => Promise.all([fetch("models.json", { cache: "no-cache" }).then((r) => r.json()).then((m) => (models = m)), fetch("interpretability/attention.json", { cache: "no-cache" }).then((r) => r.json()).then((scores) => (attention = scores)), fetch("interpretability/attribution.json", { cache: "no-cache" }).then((r) => r.json()).then((scores) => (attribution = scores)), ...suites.map((suite) => fetch(`leaderboard/${suite}.json`, { cache: "no-cache" }).then((r) => r.json()).then((board) => (boards[suite] = board)))]))
  .then(() => { window.addEventListener("hashchange", route); route(); })
  .catch(() => (app.innerHTML = '<p class="dim">Could not load leaderboard data.</p>'));
