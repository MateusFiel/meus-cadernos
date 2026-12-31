// Constantes e pequenos utilitários usados por todos os módulos.
export const W = 1000, H = 1414;                 // folha A4 em unidades próprias

export const TIPOS = { ruled: 'Pautada', blank: 'Em branco', grid: 'Quadriculada', dots: 'Pontilhada' };
export const CAPAS = [
  ['#FF5A5F', 'coral'], ['#FF9F1C', 'laranja'], ['#FFD23F', 'amarela'], ['#2EC4B6', 'turquesa'],
  ['#2F5BFF', 'azul'], ['#7B4DFF', 'roxa'], ['#F45B9A', 'rosa'], ['#2B2D42', 'grafite'],
];
export const ESTAMPAS = { lisa: 'Lisa', listras: 'Listras', pontos: 'Pontos', ondas: 'Ondas' };
export const CORES = {
  pen: [['#17181C', 'preto'], ['#1F3FD1', 'azul'], ['#E5383B', 'vermelho'], ['#1F9D55', 'verde'],
    ['#7B2CBF', 'roxo'], ['#F4801F', 'laranja'], ['#E0458B', 'rosa'], ['#7A7F8C', 'cinza']],
  hl: [['#FFD400', 'amarelo'], ['#7EE05A', 'verde'], ['#FF8AC2', 'rosa'], ['#6CC7FF', 'azul'], ['#FFB066', 'laranja'], ['#C3A2FF', 'lilás']],
};
CORES.fig = CORES.pen;
export const ESPESSURAS = { pen: [2.5, 4.5, 9], hl: [18, 28, 44], era: [10, 24, 50], fig: [3, 5, 9] };
export const CORES_NOTA = [['#FFE98A', 'amarela'], ['#FFC9DC', 'rosa'], ['#BFE3FF', 'azul'], ['#C9F0C4', 'verde'], ['#E2D3FF', 'lilás'], ['#FFD5AE', 'laranja']];

export const $ = id => document.getElementById(id);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const r1 = n => Math.round(n * 10) / 10;
export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** Cria um elemento. Texto entra sempre como texto, nunca como HTML. */
export function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === 'role' || k.startsWith('aria-') || k.startsWith('data-')) e.setAttribute(k, v);
    else if (k.startsWith('--')) e.style.setProperty(k, v);
    else e[k] = v;
  }
  e.append(...filhos.filter(f => f !== null && f !== undefined));
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icone(nome) {
  const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
  s.setAttribute('class', 'i');
  s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#i-' + nome);
  s.append(u);
  return s;
}

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const dia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diasDesde = t => Math.round((dia(new Date()) - dia(new Date(t))) / 864e5);
export function quando(t) {
  const d = new Date(t), k = diasDesde(t);
  if (k === 0) return 'hoje, ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (k === 1) return 'ontem';
  const ano = d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...ano });
}

/* ---------- Datas da agenda, sempre no horário do aparelho ---------- */
const dois = n => String(n).padStart(2, '0');
export const paraISO = d => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export const deISO = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const hoje = () => paraISO(new Date());
export const somarDias = (iso, n) => { const d = deISO(iso); d.setDate(d.getDate() + n); return paraISO(d); };
export const dataValida = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && paraISO(deISO(s)) === s;
export const dataCurta = iso => deISO(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
