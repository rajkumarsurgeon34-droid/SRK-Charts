// SRK Charts — market data layer
// Yahoo Finance (free, no login) and Angel One SmartAPI (live, your own key).
// Works in the Android app (native HTTP), the Windows app (Electron main process) and the web (server proxy).
(function (G) {
  const SRK = (G.SRK = G.SRK || {});
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
  const IST = 19800; // seconds east of UTC — chart times are shifted so the axis reads in IST

  SRK.platform = () => {
    if (G.srkNative) return "windows";
    const C = G.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) return "android";
    return "web";
  };

  // ---------------------------------------------------------------- HTTP
  SRK.http = async (url, opt = {}) => {
    const method = opt.method || "GET";
    const headers = { Accept: "application/json, */*", ...(opt.headers || {}) };
    if (/finance\.yahoo\.com/.test(url)) headers["User-Agent"] = UA;
    const body = opt.body == null ? undefined : typeof opt.body === "string" ? opt.body : JSON.stringify(opt.body);
    const pf = SRK.platform();
    let status, text;
    if (pf === "windows") {
      const r = await G.srkNative.request({ url, method, headers, body });
      status = r.status; text = r.text;
    } else if (pf === "android" && G.Capacitor.Plugins && G.Capacitor.Plugins.CapacitorHttp) {
      const r = await G.Capacitor.Plugins.CapacitorHttp.request({ url, method, headers, data: body ? JSON.parse(body) : undefined, responseType: "text", connectTimeout: 15000, readTimeout: 20000 });
      status = r.status; text = typeof r.data === "string" ? r.data : JSON.stringify(r.data);
    } else {
      const proxy = G.SRK_PROXY || "/api/proxy";
      const r = await fetch(proxy, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, method, headers, body }) });
      if (!r.ok) throw new Error("Proxy " + r.status);
      const j = await r.json();
      status = j.status; text = j.text;
    }
    if (status >= 400) { const e = new Error("HTTP " + status); e.status = status; e.text = text; throw e; }
    return text;
  };
  const getJSON = async (url, opt) => JSON.parse(await SRK.http(url, opt));

  // ---------------------------------------------------------------- symbols
  // A symbol is { s: "RELIANCE" | "^NSEI", ex: "NSE" | "BSE" | "IDX", n: "name" }
  SRK.INDICES = [
    { s: "^NSEI", ex: "IDX", n: "NIFTY 50", angel: ["NSE", "99926000"] },
    { s: "^NSEBANK", ex: "IDX", n: "NIFTY BANK", angel: ["NSE", "99926009"] },
    { s: "NIFTY_FIN_SERVICE.NS", ex: "IDX", n: "NIFTY FIN SERVICE", angel: ["NSE", "99926037"] },
    { s: "^BSESN", ex: "IDX", n: "SENSEX", angel: ["BSE", "99919000"] },
    { s: "^INDIAVIX", ex: "IDX", n: "INDIA VIX", angel: ["NSE", "99926017"] },
    { s: "^CNXIT", ex: "IDX", n: "NIFTY IT" },
    { s: "^NSEMDCP50", ex: "IDX", n: "NIFTY MIDCAP 50" },
    { s: "^CNXPHARMA", ex: "IDX", n: "NIFTY PHARMA" },
    { s: "^CNXAUTO", ex: "IDX", n: "NIFTY AUTO" },
    { s: "^CNXFMCG", ex: "IDX", n: "NIFTY FMCG" },
    { s: "^CNXMETAL", ex: "IDX", n: "NIFTY METAL" },
    { s: "^CNXREALTY", ex: "IDX", n: "NIFTY REALTY" },
    { s: "^CNXENERGY", ex: "IDX", n: "NIFTY ENERGY" },
    { s: "^CNXPSUBANK", ex: "IDX", n: "NIFTY PSU BANK" },
  ];
  SRK.NIFTY50 = [
    ["ADANIENT", "Adani Enterprises"], ["ADANIPORTS", "Adani Ports & SEZ"], ["APOLLOHOSP", "Apollo Hospitals"], ["ASIANPAINT", "Asian Paints"],
    ["AXISBANK", "Axis Bank"], ["BAJAJ-AUTO", "Bajaj Auto"], ["BAJFINANCE", "Bajaj Finance"], ["BAJAJFINSV", "Bajaj Finserv"], ["BEL", "Bharat Electronics"],
    ["BHARTIARTL", "Bharti Airtel"], ["CIPLA", "Cipla"], ["COALINDIA", "Coal India"], ["DRREDDY", "Dr. Reddy's Laboratories"], ["EICHERMOT", "Eicher Motors"],
    ["ETERNAL", "Eternal (Zomato)"], ["GRASIM", "Grasim Industries"], ["HCLTECH", "HCL Technologies"], ["HDFCBANK", "HDFC Bank"], ["HDFCLIFE", "HDFC Life"],
    ["HEROMOTOCO", "Hero MotoCorp"], ["HINDALCO", "Hindalco Industries"], ["HINDUNILVR", "Hindustan Unilever"], ["ICICIBANK", "ICICI Bank"], ["INDUSINDBK", "IndusInd Bank"],
    ["INFY", "Infosys"], ["ITC", "ITC"], ["JIOFIN", "Jio Financial Services"], ["JSWSTEEL", "JSW Steel"], ["KOTAKBANK", "Kotak Mahindra Bank"], ["LT", "Larsen & Toubro"],
    ["M&M", "Mahindra & Mahindra"], ["MARUTI", "Maruti Suzuki"], ["NESTLEIND", "Nestle India"], ["NTPC", "NTPC"], ["ONGC", "ONGC"], ["POWERGRID", "Power Grid"],
    ["RELIANCE", "Reliance Industries"], ["SBILIFE", "SBI Life Insurance"], ["SBIN", "State Bank of India"], ["SHRIRAMFIN", "Shriram Finance"], ["SUNPHARMA", "Sun Pharma"],
    ["TATACONSUM", "Tata Consumer Products"], ["TMPV", "Tata Motors PV"], ["TATASTEEL", "Tata Steel"], ["TCS", "Tata Consultancy Services"], ["TECHM", "Tech Mahindra"],
    ["TITAN", "Titan Company"], ["TRENT", "Trent"], ["ULTRACEMCO", "UltraTech Cement"], ["WIPRO", "Wipro"],
  ].map(([s, n]) => ({ s, ex: "NSE", n }));

  SRK.symKey = (x) => x.ex + ":" + x.s;
  SRK.symLabel = (x) => (x.ex === "IDX" ? x.n : x.s);
  SRK.yahooSym = (x) => (x.ex === "IDX" ? x.s : x.s + (x.ex === "BSE" ? ".BO" : ".NS"));

  SRK.searchLocal = (q) => {
    q = q.trim().toUpperCase();
    if (!q) return SRK.INDICES.concat(SRK.NIFTY50).slice(0, 30);
    return SRK.INDICES.concat(SRK.NIFTY50).filter((x) => x.s.toUpperCase().includes(q) || x.n.toUpperCase().includes(q)).slice(0, 20);
  };
  SRK.searchRemote = async (q) => {
    const j = await getJSON(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0&listsCount=0`);
    const out = [];
    (j.quotes || []).forEach((r) => {
      const sym = r.symbol || "";
      const n = r.longname || r.shortname || sym;
      if (sym.endsWith(".NS")) out.push({ s: sym.slice(0, -3), ex: "NSE", n });
      else if (sym.endsWith(".BO")) out.push({ s: sym.slice(0, -3), ex: "BSE", n });
      else if (sym.startsWith("^") && /NSI|BSE|NSE/i.test(r.exchange || "")) out.push({ s: sym, ex: "IDX", n });
    });
    return out;
  };

  // ---------------------------------------------------------------- intervals
  // base: what we actually download; agg: minutes to combine into (custom intervals)
  SRK.INTERVALS = [
    { id: "1m", sec: 60, y: "1m", yr: "5d", a: "ONE_MINUTE", ad: 5 },
    { id: "3m", sec: 180, y: "1m", yr: "5d", a: "THREE_MINUTE", ad: 15 },
    { id: "5m", sec: 300, y: "5m", yr: "1mo", a: "FIVE_MINUTE", ad: 30 },
    { id: "10m", sec: 600, y: "5m", yr: "1mo", a: "TEN_MINUTE", ad: 45 },
    { id: "15m", sec: 900, y: "15m", yr: "1mo", a: "FIFTEEN_MINUTE", ad: 60 },
    { id: "30m", sec: 1800, y: "30m", yr: "2mo", a: "THIRTY_MINUTE", ad: 100 },
    { id: "1h", sec: 3600, y: "60m", yr: "6mo", a: "ONE_HOUR", ad: 200 },
    { id: "2h", sec: 7200, y: "60m", yr: "1y", a: "ONE_HOUR", ad: 380 },
    { id: "4h", sec: 14400, y: "60m", yr: "1y", a: "ONE_HOUR", ad: 380 },
    { id: "1D", sec: 86400, y: "1d", yr: "10y", a: "ONE_DAY", ad: 1900, daily: true },
    { id: "1W", sec: 604800, y: "1wk", yr: "max", a: "ONE_DAY", ad: 1900, daily: true, week: true },
    { id: "1M", sec: 2592000, y: "1mo", yr: "max", a: "ONE_DAY", ad: 1900, daily: true, month: true },
  ];
  SRK.interval = (id) => SRK.INTERVALS.find((x) => x.id === id) || SRK.INTERVALS[9];

  // combine minute bars into n-minute bars aligned to the 09:15 IST session open
  SRK.aggregate = (bars, sec) => {
    const out = [];
    let cur = null, key = null;
    for (const b of bars) {
      const day = Math.floor(b.time / 86400) * 86400;
      const open = day + 9 * 3600 + 15 * 60;
      const k = b.time < open ? b.time : open + Math.floor((b.time - open) / sec) * sec;
      if (k !== key) { if (cur) out.push(cur); key = k; cur = { time: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }; }
      else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; cur.volume += b.volume; }
    }
    if (cur) out.push(cur);
    return out;
  };
  const aggregateCal = (bars, mode) => { // daily → weekly / monthly
    const out = [];
    let cur = null, key = null;
    for (const b of bars) {
      const d = new Date(b.time * 1000);
      let k;
      if (mode === "week") { const dow = (d.getUTCDay() + 6) % 7; k = Math.floor(b.time / 86400) - dow; }
      else k = d.getUTCFullYear() * 12 + d.getUTCMonth();
      if (k !== key) { if (cur) out.push(cur); key = k; cur = { ...b }; }
      else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; cur.volume += b.volume; }
    }
    if (cur) out.push(cur);
    return out;
  };

  // ---------------------------------------------------------------- Yahoo
  const parseYahoo = (j, daily) => {
    const r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || "No data for this symbol");
    const q = (r.indicators.quote || [])[0] || {};
    const ts = r.timestamp || [];
    const out = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (o == null || h == null || l == null || c == null) continue;
      let t = ts[i] + IST;
      if (daily) t = Math.floor(t / 86400) * 86400; // one bar per calendar day
      else if (t % 86400 >= 15 * 3600 + 30 * 60) continue; // Yahoo adds a one-tick 15:30 closing bar
      const bar = { time: t, open: o, high: h, low: l, close: c, volume: q.volume[i] || 0 };
      if (out.length && out[out.length - 1].time >= t) { out[out.length - 1] = bar; continue; }
      out.push(bar);
    }
    return { bars: out, meta: r.meta || {} };
  };
  const yahooChart = async (ysym, interval, range) => {
    const path = `/v8/finance/chart/${encodeURIComponent(ysym)}?interval=${interval}&range=${range}&includePrePost=false`;
    try { return await getJSON("https://query1.finance.yahoo.com" + path); }
    catch (e) { return await getJSON("https://query2.finance.yahoo.com" + path); }
  };

  // ---------------------------------------------------------------- Angel One SmartAPI
  const ANGEL = "https://apiconnect.angelone.in";
  SRK.angel = {
    get session() { try { const s = JSON.parse(localStorage.getItem("srk.angel.session") || "null"); return s && s.exp > Date.now() ? s : null; } catch (e) { return null; } },
    get settings() { try { return JSON.parse(localStorage.getItem("srk.angel") || "{}"); } catch (e) { return {}; } },
    saveSettings(s) { localStorage.setItem("srk.angel", JSON.stringify(s)); },
    logout() { localStorage.removeItem("srk.angel.session"); },
    headers(auth) {
      const h = { "Content-Type": "application/json", Accept: "application/json", "X-UserType": "USER", "X-SourceID": "WEB", "X-ClientLocalIP": "127.0.0.1", "X-ClientPublicIP": "127.0.0.1", "X-MACAddress": "00:00:00:00:00:00", "X-PrivateKey": this.settings.apiKey || "" };
      if (auth) h.Authorization = "Bearer " + auth;
      return h;
    },
    async login(clientcode, pin, totp) {
      const j = await getJSON(ANGEL + "/rest/auth/angelbroking/user/v1/loginByPassword", { method: "POST", headers: this.headers(), body: { clientcode, password: pin, totp } });
      if (!j.status || !j.data || !j.data.jwtToken) throw new Error(j.message || "Login failed");
      // SmartAPI sessions end around midnight; we keep it until 05:00 IST next day at most
      const now = new Date(), exp = new Date(now); exp.setHours(23, 59, 0, 0);
      localStorage.setItem("srk.angel.session", JSON.stringify({ jwt: j.data.jwtToken, feed: j.data.feedToken, client: clientcode, exp: exp.getTime() }));
      return true;
    },
    async call(path, body) {
      const s = this.session;
      if (!s) throw new Error("Angel One not connected");
      const j = await getJSON(ANGEL + path, { method: "POST", headers: this.headers(s.jwt), body });
      if (j.status === false) { if (/token|session|invalid/i.test(j.message || "")) this.logout(); throw new Error(j.message || "Angel One error"); }
      return j.data;
    },
    async token(sym) {
      if (sym.ex === "IDX") { const ix = SRK.INDICES.find((x) => x.s === sym.s); if (ix && ix.angel) return ix.angel; return null; }
      const ck = "srk.tok." + sym.ex + ":" + sym.s;
      const hit = localStorage.getItem(ck);
      if (hit) return JSON.parse(hit);
      const d = await this.call("/rest/secure/angelbroking/order/v1/searchScrip", { exchange: sym.ex, searchscrip: sym.s });
      const want = sym.s + "-EQ";
      const m = (d || []).find((r) => r.tradingsymbol === want) || (d || []).find((r) => r.tradingsymbol === sym.s) || (d || []).find((r) => r.tradingsymbol.startsWith(sym.s + "-"));
      if (!m) return null;
      const tok = [sym.ex, m.symboltoken];
      localStorage.setItem(ck, JSON.stringify(tok));
      return tok;
    },
  };
  const fmtIST = (ms) => { const d = new Date(ms + IST * 1000); return d.toISOString().slice(0, 16).replace("T", " "); };
  const angelCandles = async (sym, iv, fromDays) => {
    const tok = await SRK.angel.token(sym);
    if (!tok) return null;
    const now = Date.now();
    const d = await SRK.angel.call("/rest/secure/angelbroking/historical/v1/getCandleData", {
      exchange: tok[0], symboltoken: tok[1], interval: iv.a, fromdate: fmtIST(now - fromDays * 86400000).slice(0, 11) + "09:00", todate: fmtIST(now),
    });
    return (d || []).map((r) => {
      let t = Math.floor(Date.parse(r[0]) / 1000) + IST;
      if (iv.daily) t = Math.floor(t / 86400) * 86400;
      return { time: t, open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] || 0 };
    });
  };

  // ---------------------------------------------------------------- public API
  SRK.useAngel = () => SRK.angel.settings.prefer !== false && !!SRK.angel.session;
  const cache = new Map();

  // full history for a chart
  SRK.getBars = async (sym, ivId, { fresh = false } = {}) => {
    const iv = SRK.interval(ivId);
    const src = SRK.useAngel() ? "angel" : "yahoo";
    const key = src + "|" + SRK.symKey(sym) + "|" + ivId;
    const hit = cache.get(key);
    if (!fresh && hit && Date.now() - hit.at < 45000) return hit.v;
    let bars = null, source = src, meta = {};
    if (src === "angel") {
      try { bars = await angelCandles(sym, iv, iv.ad); } catch (e) { console.warn("Angel One:", e.message); bars = null; }
      if (bars && !bars.length) bars = null;
      if (!bars) source = "yahoo";
    }
    if (!bars) {
      const r = parseYahoo(await yahooChart(SRK.yahooSym(sym), iv.y, iv.yr), iv.daily);
      bars = r.bars; meta = r.meta;
      if (iv.week && source === "yahoo") { /* Yahoo already weekly */ }
    }
    if (source === "angel" && iv.week) bars = aggregateCal(bars, "week");
    if (source === "angel" && iv.month) bars = aggregateCal(bars, "month");
    // Angel One has 3m/10m natively; Yahoo doesn't. Nobody has 2h/4h, so build them from 1h.
    const needAgg = ["2h", "4h"].includes(iv.id) || (source === "yahoo" && ["3m", "10m"].includes(iv.id));
    if (needAgg) bars = SRK.aggregate(bars, iv.sec);
    const v = { bars, source, name: meta.longName || meta.shortName || sym.n || "", delayed: source === "yahoo" };
    cache.set(key, { at: Date.now(), v });
    return v;
  };

  // last price + day change, for watchlists and alerts
  SRK.getQuotes = async (syms) => {
    const out = {};
    if (SRK.useAngel()) {
      try {
        const groups = {}, back = {};
        for (const s of syms) { const t = await SRK.angel.token(s); if (!t) continue; (groups[t[0]] = groups[t[0]] || []).push(t[1]); back[t[0] + ":" + t[1]] = s; }
        if (Object.keys(groups).length) {
          const d = await SRK.angel.call("/rest/secure/angelbroking/market/v1/quote/", { mode: "OHLC", exchangeTokens: groups });
          (d && d.fetched || []).forEach((r) => {
            const s = back[r.exchange + ":" + r.symbolToken];
            if (s) out[SRK.symKey(s)] = { ltp: +r.ltp, prev: +r.close, chg: +r.ltp - +r.close, pct: r.close ? ((r.ltp - r.close) / r.close) * 100 : 0, live: true };
          });
        }
      } catch (e) { console.warn("Angel quotes:", e.message); }
    }
    const rest = syms.filter((s) => !out[SRK.symKey(s)]);
    await Promise.all(rest.map(async (s) => {
      try {
        const j = await yahooChart(SRK.yahooSym(s), "1d", "5d");
        const m = j.chart.result[0].meta;
        const closes = (j.chart.result[0].indicators.quote[0].close || []).filter((x) => x != null);
        const ltp = m.regularMarketPrice;
        const prev = closes.length >= 2 ? closes[closes.length - 2] : m.chartPreviousClose;
        out[SRK.symKey(s)] = { ltp, prev, chg: ltp - prev, pct: prev ? ((ltp - prev) / prev) * 100 : 0, live: false };
      } catch (e) { /* skip */ }
    }));
    return out;
  };

  // NSE cash market hours (weekday 09:15–15:30 IST; exchange holidays not included)
  SRK.marketStatus = () => {
    const d = new Date(Date.now() + IST * 1000);
    const dow = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (dow === 0 || dow === 6) return { open: false, text: "Market closed · weekend" };
    if (m < 540) return { open: false, text: "Pre-open at 9:00" };
    if (m < 555) return { open: false, text: "Pre-open session" };
    if (m < 930) return { open: true, text: "Market open" };
    return { open: false, text: "Market closed" };
  };
  SRK.IST = IST;
})(window);
