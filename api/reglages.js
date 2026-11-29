/* Réglages privés du gestionnaire (échéance de paiement…) : jamais exposés à la boutique. */
const S = require('./_store'), { isAdmin, readBody, json } = require('./_auth');
const PREFIX = 'amai/prive/reglages-';
module.exports = async (req, res) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.AMAI_LOCAL_STORE) return json(res, 503, { erreur: 'Stockage en ligne (Vercel Blob) pas encore activé.' });
  if (!isAdmin(req)) return json(res, 401, { erreur: 'Non autorisé.' });
  try {
    if (req.method === 'GET') { const { data } = await S.latestJSON(PREFIX); return json(res, 200, data || {}); }
    if (req.method === 'POST') {
      const raw = await readBody(req, 20000); const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const { data } = await S.latestJSON(PREFIX); const next = { ...(data || {}), ...b, version: Date.now() };
      await S.putJSON(PREFIX, next); const { all } = await S.latestJSON(PREFIX); await S.remove(all.slice(3)).catch(() => {});
      return json(res, 200, next);
    }
    res.statusCode = 405; res.end();
  } catch (e) { console.error('[AMAÏ reglages]', e); json(res, 500, { erreur: 'Indisponible.' }); }
};
