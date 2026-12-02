/* /gestionnaire : page de connexion (code) puis gestionnaire. Le gestionnaire n'est jamais servi sans session valide. */
const zlib = require('zlib');
const { codeOK, isAdmin, setCookie, clearCookie, readBody } = require('./_auth');
let PAGE = null; const page = () => PAGE || (PAGE = zlib.gunzipSync(Buffer.from(require('./_page.js'), 'base64')).toString('utf8'));
const home = () => '/gestionnaire';
const login = (err) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Gestionnaire — AMAÏ COSMETICS</title><link rel="icon" href="/favicon.ico">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F5F5F5;font-family:Manrope,Helvetica,Arial,sans-serif;color:#111}form{width:min(92vw,380px);background:#fff;border:1px solid #E6E6E6;border-radius:12px;padding:34px 28px;text-align:center}img{height:64px}h1{font:600 13px/1.4 inherit;letter-spacing:.22em;text-transform:uppercase;margin:18px 0 22px;color:#555}label{display:block;text-align:left;font-size:13px;font-weight:600;margin-bottom:8px}input{width:100%;height:50px;border:1px solid #CFCFCF;border-radius:8px;padding:0 14px;font:16px inherit;letter-spacing:.08em}input:focus{outline:2px solid #111;outline-offset:1px}button{width:100%;height:50px;margin-top:16px;border:0;border-radius:8px;background:#111;color:#fff;font:600 14px inherit;letter-spacing:.08em;cursor:pointer}.e{color:#B3261E;font-size:13.5px;margin:12px 0 0;min-height:1.2em}</style></head>
<body><form method="post" action="" autocomplete="off"><img src="/photos/logo.png" alt="AMAÏ COSMETICS"><h1>Gestionnaire</h1><label for="c">Code d'accès</label><input id="c" name="code" type="password" required autofocus inputmode="text" autocapitalize="characters" spellcheck="false"><button type="submit">Entrer</button><p class="e" role="alert">${err ? 'Code incorrect.' : ''}</p></form></body></html>`;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method === 'POST') {
    let code = ''; try { const b = await readBody(req, 4096); code = typeof b === 'object' ? b.code : new URLSearchParams(b).get('code'); } catch (e) {}
    if (codeOK(code)) { setCookie(res); res.statusCode = 303; res.setHeader('Location', home(req)); return res.end(); }
    await new Promise(r => setTimeout(r, 700)); res.statusCode = 401; return res.end(login(true));
  }
  if ((req.query && req.query.sortie !== undefined) || /[?&]sortie/.test(req.url || '')) { clearCookie(res); res.statusCode = 303; res.setHeader('Location', home(req)); return res.end(); }
  if (!isAdmin(req)) { res.statusCode = 200; return res.end(login(false)); }
  res.statusCode = 200; res.end(page());
};
