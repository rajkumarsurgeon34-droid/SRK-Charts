// Web only: where the data proxy lives (the Android and Windows apps fetch data directly).
window.SRK_PROXY = location.hostname === "localhost" || location.hostname.endsWith("hatchable.site") ? "/api/proxy" : "https://srk-charts.hatchable.site/api/proxy";
