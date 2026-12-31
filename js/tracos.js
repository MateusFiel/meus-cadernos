// Geometria e desenho dos traços e das folhas.
import { W, H } from './base.js';
import { desenharPapel, desenharNota, desenharAncora } from './modelos.js';

const formas = new WeakMap();
const raio = (w, pr) => w * (.22 + .56 * pr);

// Trecho da tinta: quadrilátero + círculo na ponta.
function trecho(path, ax, ay, ar, bx, by, br) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d > .01) {
    const nx = -(by - ay) / d, ny = (bx - ax) / d;
    path.moveTo(ax + nx * ar, ay + ny * ar); path.lineTo(bx + nx * br, by + ny * br);
    path.lineTo(bx - nx * br, by - ny * br); path.lineTo(ax - nx * ar, ay - ny * ar);
    path.closePath();
  }
  path.moveTo(bx + br, by);
  path.arc(bx, by, br, 0, Math.PI * 2, true);
}

/** Curva suave pelos pontos médios. `de` permite desenhar só o trecho novo. */
export function tinta(path, p, w, de, fim) {
  const n = p.length / 3, P = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  const meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  if (de === 0) { const a = P(0), r = raio(w, a[2]); path.moveTo(a[0] + r, a[1]); path.arc(a[0], a[1], r, 0, Math.PI * 2, true); }
  for (let i = Math.max(1, de); i < n; i++) {
    const c = P(i - 1), b = meio(c, P(i)), a = i === 1 ? c : meio(P(i - 2), c);
    let ax = a[0], ay = a[1], ar = raio(w, a[2]);
    const k = Math.max(1, Math.min(24, Math.ceil((Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1])) / 2.5)));
    for (let j = 1; j <= k; j++) {
      const t = j / k, u = 1 - t, A = u * u, B = 2 * u * t, C = t * t;
      const x = A * a[0] + B * c[0] + C * b[0], y = A * a[1] + B * c[1] + C * b[1], r = raio(w, A * a[2] + B * c[2] + C * b[2]);
      trecho(path, ax, ay, ar, x, y, r);
      ax = x; ay = y; ar = r;
    }
  }
  if (fim && n > 1) { const a = meio(P(n - 2), P(n - 1)), b = P(n - 1); trecho(path, a[0], a[1], raio(w, a[2]), b[0], b[1], raio(w, b[2])); }
}

function plano(path, p) {
  const n = p.length / 3;
  path.moveTo(p[0], p[1]);
  if (n === 1) path.lineTo(p[0] + .1, p[1]);
  for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(p[i * 3], p[i * 3 + 1], (p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 1] + p[i * 3 + 4]) / 2);
  if (n > 1) path.lineTo(p[n * 3 - 3], p[n * 3 - 2]);
}

/** Espaço que a espessura ocupa em volta da linha. */
export const margem = s => (s.t === 'pen' ? raio(s.w, 1) : s.w / 2) + 1;
/** Caminho e limites de um traço, guardados enquanto o traço existir. */
export function forma(s) {
  let g = formas.get(s);
  if (g) return g;
  const path = new Path2D(), p = s.p;
  if (s.t === 'pen') tinta(path, p, s.w, 0, true); else plano(path, p);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < p.length; i += 3) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  const m = margem(s);
  g = { path, b: [x0 - m, y0 - m, x1 + m, y1 + m] };
  formas.set(s, g);
  return g;
}
export const esquecer = s => formas.delete(s);

export function desenharTraco(c, s) {
  const { path } = forma(s);
  if (s.t === 'pen') { c.fillStyle = s.c; c.fill(path); return; }
  c.globalAlpha = .42; c.strokeStyle = s.c; c.lineWidth = s.w; c.lineCap = c.lineJoin = 'round';
  c.stroke(path);
  c.globalAlpha = 1;
}

/** Executa `fn` com o desenho limitado à folha. */
export function naFolha(c, fn) {
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
  fn();
  c.restore();
}

// O marca-texto fica sempre abaixo da tinta.
export function tintas(c, tracos) { for (const t of ['hl', 'pen']) for (const s of tracos) if (s.t === t) desenharTraco(c, s); }

/** Folha completa: tela, miniaturas e exportação. `clip` limita a área; `sem` (traços) e `semNotas` (ids) escondem o que está sendo arrastado. */
export function desenharFolha(c, pg, { clip, sem, semNotas, limpo } = {}) {
  naFolha(c, () => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    desenharPapel(c, pg, limpo);
    // Ordem: traços soltos, cada nota com o que foi escrito nela e, por fim, o que passa por cima das notas.
    const soltos = [], topo = [], nas = new Map((pg.notas || []).map(n => [n.id, []]));
    for (const s of pg.strokes) {
      if (sem?.has(s)) continue;
      if (clip) { const b = forma(s).b; if (b[2] <= clip[0] || b[0] >= clip[2] || b[3] <= clip[1] || b[1] >= clip[3]) continue; }
      (!s.n ? soltos : nas.get(s.n) || topo).push(s);
    }
    tintas(c, soltos);
    for (const n of pg.notas || []) if (!semNotas?.has(n.id)) { desenharNota(c, n); tintas(c, nas.get(n.id)); }
    tintas(c, topo);
    for (const a of pg.ancoras || []) desenharAncora(c, a);
  });
}

/** Diz a qual nota o traço pertence: a que cobre quase todo ele, "topo" se só encosta em alguma, ou nenhuma. */
export function vincular(pg, s) {
  if (!pg.notas?.length && !s.n) return s;
  const { n: _, ...solto } = s, total = s.p.length / 3;
  let encosta = false;
  for (const nota of [...(pg.notas || [])].reverse()) {
    let k = 0;
    for (let i = 0; i < s.p.length; i += 3) if (s.p[i] > nota.x && s.p[i] < nota.x + nota.w && s.p[i + 1] > nota.y && s.p[i + 1] < nota.y + nota.h) k++;
    if (k / total >= .6) return { ...solto, n: nota.id };
    encosta ||= k > 0;
  }
  return encosta ? { ...solto, n: 'topo' } : solto;
}

/** Distância de um ponto a um segmento. */
export function distancia(x, y, a, b, c, d) {
  const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0;
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b));
}

/** O ponto está dentro do polígono? */
export function dentro(q, x, y) {
  let o = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++)
    if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) o = !o;
  return o;
}
