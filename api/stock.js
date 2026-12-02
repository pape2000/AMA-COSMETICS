/* Stocks : GET public (boutique, toujours à jour) ; POST réservé au gestionnaire connecté.
   POST { init: {clé: qté} }  ajoute uniquement les clés absentes (première mise en ligne)
   POST { set:  {clé: qté} }  fixe les quantités indiquées (modification dans le gestionnaire) */
const ST = require('./_stock'), { isAdmin, readBody, json } = require('./_auth');
const qte = v => Number.isInteger(v) && v >= 0 && v <= 100000;
const cleOK = k => typeof k === 'string' && k.length > 0 && k.length <= 200;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!ST.actif()) { res.setHeader('X-Amai-Stockage', 'off'); res.setHeader('Access-Control-Expose-Headers', 'X-Amai-Stockage'); if (req.method === 'GET') { res.statusCode = 204; return res.end(); } return json(res, 503, { erreur: 'stockage' }); }
  try {
    if (req.method === 'GET') { const { doc } = await ST.lire(); return json(res, 200, { stock: (doc && doc.stock) || {}, maj: (doc && doc.maj) || 0 }); }
    if (req.method === 'POST') {
      if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée : reconnectez-vous au gestionnaire.' });
      const raw = await readBody(req), b = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
      const init = b.init || {}, set = b.set || {}, del = Array.isArray(b.retirer) ? b.retirer : [];
      for (const [k, v] of [...Object.entries(init), ...Object.entries(set)]) if (!cleOK(k) || !qte(v)) return json(res, 400, { erreur: `Quantité invalide pour ${k}.` });
      const stock = await ST.transaction(d => {
        let ch = false;
        for (const [k, v] of Object.entries(init)) if (!(k in d.stock)) { d.stock[k] = v; ch = true; }
        for (const [k, v] of Object.entries(set)) if (d.stock[k] !== v) { d.stock[k] = v; ch = true; }
        for (const k of del) if (k in d.stock) { delete d.stock[k]; ch = true; }
        return { ecrire: ch, resultat: d.stock };
      });
      return json(res, 200, { stock });
    }
    res.statusCode = 405; res.end();
  } catch (e) { console.error('[AMAÏ stock]', e); json(res, 500, { erreur: 'Stocks indisponibles pour le moment.' }); }
};
