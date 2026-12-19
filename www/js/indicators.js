// SRK Charts — technical indicators. Each returns plot data for the chart.
(function (G) {
  const SRK = (G.SRK = G.SRK || {});
  const N = null;

  // ---- core maths (arrays of numbers, null where not ready)
  const sma = (a, n) => { const o = new Array(a.length).fill(N); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
  const ema = (a, n) => { const o = new Array(a.length).fill(N); const k = 2 / (n + 1); let p = N, s = 0, c = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v == null) continue; if (p == null) { s += v; c++; if (c === n) { p = s / n; o[i] = p; } } else { p = v * k + p * (1 - k); o[i] = p; } } return o; };
  const rma = (a, n) => { const o = new Array(a.length).fill(N); let p = N, s = 0, c = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v == null) continue; if (p == null) { s += v; c++; if (c === n) { p = s / n; o[i] = p; } } else { p = (p * (n - 1) + v) / n; o[i] = p; } } return o; };
  const stdev = (a, n) => { const m = sma(a, n); return a.map((_, i) => { if (m[i] == null) return N; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2; return Math.sqrt(s / n); }); };
  const trueRange = (b) => b.map((x, i) => (i ? Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)) : x.high - x.low));
  const highest = (a, n) => a.map((_, i) => (i < n - 1 ? N : Math.max(...a.slice(i - n + 1, i + 1))));
  const lowest = (a, n) => a.map((_, i) => (i < n - 1 ? N : Math.min(...a.slice(i - n + 1, i + 1))));
  SRK.math = { sma, ema, rma, stdev, trueRange, highest, lowest };

  const series = (bars, vals) => bars.map((b, i) => (vals[i] == null || !isFinite(vals[i]) ? { time: b.time } : { time: b.time, value: vals[i] }));
  const dayOf = (t) => Math.floor(t / 86400);
  const isIntraday = (bars) => bars.length > 1 && bars[1].time - bars[0].time < 86400;

  // daily H/L/C for the session before each bar (intraday only)
  const prevDayHLC = (bars) => {
    const days = [];
    for (const b of bars) {
      const d = dayOf(b.time), last = days[days.length - 1];
      if (!last || last.d !== d) days.push({ d, h: b.high, l: b.low, c: b.close });
      else { last.h = Math.max(last.h, b.high); last.l = Math.min(last.l, b.low); last.c = b.close; }
    }
    const map = {};
    for (let i = 1; i < days.length; i++) map[days[i].d] = days[i - 1];
    return (t) => map[dayOf(t)] || null;
  };

  const C = { blue: "#3b82f6", orange: "#f59e0b", purple: "#a855f7", pink: "#ec4899", teal: "#14b8a6", red: "#ef4444", green: "#22c55e", grey: "#94a3b8", yellow: "#eab308" };

  SRK.INDICATORS = [
    // ---------- on the price chart
    { id: "sma", name: "Moving averages (SMA)", pane: "main", params: { a: 20, b: 50, c: 200 },
      calc: (b, p) => { const c = b.map((x) => x.close); return [["SMA " + p.a, p.a, C.blue], ["SMA " + p.b, p.b, C.orange], ["SMA " + p.c, p.c, C.purple]].filter((x) => x[1] > 0).map(([n, len, col]) => ({ name: n, color: col, data: series(b, sma(c, len)) })); } },
    { id: "ema", name: "Exponential MAs (EMA)", pane: "main", params: { a: 9, b: 21, c: 0 },
      calc: (b, p) => { const c = b.map((x) => x.close); return [["EMA " + p.a, p.a, C.teal], ["EMA " + p.b, p.b, C.pink], ["EMA " + p.c, p.c, C.yellow]].filter((x) => x[1] > 0).map(([n, len, col]) => ({ name: n, color: col, data: series(b, ema(c, len)) })); } },
    { id: "boll", name: "Bollinger Bands", pane: "main", params: { length: 20, mult: 2 },
      calc: (b, p) => { const c = b.map((x) => x.close), m = sma(c, p.length), s = stdev(c, p.length); return [{ name: "BB mid", color: C.grey, data: series(b, m) }, { name: "BB up", color: C.blue, data: series(b, m.map((v, i) => (v == null ? N : v + p.mult * s[i]))) }, { name: "BB low", color: C.blue, data: series(b, m.map((v, i) => (v == null ? N : v - p.mult * s[i]))) }]; } },
    { id: "vwap", name: "VWAP (intraday)", pane: "main", params: {},
      calc: (b) => { if (!isIntraday(b) || !b.some((x) => x.volume > 0)) return []; /* indices carry no volume */ let d = -1, pv = 0, v = 0; const o = b.map((x) => { if (dayOf(x.time) !== d) { d = dayOf(x.time); pv = 0; v = 0; } const tp = (x.high + x.low + x.close) / 3; pv += tp * x.volume; v += x.volume; return v ? pv / v : tp; }); return [{ name: "VWAP", color: C.orange, width: 2, data: series(b, o) }]; } },
    { id: "st", name: "SuperTrend", pane: "main", params: { period: 10, mult: 3 },
      calc: (b, p) => {
        const atr = rma(trueRange(b), p.period), up = [], dn = [];
        let fu = N, fl = N, dir = 1;
        b.forEach((x, i) => {
          if (atr[i] == null) { up.push(N); dn.push(N); return; }
          const hl2 = (x.high + x.low) / 2, bu = hl2 + p.mult * atr[i], bl = hl2 - p.mult * atr[i];
          const pc = i ? b[i - 1].close : x.close;
          fu = fu == null || bu < fu || pc > fu ? bu : fu;
          fl = fl == null || bl > fl || pc < fl ? bl : fl;
          if (dir === 1 && x.close < fl) dir = -1; else if (dir === -1 && x.close > fu) dir = 1;
          up.push(dir === 1 ? fl : fu); dn.push(dir);
        });
        // one line, coloured green in an uptrend and red in a downtrend
        return [{ name: "SuperTrend", color: C.green, width: 2, data: b.map((x, i) => (up[i] == null ? { time: x.time } : { time: x.time, value: up[i], color: dn[i] === 1 ? C.green : C.red })) }];
      } },
    { id: "cpr", name: "CPR + daily pivots (intraday)", pane: "main", params: {},
      calc: (b) => {
        if (!isIntraday(b)) return [];
        const pd = prevDayHLC(b), keys = ["R2", "R1", "TC", "P", "BC", "S1", "S2"], vals = Object.fromEntries(keys.map((k) => [k, []]));
        b.forEach((x) => { const y = pd(x.time); if (!y) { keys.forEach((k) => vals[k].push(N)); return; }
          const P = (y.h + y.l + y.c) / 3, BC = (y.h + y.l) / 2, TC = 2 * P - BC;
          const v = { P, TC: Math.max(TC, BC), BC: Math.min(TC, BC), R1: 2 * P - y.l, S1: 2 * P - y.h, R2: P + (y.h - y.l), S2: P - (y.h - y.l) };
          keys.forEach((k) => vals[k].push(v[k])); });
        const col = { R2: C.red, R1: C.red, TC: C.purple, P: C.purple, BC: C.purple, S1: C.green, S2: C.green };
        return keys.map((k) => ({ name: k, color: col[k], width: 1, dashed: k[0] === "R" || k[0] === "S", step: true, data: series(b, vals[k]) }));
      } },
    { id: "pdhl", name: "Previous day high / low / close", pane: "main", params: {},
      calc: (b) => { if (!isIntraday(b)) return []; const pd = prevDayHLC(b); return [["PDH", "h", C.green], ["PDL", "l", C.red], ["PDC", "c", C.grey]].map(([n, k, col]) => ({ name: n, color: col, dashed: true, step: true, data: series(b, b.map((x) => { const y = pd(x.time); return y ? y[k] : N; })) })); } },
    { id: "donch", name: "Donchian channel", pane: "main", params: { length: 20 },
      calc: (b, p) => [{ name: "DC up", color: C.teal, data: series(b, highest(b.map((x) => x.high), p.length)) }, { name: "DC low", color: C.teal, data: series(b, lowest(b.map((x) => x.low), p.length)) }] },
    { id: "vol", name: "Volume", pane: "main", params: { ma: 20 }, volume: true, calc: () => [] },

    // ---------- in panels below the chart
    { id: "rsi", name: "RSI", pane: "sub", params: { length: 14, upper: 70, lower: 30 },
      calc: (b, p) => { const c = b.map((x) => x.close), g = [0], l = [0]; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); } const ag = rma(g, p.length), al = rma(l, p.length); return { lines: [{ name: "RSI " + p.length, color: C.purple, width: 2, data: series(b, ag.map((v, i) => (v == null ? N : al[i] === 0 ? 100 : 100 - 100 / (1 + v / al[i])))) }], levels: [p.upper, 50, p.lower] }; } },
    { id: "macd", name: "MACD", pane: "sub", params: { fast: 12, slow: 26, signal: 9 },
      calc: (b, p) => { const c = b.map((x) => x.close), f = ema(c, p.fast), s = ema(c, p.slow); const m = f.map((v, i) => (v == null || s[i] == null ? N : v - s[i])); const sg = ema(m, p.signal); return { lines: [{ name: "MACD", color: C.blue, data: series(b, m) }, { name: "Signal", color: C.orange, data: series(b, sg) }], hist: b.map((x, i) => (m[i] == null || sg[i] == null ? { time: x.time } : { time: x.time, value: m[i] - sg[i], color: m[i] - sg[i] >= 0 ? "rgba(34,197,94,.6)" : "rgba(239,68,68,.6)" })), levels: [0] }; } },
    { id: "stoch", name: "Stochastic", pane: "sub", params: { k: 14, smooth: 3, d: 3 },
      calc: (b, p) => { const hh = highest(b.map((x) => x.high), p.k), ll = lowest(b.map((x) => x.low), p.k); const raw = b.map((x, i) => (hh[i] == null || hh[i] === ll[i] ? N : (100 * (x.close - ll[i])) / (hh[i] - ll[i]))); const k = sma(raw.map((v) => v ?? 0), p.smooth).map((v, i) => (raw[i] == null ? N : v)); const d = sma(k.map((v) => v ?? 0), p.d).map((v, i) => (k[i] == null ? N : v)); return { lines: [{ name: "%K", color: C.blue, data: series(b, k) }, { name: "%D", color: C.orange, data: series(b, d) }], levels: [80, 20] }; } },
    { id: "atr", name: "ATR", pane: "sub", params: { length: 14 },
      calc: (b, p) => ({ lines: [{ name: "ATR " + p.length, color: C.red, data: series(b, rma(trueRange(b), p.length)) }] }) },
    { id: "adx", name: "ADX / DMI", pane: "sub", params: { length: 14 },
      calc: (b, p) => {
        const pdm = [0], ndm = [0];
        for (let i = 1; i < b.length; i++) { const u = b[i].high - b[i - 1].high, d = b[i - 1].low - b[i].low; pdm.push(u > d && u > 0 ? u : 0); ndm.push(d > u && d > 0 ? d : 0); }
        const tr = rma(trueRange(b), p.length), pp = rma(pdm, p.length), nn = rma(ndm, p.length);
        const pdi = tr.map((t, i) => (t ? (100 * pp[i]) / t : N)), ndi = tr.map((t, i) => (t ? (100 * nn[i]) / t : N));
        const dx = pdi.map((v, i) => (v == null || ndi[i] == null || v + ndi[i] === 0 ? N : (100 * Math.abs(v - ndi[i])) / (v + ndi[i])));
        return { lines: [{ name: "ADX", color: C.yellow, width: 2, data: series(b, rma(dx, p.length)) }, { name: "+DI", color: C.green, data: series(b, pdi) }, { name: "−DI", color: C.red, data: series(b, ndi) }], levels: [25] };
      } },
    { id: "obv", name: "On-balance volume", pane: "sub", params: {},
      calc: (b) => { let s = 0; return { lines: [{ name: "OBV", color: C.teal, data: series(b, b.map((x, i) => (s += i ? (x.close > b[i - 1].close ? x.volume : x.close < b[i - 1].close ? -x.volume : 0) : 0))) }] }; } },
    { id: "cci", name: "CCI", pane: "sub", params: { length: 20 },
      calc: (b, p) => { const tp = b.map((x) => (x.high + x.low + x.close) / 3), m = sma(tp, p.length); const md = tp.map((_, i) => { if (m[i] == null) return N; let s = 0; for (let j = i - p.length + 1; j <= i; j++) s += Math.abs(tp[j] - m[i]); return s / p.length; }); return { lines: [{ name: "CCI", color: C.pink, data: series(b, tp.map((v, i) => (md[i] ? (v - m[i]) / (0.015 * md[i]) : N))) }], levels: [100, 0, -100] }; } },
  ];
  SRK.indicator = (id) => SRK.INDICATORS.find((x) => x.id === id);
})(window);
