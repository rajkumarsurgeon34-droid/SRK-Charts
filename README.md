# SRK Charts

**TradingView-style charting for the Indian share market (NSE & BSE)** — Android, Windows 11 and web.
By Dr. M. Rajkumar · ShazVerse Technologies. Ideas from [OpenBar](https://github.com/margbug01/OpenBar) (MIT), rebuilt for Indian stocks and indices.

> For analysis and study only. SRK Charts does not place orders and is not investment advice.

## Downloads

| Platform | Where |
|---|---|
| Android | Releases → **apk-latest** → `SRK-Charts.apk` |
| Windows 11 | Releases → **windows-latest** → `SRK-Charts-Setup.exe` (or the Portable .exe) |
| Web dashboard | https://srk-charts.hatchable.site |

## Features

- **NSE & BSE stocks and indices** — Nifty 50, Bank Nifty, Fin Nifty, Sensex, India VIX and sector indices; search any listed company
- **12 timeframes** — 1m, 3m, 5m, 10m, 15m, 30m, 1h, 2h, 4h, 1D, 1W, 1M; range presets (1D … All); IST time axis
- **Chart types** — candles, Heikin Ashi, OHLC bars, line, area
- **15 indicators** — SMA, EMA, Bollinger, VWAP, SuperTrend, CPR + daily pivots, previous-day high/low/close, Donchian, volume; RSI, MACD, Stochastic, ATR, ADX/DMI, OBV, CCI (all settings editable)
- **Drawing tools** — trend line, horizontal line, Fibonacci retracement, long/short risk-reward with position size from your ₹ risk per trade, text notes (saved per symbol)
- **Multi-chart layouts** — 1, 2, 3, 4, 6 or 8 charts with linked crosshair and optional same symbol / interval
- **Bar replay** — hide future candles and step or play at 0.5×–10×
- **Watchlists** — several lists, 5 colour flags, live LTP and % change, sort
- **Price alerts** — notification + sound when a price is reached (while the app is open)
- **Snapshots** — PNG of the chart with indicators (share sheet on Android, Save dialog on Windows)
- **Data** — Yahoo Finance by default (free, can be delayed); connect your **Angel One SmartAPI** key for live NSE/BSE prices
- Dark / light theme, large text option, keyboard shortcuts (Ctrl+K search, 1–8 intervals, R replay, A alert)

## Angel One live data (optional)

1. Create a SmartAPI app at smartapi.angelone.in and copy its API key.
2. In SRK Charts → ⚙️ Settings, paste the key and your client code, then enter your PIN and the 6-digit TOTP from your authenticator app → **Connect Angel One**.
3. The session lasts until midnight. The key and client code stay on your device; the PIN isn't saved.

## Layout

```
www/                  the app — same files on every platform
  js/data.js          Yahoo + Angel One data, symbols, intervals
  js/indicators.js    indicator maths
  js/app.js           charts, layouts, drawings, replay, watchlists, alerts
  vendor/             TradingView Lightweight Charts 4.2.3
electron/             Windows 11 wrapper
hatchable/api/        data proxy used by the web dashboard
capacitor.config.json Android wrapper settings
.github/workflows/    builds the APK and the Windows installer on every push
```
