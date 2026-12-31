// Avisos, menus, painéis flutuantes e animações.
import { $, el, icone, limitar } from './base.js';

const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
export function animar(e, quadros, ms = 200) {
  if (semMovimento.matches || !e.animate) return Promise.resolve();
  return e.animate(quadros, { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.catch(() => {});
}

/* ---------- Aviso curto ---------- */
let avisoT;
export function avisar(texto, acao, fn) {
  const t = $('toast');
  t.replaceChildren(el('span', { textContent: texto }));
  if (acao) t.append(el('button', { textContent: acao, onclick() { t.hidden = true; fn(); } }));
  if (t.hidden) { t.hidden = false; animar(t, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 180); }
  clearTimeout(avisoT);
  avisoT = setTimeout(() => { t.hidden = true; }, acao ? 7000 : 3500);
}
export const fecharAviso = () => { $('toast').hidden = true; };

/* ---------- Cartão fixo (salvamento com erro, atualização) ---------- */
export function cartao(id, texto, acoes, aoFechar) {
  $(id)?.remove();
  const c = el('div', { id, className: 'cartao', role: 'status' }, el('span', { textContent: texto }),
    ...acoes.map(([t, fn]) => el('button', { textContent: t, onclick: fn })));
  if (aoFechar) c.append(el('button', { className: 'fechar', 'aria-label': 'Fechar aviso', onclick() { c.remove(); aoFechar(); } }, icone('fechar')));
  $('flutuantes').prepend(c);
  return c;
}

/* ---------- Painel flutuante ancorado a um botão ---------- */
let ancora = null, ancoraFechada = null, fechouEm = 0, eventoFecho = null;

export function fecharPop() {
  const p = $('pop');
  if (p.hidden) return;
  p.hidden = true;
  p.replaceChildren();
  ancora?.setAttribute('aria-expanded', 'false');
  ancora = null;
}
export function abrirPop(botao, conteudo, { rotulo = 'Opções', papel = 'dialog' } = {}) {
  if (ancoraFechada === botao && performance.now() - fechouEm < 500) { ancoraFechada = null; return; }   // segundo toque fecha
  fecharPop();
  const p = $('pop');
  p.setAttribute('role', papel);
  p.setAttribute('aria-label', rotulo);
  p.replaceChildren(conteudo);
  p.hidden = false;
  ancora = botao;
  botao.setAttribute('aria-expanded', 'true');
  posicionar();
  const acima = p.dataset.lado === 'cima';
  animar(p, [{ opacity: 0, transform: `translateY(${acima ? 8 : -8}px) scale(.97)` }, { opacity: 1, transform: 'none' }], 160);
}
export function posicionar() {
  const p = $('pop');
  if (p.hidden || !ancora) return;
  const r = ancora.getBoundingClientRect(), m = 10, w = p.offsetWidth, h = p.offsetHeight;
  const acima = r.top + r.height / 2 > innerHeight / 2;
  p.dataset.lado = acima ? 'cima' : 'baixo';
  p.style.left = limitar(r.left + r.width / 2 - w / 2, m, Math.max(m, innerWidth - w - m)) + 'px';
  p.style.top = limitar(acima ? r.top - h - m : r.bottom + m, m, Math.max(m, innerHeight - h - m)) + 'px';
}
/** Este mesmo toque acabou de fechar um painel? */
export const fechouPainel = e => eventoFecho === e;

addEventListener('pointerdown', e => {
  const p = $('pop');
  if (p.hidden || p.contains(e.target)) return;
  ancoraFechada = ancora?.contains(e.target) ? ancora : null; fechouEm = performance.now(); eventoFecho = e;
  fecharPop();
}, true);
addEventListener('resize', () => { if (!$('pop').contains(document.activeElement) || !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) fecharPop(); });
addEventListener('keydown', e => {
  const p = $('pop');
  if (p.hidden) return;
  if (e.key === 'Escape') { const a = ancora; fecharPop(); a?.focus(); e.stopPropagation(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const bs = [...p.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    bs.at((i + (e.key === 'ArrowDown' ? 1 : -1)) % bs.length)?.focus();
    e.preventDefault(); e.stopPropagation();
  }
}, true);

/** Itens: [ícone, texto, função, {perigo}] ou null para um separador. */
export function menu(botao, itens) {
  abrirPop(botao, el('div', { className: 'menu' }, ...itens.map(it => it
    ? el('button', { role: 'menuitem', className: it[3]?.perigo ? 'perigo' : '', onclick() { fecharPop(); it[2](); } }, icone(it[0]), it[1])
    : el('hr'))), { papel: 'menu' });
}

/** Grupo de escolha única, com botões. */
export function escolha(rotulo, classe, itens, atual, fn) {
  return el('div', { className: classe, role: 'radiogroup', 'aria-label': rotulo }, ...itens.map(({ valor, nome, conteudo, ...props }) =>
    el('button', { role: 'radio', 'aria-checked': valor === atual, 'aria-label': nome, type: 'button', ...props, onclick() { fn(valor); } }, ...(conteudo || [nome]))));
}

/* ---------- Janela de mensagem ---------- */
/** Mostra uma janela com botões; cada ação roda dentro do próprio toque (necessário para compartilhar). */
export function janela(titulo, texto, acoes) {
  const d = $('mensagem');
  if (d.open) d.close();
  d.replaceChildren(el('h2', { textContent: titulo, id: 'mTitulo' }), el('p', { textContent: texto }),
    el('div', { className: 'fim' }, ...acoes.map(([t, fn, principal]) =>
      el('button', { textContent: t, className: principal ? 'principal' : '', onclick() { d.close(); fn?.(); } }))));
  d.showModal();
}
