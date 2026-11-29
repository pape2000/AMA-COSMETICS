/* Stockage AMAÏ : Vercel Blob en production ; dossier local pour les tests (AMAI_LOCAL_STORE). */
const fs = require('fs'), path = require('path');
const LOCAL = process.env.AMAI_LOCAL_STORE;
let _blob = null; const B = () => _blob || (_blob = require('@vercel/blob')); /* chargé seulement quand le stockage est utilisé */
async function putJSON(prefix, obj) {
  const name = `${prefix}${Date.now()}.json`, body = JSON.stringify(obj);
  if (LOCAL) { const f = path.join(LOCAL, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); return { url: 'local:' + name }; }
  return B().put(name, body, { access: 'public', addRandomSuffix: true, contentType: 'application/json', cacheControlMaxAge: 60 });
}
async function list(prefix) {
  if (LOCAL) { const dir = path.posix.dirname(prefix + 'x') + '/', base = prefix.slice(dir.length), d = path.join(LOCAL, dir); if (!fs.existsSync(d)) return []; return fs.readdirSync(d).filter(n => n.startsWith(base)).map(n => ({ pathname: dir + n, url: 'local:' + dir + n, uploadedAt: new Date(fs.statSync(path.join(d, n)).mtimeMs + Number(n.replace(/\D/g, '').slice(-13)) / 1e9) })); }
  const out = []; let cursor;
  do { const r = await B().list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor);
  return out;
}
async function latestJSON(prefix) {
  const all = (await list(prefix)).sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  if (!all.length) return { data: null, all };
  const u = all[0].url;
  const data = LOCAL ? JSON.parse(fs.readFileSync(path.join(LOCAL, u.slice(6)), 'utf8')) : await (await fetch(u, { cache: 'no-store' })).json();
  return { data, all };
}
async function remove(items) {
  if (!items.length) return;
  if (LOCAL) { items.forEach(i => { try { fs.unlinkSync(path.join(LOCAL, i.url.slice(6))); } catch (e) {} }); return; }
  await B().del(items.map(i => i.url));
}
async function putPhoto(name, buf, type) {
  if (LOCAL) { const f = path.join(LOCAL, 'amai/photos', name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); return { url: (process.env.AMAI_LOCAL_PHOTO_BASE || 'https://local.test/') + 'amai/photos/' + name }; }
  return B().put('amai/photos/' + name, buf, { access: 'public', addRandomSuffix: true, contentType: type, cacheControlMaxAge: 31536000 });
}
module.exports = { putJSON, latestJSON, remove, putPhoto };
