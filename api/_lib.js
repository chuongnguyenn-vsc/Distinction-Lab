// Shared helpers for the careers API (Vercel Node functions, CommonJS, no dependencies).
// Storage: Upstash Redis REST (Vercel "Upstash Redis"/KV integration sets these env vars).
const crypto = require('crypto');

function kvConfig() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
  };
}
function configured() { const c = kvConfig(); return !!(c.url && c.token); }

async function cmd(...args) {
  const c = kvConfig();
  const r = await fetch(c.url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

function send(res, status, body, noStore) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', noStore ? 'no-store' : 'public, s-maxage=30, stale-while-revalidate=120');
  res.end(JSON.stringify(body));
}

function sha(s) { return crypto.createHash('sha256').update(String(s)).digest(); }

// Returns 'ok' | 'unset' | 'bad'
function adminState(req) {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return 'unset';
  const given = req.headers['x-admin-key'] || '';
  return crypto.timingSafeEqual(sha(given), sha(pw)) ? 'ok' : 'bad';
}

// Guard for admin routes. Returns true when the request may continue.
function requireAdmin(req, res) {
  const st = adminState(req);
  if (st === 'unset') { send(res, 503, { error: 'ADMIN_PASSWORD is not set in Vercel yet.' }, true); return false; }
  if (st === 'bad') { send(res, 401, { error: 'Wrong password.' }, true); return false; }
  if (!configured()) { send(res, 503, { error: 'Storage is not connected yet (Upstash Redis).', configured: false }, true); return false; }
  return true;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return await new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

module.exports = { configured, cmd, send, requireAdmin, adminState, readBody, clean };
