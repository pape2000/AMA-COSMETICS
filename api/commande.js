/* Commandes et stock (opération atomique sur le registre) :
   POST { id, lignes:[{cle,q}] }            valide la commande : vérifie et décrémente le stock UNE seule fois par référence
   POST { id, liberer:true, jeton }          le client libère sa propre réservation si l'envoi de la commande a échoué
   POST { id, annuler:true }   (gestionnaire) annule une commande validée et remet le stock UNE seule fois
   GET                          (gestionnaire) liste des commandes enregistrées */
const crypto = require('crypto'), ST = require('./_stock'), { isAdmin, readBody, json } = require('./_auth');
const REF = /^AM-[A-Za-z0-9-]{4,40}$/;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!ST.actif()) { res.setHeader('X-Amai-Stockage', 'off'); res.setHeader('Access-Control-Expose-Headers', 'X-Amai-Stockage'); return json(res, 503, { erreur: 'stockage' }); }
  try {
    if (req.method === 'GET') {
      if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée.' });
      const { doc } = await ST.lire(); const c = (doc && doc.commandes) || {};
      return json(res, 200, { commandes: Object.entries(c).map(([id, o]) => ({ id, lignes: o.lignes, t: o.t, etat: o.etat, tAnnul: o.tAnnul || null })).sort((a, b) => b.t - a.t).slice(0, 300) });
    }
    if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
    const raw = await readBody(req), b = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    if (!REF.test(String(b.id || ''))) return json(res, 400, { erreur: 'Référence de commande invalide.' });
    const id = b.id;

    if (b.annuler) {
      if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée : reconnectez-vous au gestionnaire.' });
      const r = await ST.transaction(d => {
        const o = d.commandes[id]; if (!o) return { ecrire: false, resultat: { statut: 404 } };
        if (o.etat !== 'validee') return { ecrire: false, resultat: { statut: 200, deja: true, etat: o.etat } };
        for (const l of o.lignes) if (l.cle in d.stock) d.stock[l.cle] += l.q;
        o.etat = 'annulee'; o.tAnnul = Date.now(); return { resultat: { statut: 200, etat: 'annulee' } };
      });
      return json(res, r.statut, r.statut === 404 ? { erreur: 'Commande introuvable.' } : r);
    }
    if (b.liberer) {
      const r = await ST.transaction(d => {
        const o = d.commandes[id]; if (!o || o.jeton !== String(b.jeton || '')) return { ecrire: false, resultat: { statut: 403 } };
        if (o.etat !== 'validee') return { ecrire: false, resultat: { statut: 200, deja: true } };
        for (const l of o.lignes) if (l.cle in d.stock) d.stock[l.cle] += l.q;
        o.etat = 'liberee'; return { resultat: { statut: 200 } };
      });
      return json(res, r.statut, r.statut === 403 ? { erreur: 'Opération refusée.' } : { ok: true });
    }

    /* validation de la commande */
    const lignes = Array.isArray(b.lignes) ? b.lignes : [];
    if (!lignes.length || lignes.length > 60) return json(res, 400, { erreur: 'Panier vide ou trop grand.' });
    const tot = {};
    for (const l of lignes) { const q = Number(l && l.q); if (typeof (l && l.cle) !== 'string' || !l.cle || l.cle.length > 200 || !Number.isInteger(q) || q < 1 || q > 999) return json(res, 400, { erreur: 'Ligne de commande invalide.' }); tot[l.cle] = (tot[l.cle] || 0) + q; }
    const r = await ST.transaction(d => {
      const o = d.commandes[id];
      if (o && (o.etat === 'validee')) return { ecrire: false, resultat: { statut: 200, ok: true, deja: true, jeton: o.jeton === b.jeton ? o.jeton : undefined, stock: d.stock } };
      if (o && o.etat === 'annulee') return { ecrire: false, resultat: { statut: 409, erreur: 'Cette commande a été annulée.' } };
      if (o && o.etat === 'liberee' && o.jeton !== String(b.jeton || '')) return { ecrire: false, resultat: { statut: 403, erreur: 'Opération refusée.' } };
      const manque = Object.entries(tot).filter(([k, q]) => k in d.stock && d.stock[k] < q).map(([k]) => ({ cle: k, dispo: Math.max(0, d.stock[k]) }));
      if (manque.length) return { ecrire: false, resultat: { statut: 409, erreur: 'stock', manque, stock: d.stock } };
      for (const [k, q] of Object.entries(tot)) if (k in d.stock) d.stock[k] -= q;
      const jeton = (o && o.jeton) || crypto.randomBytes(12).toString('hex');
      d.commandes[id] = { lignes: Object.entries(tot).map(([cle, q]) => ({ cle, q })), t: Date.now(), etat: 'validee', jeton };
      return { resultat: { statut: 200, ok: true, jeton, stock: d.stock } };
    });
    const { statut, ...out } = r; return json(res, statut, out);
  } catch (e) { console.error('[AMAÏ commande]', e); json(res, 500, { erreur: 'La commande n\'a pas pu être vérifiée. Réessayez.' }); }
};
