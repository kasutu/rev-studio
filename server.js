// Serves the studio: a few fixed files, compressed once at start.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const load = (name, type) => {
  const raw = fs.readFileSync(path.join(__dirname, 'public', name));
  return { type, raw, gz: zlib.gzipSync(raw, { level: 9 }), tag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16) + '"' };
};
const index = load('index.html', 'text/html; charset=utf-8');
const files = { '/': index, '/index.html': index, '/engine.js': load('engine.js', 'text/javascript; charset=utf-8'), '/privacy.html': load('privacy.html', 'text/html; charset=utf-8'), '/LICENSE.txt': load('LICENSE.txt', 'text/plain; charset=utf-8') };
for (const n of ['engine-32.wasm', 'engine-24.wasm']) files['/' + n] = load(n, 'application/wasm');                   // lighter engines for slow devices
http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  const f = files[req.url.split('?')[0]];
  if (!f) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  const head = { 'Content-Type': f.type, 'Cache-Control': 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
  if (req.headers['if-none-match']?.includes(f.tag)) { res.writeHead(304, head); return res.end(); }
  const zip = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = zip ? f.gz : f.raw;
  if (zip) head['Content-Encoding'] = 'gzip';
  res.writeHead(200, { ...head, 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}).listen(process.env.PORT || 3000, () => console.log('listening on ' + (process.env.PORT || 3000)));
process.on('SIGTERM', () => process.exit(0));
