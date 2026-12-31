// Figuras geométricas e de dados. Cada uma é um traço único: borracha, laço, PDF e backup funcionam sem nada especial.
import { r1 } from './base.js';

/* Trilha de pontos em um quadrado de 0 a 1; cantos repetidos ficam vivos na suavização da caneta. */
const arco = (cx, cy, rx, ry, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
const canto = (...ps) => ps.flatMap(p => [p, p]);
const RET = canto([0, 0], [1, 0], [1, 1], [0, 1], [0, 0]);

export const FIGURAS = {
  linha: ['Linha'], seta: ['Seta'], dupla: ['Seta dupla'], cotovelo: ['Seta em L'],
  ret: ['Retângulo', RET],
  arred: ['Arredondado', null],
  elipse: ['Círculo', arco(.5, .5, .5, .5, -90, 270, 56)],
  tri: ['Triângulo', canto([.5, 0], [1, 1], [0, 1], [.5, 0])],
  losango: ['Decisão', canto([.5, 0], [1, .5], [.5, 1], [0, .5], [.5, 0])],
  servico: ['Serviço', canto([.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5], [.25, 0])],
  banco: ['Banco', [...arco(.5, .14, .5, .14, 180, 540, 40), [0, .14], ...canto([0, .86]), ...arco(.5, .86, .5, .14, 180, 0), ...canto([1, .86], [1, .14])]],
  tabela: ['Tabela', [...RET, ...canto([0, .28], [1, .28], [1, .52], [0, .52], [0, .76], [1, .76], [1, 1], [.66, 1], [.66, 0], [.33, 0], [.33, 1])]],
  fila: ['Fila', [...arco(.88, .5, .12, .5, -90, 270, 40), ...canto([.12, 0]), ...arco(.12, .5, .12, .5, 270, 90), ...canto([.12, 1], [.88, 1])]],
  arquivo: ['Arquivo', canto([.68, 0], [0, 0], [0, 1], [1, 1], [1, .28], [.68, .28], [.68, 0], [1, .28])],
  balde: ['Bucket', [...arco(.5, .14, .5, .14, 180, 540, 40), ...canto([0, .14], [.16, .92]), ...arco(.5, .92, .34, .08, 180, 0), ...canto([.84, .92], [1, .14])]],
  nuvem: ['Nuvem', [...arco(.24, .68, .24, .3, 90, 265, 20), ...arco(.48, .38, .27, .36, 190, 325, 20), ...arco(.77, .62, .23, .36, 280, 450, 20), ...canto([.77, .98], [.24, .98])]],
  filtro: ['Filtro', canto([0, 0], [1, 0], [.62, .5], [.62, 1], [.38, .84], [.38, .5], [0, 0])],
  painel: ['Painel', [...RET, ...canto([0, 1], [.2, 1], [.2, .55], [.36, .55], [.36, 1], [.44, 1], [.44, .25], [.6, .25], [.6, 1], [.68, 1], [.68, .42], [.84, .42], [.84, 1])]],
  relogio: ['Agendador', [...arco(.5, .5, .5, .5, -90, 270, 56), ...canto([.5, 0], [.5, .16]), ...canto([.5, .5], [.74, .62])]],
  pessoa: ['Pessoa', [...arco(.5, .24, .22, .24, 90, 450, 36), ...canto([.5, .56]), ...arco(.5, 1, .48, .44, 270, 180, 16), ...canto([.02, 1], [.98, 1]), ...arco(.5, 1, .48, .44, 0, -90, 16)]],
};

function trilha(q, pr = .5) {
  const p = [];
  q.forEach(([x, y], i) => {
    if (i) { const [a, b] = q[i - 1], n = Math.ceil(Math.hypot(x - a, y - b) / 16); for (let j = 1; j < n; j++) p.push(r1(a + (x - a) * j / n), r1(b + (y - b) * j / n), pr); }
    p.push(r1(x), r1(y), pr);
  });
  return p;
}
function ponta(x0, y0, x1, y1) {
  const a = Math.atan2(y1 - y0, x1 - x0), t = Math.min(26, Math.hypot(x1 - x0, y1 - y0) * .4), asa = d => [x1 - t * Math.cos(a + d), y1 - t * Math.sin(a + d)];
  return canto([x1, y1], asa(.5), [x1, y1], asa(-.5), [x1, y1]);
}
/** Pontos do traço que desenha a figura arrastada de (x0,y0) até (x1,y1). */
export function pontosDaFigura(nome, x0, y0, x1, y1) {
  if (nome === 'linha') return trilha([[x0, y0], [x1, y1]]);
  if (nome === 'seta') return trilha([...canto([x0, y0]), ...ponta(x0, y0, x1, y1)]);
  if (nome === 'dupla') return trilha([...ponta(x1, y1, x0, y0), ...ponta(x0, y0, x1, y1)]);
  if (nome === 'cotovelo') return trilha([...canto([x0, y0], [x1, y0]), ...ponta(x1, y0, x1, y1)]);
  const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.max(2, Math.abs(x1 - x0)), h = Math.max(2, Math.abs(y1 - y0));
  let q = FIGURAS[nome]?.[1];
  if (nome === 'arred') {
    const r = Math.min(w, h) * .2, a = r / w, b = r / h;
    q = [...arco(1 - a, b, a, b, -90, 0, 8), ...arco(1 - a, 1 - b, a, b, 0, 90, 8), ...arco(a, 1 - b, a, b, 90, 180, 8), ...arco(a, b, a, b, 180, 270, 8), [1 - a, 0]];
  }
  return trilha((q || RET).map(([a, b]) => [x + a * w, y + b * h]));
}

/* ---------- Reconhecer forma fechada desenhada à mão ---------- */
function simplificar(q, tol) {
  if (q.length < 3) return q;
  const [a, b] = [q[0], q.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let m = 0, im = 0;
  for (let i = 1; i < q.length - 1; i++) {
    const d = l ? Math.abs((b[0] - a[0]) * (a[1] - q[i][1]) - (a[0] - q[i][0]) * (b[1] - a[1])) / l : Math.hypot(q[i][0] - a[0], q[i][1] - a[1]);
    if (d > m) { m = d; im = i; }
  }
  return m <= tol ? [a, b] : [...simplificar(q.slice(0, im + 1), tol).slice(0, -1), ...simplificar(q.slice(im), tol)];
}
/** Devolve os pontos da forma limpa (triângulo, quadrilátero, retângulo ou elipse) ou null. */
export function formaFechada(p) {
  const q = [];
  for (let i = 0; i < p.length; i += 3) q.push([p[i], p[i + 1]]);
  const xs = q.map(a => a[0]), ys = q.map(a => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0, h = y1 - y0, diag = Math.hypot(w, h), vao = Math.hypot(q[0][0] - q.at(-1)[0], q[0][1] - q.at(-1)[1]);
  let volta = 0, area = 0;
  for (let i = 1; i < q.length; i++) volta += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  if (diag < 40 || w < 15 || h < 15 || vao > .22 * diag || volta < 1.8 * diag || volta > 3.6 * diag) return null;
  q.forEach((a, i) => { const b = q[(i + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1]; });
  area = Math.abs(area / 2) / (w * h);
  let v = simplificar([...q, q[0]], .075 * diag).slice(0, -1);
  if (v.length > 3) v = v.filter((b, i) => {                              // tira cantos quase retos, como o ponto onde o traço começou
    const a = v.at(i - 1), c = v[(i + 1) % v.length], t = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    return t > .5;
  });
  if (v.length === 3 && area < .7) return trilha(canto(...v, v[0]));
  if (v.length === 4) {
    if (area > .82) return pontosDaFigura('ret', x0, y0, x1, y1);
    return trilha(canto(...v, v[0]));
  }
  return area > .66 && area < .9 ? pontosDaFigura('elipse', x0, y0, x1, y1) : null;
}
