// Rabiscar por cima apaga: reconhece o vaivém e descobre o que ficou embaixo dele.
import { r1 } from './base.js';
import { distancia, dentro, forma } from './tracos.js';

const VOLTAS = 4;                                                         // mudanças de sentido para valer como rabisco
const TRECHO = 60;                                                        // menor pedaço que se corta de um traço longo

/** Pontos onde o traço inverte o sentido, na direção em que mais oscila. */
function inversoes(q) {
  let melhor = [];
  for (let g = 0; g < 8; g++) {
    const c = Math.cos(g * Math.PI / 8), s = Math.sin(g * Math.PI / 8), v = q.map(([x, y]) => x * c + y * s);
    const passo = Math.max(8, .35 * (Math.max(...v) - Math.min(...v))), viradas = [];
    let sentido = 0, ext = 0;
    for (let i = 1; i < v.length; i++) {
      if (!sentido) { if (Math.abs(v[i] - v[0]) > passo) { sentido = Math.sign(v[i] - v[0]); ext = i; } continue; }
      if ((v[i] - v[ext]) * sentido > 0) ext = i;
      else if ((v[ext] - v[i]) * sentido > passo) { viradas.push(ext); sentido = -sentido; ext = i; }
    }
    if (viradas.length > melhor.length) melhor = viradas;
  }
  return melhor;
}
const limites = q => q.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);

/**
 * Se `s` for um rabisco por cima de outros traços, devolve os traços que sobram; senão, null.
 * O que está quase todo coberto sai inteiro; de um traço longo, sai só o pedaço rabiscado.
 */
export function apagarRabiscado(s, tracos) {
  const q = [];
  for (let i = 0; i < s.p.length; i += 3) q.push([s.p[i], s.p[i + 1]]);
  if (q.length < 8) return null;
  const v = inversoes(q);
  if (v.length < VOLTAS) return null;
  const lim = limites(q);
  if (Math.min(lim[2] - lim[0], lim[3] - lim[1]) < Math.max(8, 2 * s.w)) return null;     // reforçar um traço não é rabiscar
  const marcos = [0, ...v, q.length - 1], partes = [];
  for (let i = 1; i < marcos.length - 1; i++) { const poly = q.slice(marcos[i - 1], marcos[i + 1] + 1); partes.push({ poly, b: limites(poly) }); }
  const folga = s.w / 2 + 5;
  const coberto = (x, y) => {
    if (x < lim[0] - folga || x > lim[2] + folga || y < lim[1] - folga || y > lim[3] + folga) return false;
    for (const { poly, b } of partes) if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && dentro(poly, x, y)) return true;
    for (let i = 1; i < q.length; i++) if (distancia(x, y, q[i - 1][0], q[i - 1][1], q[i][0], q[i][1]) < folga) return true;
    return false;
  };
  const sobram = [];
  let mudou = false;
  for (const t of tracos) {
    const b = forma(t).b;
    if (b[2] < lim[0] || b[0] > lim[2] || b[3] < lim[1] || b[1] > lim[3]) { sobram.push(t); continue; }
    const pts = [], p = t.p;                                              // reamostra para medir comprimento, não quantidade de pontos
    for (let i = 0; i < p.length; i += 3) {
      const n = i ? Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]) / 5)) : 1;
      for (let j = 1; j <= n; j++) { const k = j / n, g = z => i ? p[i - 3 + z] + (p[i + z] - p[i - 3 + z]) * k : p[z]; pts.push([g(0), g(1), g(2)]); }
    }
    const dentroDele = pts.map(([x, y]) => coberto(x, y)), parte = dentroDele.filter(Boolean).length / pts.length;
    if (parte >= (t.t === 'hl' ? .75 : .5)) { mudou = true; continue; }
    if (t.t === 'hl' || parte < .2) { sobram.push(t); continue; }
    // Só corta onde há um trecho contínuo coberto; a ponta do rabisco que esbarra na linha vizinha não conta.
    const cortes = [];
    for (let i = 0, ini = -1; i <= pts.length; i++) {
      if (dentroDele[i]) { if (ini < 0) ini = i; } else if (ini >= 0) { if ((i - ini) * 5 >= TRECHO) cortes.push([ini, i]); ini = -1; }
    }
    if (!cortes.length) { sobram.push(t); continue; }
    mudou = true;
    let de = 0;
    for (const [ini, fim] of [...cortes, [pts.length]]) {
      if (ini - de >= 2) sobram.push({ ...t, p: pts.slice(de, ini).flatMap(([x, y, pr]) => [r1(x), r1(y), Math.round(pr * 100) / 100]) });
      de = fim;
    }
  }
  return mudou ? sobram : null;
}
