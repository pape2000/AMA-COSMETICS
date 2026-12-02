/* Registre des stocks AMAÏ : un seul document, modifié uniquement par écriture conditionnelle (ETag / ifMatch).
   Deux écritures concurrentes ne peuvent pas réussir sur la même version : la seconde relit et recalcule.
   - stock      : { clé: quantité }  (clé = id produit, ou « id|combinaison » pour les produits à variantes)
   - commandes  : { référence: { lignes:[{cle,q}], t, etat:'validee'|'liberee'|'annulee', jeton } }
   Une référence de commande ne décrémente le stock qu'une fois ; une annulation ne le restaure qu'une fois. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const LOCAL = process.env.AMAI_LOCAL_STORE;
const KEY = 'amai/stock/registre.json';
const MAX_CMD = 3000;
let _blob = null; const B = () => _blob || (_blob = require('@vercel/blob'));
const actif = () => !!(process.env.BLOB_READ_WRITE_TOKEN || LOCAL);
class Conflit extends Error {}

async function lire() {
  if (LOCAL) {
    const f = path.join(LOCAL, KEY); if (!fs.existsSync(f)) return { doc: null, etag: null };
    const t = fs.readFileSync(f, 'utf8'); return { doc: JSON.parse(t), etag: crypto.createHash('sha1').update(t).digest('hex') };
  }
  const r = await B().get(KEY, { access: 'public', useCache: false });
  if (!r || !r.stream) return { doc: null, etag: null };
  const t = await new Response(r.stream).text();
  return { doc: JSON.parse(t), etag: r.blob.etag };
}
async function ecrire(doc, etag) {
  const body = JSON.stringify(doc);
  if (LOCAL) { /* même garantie que l'ETag : écriture refusée si le document a changé depuis la lecture */
    const f = path.join(LOCAL, KEY); fs.mkdirSync(path.dirname(f), { recursive: true });
    const cur = fs.existsSync(f) ? crypto.createHash('sha1').update(fs.readFileSync(f, 'utf8')).digest('hex') : null;
    if (cur !== etag) throw new Conflit(); fs.writeFileSync(f, body); return;
  }
  try {
    await B().put(KEY, body, { access: 'public', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) });
  } catch (e) {
    if (e && (e.name === 'BlobPreconditionFailedError' || /precondition|already exists|412|409/i.test(String(e.message || e)))) throw new Conflit();
    throw e;
  }
}
/* transaction : relit et recalcule tant qu'une autre écriture est passée entre-temps */
async function transaction(fn) {
  for (let i = 0; i < 12; i++) {
    const { doc, etag } = await lire();
    const d = doc || { v: 1, stock: {}, commandes: {} };
    const r = await fn(d);
    if (!r || r.ecrire === false) return r ? r.resultat : null;
    d.maj = Date.now();
    const ids = Object.keys(d.commandes); if (ids.length > MAX_CMD) ids.sort((a, b) => d.commandes[a].t - d.commandes[b].t).slice(0, ids.length - MAX_CMD).forEach(k => delete d.commandes[k]);
    try { await ecrire(d, etag); return r.resultat; }
    catch (e) { if (!(e instanceof Conflit)) throw e; await new Promise(ok => setTimeout(ok, 20 + Math.random() * 60 * (i + 1))); }
  }
  throw new Error('Registre des stocks trop sollicité, réessayez.');
}
module.exports = { actif, lire, transaction };
