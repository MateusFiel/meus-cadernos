// O que vem impresso na folha: pautas, modelos de página, dia da agenda, notas adesivas e links.
// Cada modelo é uma lista de itens; a mesma lista serve para desenhar e para saber onde a pessoa tocou.
import { W, H, TIPOS, deISO, dataCurta } from './base.js';

export const FONTE = 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif';
const TINTA = '#17181C', CINZA = '#6B6E78', LINHA = '#CBD5E8', AZUL = '#2F5BFF', CLARO = '#EEF2FF';
export const TOPO = 118;                                                  // faixa do título nas páginas com nome

/* ---------- Peças ---------- */
const txt = (x, y, texto, o = {}) => ({ q: 'txt', x, y, texto, s: 20, p: 500, c: TINTA, ...o });
const lin = (x0, y0, x1, y1, c = LINHA) => ({ q: 'lin', x0, y0, x1, y1, c });
const cx = (x, y, w, h, o = {}) => ({ q: 'cx', x, y, w, h, r: 14, b: LINHA, ...o });
const chk = (x, y, k, area = null) => ({ q: 'chk', x, y, w: 28, h: 28, k, area });
const lig = (x, y, k) => ({ q: 'lig', x, y, w: 52, h: 32, k });
const bot = (x, y, w, h, acao, texto) => ({ q: 'bot', x, y, w, h, acao, texto, ui: true });

const secao = (x, y, t) => txt(x, y, t, { s: 22, p: 700 });
function pauta(x0, y0, x1, y1, passo = 42) { const r = []; for (let y = y0 + passo; y <= y1 + 1; y += passo) r.push(lin(x0, y, x1, y)); return r; }
const campo = (x, y, w, h, rotulo, passo = 42) => [cx(x, y, w, h), txt(x + 14, y + 27, rotulo, { s: 17, p: 600, c: CINZA, max: w - 28 }), ...pauta(x + 14, y + 34, x + w - 14, y + h - 12, passo)];
const itens = (x, y, w, lista, letra, passo = 44) => lista.flatMap((t, i) => [chk(x, y + i * passo + 7, letra + i), txt(x + 40, y + i * passo + 28, t, { s: 19, max: w - 44 })]);
/** Linhas em branco para tarefas: caixinha, espaço para escrever e o botão que cria a página da tarefa. */
const tarefas = (x, y, w, n, passo = 46, de = 0) => Array.from({ length: n }, (_, i) => {
  const a = y + i * passo, k = 't' + (de + i);
  return [chk(x, a + 9, k, [x + 34, a - 4, x + w - 58, a + passo + 2]), lin(x + 40, a + passo - 3, x + w - 60, a + passo - 3), lig(x + w - 52, a + 7, k)];
}).flat();

/* ---------- Agenda ---------- */
export const AGENDA = {
  rotina: ['Agendador e falhas da noite', 'Atrasos e SLA das tabelas', 'Volume e partições do dia', 'Qualidade: nulos, duplicados', 'Custo e consumo', 'PRs para revisar', 'Mensagens e incidentes'],
  fecho: ['Atualizar status das tarefas', 'Subir código e abrir PRs', 'Rascunhar a daily de amanhã', 'Anotar um aprendizado'],
  daily: true, horarios: true, inicio: 8,
};
export const TAREFAS_DIA = 10;

function dia(pg) {
  const m = { ...AGENDA, ...pg.modelo }, d = deISO(pg.data), r = [];
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'long' });
  r.push(txt(40, 66, semana[0].toUpperCase() + semana.slice(1), { s: 42, p: 700 }), txt(40, 100, d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }), { s: 22, c: CINZA }),
    bot(644, 40, 176, 54, 'calendario', 'Calendário'), bot(832, 40, 58, 54, 'ontem', '‹'), bot(902, 40, 58, 54, 'amanha', '›'));
  r.push(secao(40, 160, 'Tarefas'), bot(376, 130, 214, 42, 'trazer', 'Trazer pendentes'), ...tarefas(40, 180, 550, TAREFAS_DIA));
  let y = 180;
  if (m.rotina.length) { r.push(secao(630, 160, 'Rotina da manhã'), ...itens(630, 180, 330, m.rotina, 'r')); y = 196 + m.rotina.length * 44; }
  else y = 136;
  r.push(...campo(630, y, 330, 636 - y, 'Foco do dia'));
  y = 690;
  if (m.daily) {
    r.push(secao(40, y, 'Daily'), ...campo(40, y + 16, 296, 208, 'Ontem'), ...campo(352, y + 16, 296, 208, 'Hoje'), ...campo(664, y + 16, 296, 208, 'Bloqueios'));
    y = 964;
  }
  let x = 40;
  if (m.horarios) {
    const passo = (1384 - y - 14) / 11;
    r.push(secao(40, y, 'Horários'));
    for (let i = 0; i < 11; i++) { const a = y + 14 + (i + 1) * passo; r.push(txt(40, a - 9, `${m.inicio + i}h`, { s: 18, p: 600, c: CINZA }), lin(88, a, 480, a)); }
    x = 516;
  }
  let fim = 1384;
  if (m.fecho.length) { fim = 1384 - m.fecho.length * 42; r.push(secao(x, fim - 12, 'Fechamento do dia'), ...itens(x, fim, 960 - x, m.fecho, 'f', 42)); fim -= 48; }
  r.push(secao(x, y, 'Anotações'), ...pauta(x, y + 10, 960, fim, 40));
  return r;
}

/* ---------- Modelos de página ---------- */
export const MODELOS = {
  tarefa: { nome: 'Tarefa', itens: () => [
    ...campo(40, 134, 920, 152, 'O que precisa ficar pronto'), secao(40, 330, 'Passos'), ...tarefas(40, 348, 920, 8),
    ...campo(40, 740, 452, 152, 'Tabelas, jobs e repositório'), ...campo(508, 740, 452, 152, 'Ticket, PR e quem pediu'),
    secao(40, 940, 'Anotações'), ...pauta(40, 950, 960, 1384)] },
  reuniao: { nome: 'Reunião', itens: () => [
    ...campo(40, 134, 452, 152, 'Quem participou'), ...campo(508, 134, 452, 152, 'Objetivo'),
    secao(40, 330, 'Anotações'), ...pauta(40, 340, 960, 850), ...campo(40, 880, 920, 194, 'Decisões'),
    secao(40, 1118, 'Próximos passos'), ...tarefas(40, 1134, 920, 5)] },
  incidente: { nome: 'Incidente', itens: () => [
    ...campo(40, 134, 920, 110, 'O que aconteceu'),
    secao(40, 288, 'Linha do tempo'), ...['Começou', 'Detectado', 'Contido', 'Dados corrigidos', 'Avisado'].flatMap((t, i) => [txt(40, 330 + i * 44, t, { s: 19 }), lin(204, 338 + i * 44, 480, 338 + i * 44)]),
    ...campo(508, 262, 452, 262, 'Impacto: tabelas, relatórios e pessoas'), ...campo(40, 550, 920, 194, 'Causa raiz'),
    secao(40, 790, 'Conter e corrigir'), ...itens(40, 806, 440, ['Avisar quem usa os dados', 'Pausar jobs que dependem', 'Corrigir a origem', 'Reprocessar o período', 'Validar os números corrigidos', 'Criar teste ou alerta'], 'c'),
    ...campo(508, 766, 452, 304, 'O que aprendemos'), secao(40, 1118, 'Ações para não repetir'), ...tarefas(40, 1134, 920, 5)] },
  pipeline: { nome: 'Pipeline', itens: () => [
    ...campo(40, 134, 920, 110, 'Para que serve e quem é o dono'),
    ...campo(40, 262, 296, 236, 'Origem'), ...campo(352, 262, 296, 236, 'Transformação'), ...campo(664, 262, 296, 236, 'Destino'),
    ...['Frequência', 'SLA', 'Volume por dia', 'Chave e partição'].flatMap((t, i) => campo(40 + i * 232, 516, 224, 88, t)),
    secao(40, 652, 'Testes de qualidade'), ...itens(40, 668, 440, ['Dados atualizados no prazo', 'Volume dentro do normal', 'Sem nulos nas chaves', 'Sem duplicados', 'Esquema como combinado'], 'q'),
    ...campo(508, 622, 452, 266, 'Se falhar: repetição, alerta e responsável'),
    secao(40, 936, 'Desenho'), { q: 'grade', x: 40, y: 952, w: 920, h: 432 }] },
  mapa: { nome: 'De-para', itens: () => {
    const cols = [[40, 'Origem'], [270, 'Tipo'], [360, 'Regra'], [610, 'Destino'], [840, 'Tipo'], [960]], r = [cx(40, 212, 920, 46, { r: 0, f: CLARO })];
    r.push(...campo(40, 134, 452, 66, 'Tabela de origem'), ...campo(508, 134, 452, 66, 'Tabela de destino'));
    cols.forEach(([x, t]) => { r.push(lin(x, 212, x, 1384)); if (t) r.push(txt(x + 10, 242, t, { s: 18, p: 700 })); });
    return [...r, ...pauta(40, 212, 960, 1384, 45.08)];
  } },
  reprocesso: { nome: 'Reprocessamento', itens: () => [
    ...campo(40, 134, 920, 110, 'Motivo'), ...campo(40, 262, 296, 110, 'De'), ...campo(352, 262, 296, 110, 'Até'), ...campo(664, 262, 296, 110, 'Linhas esperadas'),
    ...campo(40, 390, 920, 152, 'Tabelas afetadas, na ordem'),
    secao(40, 588, 'Antes'), ...itens(40, 604, 440, ['Sei o intervalo exato', 'Rodar de novo não duplica', 'Cópia dos dados atuais', 'Custo estimado', 'Avisar quem usa os dados', 'Pausar o agendamento'], 'a'),
    secao(508, 588, 'Durante e depois'), ...itens(508, 604, 452, ['Testar com um dia só', 'Comparar as contagens', 'Rodar o resto em lotes', 'Validar totais e chaves', 'Religar o agendamento', 'Avisar que terminou'], 'd'),
    secao(40, 916, 'Consultas e anotações'), ...pauta(40, 926, 960, 1384)] },
  decisao: { nome: 'Decisão', itens: () => [
    ...campo(40, 134, 920, 194, 'Contexto e problema'), ...['Opção A', 'Opção B', 'Opção C'].flatMap((t, i) => campo(40 + i * 312, 346, 296, 446, t)),
    ...campo(40, 810, 920, 194, 'O que decidimos e por quê'), ...campo(40, 1022, 608, 194, 'Consequências e riscos'), ...campo(664, 1022, 296, 194, 'Quem decidiu'),
    ...campo(40, 1234, 920, 150, 'Quando rever esta decisão')] },
  semana: { nome: 'Revisão da semana', itens: () => [
    ...campo(40, 134, 920, 236, 'O que entreguei'), ...['SLA cumprido', 'Falhas', 'Custo'].flatMap((t, i) => campo(40 + i * 312, 388, 296, 110, t)),
    ...campo(40, 516, 452, 278, 'O que travou'), ...campo(508, 516, 452, 278, 'O que aprendi'), ...campo(40, 812, 920, 152, 'Assuntos para a conversa com a liderança'),
    secao(40, 1012, 'Prioridades da próxima semana'), ...tarefas(40, 1030, 920, 7)] },
  arquitetura: { nome: 'Arquitetura', itens: () => [
    { q: 'grade', x: 40, y: 134, w: 920, h: 1250 }, ...['Fontes', 'Ingestão', 'Bruto', 'Tratado', 'Pronto', 'Consumo'].flatMap((t, i) => [
      cx(44 + i * 153.4, 142, 145, 40, { r: 10, f: CLARO, b: null }), txt(44 + i * 153.4 + 72, 169, t, { s: 18, p: 700, al: 'center' }), ...(i ? [lin(40 + i * 153.4, 134, 40 + i * 153.4, 1384, '#A9B9DB')] : [])])] },
};
export const tipoValido = k => Object.hasOwn(TIPOS, k) || Object.hasOwn(MODELOS, k) || k === 'dia';
export const nomeDoTipo = k => k === 'dia' ? 'Dia' : TIPOS[k] || MODELOS[k]?.nome || '';

/** Nome curto da página, para o índice e os links. */
export const nomeDaPagina = pg => pg.kind === 'dia' ? dataCurta(pg.data) : pg.titulo || '';
const temFaixa = pg => pg.kind !== 'dia' && (Object.hasOwn(MODELOS, pg.kind) || pg.titulo || pg.origem);

function itensDaFolha(pg) {
  if (pg.kind === 'dia') return dia(pg);
  const r = Object.hasOwn(MODELOS, pg.kind) ? MODELOS[pg.kind].itens(pg) : [];
  if (temFaixa(pg)) {
    r.push(txt(40, 36, (MODELOS[pg.kind]?.nome || '').toUpperCase(), { s: 15, p: 700, c: AZUL }));
    if (pg.titulo) r.push(txt(40, 92, pg.titulo, { s: 34, p: 700, max: pg.origem ? 740 : 920 }));
    r.push(lin(40, TOPO - 8, 960, TOPO - 8));
    if (pg.origem) r.push({ q: 'volta', x: 790, y: 18, w: 170, h: 46, texto: '‹ ' + (pg.origem.nome || 'Voltar') });
  }
  return r;
}

/* ---------- Desenho ---------- */
const fonte = (c, s, p) => { c.font = `${p} ${s}px ${FONTE}`; };
function caber(c, t, max) {
  if (!max || c.measureText(t).width <= max) return t;
  while (t && c.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function arred(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
/** Elo de corrente: o símbolo de link em todo o app. */
function elo(c, x, y, cor, k = 1) {
  c.save(); c.translate(x, y); c.rotate(-Math.PI / 4); c.scale(k, k);
  c.strokeStyle = cor; c.lineWidth = 2.6; c.lineCap = 'round';
  for (const d of [-1, 1]) { arred(c, d < 0 ? -12 : -1, -4.5, 13, 9, 4.5); c.stroke(); }
  c.restore();
}

function desenharItem(c, i, pg) {
  if (i.q === 'txt') { fonte(c, i.s, i.p); c.fillStyle = i.c; c.textAlign = i.al || 'left'; c.fillText(caber(c, i.texto, i.max), i.x, i.y); c.textAlign = 'left'; }
  else if (i.q === 'lin') { c.strokeStyle = i.c; c.lineWidth = 1.3; c.beginPath(); c.moveTo(i.x0, i.y0); c.lineTo(i.x1, i.y1); c.stroke(); }
  else if (i.q === 'cx') { arred(c, i.x, i.y, i.w, i.h, i.r); if (i.f) { c.fillStyle = i.f; c.fill(); } if (i.b) { c.strokeStyle = i.b; c.lineWidth = 1.5; c.stroke(); } }
  else if (i.q === 'grade') {
    c.strokeStyle = '#DDE5F3'; c.lineWidth = 1; c.beginPath();
    for (let x = i.x; x <= i.x + i.w + 1; x += 23) { c.moveTo(x, i.y); c.lineTo(x, i.y + i.h); }
    for (let y = i.y; y <= i.y + i.h + 1; y += 23) { c.moveTo(i.x, y); c.lineTo(i.x + i.w, y); }
    c.stroke();
  } else if (i.q === 'chk') {
    const m = pg.marcas?.[i.k];
    arred(c, i.x, i.y, 28, 28, 8);
    if (m === 1) { c.fillStyle = AZUL; c.fill(); }
    c.strokeStyle = m === 1 ? AZUL : '#8E97AE'; c.lineWidth = 2; c.stroke();
    if (!m) return;
    c.strokeStyle = m === 1 ? '#fff' : AZUL; c.lineWidth = 3.2; c.lineCap = c.lineJoin = 'round'; c.beginPath();
    if (m === 1) { c.moveTo(i.x + 7, i.y + 14.5); c.lineTo(i.x + 12, i.y + 19.5); c.lineTo(i.x + 21, i.y + 9); }
    else { c.moveTo(i.x + 7, i.y + 14); c.lineTo(i.x + 21, i.y + 14); c.moveTo(i.x + 16, i.y + 9); c.lineTo(i.x + 21, i.y + 14); c.lineTo(i.x + 16, i.y + 19); }   // levada para outro dia
    c.stroke();
  } else if (i.q === 'lig') {
    const tem = pg.links?.[i.k];
    arred(c, i.x, i.y, i.w, i.h, 16);
    if (tem) { c.fillStyle = AZUL; c.fill(); }
    else { c.strokeStyle = '#C4CDDF'; c.lineWidth = 1.5; c.stroke(); }
    elo(c, i.x + i.w / 2, i.y + i.h / 2, tem ? '#fff' : '#9AA5BD', .9);
  } else if (i.q === 'bot' || i.q === 'volta') {
    arred(c, i.x, i.y, i.w, i.h, i.h / 2); c.fillStyle = CLARO; c.fill();
    fonte(c, i.texto.length > 1 ? 19 : 30, 600); c.fillStyle = '#2348D6'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(caber(c, i.texto, i.w - 24), i.x + i.w / 2, i.y + i.h / 2 + 1); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}

/** Fundo da folha: pauta simples ou modelo. `limpo` tira os botões, para exportar. */
export function desenharPapel(c, pg, limpo) {
  const faixa = temFaixa(pg) ? TOPO - 8 : 0;
  c.lineWidth = 1.3; c.strokeStyle = '#c3d2ec'; c.fillStyle = '#a9b2c6';
  c.beginPath();
  if (pg.kind === 'ruled') {
    for (let y = 130; y < H - 30; y += 42) { c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
    c.beginPath(); c.strokeStyle = '#f3a5a7'; c.moveTo(100, faixa); c.lineTo(100, H); c.stroke();
  } else if (pg.kind === 'grid') {
    for (let y = 27; y < H; y += 34) if (y > faixa) { c.moveTo(0, y); c.lineTo(W, y); }
    for (let x = 24; x < W; x += 34) { c.moveTo(x, faixa); c.lineTo(x, H); }
    c.lineWidth = 1; c.stroke();
  } else if (pg.kind === 'dots') {
    for (let y = 27; y < H; y += 34) if (y > faixa) for (let x = 24; x < W; x += 34) c.rect(x - 1.2, y - 1.2, 2.4, 2.4);
    c.fill();
  }
  for (const i of itensDaFolha(pg)) if (!(limpo && i.ui)) desenharItem(c, i, pg);
}

export const TEXTO_NOTA = { s: 24, linha: 31, m: 18 };
export function desenharNota(c, n) {
  c.fillStyle = 'rgba(23,24,28,.13)'; arred(c, n.x + 3, n.y + 6, n.w, n.h, 6); c.fill();
  arred(c, n.x, n.y, n.w, n.h, 5); c.fillStyle = n.cor; c.fill();
  c.fillStyle = 'rgba(23,24,28,.05)'; c.fillRect(n.x, n.y, n.w, 14);
  if (n.texto) {
    const { s, linha, m } = TEXTO_NOTA, max = n.w - 2 * m;
    fonte(c, s, 500); c.fillStyle = TINTA;
    let y = n.y + m + s;
    const por = t => { if (y < n.y + n.h - 6) c.fillText(t, n.x + m, y); y += linha; };
    for (const par of n.texto.split('\n')) {
      let l = '';
      for (let p of par.split(' ')) {
        const j = l ? l + ' ' + p : p;
        if (c.measureText(j).width <= max) { l = j; continue; }
        if (l) por(l);
        while (c.measureText(p).width > max) { let k = p.length - 1; while (k > 1 && c.measureText(p.slice(0, k)).width > max) k--; por(p.slice(0, k)); p = p.slice(k); }
        l = p;
      }
      por(l);
    }
  }
  if (n.l) { const [x, y, w, h] = eloDaNota(n); arred(c, x, y, w, h, 16); c.fillStyle = AZUL; c.fill(); elo(c, x + w / 2, y + h / 2, '#fff', .9); }
}
const eloDaNota = n => [n.x + n.w - 60, n.y + n.h - 40, 52, 32];
const eloDaAncora = ({ b }) => [Math.min(b[2] + 6, W - 56), Math.max(4, (b[1] + b[3]) / 2 - 16), 52, 32];
/** Escrita que virou link: sublinhado azul e o elo ao lado. */
export function desenharAncora(c, a) {
  const [x, y, w, h] = eloDaAncora(a);
  c.strokeStyle = AZUL; c.lineWidth = 2.5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(a.b[0], a.b[3] + 3); c.lineTo(a.b[2], a.b[3] + 3); c.stroke();
  arred(c, x, y, w, h, 16); c.fillStyle = AZUL; c.fill(); elo(c, x + w / 2, y + h / 2, '#fff', .9);
}

/* ---------- Onde tocar ---------- */
const caixaDe = ([x, y, w, h], f = 0) => [x - f, y - f, x + w + f, y + h + f];
/** Lugares tocáveis da folha, do que está por cima para o que está por baixo: {tipo, k, r:[x0,y0,x1,y1]}. */
export function lugares(pg) {
  const r = [];
  for (const a of pg.ancoras || []) r.push({ tipo: 'pagina', para: a.l, dono: ['ancoras', a.id], r: caixaDe(eloDaAncora(a), 6) });
  for (const n of [...(pg.notas || [])].reverse()) { if (n.l) r.push({ tipo: 'pagina', para: n.l, dono: ['notas', n.id], r: caixaDe(eloDaNota(n), 6) }); r.push({ tipo: 'nota', id: n.id, r: caixaDe([n.x, n.y, n.w, n.h]) }); }
  for (const i of itensDaFolha(pg)) {
    const cr = f => caixaDe([i.x, i.y, i.w, i.h], f);
    if (i.q === 'chk') r.push({ tipo: 'marca', k: i.k, r: cr(8) });
    else if (i.q === 'lig') r.push({ tipo: 'link', k: i.k, para: pg.links?.[i.k], r: cr(6) });
    else if (i.q === 'bot') r.push({ tipo: i.acao, r: cr(0) });
    else if (i.q === 'volta') r.push({ tipo: 'pagina', para: pg.origem.p, dono: ['origem'], r: cr(6) });
  }
  return r;
}
export const naCaixa = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
export const lugarEm = (pg, x, y) => lugares(pg).find(l => naCaixa(l.r, x, y));
/** Área de escrita de cada tarefa: [{k, r}]. */
export const linhasDeTarefa = pg => itensDaFolha(pg).filter(i => i.q === 'chk' && i.area).map(i => ({ k: i.k, r: i.area }));
