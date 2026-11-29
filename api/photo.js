/* Nouvelle photo depuis le gestionnaire → adresse https publique (utilisée par la boutique et les e-mails). */
const S = require('./_store'), { isAdmin, readBody, json } = require('./_auth');
module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.AMAI_LOCAL_STORE) return json(res, 503, { erreur: 'Stockage en ligne (Vercel Blob) pas encore activé.' });
  if (!isAdmin(req)) return json(res, 401, { erreur: 'Session expirée : reconnectez-vous au gestionnaire.' });
  try {
    const raw = await readBody(req); const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b && b.dataUrl || ''); if (!m) return json(res, 400, { erreur: 'Image invalide.' });
    const buf = Buffer.from(m[3], 'base64'); if (buf.length > 4e6) return json(res, 413, { erreur: 'Image trop lourde.' });
    const name = String(b.nom || 'photo').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]);
    const r = await S.putPhoto(name, buf, m[1]);
    return json(res, 200, { url: r.url });
  } catch (e) { console.error('[AMAÏ photo]', e); json(res, 500, { erreur: 'Envoi de la photo impossible.' }); }
};
