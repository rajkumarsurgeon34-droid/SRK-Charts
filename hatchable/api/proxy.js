// SRK Charts — data proxy for the web dashboard.
// Browsers can't call Yahoo Finance or Angel One directly (CORS), so the page sends the
// request here and we forward it. Only these two hosts are allowed.
export const access = 'public';
export const methods = ['POST', 'OPTIONS'];

const ALLOWED = [
  /^https:\/\/query[12]\.finance\.yahoo\.com\/(v8\/finance\/chart\/|v1\/finance\/search\?)/,
  /^https:\/\/apiconnect\.angelone\.in\/rest\//,
];
const PASS_HEADERS = ['accept', 'content-type', 'user-agent', 'authorization', 'x-usertype', 'x-sourceid', 'x-clientlocalip', 'x-clientpublicip', 'x-macaddress', 'x-privatekey'];

export default async function (req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).send('');

  const { url, method = 'GET', headers = {}, body } = req.body || {};
  if (typeof url !== 'string' || !ALLOWED.some((r) => r.test(url))) return res.status(400).json({ error: 'URL not allowed' });
  if (!['GET', 'POST'].includes(method)) return res.status(400).json({ error: 'Method not allowed' });

  const out = {};
  for (const [k, v] of Object.entries(headers || {})) if (PASS_HEADERS.includes(k.toLowerCase()) && typeof v === 'string') out[k] = v;
  if (/finance\.yahoo\.com/.test(url)) out['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

  try {
    const r = await fetch(url, { method, headers: out, body: method === 'POST' ? body : undefined, timeout_ms: 20000 });
    const text = await r.text();
    return res.json({ status: r.status, text });
  } catch (e) {
    console.error('proxy upstream failed', { host: new URL(url).host, msg: String(e && e.message).slice(0, 120) });
    return res.status(502).json({ error: 'Market data service unavailable' });
  }
}
