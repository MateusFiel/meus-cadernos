// Editor: estado, desenho na tela, salvamento, histórico, seleção e navegação entre páginas.
import { W, H, $, r1, limitar, hoje } from './base.js';
import { gravar, lerPaginas, prefs, salvarPrefs, marcarMudanca } from './armazenamento.js';
import { desenharFolha, forma, naFolha, tintas, vincular } from './tracos.js';
import { desenharNota } from './modelos.js';
import { animar, avisar, cartao, fecharAviso, fecharPop } from './ui.js';

export const ed = {
  book: null, pages: [], at: 0,
  view: { s: 1, x: 0, y: 0 }, ajuste: 'largura',      // 'largura', 'inteira' ou null (zoom livre)
  cur: null, sel: null, nota: null,                    // traço em andamento, seleção do laço e nota selecionada {id, dx, dy, dw, dh}
  movendo: false, SW: 0, SH: 0, dpr: 1, ins: { t: 0, r: 0, b: 0 },
};
/** Pontos de ligação preenchidos pelos outros módulos. */
export const ganchos = { abortar() {}, terminar() {}, paginas() {}, miniatura() {}, salvarCopia() {}, nomear() {}, tocar() {}, notaMudou() {}, fecharTexto() { return false; } };

export const pagina = () => ed.pages[ed.at];
export const palco = $('palco');
const cena = $('cena'), folha = $('folha'), base = $('base'), viva = $('viva');
export const bc = base.getContext('2d'), lc = viva.getContext('2d', { desynchronized: true });

/* ---------- Desenho ---------- */
export const aplicar = c => { const { dpr: k, view: v } = ed; c.setTransform(k * v.s, 0, 0, k * v.s, k * v.x, k * v.y); };
export const limpar = c => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, base.width, base.height); };

let naFila = false;
export const depois = () => { if (!naFila) { naFila = true; requestAnimationFrame(render); } };

// Em páginas muito cheias, mover e dar zoom usa uma imagem pronta da folha; ao parar, redesenha nítido.
// A imagem é montada numa pausa e depois só recebe remendos, para nunca atrasar o começo de um traço.
const ESCALA = 1.5, PESADA = 9000;
let rascunho = null, chave = null, aquecerT, nitidoT;
const assinatura = pg => ({ s: pg.strokes, k: pg.kind, n: pg.notas, m: pg.marcas, a: pg.ancoras, l: pg.links, t: pg.titulo, id: pg.id });
const igual = (a, b, menos) => !!a && Object.keys(b).every(k => k === menos || a[k] === b[k]);
const pronta = pg => igual(chave, assinatura(pg));
function imagemPronta() {
  const pg = pagina();
  if (pronta(pg)) return rascunho;
  let peso = 0;
  for (const s of pg.strokes) peso += s.p.length;
  if (peso < PESADA) return null;
  if (!rascunho) { rascunho = document.createElement('canvas'); rascunho.width = W * ESCALA; rascunho.height = H * ESCALA; }
  const c = rascunho.getContext('2d');
  c.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
  desenharFolha(c, pg);
  chave = assinatura(pg);
  return rascunho;
}
function aquecer() {
  clearTimeout(aquecerT);
  aquecerT = setTimeout(() => {
    if (!ed.book || pronta(pagina())) return;
    if (ed.cur || ed.movendo) aquecer(); else imagemPronta();
  }, 1200);
}
/** Atualiza na imagem pronta só a área que mudou desde os traços `antes`. */
export function remendar(antes, [x0, y0, x1, y1]) {
  const pg = pagina();
  if (chave?.s !== antes || !igual(chave, assinatura(pg), 's')) return;
  const c = rascunho.getContext('2d'), a = n => Math.floor(n * ESCALA - 1) / ESCALA, z = n => Math.ceil(n * ESCALA + 1) / ESCALA;
  const clip = [a(x0), a(y0), z(x1), z(y1)];
  c.save(); c.beginPath(); c.rect(clip[0], clip[1], clip[2] - clip[0], clip[3] - clip[1]); c.clip();
  desenharFolha(c, pg, { clip });
  c.restore();
  chave.s = pg.strokes;
}
/** Fim do movimento: redesenha nítido assim que a caneta não estiver escrevendo. */
export function pararMovimento(ms = 60) {
  clearTimeout(nitidoT);
  nitidoT = setTimeout(() => { if (ed.cur) return pararMovimento(150); ed.movendo = false; render(); }, ms);
}

export function render() {
  naFila = false;
  if (!ed.book) return;
  const { view: v, cur, sel, SW, SH } = ed;
  folha.style.width = W * v.s + 'px';
  folha.style.height = H * v.s + 'px';
  folha.style.transform = `translate(${v.x}px,${v.y}px)`;
  limpar(bc); aplicar(bc);
  const img = ed.movendo && imagemPronta();
  if (img) bc.drawImage(img, 0, 0, W, H);
  else desenharFolha(bc, pagina(), { clip: [-v.x / v.s, -v.y / v.s, (SW - v.x) / v.s, (SH - v.y) / v.s], sem: cur?.move ? sel.set : null, semNota: cur?.nota ? ed.nota?.id : null });
  $('zoom').textContent = Math.round(v.s * 100) + '%';
  ganchos.notaMudou();
  if (!cur) sobrepor();
  if (!ed.movendo && !pronta(pagina())) aquecer();
}

/** Redesenha só um retângulo da folha, em unidades da folha. */
export function redesenhar([x0, y0, x1, y1]) {
  const { view: v, dpr: k } = ed;
  const X0 = Math.max(0, Math.floor((x0 * v.s + v.x) * k) - 2), Y0 = Math.max(0, Math.floor((y0 * v.s + v.y) * k) - 2);
  const X1 = Math.min(base.width, Math.ceil((x1 * v.s + v.x) * k) + 2), Y1 = Math.min(base.height, Math.ceil((y1 * v.s + v.y) * k) + 2);
  if (X1 <= X0 || Y1 <= Y0) return;
  bc.setTransform(1, 0, 0, 1, 0, 0);
  bc.save(); bc.beginPath(); bc.rect(X0, Y0, X1 - X0, Y1 - Y0); bc.clip();
  bc.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
  aplicar(bc);
  const paraFolha = (n, o) => (n / k - o) / v.s;
  desenharFolha(bc, pagina(), { clip: [paraFolha(X0, v.x), paraFolha(Y0, v.y), paraFolha(X1, v.x), paraFolha(Y1, v.y)] });
  bc.restore();
}

/** Camada de cima: borracha, laço e contorno da seleção. */
export function sobrepor() {
  const { cur, sel, view: v } = ed, px = 1 / v.s, sb = $('selecao');
  limpar(lc); aplicar(lc);
  lc.lineWidth = 2 * px; lc.strokeStyle = '#2F5BFF';
  if (cur?.tool === 'era') {
    lc.strokeStyle = '#17181Caa'; lc.fillStyle = '#ffffffaa'; lc.lineWidth = 1.5 * px;
    lc.beginPath(); lc.arc(cur.ult[0], cur.ult[1], cur.r, 0, 7); lc.fill(); lc.stroke();
  }
  if (cur?.poly) {
    lc.setLineDash([7 * px, 6 * px]); lc.beginPath();
    cur.poly.forEach((p, i) => i ? lc.lineTo(p[0], p[1]) : lc.moveTo(p[0], p[1]));
    lc.stroke(); lc.setLineDash([]);
  }
  desenharNotaSolta(px);
  if (!sel) { sb.hidden = true; return; }
  if (cur?.move) naFolha(lc, () => {
    const [x, y] = caixaCrua();
    lc.translate(sel.dx + x, sel.dy + y); lc.scale(sel.k, sel.k); lc.translate(-x, -y);
    tintas(lc, sel.set);
  });
  const b = caixa();
  contorno(b, px);
  alca(b[2], b[3], px);
  sb.hidden = !!cur;
  if (!cur) posicionarBarra(sb, b);
}
function contorno(b, px) {
  lc.lineWidth = 2 * px; lc.strokeStyle = '#2F5BFF'; lc.fillStyle = '#2F5BFF14';
  lc.setLineDash([7 * px, 6 * px]);
  lc.beginPath(); lc.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); lc.fill(); lc.stroke();
  lc.setLineDash([]);
}
function alca(x, y, px) { lc.beginPath(); lc.arc(x, y, 8 * px, 0, 7); lc.fillStyle = '#fff'; lc.fill(); lc.lineWidth = 2.5 * px; lc.strokeStyle = '#2F5BFF'; lc.stroke(); }

/** Nota selecionada: contorno, alça e, durante o arrasto, a própria nota com o que está escrito nela. */
function desenharNotaSolta(px) {
  const barra = $('barraNota'), { cur } = ed, n = notaAtual();
  if (!n) { barra.hidden = true; return; }
  const m = notaMovida();
  if (cur?.nota) naFolha(lc, () => {
    desenharNota(lc, m);
    lc.translate(m.x - n.x, m.y - n.y);
    tintas(lc, pagina().strokes.filter(s => s.n === n.id));
  });
  lc.lineWidth = 2.5 * px; lc.strokeStyle = '#2F5BFF';
  lc.strokeRect(m.x - 3 * px, m.y - 3 * px, m.w + 6 * px, m.h + 6 * px);
  alca(m.x + m.w, m.y + m.h, px);
  barra.hidden = !!cur;
  if (!cur) posicionarBarra(barra, [m.x, m.y, m.x + m.w, m.y + m.h]);
}
export const notaAtual = () => ed.nota && pagina().notas?.find(n => n.id === ed.nota.id);
export function notaMovida() {
  const n = notaAtual(), { dx = 0, dy = 0, dw = 0, dh = 0 } = ed.nota;
  const w = limitar(n.w + dw, 120, 700), h = limitar(n.h + dh, 90, 900);
  return { ...n, w: r1(w), h: r1(h), x: r1(limitar(n.x + dx, 40 - w, W - 40)), y: r1(limitar(n.y + dy, 0, H - 40)) };
}
/** Fixa a nota na posição nova, levando junto a escrita que está nela. */
export function assentarNota() {
  const n = notaAtual(), m = notaMovida(), pg = pagina();
  ed.nota = { id: n.id };
  if (m.x === n.x && m.y === n.y && m.w === n.w && m.h === n.h) return render();
  mudar({ notas: pg.notas.map(x => x === n ? m : x), strokes: pg.strokes.map(s => s.n === n.id ? transformado(s, 0, 0, m.x - n.x, m.y - n.y, 1) : s) });
  render(); ganchos.miniatura();
}

function posicionarBarra(sb, b) {
  const { view: v, SW, SH, ins } = ed, meia = sb.offsetWidth / 2 + 10, alt = sb.offsetHeight;
  let topo = b[1] * v.s + v.y - alt - 14;
  if (topo < ins.t) topo = b[3] * v.s + v.y + 18;
  sb.style.left = limitar((b[0] + b[2]) / 2 * v.s + v.x, meia, Math.max(meia, SW - meia)) + 'px';
  sb.style.top = limitar(topo, ins.t, Math.max(ins.t, SH - ins.b - alt)) + 'px';
}

/* ---------- Enquadramento ---------- */
const MARGEM = 12;
const larguraUtil = () => ed.SW - ed.ins.r;
const escalaLargura = () => Math.min(1.25, (larguraUtil() - 2 * MARGEM) / W);
const escalaInteira = () => Math.min(escalaLargura(), (ed.SH - ed.ins.t - ed.ins.b) / H);
export const cabeNaLargura = () => W * ed.view.s <= larguraUtil() + 1;

/** Mantém a folha à vista e fora de baixo das barras. */
export function enquadrar() {
  const v = ed.view, w = W * v.s, h = H * v.s, LU = larguraUtil(), { t, b } = ed.ins;
  v.x = w + 2 * MARGEM <= LU + .5 ? (LU - w) / 2 : limitar(v.x, LU - w - MARGEM, MARGEM);
  v.y = h + t + b <= ed.SH + .5 ? t + (ed.SH - t - b - h) / 2 : limitar(v.y, ed.SH - h - b, t);
}
export function ajustar(modo) {
  ed.ajuste = modo;
  ed.view = { s: modo === 'inteira' ? escalaInteira() : escalaLargura(), x: 0, y: ed.ins.t };
  enquadrar();
  depois();
}
export const alternarAjuste = () => ajustar(ed.ajuste === 'largura' ? 'inteira' : 'largura');

export function zoomEm(k, x, y) {
  const v = ed.view, s = limitar(v.s * k, .25, 6);
  k = s / v.s;
  v.x = x - (x - v.x) * k; v.y = y - (y - v.y) * k; v.s = s;
  ed.ajuste = null;
  enquadrar(); depois();
}

/** Mede o palco e as barras; chamada ao girar o iPad, abrir o painel ou mover a barra. */
export function medir() {
  if (!ed.book || !palco.clientWidth) return;
  const antes = ed.SW, largo = palco.clientWidth, alto = palco.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const cab = $('cabeca'), barra = $('barra'), nav = $('nav'), painel = $('painel'), embaixo = prefs.barra === 'baixo';
  const base1 = cab.offsetTop + cab.offsetHeight;
  ed.ins = {
    t: (embaixo ? base1 : barra.offsetTop + barra.offsetHeight) + MARGEM,
    b: alto - Math.min(nav.offsetTop, embaixo ? barra.offsetTop : Infinity) + MARGEM,
    r: !painel.hidden && largo >= 1000 ? painel.offsetWidth + MARGEM : 0,
  };
  if (largo !== ed.SW || alto !== ed.SH || dpr !== ed.dpr) {
    ganchos.abortar();
    Object.assign(ed, { SW: largo, SH: alto, dpr });
    for (const c of [base, viva]) { c.width = Math.round(largo * dpr); c.height = Math.round(alto * dpr); }
  }
  if (!antes) ajustar('largura');
  else if (ed.ajuste) {
    const y = ed.view.y / ed.view.s, noTopo = ed.view.y >= MARGEM;
    ajustar(ed.ajuste);
    if (!noTopo) ed.view.y = y * ed.view.s;
  } else { const k = largo / antes; ed.view.s = limitar(ed.view.s * k, .25, 6); ed.view.x *= k; ed.view.y *= k; }
  enquadrar();
  render();
}
new ResizeObserver(medir).observe(palco);

/* ---------- Salvamento ---------- */
const sujas = new Set();
let livroSujo = false, salvarT, desde = 0, vez = 0, emCurso = Promise.resolve(true);

function estado(texto, erro = false) { const s = $('salvo'); s.textContent = texto; s.classList.toggle('erro', erro); }

export function tocar(pg = pagina()) {
  if (pg) sujas.add(pg);
  livroSujo = true;
  ed.book.updated = ed.book.used = Date.now();
  desde ||= Date.now();
  marcarMudanca();
  estado('Salvando…');
  agendar();
}
function agendar() {
  clearTimeout(salvarT);
  // Escrevendo sem pausa, salva pelo menos a cada 3s; nunca no meio de um traço, para não travar a tinta.
  salvarT = setTimeout(() => ed.cur ? agendar() : salvar(), desde && Date.now() - desde > 3000 ? 0 : 350);
}
/** Grava o que mudou. A transação começa na hora, por isso serve também ao sair do app. */
export function salvar() {
  clearTimeout(salvarT);
  if (!sujas.size && !livroSujo) return emCurso;
  const pages = [...sujas], livro = ed.book, n = ++vez;
  sujas.clear(); livroSujo = false; desde = 0;
  emCurso = gravar({ pages, books: livro ? [livro] : [] }).then(() => {
    if (n === vez && !sujas.size && !livroSujo) { estado('Salvo'); $('falha')?.remove(); }
    return true;
  }, e => {
    console.error('Falha ao salvar', e);
    if (ed.book !== livro) return false;
    pages.forEach(p => { if (ed.pages.includes(p)) sujas.add(p); });
    livroSujo = true;
    estado('Não foi possível salvar', true);
    if (!$('falha')) cartao('falha', e?.name === 'QuotaExceededError' ? 'O iPad está sem espaço para salvar.' : 'Não foi possível salvar. Não feche o app.',
      [['Tentar de novo', () => { estado('Salvando…'); salvar(); }], ['Salvar cópia', () => ganchos.salvarCopia()]]);
    clearTimeout(salvarT);
    salvarT = setTimeout(salvar, 5000);
    return false;
  });
  return emCurso;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && ed.book) { ganchos.terminar(); salvar(); } });
addEventListener('pagehide', () => { if (ed.book) { ganchos.terminar(); salvar(); } });

/* ---------- Histórico (por página) ---------- */
const PASSOS = 200;
let hist = new Map();
const historico = pg => { if (!hist.has(pg.id)) hist.set(pg.id, { u: [], r: [] }); return hist.get(pg.id); };

const CAMPOS = ['strokes', 'notas', 'marcas', 'ancoras', 'links'];
const retrato = pg => Object.fromEntries(CAMPOS.map(k => [k, pg[k]]));

/** Aplica mudanças ({strokes, notas, marcas, ancoras, links}) guardando o estado anterior. Os valores são sempre trocados, nunca alterados. */
export function mudar(novo, antes = null, pg = pagina()) {
  const h = historico(pg);
  h.u.push({ ...retrato(pg), ...antes });
  if (h.u.length > PASSOS) h.u.shift();
  h.r = [];
  Object.assign(pg, novo);
  tocar(pg);
  botoes();
}
export const registrar = (strokes, antes, pg) => mudar({ strokes }, antes && { strokes: antes }, pg);
function passo(a, b) {
  const pg = pagina(), h = historico(pg);
  if (!h[a].length || ed.cur) return;
  ganchos.fecharTexto();
  if (!h[a].length) return;
  h[b].push(retrato(pg));
  Object.assign(pg, h[a].pop());
  ed.sel = null;
  if (ed.nota && !notaAtual()) ed.nota = null;
  tocar(); botoes(); render(); ganchos.miniatura();
}
export const desfazer = () => passo('u', 'r'), refazer = () => passo('r', 'u');
function botoes() { const h = historico(pagina()); $('bDesfazer').disabled = !h.u.length; $('bRefazer').disabled = !h.r.length; }

/* ---------- Seleção do laço ---------- */
export const selecionar = (set, anc = new Set()) => { ed.sel = { set, anc, dx: 0, dy: 0, k: 1 }; };
function caixaCrua() {
  let b = [1e9, 1e9, -1e9, -1e9];
  for (const s of ed.sel.set) { const g = forma(s).b; b = [Math.min(b[0], g[0]), Math.min(b[1], g[1]), Math.max(b[2], g[2]), Math.max(b[3], g[3])]; }
  return b;
}
export function caixa() {
  const b = caixaCrua(), { dx, dy, k } = ed.sel;
  return [b[0] + dx - 8, b[1] + dy - 8, b[0] + (b[2] - b[0]) * k + dx + 8, b[1] + (b[3] - b[1]) * k + dy + 8];
}
export function soltarSelecao() { if (ed.sel || ed.nota) { ed.sel = ed.nota = null; render(); } }

/** Traço movido (dx, dy) e ampliado k vezes a partir de (ox, oy). */
export function transformado(s, ox, oy, dx, dy, k) {
  const q = { ...s, p: s.p.map((v, i) => i % 3 === 0 ? r1(ox + (v - ox) * k + dx) : i % 3 === 1 ? r1(oy + (v - oy) * k + dy) : v) };
  if (k !== 1) q.w = Math.round(limitar(s.w * k, .5, 200) * 100) / 100;
  return q;
}
function trocarSelecionados(fn, extra = {}) {
  const { sel } = ed, set = new Set(), pg = pagina();
  mudar({ ...extra, strokes: pg.strokes.map(s => { if (!sel.set.has(s)) return s; const q = vincular(pg, fn(s)); set.add(q); return q; }) });
  selecionar(set, sel.anc);
  render(); ganchos.miniatura();
}
/** Fixa a seleção onde foi solta, no tamanho novo. Links criados sobre a escrita vão junto. */
export function assentar() {
  const { dx, dy, k, anc } = ed.sel, [ox, oy] = caixaCrua(), pg = pagina();
  if (!dx && !dy && k === 1) return render();
  const x = v => r1(ox + (v - ox) * k + dx), y = v => r1(oy + (v - oy) * k + dy);
  trocarSelecionados(s => transformado(s, ox, oy, dx, dy, k), anc.size ? { ancoras: pg.ancoras.map(a => anc.has(a.id) ? { ...a, b: [x(a.b[0]), y(a.b[1]), x(a.b[2]), y(a.b[3])] } : a) } : {});
}
export const recolorir = c => { if (ed.sel) trocarSelecionados(s => ({ ...s, c })); };
export function duplicarSelecao() {
  if (!ed.sel) return;
  const pg = pagina(), novos = [...ed.sel.set].map(s => vincular(pg, transformado(s, 0, 0, 30, 30, 1)));
  registrar([...pg.strokes, ...novos]);
  selecionar(new Set(novos));
  render(); ganchos.miniatura();
}
export function excluirSelecao() {
  if (!ed.sel) return;
  const { set, anc } = ed.sel, pg = pagina();
  ed.sel = null;
  mudar({ strokes: pg.strokes.filter(s => !set.has(s)), ...(anc.size ? { ancoras: pg.ancoras.filter(a => !anc.has(a.id)) } : {}) });
  render(); ganchos.miniatura();
}

/* ---------- Páginas ---------- */
const ordenar = () => { ed.book.pages = ed.pages.map(p => p.id); };

function rotulos() {
  const ultima = ed.at === ed.pages.length - 1;
  $('pos').textContent = `${ed.at + 1} de ${ed.pages.length}`;
  $('ant').disabled = !ed.at;
  $('proxI').setAttribute('href', ultima ? '#i-mais' : '#i-avancar');
  $('prox').setAttribute('aria-label', ultima ? 'Nova página no fim' : 'Próxima página');
  botoes();
}
/** Dia da agenda aberto e deixado em branco: some sozinho ao sair, para não encher o caderno. */
const descartavel = pg => pg.kind === 'dia' && pg.data !== hoje() && !pg.strokes.length && !pg.notas?.length && !pg.ancoras?.length
  && !Object.keys(pg.marcas || {}).length && !Object.keys(pg.links || {}).length && !hist.get(pg.id)?.u.length;

/** Vai para a página `n`. */
export function ir(n, { animada = true, manterVista = false } = {}) {
  ganchos.abortar(); ganchos.fecharTexto();
  ed.nota = null;
  const alvo = ed.pages[limitar(n, 0, ed.pages.length - 1)], sai = pagina();
  if (sai && alvo !== sai && alvo.kind === 'dia' && descartavel(sai)) {
    ed.pages.splice(ed.at, 1);
    sujas.delete(sai); ordenar(); tocar(null);
    n = ed.pages.indexOf(alvo);
    if (n >= ed.at) ed.at--;                                               // mantém o sentido da animação
  }
  const de = ed.at;
  ed.movendo = false;
  ed.sel = null;
  ed.at = limitar(n, 0, ed.pages.length - 1);
  ed.book.last = ed.at;
  if (!manterVista) { ed.view.y = ed.ins.t; enquadrar(); }
  livroSujo = true;
  agendar();
  rotulos(); render(); ganchos.paginas();
  if (animada && de !== ed.at) {
    const d = ed.at > de ? 1 : -1;
    animar(cena, [{ transform: `translateX(${56 * d}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], 200);
  }
}
export function inserir(pg, i) {
  ganchos.abortar();
  ed.pages.splice(i, 0, pg);
  ordenar(); tocar(pg);
  ed.at = i > ed.at ? ed.at : ed.at + 1;
  ir(i);
}
export function excluirPagina(i) {
  if (ed.pages.length === 1) return avisar('O caderno precisa ter pelo menos uma página.');
  ganchos.abortar();
  const dono = ed.book, [pg] = ed.pages.splice(i, 1);
  sujas.delete(pg);
  ordenar(); tocar(null);
  if (i < ed.at) ed.at--;
  ir(Math.min(ed.at, ed.pages.length - 1), { animada: false });
  avisar('Página excluída', 'Desfazer', () => {
    if (ed.book === dono) return inserir(pg, Math.min(i, ed.pages.length));
    dono.pages.splice(Math.min(i, dono.pages.length), 0, pg.id);          // o caderno já foi fechado
    gravar({ pages: [pg], books: [dono] }).catch(() => avisar('Não foi possível recuperar a página.'));
  });
}
export function moverPagina(de, para) {
  para = limitar(para, 0, ed.pages.length - 1);
  if (de === para) return ganchos.paginas();
  ganchos.abortar();
  const atual = pagina(), [pg] = ed.pages.splice(de, 1);
  ed.pages.splice(para, 0, pg);
  ed.at = ed.pages.indexOf(atual);
  ed.book.last = ed.at;
  ordenar(); tocar(null);
  rotulos(); ganchos.paginas();
}
export const irPara = id => { const i = ed.pages.findIndex(p => p.id === id); if (i >= 0) ir(i); return i >= 0; };
export function trocarTipo(kind) { pagina().kind = kind; tocar(); render(); ganchos.miniatura(); }
export function limparPagina() {
  ganchos.abortar(); ganchos.fecharTexto();
  const pg = pagina(), antes = retrato(pg), vazia = [];
  if (!antes.strokes.length && !antes.notas?.length && !antes.ancoras?.length && !Object.keys(antes.marcas || {}).length) return avisar('Esta página já está vazia.');
  ed.sel = ed.nota = null;
  mudar({ strokes: vazia, notas: [], marcas: {}, ancoras: [] }); render(); ganchos.miniatura();
  const dono = ed.book;
  avisar('Página limpa', 'Desfazer', () => {
    if (ed.book !== dono) return;
    mudar({ ...antes, strokes: pg.strokes === vazia ? antes.strokes : [...antes.strokes, ...pg.strokes], notas: [...(antes.notas || []), ...(pg.notas || [])] }, null, pg);
    render(); ganchos.paginas(); ganchos.miniatura();
  });
}

/* ---------- Abrir e fechar ---------- */
export async function abrirCaderno(b, origem) {
  const lidas = await lerPaginas(b.pages, 15000);                      // se a leitura falhar, não abre: nunca mostra folha em branco no lugar
  Object.assign(ed, {
    book: b, pages: lidas.map((p, i) => p || { id: b.pages[i], kind: 'blank', strokes: [] }),
    sel: null, cur: null, nota: null, SW: 0, SH: 0, movendo: false, at: 0,
  });
  if (!ed.pages.length) throw new Error('caderno sem páginas');
  ed.at = limitar(b.last || 0, 0, ed.pages.length - 1);
  hist = new Map(); sujas.clear();
  b.used = Date.now(); livroSujo = true;
  prefs.book = b.id; salvarPrefs();
  $('estante').hidden = true; $('editor').hidden = false;
  $('nome').textContent = b.name;
  $('bCalendario').hidden = !b.agenda;
  document.title = b.name + ' · Meus Cadernos';
  estado('Salvo');
  rotulos(); medir(); ganchos.paginas();
  agendar();
  if (origem) {
    $('editor').style.transformOrigin = `${origem.left + origem.width / 2}px ${origem.top + origem.height / 2}px`;
    animar($('editor'), [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], 230);
  }
}
/** Fecha o caderno; devolve false (e continua aberto) se não conseguir salvar. */
export async function fecharCaderno() {
  if (!ed.book) return true;
  ganchos.abortar(); ganchos.fecharTexto(); fecharPop();
  do { if (!await salvar()) { avisar('Ainda não foi possível salvar. O caderno continua aberto.'); return false; } } while (sujas.size || livroSujo);
  clearTimeout(salvarT);
  ed.book = null; ed.pages = []; ed.sel = ed.nota = null;
  chave = null;
  fecharAviso();
  prefs.book = null; salvarPrefs();
  document.title = 'Meus Cadernos';
  $('editor').hidden = true; $('estante').hidden = false;
  animar($('estante'), [{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'none' }], 200);
  return true;
}
