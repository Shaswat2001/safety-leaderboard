function mountMesh(root) {
  const fitEl = root.querySelector(".om-fit"), stageEl = root.querySelector(".om-stage"), hubEl = root.querySelector(".om-hub");
  const [ovEl, ovTopEl] = root.querySelectorAll(".om-overlay");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STAGE_W = 440, STAGE_H = 232, SX = 40, SY = [40, 83, 126, 169, 212], HCX = 170, HCY = 126, HHALF = 27;
  const LX0 = 262, LW = 160, LH = 16, LY = [40, 83, 126, 169, 212], N = 8, PAD = 3, GAP = 3;
  const cellW = (LW - 2 * PAD - (N - 1) * GAP) / N;
  const cellCX = (k) => LX0 + PAD + k * (cellW + GAP) + cellW / 2;
  const blockType = (l, k) => ((l + k) % 2 === 0 ? "env" : "model");
  const COL = { env: "var(--om-env)", model: "var(--om-model)" };
  let cancelled = false, rafId = 0;
  const timers = new Set();
  const after = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!cancelled) fn(); }, ms); timers.add(id); };
  function applyFit() {
    const sc = Math.min(root.clientWidth / STAGE_W, root.clientHeight / STAGE_H);
    if (!sc) return;
    stageEl.style.transform = `scale(${sc})`;
    fitEl.style.width = STAGE_W * sc + "px";
    fitEl.style.height = STAGE_H * sc + "px";
  }
  const ro = new ResizeObserver(applyFit);
  ro.observe(root);
  applyFit();
  const srcEls = SY.map((y) => {
    const d = document.createElement("div");
    d.className = "om-src";
    d.style.left = SX + "px";
    d.style.top = y + "px";
    stageEl.appendChild(d);
    return d;
  });
  hubEl.style.left = HCX + "px";
  hubEl.style.top = HCY + "px";
  const blocks = LY.map((y) => {
    const lane = document.createElement("div");
    lane.className = "om-lane";
    Object.assign(lane.style, { left: LX0 + "px", top: y + "px", width: LW + "px", height: LH + "px" });
    const row = [];
    for (let k = 0; k < N; k++) {
      const cell = document.createElement("div");
      cell.className = "om-cell";
      const b = document.createElement("div");
      b.className = "om-block";
      cell.appendChild(b);
      lane.appendChild(cell);
      row.push(b);
    }
    stageEl.appendChild(lane);
    return row;
  });
  const cb = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
  const curve = (p0x, p0y, p3x, p3y) => { const mx = (p0x + p3x) / 2; return { ax: p0x, bx: mx, cx: mx, dx: p3x, ay: p0y, by: p0y, cy: p3y, dy: p3y }; };
  const at = (c, t) => [cb(c.ax, c.bx, c.cx, c.dx, t), cb(c.ay, c.by, c.cy, c.dy, t)];
  const NS = "http://www.w3.org/2000/svg";
  function edge(c) {
    const l = document.createElementNS(NS, "path");
    l.setAttribute("d", `M${c.ax} ${c.ay} C ${c.bx} ${c.by} ${c.cx} ${c.cy} ${c.dx} ${c.dy}`);
    l.setAttribute("stroke", "var(--om-model)");
    l.setAttribute("fill", "none");
    l.setAttribute("stroke-width", "1");
    l.setAttribute("opacity", "0.16");
    l.setAttribute("vector-effect", "non-scaling-stroke");
    ovEl.appendChild(l);
  }
  const inCurve = (i) => curve(SX + 7, SY[i], HCX - HHALF, HCY);
  const outCurve = (l) => curve(HCX + HHALF, HCY, LX0, LY[l]);
  SY.forEach((_, i) => edge(inCurve(i)));
  LY.forEach((_, l) => edge(outCurve(l)));
  const pool = [];
  function newPulse() {
    const el = document.createElementNS(NS, "circle");
    el.setAttribute("r", "3.2");
    el.setAttribute("opacity", "0");
    ovTopEl.appendChild(el);
    const o = { el, busy: false };
    pool.push(o);
    return o;
  }
  for (let i = 0; i < 12; i++) newPulse();
  const getPulse = () => pool.find((o) => !o.busy) || newPulse();
  const total = 5 * N, pace = [1.0, 1.35, 1.1, 1.65, 1.2];
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function buildSeq() {
    const q = [];
    for (let l = 0; l < 5; l++) for (let k = 0; k < N; k++) q.push({ l, k, t: (k + 1) * pace[l] + l * 0.001 });
    return q.sort((a, b) => a.t - b.t);
  }
  const P_IN = 0.4, P_OUT = 0.68, PD = 440, DISPATCH = 150;
  let filled = 0, cycling = false;
  const activeSources = {};
  function flashSrc(i, type) { srcEls[i].classList.add("om-send-" + type); after(() => srcEls[i].classList.remove("om-send-" + type), 300); }
  function pickSource() {
    const free = [0, 1, 2, 3, 4].filter((i) => !activeSources[i]);
    const from = free.length ? free : [0, 1, 2, 3, 4];
    return from[Math.floor(Math.random() * from.length)];
  }
  function launch(l, k) {
    const src = pickSource();
    activeSources[src] = true;
    const type = blockType(l, k);
    flashSrc(src, type);
    Object.assign(getPulse(), { busy: true, s: src, l, k, type, seg1: inCurve(src), segOut: outCurve(l), slideToX: cellCX(k), laneY: LY[l], t0: performance.now(), dur: PD, fired: false })
      .el.setAttribute("fill", COL[type]);
  }
  function popBlock(l, k, type) {
    blocks[l][k].classList.add("om-" + type, "om-on");
    filled++;
    if (filled >= total && !cycling) { cycling = true; after(resetCycle, 1150); }
  }
  let seq = buildSeq(), di = 0;
  function dispatch() {
    if (di >= seq.length) return;
    const burst = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let n = 0; n < burst && di < seq.length; n++) { launch(seq[di].l, seq[di].k); di++; }
    after(dispatch, DISPATCH);
  }
  function resetCycle() {
    blocks.flat().forEach((b) => b.classList.remove("om-on", "om-env", "om-model"));
    filled = 0;
    shuffle(pace);
    seq = buildSeq();
    di = 0;
    cycling = false;
    after(dispatch, 560);
  }
  function raf(now) {
    if (cancelled) return;
    const g = 0.5 + 0.5 * Math.sin(now / 430);
    hubEl.style.boxShadow = `0 0 0 ${(3 + g * 5).toFixed(1)}px color-mix(in oklch, var(--om-model) ${(10 + g * 10).toFixed(1)}%, transparent)`;
    for (const o of pool) {
      if (!o.busy) continue;
      const p = (now - o.t0) / o.dur;
      if (p >= 1) {
        if (!o.fired) { popBlock(o.l, o.k, o.type); o.fired = true; activeSources[o.s] = false; }
        o.el.setAttribute("opacity", "0");
        o.busy = false;
        continue;
      }
      let x, y;
      if (p < P_IN) [x, y] = at(o.seg1, p / P_IN);
      else if (p < P_OUT) [x, y] = at(o.segOut, (p - P_IN) / (P_OUT - P_IN));
      else { const a = (p - P_OUT) / (1 - P_OUT); x = LX0 + (o.slideToX - LX0) * a; y = o.laneY; }
      o.el.setAttribute("cx", String(x));
      o.el.setAttribute("cy", String(y));
      let op = p < 0.12 ? p / 0.12 : p > 0.92 ? (1 - p) / 0.08 : 1;
      const dHub = Math.abs(p - P_IN);
      if (dHub < 0.06) op *= 0.2 + (0.8 * dHub) / 0.06;
      o.el.setAttribute("opacity", String(op * 0.95));
    }
    rafId = requestAnimationFrame(raf);
  }
  if (reduce) {
    blocks.forEach((row, l) => row.forEach((b, k) => b.classList.add("om-" + blockType(l, k), "om-on")));
  } else {
    rafId = requestAnimationFrame(raf);
    after(dispatch, 500);
  }
  return () => { cancelled = true; cancelAnimationFrame(rafId); timers.forEach(clearTimeout); ro.disconnect(); };
}

mountMesh(document.querySelector(".banner .mesh"));
