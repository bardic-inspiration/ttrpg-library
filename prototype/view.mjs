// Serves the prototype at http://localhost:4321/. The page is written as an
// artifact body (no <html> or <head>), so this wraps it in a document first.
// Run `python3 prototype/extract.py` once before, to write prototype/data/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>';
const types = { '.json': 'application/json', '.html': 'text/html; charset=utf-8' };
const port = Number(process.env.PORT) || 4321;

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/' || url === '/index.html') {
    res.setHeader('content-type', types['.html']);
    res.end(head + fs.readFileSync(path.join(here, 'index.html'), 'utf8') + '</body></html>');
    return;
  }
  const file = path.join(here, url);
  if (!file.startsWith(path.join(here, 'data')) || !fs.existsSync(file)) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Prototype at http://localhost:${port}/`));
