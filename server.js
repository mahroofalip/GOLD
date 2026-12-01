const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const PORT = 3030;
const ROOT = __dirname;
const DATA = { symbol: 'XAUUSD.vxc', quote: null, frames: {}, receivedAt: 0 };

function send(res, status, body, type='application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 2_000_000) reject(new Error('Payload too large')); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function validBar(b) {
  return b && Number.isFinite(Number(b.time)) && ['open','high','low','close'].every(k => Number.isFinite(Number(b[k])));
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/api/state') {
    const age = DATA.receivedAt ? Math.max(0, Math.round((Date.now()-DATA.receivedAt)/1000)) : null;
    const stale = age === null || age > 25;
    return send(res, 200, {
      symbol: DATA.symbol, quote: DATA.quote, frames: DATA.frames,
      receivedAt: DATA.receivedAt || null, ageSeconds: age,
      status: stale ? (age === null ? 'WAITING' : 'STALE') : 'LIVE'
    });
  }
  if (req.method === 'POST' && url.pathname === '/api/market/ingest') {
    try {
      const body = await readBody(req);
      if (body.symbol !== 'XAUUSD.vxc') return send(res, 400, { ok:false, error:'This Gold-only build accepts XAUUSD.vxc.' });
      const quote = body.quote || {};
      if (!Number.isFinite(Number(quote.bid)) || !Number.isFinite(Number(quote.ask)) || Number(quote.bid) <= 0 || Number(quote.ask) <= 0) {
        return send(res, 400, { ok:false, error:'Valid bid and ask are required.' });
      }
      const frames = {};
      for (const tf of ['M1','M5','M15','M30','H1','H4']) {
        const arr = Array.isArray(body.frames?.[tf]) ? body.frames[tf] : [];
        frames[tf] = arr.filter(validBar).slice(-500).map(b => ({
          time:Number(b.time), open:Number(b.open), high:Number(b.high),
          low:Number(b.low), close:Number(b.close), volume:Number(b.volume || 0)
        }));
      }
      DATA.symbol = body.symbol;
      DATA.quote = { bid:Number(quote.bid), ask:Number(quote.ask), spreadPoints:Number(quote.spreadPoints || 0), digits:Number(quote.digits || 2) };
      DATA.frames = frames;
      DATA.receivedAt = Date.now();
      return send(res, 200, { ok:true, receivedAt:DATA.receivedAt });
    } catch (e) { return send(res, 400, { ok:false, error:e.message }); }
  }
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname.startsWith('/'))) {
    const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const full = path.resolve(ROOT, 'public', requested);
    if (!full.startsWith(path.resolve(ROOT, 'public') + path.sep) && full !== path.resolve(ROOT,'public','index.html')) {
      return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    }
    fs.readFile(full, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      const ext = path.extname(full);
      const type = ext === '.css' ? 'text/css; charset=utf-8' : ext === '.js' ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8';
      send(res, 200, data.toString(), type);
    });
    return;
  }
  send(res, 404, { ok:false, error:'Not found' });
});
server.listen(PORT, HOST, () => console.log(`Aurum Gold Desk running at http://${HOST}:${PORT}`));
