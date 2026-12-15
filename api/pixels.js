/* Pixels Meta gérés depuis le gestionnaire (rubrique « Pixels & suivi publicitaire »).
   GET  /api/pixels          public : identifiants des pixels ACTIFS, lus par la boutique à chaque visite
   GET  /api/pixels?tous=1   gestionnaire connecté : liste complète (nom, identifiant, état)
   POST /api/pixels          gestionnaire connecté : enregistre la liste complète { pixels: [...] }
   Tant qu'aucune liste n'a été enregistrée (ou sans stockage en ligne), le pixel AMAI COSMETICS reste actif par défaut. */
const S = require('./_store'), { isAdmin, readBody, json } = require('./_auth');
const PREFIX = 'amai/pixels/';
const DEFAUT = [{ id: 'px-amai-cosmetics', nom: 'AMAI COSMETICS', pixelId: '1689366312562752', actif: true }];
const MAX = 20;
const stockage = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.AMAI_LOCAL_STORE);

function valider(liste) {
  if (!Array.isArray(liste)) return 'Liste invalide.';
  if (liste.length > MAX) return `${MAX} pixels au maximum.`;
  const vus = new Set(), ids = new Set();
  for (const p of liste) {
    if (!p || typeof p !== 'object') return 'Pixel invalide.';
    const nom = String(p.nom || '').trim(), pid = String(p.pixelId || '').trim();
    if (!nom || nom.length > 60) return 'Chaque pixel doit avoir un nom (60 caractères au maximum).';
    if (!/^\d{6,20}$/.test(pid)) return `Identifiant invalide pour « ${nom} » : uniquement des chiffres (6 à 20).`;
    if (vus.has(pid)) return `L'identifiant ${pid} est enregistré deux fois.`;
    if (!p.id || typeof p.id !== 'string' || p.id.length > 60 || ids.has(p.id)) return 'Identifiant interne invalide.';
    vus.add(pid); ids.add(p.id);
  }
  return '';
}
const propre = liste => liste.map(p => ({ id: p.id, nom: String(p.nom).trim().replace(/\s+/g, ' '), pixelId: String(p.pixelId).trim(), actif: p.actif !== false, modifie: Number(p.modifie) || Date.now() }));

let memo = null; /* petite mémoire de 15 s par instance : évite de relire le stockage à chaque visite */
async function lire(frais) {
  if (!stockage()) return { pixels: DEFAUT, enregistre: false, version: 0 };
  if (!frais && memo && Date.now() - memo.t < 15000) return memo.d;
  const d = await lireStockage(); memo = { t: Date.now(), d }; return d;
}
async function lireStockage() {
  const { data } = await S.latestJSON(PREFIX);
  return data && Array.isArray(data.pixels) ? { pixels: data.pixels, enregistre: true, version: data.version || 0 } : { pixels: DEFAUT, enregistre: false, version: 0 };
}

module.exports = async (req, res) => {
  if (!stockage()) { res.setHeader('X-Amai-Stockage', 'off'); res.setHeader('Access-Control-Expose-Headers', 'X-Amai-Stockage'); }
  try {
    const tous = /[?&]tous=1/.test(req.url || '');
    if (req.method === 'GET' && !tous) {
      const { pixels, version } = await lire();
      res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=60'); /* une modification s'applique en moins d'une minute */
      return res.end(JSON.stringify({ pixels: pixels.filter(p => p.actif !== false).map(p => p.pixelId), version }));
    }
    if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée : reconnectez-vous au gestionnaire.' });
    if (req.method === 'GET') { const d = await lire(true); return json(res, 200, { ...d, stockage: stockage() ? 'on' : 'off' }); }
    if (req.method === 'POST') {
      if (!stockage()) return json(res, 503, { erreur: 'stockage', message: 'Stockage en ligne (Vercel Blob) pas encore activé : les pixels ne peuvent pas être enregistrés sur le serveur.' });
      const raw = await readBody(req, 50000); const b = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
      const e = valider(b.pixels); if (e) return json(res, 400, { erreur: e });
      const doc = { pixels: propre(b.pixels), version: Date.now() };
      await S.putJSON(PREFIX, doc); memo = { t: Date.now(), d: { pixels: doc.pixels, enregistre: true, version: doc.version } };
      const { all } = await S.latestJSON(PREFIX); await S.remove(all.slice(5)).catch(() => {}); /* 5 dernières versions conservées */
      return json(res, 200, { ...doc, enregistre: true, stockage: 'on' });
    }
    res.statusCode = 405; res.end();
  } catch (e) { console.error('[AMAÏ pixels]', e); json(res, 500, { erreur: 'Pixels indisponibles pour le moment.' }); }
};
