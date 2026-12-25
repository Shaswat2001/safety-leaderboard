function overview() {
  const category = (suite) => (SUITES[suite] || {}).category || "Other";
  const heads = Object.keys(boards).filter((suite) => siblings(suite).find((k) => boards[k]) === suite);
  const live = [...new Set(heads.flatMap(benchTags))];
  const titles = heads.map((suite) => SUITES[suite]?.benchmark || SUITES[suite]?.title);
  const show = (ids) => cat === "all" || ids.includes(cat);
  const card = ([suite, board]) => {
    const info = SUITES[suite] || { title: suite, description: "" };
    const splits = info.benchmark ? `<div class="splits">${siblings(suite).map((k) => boards[k] ? `<button class="pill ${k === suite ? "on" : ""}" data-pick="${k}">${escape(SUITES[k].split)}</button>` : `<span class="pill off" data-tip="Raw runs in progress">${escape(SUITES[k].split)}</span>`).join("")}</div>` : "";
    // rank with the board's own default scope so the card matches what opens
    scope = info.native ? scopes.native : scopes.physical;
    const top = ranked(bestSetups(board).map((x) => x.row)).slice(0, 3).map(({ row, s }) => `<div class="mini"><span>${s.rank}. ${logo(row, "small")}${escape(row.name)}</span><span class="mono dim">${Math.round(s.selected.safe_success.rate * 100)}%</span></div>`).join("");
    const nm = Object.keys(board.methods || {}).length;
    return `<div class="card" data-suite="${suite}"><h3>${escape(info.benchmark || info.title)}</h3>${splits}<p>${info.benchmark ? `${escape(info.split)}: ` : ""}${board.rows.length} models · ${nm ? `${nm} method${nm > 1 ? "s" : ""} · ` : ""}${board.rows.reduce((n, r) => n + r.episodes, 0)} episodes</p><div class="ctags">${tags(benchTags(suite))}</div>${top}</div>`;
  };
  const plannedCard = (p) => `<div class="card planned"><h3>${escape(p.title)} <span class="soon">planned</span></h3><p>${escape(p.note)}</p><div class="ctags">${tags(p.tags)}</div></div>`;
  const liveBoards = heads.filter((suite) => show(benchTags(suite))).map((suite) => picked[SUITES[suite]?.benchmark] || suite).map((suite) => [suite, boards[suite]]);
  const plans = PLANNED.filter((p) => show(p.tags) && !titles.includes(p.title));
  const categories = ["Manipulator", "Humanoid", "Mobile manipulator"].filter((c) => new Set([...liveBoards.map(([suite]) => category(suite)), ...plans.map((p) => p.category)]).has(c));
  const sections = categories.map((c) => `<h2>${escape(c)}</h2><div class="grid">${liveBoards.filter(([suite]) => category(suite) === c).map(card).join("")}${plans.filter((p) => p.category === c).map(plannedCard).join("")}</div>`).join("");
  const count = (id) => heads.filter((suite) => benchTags(suite).includes(id)).length + PLANNED.filter((p) => p.tags.includes(id) && !titles.includes(p.title)).length;
  const chips = `<div class="catbar"><span class="dim">Safety type</span><button data-cat="all" class="${cat === "all" ? "on" : ""}">All</button>${CATEGORIES.map((c) => `<button data-cat="${c.id}" class="${cat === c.id ? "on" : ""} ${live.includes(c.id) ? "" : "nolive"}">${c.name} <span class="dim mono">${count(c.id)}</span></button>`).join("")}</div>`;
  const note = cat !== "all" && !live.includes(cat) ? `<p class="mnote">No live benchmark measures ${escape(CATEGORY[cat].toLowerCase())} yet. Planned benchmarks that will are listed below.</p>` : "";
  app.innerHTML = `<h1>Safety Leaderboards</h1><p class="subtitle">Physical AI is reaching deployment, and safe behaviour now matters as much as task success. These leaderboards rank robot policies and safety methods from the literature on common benchmarks: every model runs the same scenarios and trials, and every episode's video is public.</p>
    ${chips}${note}
    ${sections || '<p class="dim">No benchmarks for this safety type yet.</p>'}`;
  const on = (selector, handler) => app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", (event) => handler(el, event)));
  on("[data-cat]", (b) => { cat = b.dataset.cat; overview(); });
  on("[data-pick]", (b) => { picked[SUITES[b.dataset.pick].benchmark] = b.dataset.pick; overview(); });
  on(".card[data-suite]", (card, event) => { if (event.target.closest("[data-pick]")) return; const g = GROUPS.find((x) => x.id === cat); if (g) scope = scopes.physical = new Set(g.types); location.hash = `#/${card.dataset.suite}`; });
}
