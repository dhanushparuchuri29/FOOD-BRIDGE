// FoodBridge server. Run "npm start". Uses only what comes with Node.js.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const openDb = require('./db.js'), routes = require('./api.js');
const { seed, refreshDemo } = require('./seed.js');
const { fingerprint } = require('./auth.js');
const { fail } = require('./rules.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https://images.unsplash.com data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const table = Object.entries(routes).map(([key, run]) => {
  const [method, url] = key.split(' ');
  return { method, run, match: new RegExp(`^${url.replace(':id', '(?<id>\\d{1,12})')}$`) };
});

const readBody = (req) => new Promise((resolve, reject) => {
  let size = 0; const parts = [];
  req.on('data', (c) => { size += c.length; if (size > 600e3) { reject(fail('That is too large to send.', 413)); req.pause(); } else parts.push(c); });
  req.on('end', () => { try { const b = JSON.parse(Buffer.concat(parts).toString() || '{}'); if (!b || typeof b !== 'object') throw 0; resolve(b); } catch { reject(fail('Bad request.')); } });
  req.on('error', reject);
});

function createServer(db) {
  const session = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?');
  return http.createServer(async (req, res) => {
    const send = (status, data, extra = {}) => { res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(data)); };
    try {
      const url = new URL(req.url, 'http://x').pathname;
      if (url.startsWith('/api/')) {
        const route = table.find((r) => r.method === req.method && r.match.test(url));
        if (!route) throw fail('Not found.', 404);
        // Changes must come from this website, sent as JSON. This stops other sites acting for a logged-in user.
        if (req.method === 'POST') {
          const origin = req.headers.origin;
          if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) || !/^application\/json/.test(req.headers['content-type'] || '')) throw fail('Request refused.', 403);
        }
        const token = /(?:^|;\s*)fb_session=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
        const me = token ? session.get(fingerprint(token), Date.now()) : undefined;
        const body = req.method === 'POST' ? await readBody(req) : {};
        const { token: fresh, ...out } = route.run({ db, me, token, body, params: route.match.exec(url).groups || {} });
        return send(200, out, fresh === undefined ? {} : { 'Set-Cookie': `fb_session=${fresh}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${fresh ? 604800 : 0}` });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw fail('Not found.', 404);
      let name; try { name = decodeURIComponent(url); } catch { throw fail('Not found.', 404); }
      const file = path.join(PUBLIC, name === '/' ? 'index.html' : name);
      if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404, { ...HEADERS, 'Content-Type': 'text/plain' }); return res.end('Page not found'); }
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(file));
    } catch (e) {
      if (!e.status) console.error(e);
      send(e.status || 500, { error: e.status ? e.message : 'Something went wrong. Try again.' });
    }
  });
}

if (require.main === module) {
  const db = openDb(process.env.DB || path.join(__dirname, '..', 'data', 'foodbridge.db'));
  seed(db); refreshDemo(db); setInterval(() => refreshDemo(db), 60e3).unref();
  const wifi = process.argv.includes('--wifi'), port = Number(process.env.PORT) || 4173;
  const server = createServer(db);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Close the other FoodBridge window first.` : e); process.exit(1); });
  server.listen(port, wifi ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`FoodBridge is running at http://localhost:${port}`);
    if (wifi) {
      for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`On a phone on the same Wi-Fi: http://${a.address}:${port}`);
      console.log('Anyone on this Wi-Fi can open it and use the demo accounts. Stop it when you finish.');
    }
  });
}

module.exports = { createServer };
