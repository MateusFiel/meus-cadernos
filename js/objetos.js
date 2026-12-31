// Objetos da folha: descobrir o que foi tocado e as alças de mover, esticar e apontar.
import { limitar } from './base.js';
import { forma, distancia } from './tracos.js';
import { pontosDaFigura } from './figuras.js';

/** Figura (ou linha feita segurando a caneta): a pressão é igual do começo ao fim, o que nunca acontece na escrita com a Pencil. */
export function ehFigura(s) {
  const { p } = s;
  if (s.t !== 'pen' || p.length < 6) return false;
  for (let i = 5; i < p.length; i += 3) if (p[i] !== p[2]) return false;
  return true;
}

/** Linha e setas são ajustadas pelas duas pontas. Devolve o nome da figura, ou null se for de outro tipo. */
export function figuraDePontas(s) {
  if (!ehFigura(s)) return null;
  const { p } = s, [x0, y0] = p, x1 = p.at(-3), y1 = p.at(-2);
  if (Math.hypot(x1 - x0, y1 - y0) < 2) return null;
  let reta = true;
  for (let i = 3; i < p.length && reta; i += 3) reta = distancia(p[i], p[i + 1], x0, y0, x1, y1) < 1;
  if (reta) return 'linha';
  return ['seta', 'dupla', 'cotovelo'].find(nome => {
    const q = pontosDaFigura(nome, x0, y0, x1, y1);
    return q.length === p.length && q.every((v, i) => i % 3 === 2 || Math.abs(v - p[i]) < 1.5);
  }) || null;
}
/** A mesma linha ou seta com outra ponta; a cabeça da seta não deforma. */
export const comPontas = (s, nome, a, b) => ({ ...s, p: pontosDaFigura(nome, ...a, ...b).map((v, i) => i % 3 === 2 ? s.p[2] : v) });

/* ---------- O que está neste ponto ---------- */
function encosta(s, x, y, tol) {
  const b = forma(s).b, { p } = s, n = p.length / 3, r = tol + s.w / 3;
  if (x < b[0] - r || x > b[2] + r || y < b[1] - r || y > b[3] + r) return false;
  if (n === 1) return Math.hypot(p[0] - x, p[1] - y) < r;
  for (let i = 1; i < n; i++) if (distancia(x, y, p[i * 3 - 3], p[i * 3 - 2], p[i * 3], p[i * 3 + 1]) < r) return true;
  return false;
}
/** O ponto está cercado pelo traço? É o que permite tocar no meio de um retângulo, de uma tabela ou de um círculo. */
function cerca(s, x, y) {
  const b = forma(s).b, { p } = s;
  if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
  let e = false, d = false, c = false, f = false;
  for (let i = 3; i < p.length; i += 3) {
    const [ax, ay, , bx, by] = p.slice(i - 3, i + 2);
    if ((ay > y) !== (by > y)) { if (ax + (y - ay) * (bx - ax) / (by - ay) < x) e = true; else d = true; }
    if ((ax > x) !== (bx > x)) { if (ay + (x - ax) * (by - ay) / (bx - ax) < y) c = true; else f = true; }
  }
  return e && d && c && f;
}
/** Junta as letras vizinhas na mesma linha, para o toque pegar a palavra e não um traço solto. */
function palavra(tracos, s) {
  const b0 = forma(s).b, meio = (b0[1] + b0[3]) / 2, faixa = Math.max(26, (b0[3] - b0[1]) / 2 + 8), set = new Set([s]), fila = [b0];
  const perto = tracos.filter(t => { const b = forma(t).b; return t !== s && t.t === s.t && t.n === s.n && !ehFigura(t) && Math.abs((b[1] + b[3]) / 2 - meio) < faixa; });
  while (fila.length) {
    const a = fila.pop();
    for (const t of perto) if (!set.has(t)) { const b = forma(t).b; if (b[0] < a[2] + 13 && b[2] > a[0] - 13) { set.add(t); fila.push(b); } }
  }
  return set;
}
const naNota = (n, x, y) => x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h;
/** Objeto no ponto: {nota: id} ou {set: traços}. `tol` é a folga do toque, em unidades da folha. */
export function objetoEm(pg, x, y, tol) {
  const nota = [...(pg.notas || [])].reverse().find(n => naNota(n, x, y));
  const visiveis = pg.strokes.filter(s => nota ? s.n === 'topo' : s.n === 'topo' || !s.n).reverse();
  let s = visiveis.find(t => t.t === 'pen' && encosta(t, x, y, nota ? tol / 2 : tol));
  if (!s && nota) return { nota: nota.id };
  if (!s) {                                                              // dentro de uma figura: vale a menor que cerca o ponto
    const area = t => { const b = forma(t).b; return (b[2] - b[0]) * (b[3] - b[1]); };
    s = visiveis.filter(t => t.t === 'pen' && cerca(t, x, y)).sort((a, b) => area(a) - area(b))[0] || visiveis.find(t => t.t === 'hl' && encosta(t, x, y, tol));
  }
  if (!s) return null;
  return { set: ehFigura(s) ? new Set([s]) : palavra(visiveis, s) };
}

/* ---------- Alças ---------- */
/** Alças de uma caixa: cantos sempre; lados só quando há espaço na tela. */
export function alcasDe([x0, y0, x1, y1], escala) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, r = [['nw', x0, y0], ['ne', x1, y0], ['sw', x0, y1], ['se', x1, y1]];
  if ((x1 - x0) * escala > 84) r.push(['n', mx, y0], ['s', mx, y1]);
  if ((y1 - y0) * escala > 84) r.push(['w', x0, my], ['e', x1, my]);
  return r;
}
/** Alça mais próxima do ponto. Dentro da caixa a área é menor, para sobrar meio por onde arrastar objetos pequenos. */
export function alcaEm(alcas, x, y, raio, [x0, y0, x1, y1]) {
  let melhor = null, d0 = 1e9;
  const dentro = x > x0 && x < x1 && y > y0 && y < y1, max = dentro ? Math.min(raio, Math.max(4, Math.min(x1 - x0, y1 - y0) / 4)) : raio;
  for (const [id, ax, ay] of alcas) { const d = Math.hypot(x - ax, y - ay); if (d < max && d < d0) { d0 = d; melhor = id; } }
  return melhor;
}
/** Caixa nova depois de puxar a alça `id` por (dx, dy). `livre` deixa largura e altura mudarem separadas nos cantos. */
export function esticar([x0, y0, x1, y1], id, dx, dy, livre, [mw, mh] = [12, 12], encaixa = false) {
  const w = x1 - x0, h = y1 - y0, sx = id.includes('e') ? 1 : id.includes('w') ? -1 : 0, sy = id.includes('s') ? 1 : id.includes('n') ? -1 : 0;
  let kx = 1 + dx * sx / w, ky = 1 + dy * sy / h;
  const minX = Math.min(1, mw / w), minY = Math.min(1, mh / h);
  if (sx && sy && !livre) kx = ky = limitar(1 + (dx * sx * w + dy * sy * h) / (w * w + h * h), Math.max(minX, minY), 12);
  else {
    kx = limitar(kx, minX, Math.max(1, 1400 / w)); ky = limitar(ky, minY, Math.max(1, 1800 / h));
    if (encaixa && sx && sy && Math.abs(kx / ky - 1) < .06) kx = ky = Math.sqrt(kx * ky);      // quase proporcional: círculo continua círculo
  }
  const nw = w * kx, nh = h * ky;
  return [sx < 0 ? x1 - nw : x0, sy < 0 ? y1 - nh : y0, sx < 0 ? x1 : x0 + nw, sy < 0 ? y1 : y0 + nh];
}
