// SRK Charts — app (charts, layouts, drawings, replay, watchlists, alerts)
(function () {
  "use strict";
  const LW = window.LightweightCharts;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v != null) e.setAttribute(k, v); } kids.flat().forEach((k) => k != null && e.append(k.nodeType ? k : document.createTextNode(k))); return e; };
  const inr = (v, d = 2) => (v == null || !isFinite(v) ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const compact = (v) => (v >= 1e7 ? (v / 1e7).toFixed(2) + " Cr" : v >= 1e5 ? (v / 1e5).toFixed(2) + " L" : v >= 1e3 ? (v / 1e3).toFixed(1) + " K" : String(Math.round(v)));
  const fmtTime = (t, intraday) => { const d = new Date(t * 1000); const ds = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }); return intraday ? ds + " " + d.toISOString().slice(11, 16) : ds; };
  const FLAGS = ["", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"];

  // ------------------------------------------------------------ state
  const DEFAULT = {
    layout: "1", panes: [{ sym: SRK.INDICES[0], iv: "15m" }], active: 0,
    syncSym: false, syncIv: false, syncX: true, risk: 1000, theme: "dark", font: "14", type: "candles",
    ind: { vol: { on: true }, ema: { on: true }, vwap: { on: true }, rsi: { on: true } },
    params: {},
    watchlists: [
      { name: "Indices", items: SRK.INDICES.slice(0, 6).map((x) => ({ s: x.s, ex: x.ex, n: x.n })) },
      { name: "Nifty 50", items: SRK.NIFTY50.map((x) => ({ ...x })) },
      { name: "My stocks", items: [] },
    ],
    wl: 0, alerts: [], drawings: {},
  };
  let S;
  try { S = Object.assign(structuredClone(DEFAULT), JSON.parse(localStorage.getItem("srk.charts") || "{}")); } catch (e) { S = structuredClone(DEFAULT); }
  let saveT;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => localStorage.setItem("srk.charts", JSON.stringify(S)), 300); };
  const P = (id) => Object.assign({}, SRK.indicator(id).params, S.params[id] || {});

  const toast = (msg, cls = "", ms = 3500) => { const t = h("div", { class: "toast " + cls }, msg); $("#toasts").append(t); setTimeout(() => t.remove(), ms); };

  // ------------------------------------------------------------ theme
  const themeColors = () => {
    const dark = S.theme === "dark";
    return { bg: dark ? "#111a2e" : "#ffffff", text: dark ? "#c9d4e8" : "#1f2937", grid: dark ? "rgba(148,163,184,.08)" : "rgba(100,116,139,.12)", border: dark ? "#24314f" : "#d6deeb", up: dark ? "#22c55e" : "#16a34a", down: dark ? "#ef4444" : "#dc2626" };
  };
  const applyTheme = () => {
    document.body.className = S.theme;
    document.documentElement.style.setProperty("--fs", S.font + "px");
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = S.theme === "dark" ? "#0b1220" : "#ffffff";
  };
  const chartOpts = (intraday, sub) => {
    const c = themeColors();
    return {
      autoSize: true,
      layout: { attributionLogo: !sub, background: { color: c.bg }, textColor: c.text, fontSize: Math.max(11, +S.font - 2), fontFamily: "system-ui, Segoe UI, Roboto, sans-serif" },
      grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
      rightPriceScale: { borderColor: c.border, minimumWidth: 78 },
      timeScale: { borderColor: c.border, timeVisible: intraday, secondsVisible: false, visible: !sub, rightOffset: 6 },
      crosshair: { mode: LW.CrosshairMode.Normal },
      localization: { locale: "en-IN", priceFormatter: (p) => inr(p, Math.abs(p) < 10 ? 3 : 2), timeFormatter: (t) => fmtTime(t, intraday) },
      handleScale: { axisPressedMouseMove: true }, kineticScroll: { touch: true, mouse: false },
    };
  };

  // ------------------------------------------------------------ layouts
  const LAYOUTS = {
    "1": { n: 1, cols: "1fr", rows: "1fr" },
    "2v": { n: 2, cols: "1fr 1fr", rows: "1fr" },
    "2h": { n: 2, cols: "1fr", rows: "1fr 1fr" },
    "3": { n: 3, cols: "2fr 1fr", rows: "1fr 1fr", areas: '"a b" "a c"' },
    "3h": { n: 3, cols: "1fr", rows: "1fr 1fr 1fr" },
    "4": { n: 4, cols: "1fr 1fr", rows: "1fr 1fr" },
    "4v": { n: 4, cols: "1fr 1fr 1fr 1fr", rows: "1fr" },
    "6": { n: 6, cols: "1fr 1fr 1fr", rows: "1fr 1fr" },
    "8": { n: 8, cols: "1fr 1fr 1fr 1fr", rows: "1fr 1fr" },
  };

  const LAYOUT_ORDER = ["1", "2v", "2h", "3", "3h", "4", "4v", "6", "8"]; // number-like keys would otherwise sort first

  // ------------------------------------------------------------ panes
  const panes = [];
  let tool = null, pending = null; // drawing tool + first click

  function buildGrid() {
    panes.forEach(destroyPane);
    panes.length = 0;
    const L = LAYOUTS[S.layout] || LAYOUTS["1"];
    while (S.panes.length < L.n) S.panes.push({ sym: S.panes[S.panes.length - 1].sym, iv: S.panes[S.panes.length - 1].iv });
    if (S.active >= L.n) S.active = 0;
    const grid = $("#grid");
    grid.innerHTML = "";
    const fr = (t) => t.replace(/(\d)fr/g, "minmax(0,$1fr)"); // let panes shrink to fit
    grid.style.gridTemplateColumns = fr(L.cols); grid.style.gridTemplateRows = fr(L.rows); grid.style.gridTemplateAreas = L.areas || "";
    for (let i = 0; i < L.n; i++) {
      const p = createPane(i);
      if (L.areas) p.el.style.gridArea = "abcdefgh"[i];
      grid.append(p.el);
      panes.push(p);
    }
    setActive(S.active);
    panes.forEach((p) => loadPane(p));
    renderLayoutMenu();
  }

  function createPane(i) {
    const st = S.panes[i];
    const p = { i, sym: st.sym, iv: st.iv, bars: [], subs: [], ov: new Map(), draw: [], replay: null, seq: 0 };
    p.el = h("div", { class: "pane" });
    p.head = h("div", { class: "phead" });
    p.body = h("div", { class: "pbody" });
    p.mainEl = h("div", { class: "cmain" });
    p.lbl = h("div", { class: "lbl" });
    p.loading = h("div", { class: "loading" }, "Loading…");
    p.mainEl.append(p.lbl, p.loading);
    p.subWrap = h("div", { style: "display:contents" });
    p.body.append(p.mainEl, p.subWrap);
    p.el.append(p.head, p.body);
    p.el.addEventListener("pointerdown", () => setActive(p.i), true);
    return p;
  }
  function destroyPane(p) {
    clearInterval(p.timer); stopReplay(p, true);
    p.subs.forEach((s) => s.chart.remove()); p.subs = [];
    if (p.chart) p.chart.remove();
  }
  function setActive(i) {
    S.active = i; save();
    panes.forEach((p) => p.el.classList.toggle("active", p.i === i && panes.length > 1));
    const p = panes[i]; if (!p) return;
    $("#symTxt").textContent = SRK.symLabel(p.sym);
    $$("#ivChips button").forEach((b) => b.classList.toggle("on", b.dataset.iv === p.iv));
    $("#ivSel").value = p.iv;
    $("#btnReplay").classList.toggle("on", !!p.replay);
  }
  const activePane = () => panes[S.active] || panes[0];

  function intraday(p) { return !SRK.interval(p.iv).daily; }

  function makeChart(p) {
    if (p.chart) { p.subs.forEach((s) => s.chart.remove()); p.subs = []; p.subWrap.innerHTML = ""; p.chart.remove(); p.ov.clear(); p.main = null; p.vol = null; p.draw = []; }
    p.chart = LW.createChart(p.mainEl, chartOpts(intraday(p), false));
    p.chart.subscribeCrosshairMove((param) => onCross(p, param));
    // Our own tap detection: the chart library drops a second tap that comes within 0.5 s,
    // which breaks two-point drawings, so we read pointer events on the chart ourselves.
    if (!p.tapBound) {
      p.tapBound = true;
      let down = null;
      p.mainEl.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
      p.mainEl.addEventListener("pointerup", (e) => {
        if (!down || Math.abs(e.clientX - down.x) > 8 || Math.abs(e.clientY - down.y) > 8 || Date.now() - down.t > 800) return;
        down = null;
        const r = p.mainEl.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        if (x > r.width - p.chart.priceScale("right").width()) return; // tap on the price axis
        onClick(p, { point: { x, y }, time: p.chart.timeScale().coordinateToTime(x) });
      }, true);
    }
    p.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (!r || p.syncing) return; p.syncing = true; p.subs.forEach((s) => s.chart.timeScale().setVisibleLogicalRange(r)); p.syncing = false; });
    makeMainSeries(p);
  }
  function makeMainSeries(p) {
    const c = themeColors();
    clearDrawings(p);
    if (p.main) { try { p.chart.removeSeries(p.main); } catch (e) {} }
    const fmt = { priceFormat: { type: "price", precision: 2, minMove: 0.05 } };
    if (S.type === "line") p.main = p.chart.addLineSeries({ color: "#3b82f6", lineWidth: 2, ...fmt });
    else if (S.type === "area") p.main = p.chart.addAreaSeries({ lineColor: "#3b82f6", topColor: "rgba(59,130,246,.35)", bottomColor: "rgba(59,130,246,0)", lineWidth: 2, ...fmt });
    else if (S.type === "bars") p.main = p.chart.addBarSeries({ upColor: c.up, downColor: c.down, ...fmt });
    else p.main = p.chart.addCandlestickSeries({ upColor: c.up, downColor: c.down, borderUpColor: c.up, borderDownColor: c.down, wickUpColor: c.up, wickDownColor: c.down, ...fmt });
  }

  async function loadPane(p, { keepRange = false } = {}) {
    const seq = ++p.seq;
    p.loading.style.display = "flex"; p.loading.textContent = "Loading " + SRK.symLabel(p.sym) + "…";
    stopReplay(p, true);
    renderHead(p);
    if (!p.chart || p.chartIntraday !== intraday(p)) { makeChart(p); p.chartIntraday = intraday(p); }
    try {
      const r = await SRK.getBars(p.sym, p.iv);
      if (seq !== p.seq) return;
      if (!r.bars.length) throw new Error("No candles returned");
      p.bars = r.bars; p.source = r.source; p.name = r.name;
      p.loading.style.display = "none";
      render(p, { fit: !keepRange });
    } catch (e) {
      if (seq !== p.seq) return;
      p.loading.textContent = "Couldn't load " + SRK.symLabel(p.sym) + " (" + e.message + "). Check your internet and try again.";
      console.error(e);
    }
    scheduleRefresh(p);
  }

  function scheduleRefresh(p) {
    clearInterval(p.timer);
    const iv = SRK.interval(p.iv);
    const every = iv.daily ? 120000 : SRK.useAngel() ? 5000 : 20000;
    p.timer = setInterval(async () => {
      if (document.hidden || p.replay || !SRK.marketStatus().open) return;
      try {
        const r = await SRK.getBars(p.sym, p.iv, { fresh: true });
        if (!r.bars.length) return;
        p.bars = r.bars; p.source = r.source;
        render(p, { fit: false });
      } catch (e) { /* keep last data */ }
    }, every);
  }

  // Heikin Ashi transform
  const heikin = (bars) => { const o = []; bars.forEach((b, i) => { const c = (b.open + b.high + b.low + b.close) / 4; const op = i ? (o[i - 1].open + o[i - 1].close) / 2 : (b.open + b.close) / 2; o.push({ time: b.time, open: op, high: Math.max(b.high, op, c), low: Math.min(b.low, op, c), close: c, volume: b.volume }); }); return o; };

  function render(p, { fit = false } = {}) {
    const bars = p.replay ? p.bars.slice(0, p.replay.idx) : p.bars;
    p.view = bars;
    const shown = S.type === "heikin" ? heikin(bars) : bars;
    if (S.type === "line" || S.type === "area") p.main.setData(shown.map((b) => ({ time: b.time, value: b.close })));
    else p.main.setData(shown.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));

    // volume
    const c = themeColors();
    if (S.ind.vol && S.ind.vol.on) {
      if (!p.vol) { p.vol = p.chart.addHistogramSeries({ priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false }); p.chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); }
      p.vol.setData(bars.map((b) => ({ time: b.time, value: b.volume, color: b.close >= b.open ? "rgba(34,197,94,.35)" : "rgba(239,68,68,.35)" })));
    } else if (p.vol) { p.chart.removeSeries(p.vol); p.vol = null; }

    // overlays
    const seen = new Set();
    SRK.INDICATORS.filter((d) => d.pane === "main" && !d.volume && S.ind[d.id] && S.ind[d.id].on).forEach((d) => {
      d.calc(bars, P(d.id)).forEach((ln) => {
        const key = d.id + ":" + ln.name; seen.add(key);
        let s = p.ov.get(key);
        if (!s) {
          s = p.chart.addLineSeries({ color: ln.color, lineWidth: ln.width || 1, lineStyle: ln.dashed ? LW.LineStyle.Dashed : LW.LineStyle.Solid, lineType: ln.step ? LW.LineType.WithSteps : LW.LineType.Simple, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: "" });
          p.ov.set(key, s);
        }
        s.setData(ln.data);
      });
    });
    for (const [k, s] of p.ov) if (!seen.has(k)) { p.chart.removeSeries(s); p.ov.delete(k); }

    renderSubs(p, bars);
    renderDrawings(p);
    renderHead(p);
    legend(p, null);
    if (fit) {
      const n = bars.length, show = Math.min(n, Math.max(50, Math.round((p.mainEl.clientWidth || 800) / 6)));
      p.chart.timeScale().setVisibleLogicalRange({ from: n - show, to: n + 5 });
    }
  }

  function renderSubs(p, bars) {
    const want = SRK.INDICATORS.filter((d) => d.pane === "sub" && S.ind[d.id] && S.ind[d.id].on);
    // remove unwanted
    p.subs = p.subs.filter((s) => { if (want.some((d) => d.id === s.id)) return true; s.chart.remove(); s.el.remove(); return false; });
    const c = themeColors();
    want.forEach((d) => {
      let s = p.subs.find((x) => x.id === d.id);
      if (!s) {
        const el = h("div", { class: "csub" }); const lbl = h("div", { class: "lbl" });
        el.append(lbl); p.subWrap.append(el);
        const ch = LW.createChart(el, chartOpts(intraday(p), true));
        s = { id: d.id, el, lbl, chart: ch, lines: [], hist: null, levels: [] };
        ch.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (!r || p.syncing) return; p.syncing = true; p.chart.timeScale().setVisibleLogicalRange(r); p.subs.forEach((o) => o !== s && o.chart.timeScale().setVisibleLogicalRange(r)); p.syncing = false; });
        ch.subscribeCrosshairMove((param) => {
          if (p.crossLock || (param.time && !param.sourceEvent)) return;
          p.crossLock = true;
          if (param.time) syncCrossIn(p, param.time, s); else { clearCrossIn(p); p.chart.clearCrosshairPosition(); legend(p, null); }
          p.crossLock = false;
        });
        p.subs.push(s);
        const r = p.chart.timeScale().getVisibleLogicalRange(); if (r) ch.timeScale().setVisibleLogicalRange(r);
      }
      const out = d.calc(bars, P(d.id));
      if (out.hist) { if (!s.hist) s.hist = s.chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }); s.hist.setData(out.hist); }
      out.lines.forEach((ln, k) => {
        if (!s.lines[k]) s.lines[k] = s.chart.addLineSeries({ color: ln.color, lineWidth: ln.width || 1, priceLineVisible: false, lastValueVisible: k === 0, crosshairMarkerVisible: false });
        s.lines[k].setData(ln.data);
      });
      if (s.levels.length !== (out.levels || []).length) {
        s.levels.forEach((pl) => s.lines[0].removePriceLine(pl));
        s.levels = (out.levels || []).map((v) => s.lines[0].createPriceLine({ price: v, color: c.text, lineWidth: 1, lineStyle: LW.LineStyle.Dotted, axisLabelVisible: false }));
      }
      s.out = out;
      s.map = new Map(out.lines[0].data.filter((x) => x.value != null).map((x) => [x.time, x.value]));
      subLegend(s, d, null);
    });
    // keep panels in a stable order
    want.forEach((d) => { const s = p.subs.find((x) => x.id === d.id); p.subWrap.append(s.el); });
  }
  function subLegend(s, d, time) {
    const parts = s.out.lines.map((ln) => { const pt = time == null ? [...ln.data].reverse().find((x) => x.value != null) : ln.data.find((x) => x.time === time); return `<span style="color:${ln.color}">${ln.name} ${pt && pt.value != null ? inr(pt.value) : "—"}</span>`; });
    s.lbl.innerHTML = parts.join(" ");
  }

  // ------------------------------------------------------------ crosshair + legend
  function syncCrossIn(p, time, from) {
    if (from) { const b = p.view.find((x) => x.time === time); if (b) p.chart.setCrosshairPosition(b.close, time, p.main); legend(p, time); }
    p.subs.forEach((s) => { if (s === from) return; const v = s.map.get(time); if (v != null) s.chart.setCrosshairPosition(v, time, s.lines[0]); else s.chart.clearCrosshairPosition(); subLegend(s, SRK.indicator(s.id), time); });
  }
  function clearCrossIn(p) { p.subs.forEach((s) => s.chart.clearCrosshairPosition()); }
  function onCross(p, param) {
    if (p.crossLock || (param.time && !param.sourceEvent)) return; // ignore our own synced crosshairs
    p.crossLock = true;
    const t = param.time;
    legend(p, t || null);
    if (t) syncCrossIn(p, t, null); else { clearCrossIn(p); p.subs.forEach((s) => subLegend(s, SRK.indicator(s.id), null)); }
    if (S.syncX && panes.length > 1) panes.forEach((o) => {
      if (o === p || !o.view) return;
      o.crossLock = true;
      const b = t && o.view.find((x) => x.time === t);
      if (b) { o.chart.setCrosshairPosition(b.close, t, o.main); legend(o, t); } else { o.chart.clearCrosshairPosition(); legend(o, null); }
      o.crossLock = false;
    });
    p.crossLock = false;
  }
  function legend(p, time) {
    if (!p.view || !p.view.length) return;
    const i = time == null ? p.view.length - 1 : p.view.findIndex((x) => x.time === time);
    const b = p.view[i]; if (!b) return;
    const prev = p.view[i - 1] || b;
    const ch = b.close - prev.close, pct = prev.close ? (ch / prev.close) * 100 : 0, cls = ch >= 0 ? "up" : "down";
    p.ohlc.innerHTML = `${time != null ? fmtTime(b.time, intraday(p)) + " · " : ""}O <b>${inr(b.open)}</b> H <b>${inr(b.high)}</b> L <b>${inr(b.low)}</b> C <b class="${cls}">${inr(b.close)}</b> <span class="${cls}">${ch >= 0 ? "+" : ""}${inr(ch)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)</span> · Vol ${compact(b.volume)}`;
    // overlay names in the corner
    const names = [];
    SRK.INDICATORS.filter((d) => d.pane === "main" && !d.volume && S.ind[d.id] && S.ind[d.id].on).forEach((d) => names.push(d.name.replace(/ \(.*\)/, "")));
    p.lbl.innerHTML = names.map((n) => `<span>${n}</span>`).join("");
  }

  function renderHead(p) {
    p.head.innerHTML = "";
    const ps = h("span", { class: "ps", title: "Change symbol", onclick: () => { setActive(p.i); openSearch("chart"); } }, SRK.symLabel(p.sym));
    const piv = h("span", { class: "piv", title: "Change interval" }, p.iv);
    piv.onclick = () => { const ids = SRK.INTERVALS.map((x) => x.id); setInterval_(p, ids[(ids.indexOf(p.iv) + 1) % ids.length]); };
    p.ohlc = h("span", { class: "ohlc" });
    const src = h("span", { class: "src" + (p.source === "angel" ? " live" : "") }, p.source === "angel" ? "● Angel One live" : p.source ? "Yahoo · may be delayed" : "");
    p.head.append(ps, piv, p.ohlc, src);
    legend(p, null);
  }

  // ------------------------------------------------------------ symbol / interval changes
  function setSymbol(sym) {
    const targets = S.syncSym ? panes : [activePane()];
    targets.forEach((p) => { p.sym = sym; S.panes[p.i].sym = sym; loadPane(p); });
    save(); setActive(S.active);
  }
  function setInterval_(p, iv) {
    const targets = S.syncIv ? panes : [p];
    targets.forEach((q) => { q.iv = iv; S.panes[q.i].iv = iv; loadPane(q); });
    save(); setActive(S.active);
  }

  // ------------------------------------------------------------ drawings
  const symDraw = (p) => (S.drawings[SRK.symKey(p.sym)] = S.drawings[SRK.symKey(p.sym)] || []);
  function timeAt(p, param) {
    if (param.time != null) return param.time;
    const lg = p.chart.timeScale().coordinateToLogical(param.point.x);
    const v = p.view; if (!v.length || lg == null) return null;
    const i = Math.round(lg);
    if (i < 0) return v[0].time;
    if (i < v.length) return v[i].time;
    const step = v.length > 1 ? v[v.length - 1].time - v[v.length - 2].time : SRK.interval(p.iv).sec;
    return v[v.length - 1].time + (i - v.length + 1) * step;
  }
  function onClick(p, param) {
    if (!param.point) return;
    if (p.pickReplay) { // choose replay start
      const t = param.time; const idx = p.bars.findIndex((b) => b.time === t);
      p.pickReplay = false; setStatus(null);
      startReplay(p, idx < 0 ? p.bars.length - 100 : idx + 1);
      return;
    }
    if (!tool) return;
    const price = p.main.coordinateToPrice(param.point.y), time = timeAt(p, param);
    if (price == null || time == null) return;
    const pt = { t: time, p: +price.toFixed(2) };
    const one = tool === "hline" || tool === "text";
    if (one) {
      const d = { type: tool, pts: [pt] };
      if (tool === "text") { const txt = prompt("Note text:"); if (!txt) return; d.text = txt.slice(0, 60); }
      symDraw(p).push(d); finishTool();
    } else if (!pending) { pending = pt; setStatus(statusFor(tool, 2)); }
    else { symDraw(p).push({ type: tool, pts: [pending, pt] }); pending = null; finishTool(); }
    save(); panes.filter((q) => SRK.symKey(q.sym) === SRK.symKey(p.sym)).forEach(renderDrawings);
  }
  const statusFor = (t, step) => ({ trend: ["Tap the start of the trend line", "Tap the end of the trend line"], hline: ["Tap the price level"], fib: ["Tap the swing low or high (0%)", "Tap the other swing point (100%)"], long: ["Tap your entry price", "Tap your stop-loss (below entry)"], short: ["Tap your entry price", "Tap your stop-loss (above entry)"], text: ["Tap where the note goes"] })[t][step - 1];
  function startTool(t) { tool = t; pending = null; setStatus(statusFor(t, 1)); }
  function finishTool() { tool = null; pending = null; setStatus(null); }

  function clearDrawings(p) {
    (p.draw || []).forEach((o) => { try { if (o.kind === "pl") p.main.removePriceLine(o.obj); else p.chart.removeSeries(o.obj); } catch (e) {} });
    p.draw = [];
  }
  function renderDrawings(p) {
    if (!p.main || !p.view) return;
    clearDrawings(p);
    const markers = [];
    const add = (price, color, title, style = LW.LineStyle.Solid, w = 1) => p.draw.push({ kind: "pl", obj: p.main.createPriceLine({ price, color, title, lineWidth: w, lineStyle: style, axisLabelVisible: true }) });
    symDraw(p).forEach((d) => {
      const [a, b] = d.pts;
      if (d.type === "hline") add(a.p, "#f59e0b", "");
      else if (d.type === "text") markers.push({ time: nearestTime(p, a.t), position: "aboveBar", color: "#f59e0b", shape: "circle", text: d.text });
      else if (d.type === "trend") {
        if (a.t === b.t) return;
        const pts = [a, b].sort((x, y) => x.t - y.t);
        const s = p.chart.addLineSeries({ color: "#38bdf8", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
        s.setData(pts.map((x) => ({ time: x.t, value: x.p })));
        p.draw.push({ kind: "s", obj: s });
      } else if (d.type === "fib") {
        const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
        const cols = ["#94a3b8", "#ef4444", "#f59e0b", "#22c55e", "#14b8a6", "#3b82f6", "#94a3b8"];
        levels.forEach((lv, k) => { const pr = b.p + (a.p - b.p) * lv; add(pr, cols[k], (lv * 100).toFixed(1) + "%", LW.LineStyle.Dashed); });
      } else if (d.type === "long" || d.type === "short") {
        const entry = a.p, stop = b.p, risk = Math.abs(entry - stop);
        if (!risk) return;
        const dir = d.type === "long" ? 1 : -1;
        const qty = Math.floor((+S.risk || 1000) / risk);
        add(entry, "#3b82f6", `${d.type === "long" ? "LONG" : "SHORT"} entry · qty ${qty}`, LW.LineStyle.Solid, 2);
        add(stop, "#ef4444", `SL · risk ₹${inr(qty * risk, 0)}`, LW.LineStyle.Solid, 2);
        add(entry + dir * risk, "#86efac", "1R", LW.LineStyle.Dotted);
        add(entry + dir * 2 * risk, "#22c55e", `Target 1:2 · ₹${inr(qty * risk * 2, 0)}`, LW.LineStyle.Solid, 2);
        add(entry + dir * 3 * risk, "#16a34a", "1:3", LW.LineStyle.Dotted);
      }
    });
    markers.sort((x, y) => x.time - y.time);
    p.main.setMarkers(markers.filter((m) => m.time != null));
  }
  const nearestTime = (p, t) => { const v = p.view || []; let best = null; for (const b of v) { if (b.time <= t) best = b.time; else break; } return best; };

  // ------------------------------------------------------------ replay
  function startReplay(p, idx) {
    stopReplay(p, true);
    p.replay = { idx: Math.max(20, Math.min(idx, p.bars.length)), speed: 1, playing: false };
    p.rbar = h("div", { class: "replaybar" });
    const play = h("button", {}, "▶ Play"), step = h("button", {}, "⏭ Step"), back = h("button", {}, "⏮ Back"), exit = h("button", {}, "✕ Exit replay");
    const sp = h("select", {}, ...[0.5, 1, 2, 3, 5, 10].map((v) => h("option", { value: v }, v + "×")));
    sp.value = "1";
    const info = h("span");
    const upd = () => { const b = p.bars[p.replay.idx - 1]; info.textContent = `Bar ${p.replay.idx}/${p.bars.length} · ${b ? fmtTime(b.time, intraday(p)) : ""}`; play.textContent = p.replay.playing ? "⏸ Pause" : "▶ Play"; };
    const stepFn = (n) => { p.replay.idx = Math.max(2, Math.min(p.bars.length, p.replay.idx + n)); render(p); upd(); if (p.replay.idx >= p.bars.length) pause(); };
    const tick = () => { clearInterval(p.replay.t); p.replay.t = setInterval(() => stepFn(1), 1000 / p.replay.speed); };
    const pause = () => { p.replay.playing = false; clearInterval(p.replay.t); upd(); };
    play.onclick = () => { if (p.replay.playing) pause(); else { p.replay.playing = true; tick(); upd(); } };
    step.onclick = () => { pause(); stepFn(1); };
    back.onclick = () => { pause(); stepFn(-1); };
    sp.onchange = () => { p.replay.speed = +sp.value; if (p.replay.playing) tick(); };
    exit.onclick = () => stopReplay(p);
    p.rbar.append(back, play, step, sp, info, exit);
    p.el.append(p.rbar);
    render(p); upd();
    p.chart.timeScale().scrollToRealTime();
    setActive(p.i);
    toast("Replay mode: future candles are hidden. Press Play or Step.");
  }
  function stopReplay(p, silent) {
    if (!p.replay) return;
    clearInterval(p.replay.t); p.replay = null;
    if (p.rbar) { p.rbar.remove(); p.rbar = null; }
    if (!silent) { render(p); setActive(p.i); }
  }

  // ------------------------------------------------------------ status bar
  function setStatus(txt) { $("#status").hidden = !txt; if (txt) $("#statusTxt").textContent = txt; }
  $("#statusCancel").onclick = () => { finishTool(); panes.forEach((p) => (p.pickReplay = false)); setStatus(null); };

  // ------------------------------------------------------------ toolbar
  function buildToolbar() {
    const chips = $("#ivChips");
    SRK.INTERVALS.forEach((iv) => { chips.append(h("button", { "data-iv": iv.id, onclick: () => setInterval_(activePane(), iv.id) }, iv.id)); $("#ivSel").append(h("option", { value: iv.id }, iv.id)); });
    $("#ivSel").onchange = (e) => setInterval_(activePane(), e.target.value);
    $("#btnSym").onclick = () => openSearch("chart");
    $("#typeSel").value = S.type;
    $("#typeSel").onchange = (e) => { S.type = e.target.value; save(); panes.forEach((p) => { makeMainSeries(p); render(p); }); };
    $("#rangeSel").onchange = (e) => { const v = e.target.value; e.target.value = ""; if (v) applyRange(activePane(), v); };
    $("#btnInd").onclick = () => openInd();
    $("#btnReplay").onclick = () => { const p = activePane(); if (p.replay) return stopReplay(p); if (!p.bars.length) return; p.pickReplay = true; setStatus("Tap a candle to start the replay from there"); };
    $("#btnAlert").onclick = () => openAlert(activePane());
    $("#btnShot").onclick = () => snapshot(activePane());
    $("#btnSettings").onclick = () => openSettings();
    // dropdown menus
    const menus = [["#btnDraw", "#drawMenu"], ["#btnLayout", "#layoutMenu"], ["#wlMore", "#wlMenu"]];
    menus.forEach(([b, m]) => { $(b).onclick = (e) => { e.stopPropagation(); const menu = $(m), show = !menu.classList.contains("show"); $$(".menu").forEach((x) => x.classList.remove("show")); if (show) { const r = $(b).getBoundingClientRect(); menu.classList.add("show"); const w = menu.offsetWidth; menu.style.top = r.bottom + 4 + "px"; menu.style.left = Math.max(6, Math.min(r.left, innerWidth - w - 6)) + "px"; } }; });
    document.addEventListener("click", () => $$(".menu").forEach((x) => x.classList.remove("show")));
    $$("#drawMenu button").forEach((b) => (b.onclick = () => {
      const p = activePane();
      if (b.dataset.tool) startTool(b.dataset.tool);
      else if (b.dataset.act === "undo") { symDraw(p).pop(); save(); panes.forEach(renderDrawings); }
      else if (b.dataset.act === "clear" && confirm("Remove all drawings on " + SRK.symLabel(p.sym) + "?")) { S.drawings[SRK.symKey(p.sym)] = []; save(); panes.forEach(renderDrawings); }
    }));
  }
  function renderLayoutMenu() {
    const m = $("#layoutMenu"); m.innerHTML = ""; m.classList.add("layouts");
    LAYOUT_ORDER.forEach((k) => { const L = LAYOUTS[k];
      const b = h("button", { title: L.n + " charts", class: S.layout === k ? "on" : "" });
      b.style.gridTemplateColumns = L.cols; b.style.gridTemplateRows = L.rows; if (L.areas) b.style.gridTemplateAreas = L.areas;
      for (let i = 0; i < L.n; i++) { const c = h("i"); if (L.areas) c.style.gridArea = "abcdefgh"[i]; b.append(c); }
      b.onclick = () => { S.layout = k; save(); buildGrid(); };
      m.append(b);
    });
  }
  function applyRange(p, v) {
    const map = { "1D": "5m", "5D": "15m", "1M": "1h", "3M": "1D", "6M": "1D", YTD: "1D", "1Y": "1D", "5Y": "1W", All: "1M" };
    const days = { "1D": 1, "5D": 5, "1M": 31, "3M": 92, "6M": 183, "1Y": 366, "5Y": 1830 };
    const go = () => {
      if (!p.view || !p.view.length) return;
      const last = p.view[p.view.length - 1].time;
      let from;
      if (v === "All") return p.chart.timeScale().fitContent();
      if (v === "YTD") from = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000;
      else if (v === "1D") from = Math.floor(last / 86400) * 86400;
      else from = last - days[v] * 86400;
      const i = Math.max(0, p.view.findIndex((b) => b.time >= from));
      p.chart.timeScale().setVisibleLogicalRange({ from: i, to: p.view.length + 3 });
    };
    if (p.iv !== map[v]) { p.iv = map[v]; S.panes[p.i].iv = p.iv; save(); setActive(p.i); loadPane(p).then(go); } else go();
  }

  // ------------------------------------------------------------ search
  let searchMode = "chart", exFilter = "", searchT, results = [], sel = 0;
  function openSearch(mode) {
    searchMode = mode;
    $("#mSearch").hidden = false;
    $("#q").value = ""; $("#q").placeholder = mode === "watch" ? "Add to watchlist — search NSE / BSE…" : "Search NSE / BSE stocks and indices…";
    showResults(SRK.searchLocal(""));
    setTimeout(() => $("#q").focus(), 50);
  }
  function showResults(list) {
    results = list.filter((x) => !exFilter || x.ex === exFilter); sel = 0;
    const box = $("#results"); box.innerHTML = "";
    if (!results.length) box.append(h("p", { class: "note" }, "No matches yet — keep typing the company name or NSE symbol."));
    results.forEach((x, i) => box.append(h("div", { class: "res" + (i === sel ? " sel" : ""), onclick: () => pick(x) }, h("b", {}, SRK.symLabel(x)), h("span", {}, x.n || ""), h("em", {}, x.ex === "IDX" ? "INDEX" : x.ex))));
  }
  function pick(x) {
    $("#mSearch").hidden = true;
    const sym = { s: x.s, ex: x.ex, n: x.n };
    if (searchMode === "watch") { const wl = S.watchlists[S.wl]; if (!wl.items.some((y) => SRK.symKey(y) === SRK.symKey(sym))) wl.items.push(sym); save(); renderWl(); refreshQuotes(); toast("Added " + SRK.symLabel(sym) + " to " + wl.name); }
    else setSymbol(sym);
  }
  $("#q").addEventListener("input", (e) => {
    const q = e.target.value.trim();
    const local = SRK.searchLocal(q);
    showResults(local);
    clearTimeout(searchT);
    if (q.length < 2) return;
    searchT = setTimeout(async () => {
      try {
        const remote = await SRK.searchRemote(q);
        if ($("#q").value.trim() !== q) return;
        const seen = new Set(local.map(SRK.symKey));
        showResults(local.concat(remote.filter((x) => !seen.has(SRK.symKey(x)) && seen.add(SRK.symKey(x)))));
      } catch (err) {
        // offline or blocked: also allow a typed NSE symbol directly
        if (/^[A-Z0-9&-]{2,20}$/i.test(q)) showResults(local.concat([{ s: q.toUpperCase(), ex: "NSE", n: "NSE symbol" }]));
      }
    }, 300);
  });
  $("#q").addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { sel = Math.max(0, Math.min(results.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); $$("#results .res").forEach((r, i) => r.classList.toggle("sel", i === sel)); e.preventDefault(); }
    if (e.key === "Enter") { if (results[sel]) pick(results[sel]); else if (e.target.value.trim()) pick({ s: e.target.value.trim().toUpperCase(), ex: "NSE", n: "" }); }
  });
  $$("#exSeg button").forEach((b) => (b.onclick = () => { exFilter = b.dataset.ex; $$("#exSeg button").forEach((x) => x.classList.toggle("on", x === b)); $("#q").dispatchEvent(new Event("input")); }));

  // ------------------------------------------------------------ indicators dialog
  function openInd() {
    const box = $("#indList"); box.innerHTML = "";
    const groups = [["On the price chart", "main"], ["Panels below the chart", "sub"]];
    groups.forEach(([title, pane]) => {
      box.append(h("h4", { style: "margin:8px 4px" }, title));
      SRK.INDICATORS.filter((d) => d.pane === pane).forEach((d) => {
        const on = !!(S.ind[d.id] && S.ind[d.id].on);
        const row = h("div", { class: "ind" });
        const cb = h("input", { type: "checkbox" }); cb.checked = on;
        cb.onchange = () => { S.ind[d.id] = { on: cb.checked }; save(); panes.forEach((p) => p.view && render(p)); };
        const keys = Object.keys(d.params);
        const gear = keys.length ? h("button", { class: "icon", title: "Settings", onclick: () => row.classList.toggle("open") }, "⚙") : null;
        row.append(h("div", { class: "top" }, h("label", {}, cb, d.name), gear));
        if (keys.length) {
          const ps = h("div", { class: "ps" });
          const cur = P(d.id);
          keys.forEach((k) => { const inp = h("input", { type: "number", step: "any", value: cur[k] }); inp.onchange = () => { S.params[d.id] = Object.assign({}, S.params[d.id], { [k]: +inp.value }); save(); panes.forEach((p) => p.view && render(p)); }; ps.append(h("label", {}, k, inp)); });
          ps.append(h("button", { onclick: () => { delete S.params[d.id]; save(); openInd(); panes.forEach((p) => p.view && render(p)); } }, "Reset"));
          row.append(ps);
        }
        box.append(row);
      });
    });
    $("#mInd").hidden = false;
  }

  // ------------------------------------------------------------ watchlists
  let quotes = {};
  function renderWlSel() {
    const s = $("#wlSel"); s.innerHTML = "";
    S.watchlists.forEach((w, i) => s.append(h("option", { value: i }, `${w.name} (${w.items.length})`)));
    s.value = S.wl;
  }
  function renderWl() {
    renderWlSel();
    const list = $("#wlList"); list.innerHTML = "";
    const wl = S.watchlists[S.wl];
    if (!wl.items.length) list.append(h("p", { class: "note" }, "Empty. Tap ＋ to add stocks or indices."));
    wl.items.forEach((x, i) => {
      const q = quotes[SRK.symKey(x)];
      const flag = h("span", { class: "flag", title: "Colour flag", style: x.flag ? `background:${FLAGS[x.flag]};border-color:${FLAGS[x.flag]}` : "" });
      flag.onclick = (e) => { e.stopPropagation(); x.flag = ((x.flag || 0) + 1) % FLAGS.length; save(); renderWl(); };
      const cls = q ? (q.chg >= 0 ? "up" : "down") : "";
      const del = h("button", { class: "x", title: "Remove" }, "✕");
      del.onclick = (e) => { e.stopPropagation(); wl.items.splice(i, 1); save(); renderWl(); };
      list.append(h("div", { class: "wlrow", onclick: () => { setSymbol({ s: x.s, ex: x.ex, n: x.n }); $("#side").classList.remove("show"); } },
        flag, h("div", { class: "n" }, h("b", {}, SRK.symLabel(x)), h("small", {}, x.ex === "IDX" ? "Index" : (x.n || x.ex))),
        h("span", { class: "p" }, q ? inr(q.ltp) : "…"), h("span", { class: "c " + cls }, q ? (q.pct >= 0 ? "+" : "") + q.pct.toFixed(2) + "%" : ""), del));
    });
  }
  $("#wlSel").onchange = (e) => { S.wl = +e.target.value; save(); renderWl(); refreshQuotes(); };
  $("#wlAdd").onclick = () => openSearch("watch");
  $$("#wlMenu button").forEach((b) => (b.onclick = () => {
    const a = b.dataset.wl, wl = S.watchlists[S.wl];
    if (a === "new") { const n = prompt("Watchlist name:"); if (n) { S.watchlists.push({ name: n.slice(0, 30), items: [] }); S.wl = S.watchlists.length - 1; } }
    if (a === "rename") { const n = prompt("New name:", wl.name); if (n) wl.name = n.slice(0, 30); }
    if (a === "delete") { if (S.watchlists.length < 2) return toast("Keep at least one watchlist."); if (confirm(`Delete watchlist "${wl.name}"?`)) { S.watchlists.splice(S.wl, 1); S.wl = 0; } }
    if (a === "sort") wl.items.sort((x, y) => ((quotes[SRK.symKey(y)] || {}).pct || -999) - ((quotes[SRK.symKey(x)] || {}).pct || -999));
    if (a === "sortname") wl.items.sort((x, y) => SRK.symLabel(x).localeCompare(SRK.symLabel(y)));
    save(); renderWl(); refreshQuotes();
  }));

  let qBusy = false;
  async function refreshQuotes() {
    if (qBusy) return; qBusy = true;
    try {
      const wl = S.watchlists[S.wl];
      const want = new Map();
      wl.items.forEach((x) => want.set(SRK.symKey(x), x));
      S.alerts.filter((a) => a.on).forEach((a) => want.set(SRK.symKey(a.sym), a.sym));
      const syms = [...want.values()];
      for (let i = 0; i < syms.length; i += 10) Object.assign(quotes, await SRK.getQuotes(syms.slice(i, i + 10)));
      renderWl(); checkAlerts();
    } catch (e) { console.warn(e); }
    qBusy = false;
  }

  // ------------------------------------------------------------ alerts
  let alertSym = null;
  function openAlert(p) {
    alertSym = p.sym;
    $("#alSym").value = SRK.symLabel(p.sym);
    const last = p.view && p.view.length ? p.view[p.view.length - 1].close : "";
    $("#alPrice").value = last ? last.toFixed(2) : "";
    $("#alNoteIn").value = "";
    $("#mAlert").hidden = false;
  }
  $("#alNew").onclick = () => openAlert(activePane());
  $("#alSave").onclick = () => {
    const price = +$("#alPrice").value;
    if (!price) return toast("Enter a price.");
    S.alerts.unshift({ id: Date.now(), sym: { s: alertSym.s, ex: alertSym.ex, n: alertSym.n }, cond: $("#alCond").value, price, note: $("#alNoteIn").value, on: true, at: Date.now() });
    save(); $("#mAlert").hidden = true; renderAlerts(); refreshQuotes();
    toast(`Alert set: ${SRK.symLabel(alertSym)} ${$("#alCond").value === "above" ? "≥" : "≤"} ₹${inr(price)}`);
    askNotify();
  };
  function renderAlerts() {
    const list = $("#alList"); list.innerHTML = "";
    const active = S.alerts.filter((a) => a.on).length;
    $("#alCount").textContent = active ? `(${active})` : "";
    if (!S.alerts.length) list.append(h("p", { class: "note" }, "No alerts yet."));
    S.alerts.forEach((a, i) => {
      const q = quotes[SRK.symKey(a.sym)];
      list.append(h("div", { class: "alrow" + (a.on ? "" : " done") },
        h("div", { class: "t" }, h("b", {}, `${SRK.symLabel(a.sym)} ${a.cond === "above" ? "≥" : "≤"} ₹${inr(a.price)}`), h("small", {}, a.on ? `Watching · now ₹${q ? inr(q.ltp) : "…"}${a.note ? " · " + a.note : ""}` : `Triggered ${new Date(a.hit).toLocaleString("en-IN")}${a.note ? " · " + a.note : ""}`)),
        a.on ? null : h("button", { class: "icon", title: "Re-arm", onclick: () => { a.on = true; save(); renderAlerts(); } }, "↻"),
        h("button", { class: "icon", title: "Delete", onclick: () => { S.alerts.splice(i, 1); save(); renderAlerts(); } }, "✕")));
    });
    $("#alNote").textContent = "Alerts are checked every 20 seconds while SRK Charts is open" + (SRK.platform() === "android" ? " (keep the app open or in recent apps)." : ".");
  }
  function checkAlerts() {
    let changed = false;
    S.alerts.filter((a) => a.on).forEach((a) => {
      const q = quotes[SRK.symKey(a.sym)]; if (!q || !isFinite(q.ltp)) return;
      if ((a.cond === "above" && q.ltp >= a.price) || (a.cond === "below" && q.ltp <= a.price)) {
        a.on = false; a.hit = Date.now(); changed = true;
        fireAlert(`${SRK.symLabel(a.sym)} ${a.cond === "above" ? "crossed above" : "fell below"} ₹${inr(a.price)}`, `Now ₹${inr(q.ltp)}${a.note ? " · " + a.note : ""}`);
      }
    });
    if (changed) save();
    renderAlerts();
  }
  function beep() { try { const ac = new (window.AudioContext || window.webkitAudioContext)(); [0, 0.25].forEach((d) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.2, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d + 0.2); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + 0.22); }); } catch (e) {} }
  async function fireAlert(title, body) {
    toast("🔔 " + title + " — " + body, "alert", 10000); beep();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    try {
      if (LN && SRK.platform() === "android") await LN.schedule({ notifications: [{ id: Date.now() % 2147483647, title: "SRK Charts · " + title, body }] });
      else if ("Notification" in window && Notification.permission === "granted") new Notification("SRK Charts · " + title, { body, icon: "icons/icon-192.png" });
    } catch (e) { console.warn(e); }
  }
  async function askNotify() {
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    try {
      if (LN && SRK.platform() === "android") await LN.requestPermissions();
      else if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
    } catch (e) {}
  }

  // ------------------------------------------------------------ snapshot
  async function snapshot(p) {
    if (!p.chart) return;
    const parts = [p.chart.takeScreenshot(), ...p.subs.map((s) => s.chart.takeScreenshot())];
    const w = Math.max(...parts.map((c) => c.width)), head = 44;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = head + parts.reduce((a, c) => a + c.height, 0);
    const g = cv.getContext("2d"), c = themeColors();
    g.fillStyle = c.bg; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = c.text; g.font = "bold 18px system-ui, sans-serif";
    const last = p.view[p.view.length - 1];
    g.fillText(`${SRK.symLabel(p.sym)} · ${p.iv} · ₹${inr(last.close)} · ${fmtTime(last.time, intraday(p))} IST`, 12, 28);
    g.font = "13px system-ui, sans-serif"; g.textAlign = "right"; g.fillText("SRK Charts", w - 12, 28); g.textAlign = "left";
    let y = head; parts.forEach((pc) => { g.drawImage(pc, 0, y); y += pc.height; });
    const name = `SRK-Charts-${SRK.symLabel(p.sym).replace(/[^A-Za-z0-9]+/g, "-")}-${p.iv}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`;
    const url = cv.toDataURL("image/png");
    try {
      if (SRK.platform() === "windows" && window.srkNative.saveImage) { const f = await window.srkNative.saveImage(name, url); if (f) toast("Saved to " + f); return; }
      const Pl = window.Capacitor && window.Capacitor.Plugins;
      if (SRK.platform() === "android" && Pl && Pl.Filesystem && Pl.Share) {
        const r = await Pl.Filesystem.writeFile({ path: name, data: url.split(",")[1], directory: "CACHE" });
        await Pl.Share.share({ title: "SRK Charts snapshot", files: [r.uri] });
        return;
      }
      const a = h("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
      toast("Snapshot downloaded");
    } catch (e) { if (!/cancel/i.test(e.message || "")) toast("Couldn't save the snapshot: " + e.message); }
  }

  // ------------------------------------------------------------ settings
  function openSettings() {
    const A = SRK.angel, st = A.settings, ses = A.session;
    $("#setKey").value = st.apiKey || ""; $("#setClient").value = st.client || ""; $("#setPrefer").checked = st.prefer !== false;
    $("#setPin").value = ""; $("#setTotp").value = "";
    $("#srcState").innerHTML = ses ? `<b class="up">● Angel One connected</b> (${ses.client}) — live NSE/BSE prices.` : "Using <b>Yahoo Finance</b> (free; intraday prices may lag a few minutes). Connect Angel One for live prices.";
    $("#angelLogin").hidden = !!ses; $("#setLogout").hidden = !ses;
    $("#setSyncSym").checked = S.syncSym; $("#setSyncIv").checked = S.syncIv; $("#setSyncX").checked = S.syncX;
    $("#setRisk").value = S.risk; $("#setTheme").value = S.theme; $("#setFont").value = S.font;
    $("#mSettings").hidden = false;
  }
  const saveAngel = () => SRK.angel.saveSettings({ apiKey: $("#setKey").value.trim(), client: $("#setClient").value.trim().toUpperCase(), prefer: $("#setPrefer").checked });
  ["#setKey", "#setClient"].forEach((s) => ($(s).onchange = saveAngel));
  $("#setPrefer").onchange = () => { saveAngel(); reloadAll(); };
  $("#setConnect").onclick = async () => {
    saveAngel();
    const st = SRK.angel.settings, pin = $("#setPin").value.trim(), totp = $("#setTotp").value.trim();
    if (!st.apiKey || !st.client || !pin || !/^\d{6}$/.test(totp)) return toast("Fill in the API key, client code, PIN and the 6-digit TOTP.");
    $("#setConnect").disabled = true; $("#setConnect").textContent = "Connecting…";
    try { await SRK.angel.login(st.client, pin, totp); toast("Angel One connected — live data on."); $("#setPin").value = ""; openSettings(); reloadAll(); }
    catch (e) { toast("Angel One login failed: " + (e.text ? (JSON.parse(e.text || "{}").message || e.message) : e.message)); }
    $("#setConnect").disabled = false; $("#setConnect").textContent = "Connect Angel One";
  };
  $("#setLogout").onclick = () => { SRK.angel.logout(); openSettings(); reloadAll(); };
  $("#setSyncSym").onchange = (e) => { S.syncSym = e.target.checked; save(); };
  $("#setSyncIv").onchange = (e) => { S.syncIv = e.target.checked; save(); };
  $("#setSyncX").onchange = (e) => { S.syncX = e.target.checked; save(); };
  $("#setRisk").onchange = (e) => { S.risk = Math.max(1, +e.target.value || 1000); save(); panes.forEach(renderDrawings); };
  $("#setTheme").onchange = (e) => { S.theme = e.target.value; save(); applyTheme(); buildGrid(); };
  $("#setFont").onchange = (e) => { S.font = e.target.value; save(); applyTheme(); buildGrid(); };
  $("#setNotify").onclick = async () => { await askNotify(); toast("Notification permission requested."); };
  function reloadAll() { panes.forEach((p) => loadPane(p, { keepRange: true })); refreshQuotes(); updateFoot(); }

  // ------------------------------------------------------------ misc UI
  $$("[data-close]").forEach((b) => (b.onclick = () => (b.closest(".modal").hidden = true)));
  $$(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; }));
  $$(".tabs [data-tab]").forEach((b) => (b.onclick = () => { $$(".tabs [data-tab]").forEach((x) => x.classList.toggle("on", x === b)); $("#tab-wl").hidden = b.dataset.tab !== "wl"; $("#tab-al").hidden = b.dataset.tab !== "al"; if (b.dataset.tab === "al") renderAlerts(); }));
  $("#btnWl").onclick = () => $("#side").classList.add("show");
  $("#sideClose").onclick = () => $("#side").classList.remove("show");

  function updateFoot() {
    const m = SRK.marketStatus();
    $("#mkt").textContent = (m.open ? "● " : "") + m.text; $("#mkt").className = "mkt" + (m.open ? " open" : "");
    $("#srcInfo").textContent = (SRK.useAngel() ? "Data: Angel One (live)" : "Data: Yahoo Finance (may be delayed)") + " · " + m.text;
  }

  document.addEventListener("keydown", (e) => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch("chart"); return; }
    if (e.key === "Escape") { $$(".modal").forEach((m) => (m.hidden = true)); finishTool(); panes.forEach((p) => (p.pickReplay = false)); setStatus(null); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const ivKeys = { 1: "1m", 2: "5m", 3: "15m", 4: "30m", 5: "1h", 6: "1D", 7: "1W", 8: "1M" };
    if (ivKeys[e.key]) setInterval_(activePane(), ivKeys[e.key]);
    else if (e.key === "r" || e.key === "R") $("#btnReplay").click();
    else if (e.key === "a" || e.key === "A") openAlert(activePane());
    else if (/^[a-z]$/i.test(e.key) && $("#mSearch").hidden) { openSearch("chart"); $("#q").value = e.key.toUpperCase(); $("#q").dispatchEvent(new Event("input")); }
  });

  // ------------------------------------------------------------ start
  applyTheme();
  buildToolbar();
  buildGrid();
  renderWl(); renderAlerts(); updateFoot();
  refreshQuotes();
  setInterval(() => { updateFoot(); if (!document.hidden && (SRK.marketStatus().open || S.alerts.some((a) => a.on))) refreshQuotes(); }, 20000);
  window.SRKApp = { S, panes, render, loadPane }; // for debugging
})();
