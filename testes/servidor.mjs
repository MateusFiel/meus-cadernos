// Servidor local que imita o GitHub Pages (/meus-cadernos/).  Uso: node servidor.mjs [porta]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** `trocar(caminho, texto)` permite aos testes simular uma versão nova publicada. */
export async function servir(porta = 0, trocar = null) {
  const pedidos = [];
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x');
    pedidos.push(u.pathname);
    let p = decodeURIComponent(u.pathname);
    if (!p.startsWith('/meus-cadernos/')) return r.writeHead(404).end();
    p = p.slice(15) || 'index.html';
    const arq = path.join(RAIZ, p);
    if (!arq.startsWith(RAIZ)) return r.writeHead(403).end();
    try {
      let c = await fs.readFile(arq);
      if (trocar) c = trocar(p, c);
      r.writeHead(200, { 'content-type': TIPOS[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(c);
    } catch { r.writeHead(404).end(); }
  });
  await new Promise(ok => s.listen(porta, '127.0.0.1', ok));
  return { porta: s.address().port, url: `http://127.0.0.1:${s.address().port}/meus-cadernos/`, pedidos, parar: () => new Promise(ok => { s.closeAllConnections(); s.close(ok); }) };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) console.log((await servir(+process.argv[2] || 8080)).url);
