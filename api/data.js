/* Catalogue partagé : GET public (boutique), POST réservé au gestionnaire connecté. */
const S = require('./_store'), { isAdmin, readBody, json } = require('./_auth');
const PREFIX = 'amai/catalogue/';
module.exports = async (req, res) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.AMAI_LOCAL_STORE) {
    /* stockage pas encore activé : la boutique garde son catalogue intégré (204, sans erreur dans la console) ; le gestionnaire le signale */
    res.setHeader('X-Amai-Stockage', 'off'); res.setHeader('Access-Control-Expose-Headers', 'X-Amai-Stockage');
    if (req.method === 'GET') { res.statusCode = 204; return res.end(); }
    return json(res, 503, { erreur: 'stockage', message: 'Stockage en ligne (Vercel Blob) pas encore activé.' });
  }
  try {
    if (req.method === 'GET') {
      const { data } = await S.latestJSON(PREFIX);
      if (!data) { res.statusCode = 204; res.setHeader('Cache-Control', 'no-store'); return res.end(); }
      const v = Number(new URL(req.url, 'http://x').searchParams.get('v') || 0);
      if (v && v >= data.version) { res.statusCode = 204; res.setHeader('Cache-Control', 'no-store'); return res.end(); }
      return json(res, 200, data);
    }
    if (req.method === 'POST') {
      if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée : reconnectez-vous au gestionnaire.' });
      const raw = await readBody(req); const snap = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!snap || !Array.isArray(snap.produits) || !Array.isArray(snap.categories)) return json(res, 400, { erreur: 'Données invalides.' });
      snap.version = Date.now();
      await S.putJSON(PREFIX, snap);
      const { all } = await S.latestJSON(PREFIX); await S.remove(all.slice(10)).catch(() => {}); /* on garde les 10 dernières versions */
      return json(res, 200, { version: snap.version });
    }
    res.statusCode = 405; res.end();
  } catch (e) { console.error('[AMAÏ data]', e); json(res, 500, { erreur: 'Enregistrement impossible pour le moment.' }); }
};
