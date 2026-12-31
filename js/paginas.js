// Painel de miniaturas, inclusão de páginas e troca de tipo.
import { TIPOS, $, el, icone, uid, limitar, plural } from './base.js';
import { MODELOS, TOPO, nomeDaPagina, nomeDoTipo } from './modelos.js';
import { desenharFolha } from './tracos.js';
import { abrirPop, animar, escolha, fecharPop, menu } from './ui.js';
import { ed, ganchos, pagina, ir, inserir, excluirPagina, moverPagina, trocarTipo, medir } from './editor.js';

const painel = $('painel'), lista = $('miniaturas');
let itens = new Map(), dono = null, arrasto = null;

/* ---------- Miniaturas (só as visíveis ocupam memória) ---------- */
function desenhar(cv, pg) {
  cv.width = 320; cv.height = 452;
  const c = cv.getContext('2d');
  c.scale(.32, .32);
  desenharFolha(c, pg);
}
const visiveis = new IntersectionObserver(es => {
  for (const { target: cv, isIntersecting } of es) {
    const pg = ed.pages.find(p => p.id === cv.dataset.p);
    cv.visivel = isIntersecting;
    if (isIntersecting && pg) desenhar(cv, pg); else cv.width = cv.height = 0;
  }
}, { root: lista, rootMargin: '400px 0px' });

function criar(pg) {
  const cv = el('canvas', { 'data-p': pg.id }), num = el('span', { className: 'num' });
  const indice = () => ed.pages.indexOf(pg);
  const abrir = el('button', { className: 'folhinha', onclick() {
    if (item.segurou) { item.segurou = false; return; }
    ir(indice());
    if (innerWidth < 600) alternarPainel(false);
  } }, cv);
  const alca = el('button', { className: 'alca', 'aria-label': 'Arrastar para reordenar', tabIndex: -1 }, icone('alca'));
  const mais = el('button', { onclick() {
    const i = indice(), itensMenu = [['copiar', 'Duplicar', () => inserir({ ...structuredClone(pg), id: uid() }, indice() + 1)]];
    if (pg.kind === 'dia') itensMenu.pop();                               // cada dia existe uma vez só
    else itensMenu.unshift(['lapis', 'Nome da página', () => ganchos.nomear(pg)]);
    if (i > 0) itensMenu.push(['cima', 'Mover para cima', () => moverPagina(indice(), indice() - 1)]);
    if (i < ed.pages.length - 1) itensMenu.push(['baixo', 'Mover para baixo', () => moverPagina(indice(), indice() + 1)]);
    menu(mais, [...itensMenu, null, ['lixeira', 'Excluir página', () => excluirPagina(indice()), { perigo: true }]]);
  } }, icone('opcoes'));
  const nome = el('div', { className: 'nome' });
  const item = el('div', { className: 'mini', role: 'listitem' }, abrir, el('div', { className: 'pe' }, alca, num, mais), nome);
  Object.assign(item, { cv, num, abrir, mais, nome });
  prepararArrasto(item, abrir, alca);
  visiveis.observe(cv);
  return item;
}

function sincronizar() {
  if (painel.hidden || arrasto) return;
  if (modo === 'indice') return montarIndice();
  if (dono !== ed.book) { visiveis.disconnect(); itens = new Map(); lista.replaceChildren(); dono = ed.book; }
  const ids = new Set(ed.pages.map(p => p.id));
  for (const [id, it] of itens) if (!ids.has(id)) { visiveis.unobserve(it.cv); it.remove(); itens.delete(id); }
  ed.pages.forEach((pg, i) => {
    let it = itens.get(pg.id);
    if (!it) itens.set(pg.id, it = criar(pg));
    if (lista.children[i] !== it) lista.insertBefore(it, lista.children[i] || null);
    it.num.textContent = i + 1;
    it.nome.textContent = nomeDaPagina(pg);
    it.abrir.setAttribute('aria-label', `Ir para a página ${i + 1}`);
    it.mais.setAttribute('aria-label', `Opções da página ${i + 1}`);
    if (i === ed.at) it.abrir.setAttribute('aria-current', 'page'); else it.abrir.removeAttribute('aria-current');
  });
  $('nPaginas').textContent = plural(ed.pages.length, 'página', 'páginas');
  lista.children[ed.at]?.scrollIntoView({ block: 'nearest' });
}
/* ---------- Índice: nomes das páginas, com busca ---------- */
let modo = 'mini';
const indice = $('indice'), semAcento = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function montarIndice() {
  const q = semAcento($('buscaPagina').value.trim());
  const linhas = ed.pages.flatMap((pg, i) => {
    const nome = nomeDaPagina(pg), notas = (pg.notas || []).map(n => n.texto).filter(Boolean).join(' · ');
    if (q && !semAcento([nome, notas, nomeDoTipo(pg.kind)].join(' ')).includes(q)) return [];
    // Sem nome digitado, mostra a própria letra que está no alto da página.
    const letra = !nome && pg.strokes.some(s => s.p[1] < TOPO) ? el('canvas', { width: 360, height: 43 }) : null;
    if (letra) { const c = letra.getContext('2d'); c.scale(.36, .36); desenharFolha(c, { ...pg, kind: 'blank', origem: null, titulo: '' }, { clip: [0, 0, 1000, TOPO] }); }
    return [el('button', { className: 'linha' + (pg.origem ? ' filha' : ''), 'aria-current': i === ed.at ? 'page' : null, onclick() { ir(ed.pages.indexOf(pg)); if (innerWidth < 600) alternarPainel(false); } },
      letra || el('b', { textContent: nome || `Página ${i + 1}` }), el('small', { textContent: [`p. ${i + 1}`, nomeDoTipo(pg.kind), notas].filter(Boolean).join(' · ') }))];
  });
  indice.replaceChildren(...(linhas.length ? linhas : [el('p', { textContent: 'Nada encontrado.' })]));
  $('nPaginas').textContent = plural(ed.pages.length, 'página', 'páginas');
  indice.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}
$('buscaPagina').oninput = montarIndice;
function trocarModo(m) {
  modo = m;
  lista.hidden = m !== 'mini'; $('indiceBloco').hidden = m !== 'indice';
  $('modoPainel').replaceChildren(escolha('Ver páginas como', 'segmentos', [{ valor: 'mini', nome: 'Folhas' }, { valor: 'indice', nome: 'Índice' }], modo, trocarModo));
  sincronizar();
}

let miniT;
function atualizarMiniatura() {
  if (painel.hidden) return;
  clearTimeout(miniT);
  miniT = setTimeout(() => {
    if (ed.cur) return atualizarMiniatura();
    const cv = ed.book && itens.get(pagina().id)?.cv;
    if (modo === 'mini' && cv?.visivel) desenhar(cv, pagina());
  }, 500);
}
Object.assign(ganchos, { paginas: sincronizar, miniatura: atualizarMiniatura });

trocarModo('mini');
export function alternarPainel(abrir = painel.hidden) {
  $('bPaginas').setAttribute('aria-pressed', abrir);
  if (abrir) {
    painel.hidden = false;
    medir(); sincronizar();
    for (const it of itens.values()) if (it.cv.visivel) desenhar(it.cv, ed.pages.find(p => p.id === it.cv.dataset.p));
    lista.children[ed.at]?.scrollIntoView({ block: 'center' });
    animar(painel, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
  } else {
    animar(painel, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(40px)', opacity: 0 }], 150).then(() => { painel.hidden = true; medir(); });
  }
}
$('bPaginas').onclick = () => alternarPainel();
$('fecharPainel').onclick = () => alternarPainel(false);

/* ---------- Arrastar para reordenar ---------- */
function prepararArrasto(item, folhinha, alca) {
  let espera = null, ini = null;
  const cancelar = () => { clearTimeout(espera); espera = null; };
  alca.addEventListener('pointerdown', e => { if (!e.button) comecar(e, alca); });
  folhinha.addEventListener('pointerdown', e => {
    if (e.button) return;
    item.segurou = false; ini = [e.clientX, e.clientY];
    espera = setTimeout(() => { espera = null; item.segurou = true; comecar(e, folhinha); }, 350);      // segurar também arrasta
  });
  folhinha.addEventListener('pointermove', e => { if (espera && Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 8) cancelar(); });
  for (const t of ['pointerup', 'pointercancel']) folhinha.addEventListener(t, cancelar);

  function comecar(e, alvo) {
    if (arrasto || ed.pages.length < 2) return;
    try { alvo.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    const todos = [...lista.children], de = todos.indexOf(item);
    arrasto = { item, todos, de, para: de, passo: todos[1].offsetTop - todos[0].offsetTop, y0: e.clientY, y: e.clientY, rol: lista.scrollTop };
    item.classList.add('arrastando');
    const mover = ev => { if (ev.pointerId === e.pointerId) { arrasto.y = ev.clientY; atualizar(); } };
    const soltar = ev => {
      if (ev.pointerId !== e.pointerId) return;
      for (const [t, f] of ouvir) alvo.removeEventListener(t, f);
      const a = arrasto;
      arrasto = null;
      item.classList.remove('arrastando');
      for (const it of a.todos) it.style.transform = '';
      if (ev.type === 'pointerup') moverPagina(a.de, a.para);
    };
    const ouvir = [['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]];
    for (const [t, f] of ouvir) alvo.addEventListener(t, f);
    requestAnimationFrame(rolar);
  }
}
function atualizar() {
  const a = arrasto, dy = a.y - a.y0 + lista.scrollTop - a.rol;
  a.para = limitar(a.de + Math.round(dy / a.passo), 0, a.todos.length - 1);
  a.item.style.transform = `translateY(${dy}px) scale(1.04)`;
  a.todos.forEach((it, i) => {
    if (it === a.item) return;
    const d = i > a.de && i <= a.para ? -1 : i < a.de && i >= a.para ? 1 : 0;
    it.style.transform = d ? `translateY(${d * a.passo}px)` : '';
  });
}
function rolar() {                                                       // rola a lista quando o arrasto chega nas bordas
  if (!arrasto) return;
  const r = lista.getBoundingClientRect(), { y } = arrasto, v = y < r.top + 60 ? -8 : y > r.bottom - 60 ? 8 : 0;
  if (v) { lista.scrollTop += v; atualizar(); }
  requestAnimationFrame(rolar);
}
lista.addEventListener('touchmove', e => { if (arrasto && e.cancelable) e.preventDefault(); }, { passive: false });

/* ---------- Nova página e tipo ---------- */
export const tiposDeFolha = (rotulo, atual, fn) => escolha(rotulo, 'tipos',
  Object.entries(TIPOS).map(([valor, nome]) => ({ valor, nome, conteudo: [el('span', { className: 'amostra ' + valor }), el('small', { textContent: nome })] })), atual, fn);

/** Pautas simples e modelos prontos, com a prévia de cada um. */
export function modelosDeFolha(rotulo, atual, fn) {
  const g = escolha(rotulo, 'tipos modelos', Object.entries(MODELOS).map(([valor, { nome }]) => ({ valor, nome, conteudo: [el('canvas', { className: 'previa', width: 126, height: 178 }), el('small', { textContent: nome })] })), atual, fn);
  g.querySelectorAll('canvas').forEach((cv, i) => { const c = cv.getContext('2d'); c.scale(.126, .126); desenharFolha(c, { kind: Object.keys(MODELOS)[i], strokes: [] }); });
  return el('div', { className: 'escolhaFolha' }, tiposDeFolha(rotulo + ': simples', atual, fn), el('h3', { textContent: 'Modelos prontos' }), g);
}

let ondeAdicionar = 'depois';
$('bMais').onclick = () => {
  const corpo = el('div', { className: 'opcoes larga' });
  const montar = () => {
    corpo.replaceChildren(el('h2', { textContent: 'Nova página' }),
      escolha('Onde adicionar', 'segmentos', [{ valor: 'depois', nome: 'Depois desta' }, { valor: 'fim', nome: 'No fim' }], ondeAdicionar, v => { ondeAdicionar = v; montar(); }),
      modelosDeFolha('Tipo da nova página', null, kind => { fecharPop(); inserir({ id: uid(), kind, strokes: [] }, ondeAdicionar === 'fim' ? ed.pages.length : ed.at + 1); }));
  };
  montar();
  abrirPop($('bMais'), corpo, { rotulo: 'Nova página' });
};
export function escolherTipo(botao) {
  abrirPop(botao, el('div', { className: 'opcoes larga' }, el('h2', { textContent: 'Tipo desta página' }),
    modelosDeFolha('Tipo desta página', pagina().kind, kind => { fecharPop(); trocarTipo(kind); })), { rotulo: 'Tipo desta página' });
}
$('ant').onclick = () => ir(ed.at - 1);
$('prox').onclick = () => { if (ed.at < ed.pages.length - 1) ir(ed.at + 1); else inserir({ id: uid(), kind: Object.hasOwn(TIPOS, pagina().kind) ? pagina().kind : 'ruled', strokes: [] }, ed.pages.length); };
