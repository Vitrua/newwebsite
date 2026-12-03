const enc = new TextEncoder();

export function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

export function json(data, status, req, env, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(req, env), ...extra },
  });
}

export async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Salted hash of the caller's IP + a purpose, e.g. "vote|42". Never stores the raw IP. */
export async function callerId(req, env, purpose) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  return sha256Hex(`${env.VOTE_SALT || 'dev-salt'}|${purpose}|${ip}`);
}

export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  return crypto.subtle.timingSafeEqual(x, y);
}

export async function isAdmin(req, env) {
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 16) return false;
  const given = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  return safeEqual(given, env.ADMIN_TOKEN);
}

export async function verifyTurnstile(token, req, env) {
  if (!env.TURNSTILE_SECRET) return true; // not configured yet
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  const ip = req.headers.get('CF-Connecting-IP');
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`siteverify ${r.status}`);
    const out = await r.json();
    return out.success === true;
  } catch (e) {
    // the bot check service itself is down: let people through (one vote per round / one cheer per 10 min still apply)
    console.warn('turnstile unavailable', e.message);
    return true;
  }
}

const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytesToB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

/**
 * Verify a Standard Webhooks signature (used by Polar).
 * Secrets starting with "whsec_" are base64 keys; older Polar secrets are used as raw text.
 */
export async function verifyStandardWebhook(secret, headers, body, toleranceSec = 300) {
  const id = headers.get('webhook-id');
  const ts = headers.get('webhook-timestamp');
  const sigs = headers.get('webhook-signature');
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > toleranceSec) return false;
  const keyBytes = secret.startsWith('whsec_') ? b64ToBytes(secret.slice(6)) : enc.encode(secret);
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = bytesToB64(await crypto.subtle.sign('HMAC', key, enc.encode(`${id}.${ts}.${body}`)));
  for (const part of sigs.split(' ')) {
    const [v, sig] = part.split(',');
    if (v === 'v1' && sig && (await safeEqual(sig, expected))) return true;
  }
  return false;
}

/** Remember a webhook id; returns false if we've already seen it (provider retry). */
export async function firstTimeWebhook(db, id) {
  const r = await db.prepare('INSERT OR IGNORE INTO webhook_events (id, received_at) VALUES (?, ?)').bind(id, Date.now()).run();
  return r.meta.changes > 0;
}

export const clean = (s, max) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
