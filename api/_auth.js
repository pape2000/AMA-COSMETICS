/* Accès au gestionnaire : code vérifié côté serveur (variable ADMIN_CODE), session signée (cookie HttpOnly). */
const crypto = require('crypto');
const COOKIE = 'amai_admin', DUREE = 12 * 3600;
const secret = () => process.env.SESSION_SECRET || '';
const sign = v => crypto.createHmac('sha256', secret()).update(v).digest('base64url');
function codeOK(code) {
  const ref = process.env.ADMIN_CODE || ''; if (!ref || !secret()) return false;
  const a = crypto.createHash('sha256').update(String(code || '').trim()).digest(), b = crypto.createHash('sha256').update(ref).digest();
  return crypto.timingSafeEqual(a, b);
}
function token() { const exp = String(Math.floor(Date.now() / 1000) + DUREE); return `${exp}.${sign(exp)}`; }
function cookies(req) { return Object.fromEntries(String(req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))])); }
function isAdmin(req) {
  if (!secret()) return false;
  const t = cookies(req)[COOKIE]; if (!t) return false; const [exp, sig] = t.split('.'); if (!exp || !sig) return false;
  const good = sign(exp); if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  return Number(exp) > Date.now() / 1000;
}
const setCookie = res => res.setHeader('Set-Cookie', `${COOKIE}=${token()}; Path=/; Max-Age=${DUREE}; HttpOnly; Secure; SameSite=Strict`);
const clearCookie = res => res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`);
async function readBody(req, max = 6e6) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return req.body;
  return new Promise((ok, ko) => { let n = 0; const ch = []; req.on('data', c => { n += c.length; if (n > max) { ko(new Error('trop gros')); req.destroy(); } else ch.push(c); }); req.on('end', () => ok(Buffer.concat(ch).toString('utf8'))); req.on('error', ko); });
}
const json = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
module.exports = { codeOK, isAdmin, setCookie, clearCookie, readBody, json };
