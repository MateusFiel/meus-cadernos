// Editor: estado, desenho na tela, salvamento, histórico, seleção e navegação entre páginas.
import { W, H, $, r1, limitar, hoje, plural, uid } from './base.js';
import { gravar, lerPaginas, prefs, salvarPrefs, marcarMudanca } from './armazenamento.js';
import { desenharFolha, distancia, forma, margem, naFolha, tintas, vincular } from './tracos.js';
import { desenharNota } from './modelos.js';
import { alcaEm, alcasDe, comPontas, ehFigura, esticar, figuraDePontas } from './objetos.js';
import { animar, avisar, cartao, fecharAviso, fecharPop } from './ui.js';

export const ed = {
  book: null, pages: [], at: 0,
  view: { s: 1, x: 0, y: 0 }, ajuste: 'largura',      // 'largura', 'inteira' ou null (zoom livre)
  cur: null, sel: null, nota: null,                    // traço em andamento, seleção e nota selecionada {id, r: caixa durante o arrasto}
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
  else desenharFolha(bc, pagina(), { clip: [-v.x / v.s, -v.y / v.s, (SW - v.x) / v.s, (SH - v.y) / v.s], sem: cur?.move ? sel?.set : null, semNotas: cur?.move ? (ed.nota ? new Set([ed.nota.id]) : sel?.notas) : null });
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
  if (cur?.move) naFolha(lc, () => desenharArrastados());
  if (!sel.pontas) contorno(caixa(), px);
  for (const [, x, y] of alcas().lista) alca(x, y, px);
  sb.hidden = !!cur;
  $('sCor').hidden = !sel.set.size;
  if (!cur) posicionarBarra(sb, caixa());
}
function contorno(b, px) {
  lc.lineWidth = 2 * px; lc.strokeStyle = '#2F5BFF'; lc.fillStyle = '#2F5BFF14';
  lc.setLineDash([7 * px, 6 * px]);
  lc.beginPath(); lc.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); lc.fill(); lc.stroke();
  lc.setLineDash([]);
}
function alca(x, y, px) { lc.beginPath(); lc.arc(x, y, 8 * px, 0, 7); lc.fillStyle = '#fff'; lc.fill(); lc.lineWidth = 2.5 * px; lc.strokeStyle = '#2F5BFF'; lc.stroke(); }

/** O que está sendo arrastado, já na posição e no tamanho novos. */
function desenharArrastados() {
  const { sel } = ed, pg = pagina();
  if (sel.novo) return tintas(lc, [sel.novo]);
  const b = caixaCrua(), { kx, ky, kw } = fator();
  const pontos = [...sel.set].reduce((n, s) => n + s.p.length, 0), mexe = kx !== 1 || ky !== 1;
  let tracos = [...sel.set];
  // Ao esticar, redesenha de verdade para a espessura sair certa; em seleções enormes, só amplia o desenho.
  const real = mexe && pontos < 18000;
  if (real) tracos = tracos.map(s => transformado(s, b[0], b[1], sel.r[0] - b[0], sel.r[1] - b[1], kx, ky, kw));
  const comMatriz = fn => { lc.save(); if (sel.r) { lc.translate(sel.r[0], sel.r[1]); lc.scale(kx, ky); lc.translate(-b[0], -b[1]); } fn(); lc.restore(); };
  const riscar = lista => real ? tintas(lc, lista) : comMatriz(() => tintas(lc, lista));
  riscar(tracos.filter(s => !sel.notas.has(s.n)));
  for (const n of pg.notas || []) if (sel.notas.has(n.id)) { desenharNota(lc, levada(n)); riscar(tracos.filter(s => s.n === n.id)); }
}

/** Nota selecionada: contorno, alças e, durante o arrasto, a própria nota com o que está escrito nela. */
function desenharNotaSolta(px) {
  const barra = $('barraNota'), { cur } = ed, n = notaAtual();
  if (!n) { barra.hidden = true; return; }
  const m = notaMovida();
  if (cur?.move) naFolha(lc, () => {
    desenharNota(lc, m);
    if (soMudouDeLugar(n, m)) lc.translate(m.x - n.x, m.y - n.y);
    tintas(lc, pagina().strokes.filter(s => s.n === n.id));
  });
  if (!$('textoNota').hidden) { barra.hidden = true; return; }
  lc.lineWidth = 2.5 * px; lc.strokeStyle = '#2F5BFF';
  lc.strokeRect(m.x - 3 * px, m.y - 3 * px, m.w + 6 * px, m.h + 6 * px);
  for (const [, x, y] of alcas().lista) alca(x, y, px);
  barra.hidden = !!cur;
  if (!cur) posicionarBarra(barra, [m.x, m.y, m.x + m.w, m.y + m.h]);
}
export const notaAtual = () => ed.nota && pagina().notas?.find(n => n.id === ed.nota.id);
const caixaDaNota = n => [n.x, n.y, n.x + n.w, n.y + n.h];
const soMudouDeLugar = (n, m) => n.w === m.w && n.h === m.h;
const naCaixaNova = (n, [x0, y0, x1, y1]) => ({ ...n, x: r1(x0), y: r1(y0), w: r1(x1 - x0), h: r1(y1 - y0) });
export function notaMovida() { const n = notaAtual(); return ed.nota.r ? naCaixaNova(n, ed.nota.r) : n; }
/** Fixa a nota na posição nova. Ao mover, a escrita que está nela vai junto; ao mudar o tamanho, a escrita fica onde está. */
export function assentarNota() {
  const n = notaAtual(), m = notaMovida(), pg = pagina();
  ed.nota = { id: n.id };
  if (m.x === n.x && m.y === n.y && soMudouDeLugar(n, m)) return render();
  const leva = soMudouDeLugar(n, m);
  mudar({ notas: pg.notas.map(x => x === n ? m : x), ...(leva && { strokes: pg.strokes.map(s => s.n === n.id ? transformado(s, 0, 0, m.x - n.x, m.y - n.y, 1) : s) }) });
  render(); ganchos.miniatura();
}

/* ---------- Pegar, mover e esticar o que está selecionado ---------- */
/** Alças visíveis agora: {lista: [[id, x, y]], caixa}. */
function alcas() {
  if (!$('textoNota').hidden) return { lista: [], caixa: [0, 0, 0, 0] };
  const px = 1 / ed.view.s;
  if (ed.nota && notaAtual()) { const m = notaMovida(), b = [m.x - 3 * px, m.y - 3 * px, m.x + m.w + 3 * px, m.y + m.h + 3 * px]; return { lista: alcasDe(b, ed.view.s), caixa: b }; }
  if (!ed.sel) return { lista: [], caixa: [0, 0, 0, 0] };
  const { pontas, novo } = ed.sel, b = caixa();
  if (pontas) { const p = (novo || pontas.s).p; return { lista: [['a', p[0], p[1]], ['b', p.at(-3), p.at(-2)]], caixa: b }; }
  return { lista: alcasDe(b, ed.view.s), caixa: b };
}
export const alcaNoPonto = (x, y, raio) => { const { lista, caixa: b } = alcas(); return alcaEm(lista, x, y, raio / ed.view.s, b); };
/** O ponto está sobre o que está selecionado? */
export function naSelecao(x, y, folga = 0) {
  const { lista, caixa: b } = alcas(), f = folga / ed.view.s;
  if (!lista.length) return false;
  if (ed.sel?.pontas) { const { p } = ed.sel.pontas.s; for (let i = 3; i < p.length; i += 3) if (distancia(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) < f + 10 / ed.view.s) return true; return false; }
  return x > b[0] - f && x < b[2] + f && y > b[1] - f && y < b[3] + f;
}
/** Arrasta a seleção por (dx, dy), pela alça `id` ou inteira. Sempre deixa um pedaço dentro da folha. */
export function arrastar(dx, dy, id) {
  const n = notaAtual(), { sel } = ed, b = n ? caixaDaNota(n) : caixaCrua();
  if (sel?.pontas && id) {
    const { s, nome } = sel.pontas, a = [s.p[0], s.p[1]], z = [s.p.at(-3), s.p.at(-2)], alvo = id === 'a' ? a : z;
    alvo[0] = limitar(alvo[0] + dx, 0, W); alvo[1] = limitar(alvo[1] + dy, 0, H);
    if (nome !== 'cotovelo') endireitarPonta(id === 'a' ? z : a, alvo);
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) > 8) sel.novo = comPontas(s, nome, a, z);
    return;
  }
  const mover = (x, y) => [b[0] + x, b[1] + y, b[2] + x, b[3] + y];
  (n ? ed.nota : sel).r = id ? esticar(b, id, dx, dy, n || sel.livre, n ? [70, 50] : undefined, !n)
    : mover(limitar(dx, Math.min(0, 38 - b[2]), Math.max(0, W - 38 - b[0])), limitar(dy, Math.min(0, 38 - b[3]), Math.max(0, H - 38 - b[1])));
}
/** Perto da horizontal ou da vertical, a linha encaixa. */
function endireitarPonta(fixa, p) {
  const dx = Math.abs(p[0] - fixa[0]), dy = Math.abs(p[1] - fixa[1]);
  if (dy < 8 && dx > 60) p[1] = fixa[1]; else if (dx < 8 && dy > 60) p[0] = fixa[0];
}
export const soltarArrasto = () => { if (ed.nota) assentarNota(); else if (ed.sel) assentar(); };

function posicionarBarra(sb, b) {
  const { view: v, SW, SH, ins } = ed, meia = sb.offsetWidth / 2 + 10, alt = sb.offsetHeight;
  let topo = b[1] * v.s + v.y - alt - 26;                              // longe das alças
  if (topo < ins.t) topo = b[3] * v.s + v.y + 28;
  sb.style.left = limitar((b[0] + b[2]) / 2 * v.s + v.x, meia, Math.max(meia, SW - meia)) + 'px';
  sb.style.top = limitar(topo, ins.t, Math.max(ins.t, SH - ins.b - alt)) + 'px';
}

/* ---------- Enquadramento ---------- */
const MARGEM = 12;
const larguraUtil = () => ed.SW - ed.ins.r;
const escalaLargura = () => Math.min(1.25, (larguraUtil() - 2 * MARGEM) / W);
const escalaInteira = () => Math.min(escalaLargura(), (ed.SH - ed.ins.t - ed.ins.b) / H);
export const cabeNaLargura = () => W * ed.view.s <= larguraUtil() + 1;

/** Posição inicial: no topo, ou centralizada quando a folha cabe inteira. */
function noAlto() {
  const h = H * ed.view.s, { t, b } = ed.ins;
  ed.view.y = h + t + b <= ed.SH + .5 ? t + (ed.SH - t - b - h) / 2 : t;
}
/** Mantém a folha à vista. Na vertical há folga nos dois lados: dá para puxar o topo ou o fim da folha até perto do meio da tela. */
export function enquadrar() {
  const v = ed.view, w = W * v.s, h = H * v.s, LU = larguraUtil(), { t, b } = ed.ins;
  v.x = w + 2 * MARGEM <= LU + .5 ? (LU - w) / 2 : limitar(v.x, LU - w - MARGEM, MARGEM);
  const fim = ed.SH - h - b, folga = .42 * (ed.SH - t - b);
  v.y = limitar(v.y, Math.min(fim, t) - folga, Math.max(fim, t) + folga);
}
export function ajustar(modo) {
  ed.ajuste = modo;
  ed.view = { s: modo === 'inteira' ? escalaInteira() : escalaLargura(), x: 0, y: 0 };
  noAlto(); enquadrar();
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

/* ---------- Seleção ---------- */
/** Seleciona traços, links sobre a escrita e notas. Uma nota sozinha vira `ed.nota`, que tem as próprias opções. */
export function selecionar(set, anc = new Set(), notas = new Set()) {
  set = new Set(set);
  if (notas.size) for (const s of pagina().strokes) if (notas.has(s.n)) set.add(s);
  if (notas.size === 1 && [...set].every(s => notas.has(s.n))) { ed.sel = null; ed.nota = { id: [...notas][0] }; return; }
  const so = set.size === 1 && !notas.size ? [...set][0] : null, nome = so && figuraDePontas(so);
  ed.nota = null;
  ed.sel = { set, anc, notas, r: null, novo: null, pontas: nome ? { s: so, nome } : null, livre: !notas.size && [...set].every(ehFigura) };
}
/** Links criados sobre a escrita que está nesta caixa. */
const ancorasEm = b => new Set((pagina().ancoras || []).filter(a => { const x = (a.b[0] + a.b[2]) / 2, y = (a.b[1] + a.b[3]) / 2; return x > b[0] && x < b[2] && y > b[1] && y < b[3]; }).map(a => a.id));
/** Seleciona o que `objetoEm` encontrou. */
export function pegarObjeto(o) {
  if (o.nota) return selecionar(new Set(), new Set(), new Set([o.nota]));
  selecionar(o.set);
  if (!ed.sel.livre) ed.sel.anc = ancorasEm(caixaCrua());
}
const juntar = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
function caixaCrua() {
  let b = [1e9, 1e9, -1e9, -1e9];
  for (const s of ed.sel.set) {                                          // figuras: sem a espessura, para o lado oposto à alça não sair do lugar
    const f = forma(s).b, m = ed.sel.livre ? Math.min(margem(s), (f[2] - f[0]) / 2 - .5, (f[3] - f[1]) / 2 - .5) : 0;
    b = juntar(b, [f[0] + m, f[1] + m, f[2] - m, f[3] - m]);
  }
  if (ed.sel.notas.size) for (const n of pagina().notas || []) if (ed.sel.notas.has(n.id)) b = juntar(b, caixaDaNota(n));
  return b;
}
export function caixa() {
  const { r, novo } = ed.sel, b = novo ? forma(novo).b : r || caixaCrua();
  return [b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8];
}
/** Quanto a seleção cresceu em cada direção; a espessura só acompanha quando a escrita muda de tamanho por igual. */
function fator() {
  const { r, livre } = ed.sel, b = caixaCrua();
  if (!r) return { kx: 1, ky: 1, kw: 1 };
  const perto = k => Math.abs(k - 1) < 1e-6 ? 1 : k, kx = perto((r[2] - r[0]) / (b[2] - b[0])), ky = perto((r[3] - r[1]) / (b[3] - b[1]));
  return { kx, ky, kw: livre || Math.abs(kx - ky) > 1e-6 ? 1 : kx };
}
function levada(n) {
  const { r } = ed.sel, b = caixaCrua(), { kx, ky } = fator();
  if (!r) return n;
  const x = r[0] + (n.x - b[0]) * kx, y = r[1] + (n.y - b[1]) * ky;
  return naCaixaNova(n, [x, y, x + n.w * kx, y + n.h * ky]);
}
export function soltarSelecao() { if (ed.sel || ed.nota) { ed.sel = ed.nota = null; render(); } }

/** Traço movido (dx, dy) e ampliado kx por ky a partir de (ox, oy); `kw` é o quanto a espessura muda. */
export function transformado(s, ox, oy, dx, dy, kx, ky = kx, kw = kx) {
  const q = { ...s, p: s.p.map((v, i) => i % 3 === 0 ? r1(ox + (v - ox) * kx + dx) : i % 3 === 1 ? r1(oy + (v - oy) * ky + dy) : v) };
  if (kw !== 1) q.w = Math.round(limitar(s.w * kw, .5, 200) * 100) / 100;
  return q;
}
function trocarSelecionados(fn, extra = {}) {
  const { sel } = ed, set = new Set(), pg = pagina(), notas = extra.notas || pg.notas;
  mudar({ ...extra, strokes: pg.strokes.map(s => {
    if (!sel.set.has(s)) return s;
    const q = fn(s), r = sel.notas.has(s.n) ? q : vincular({ notas }, q);     // a escrita de uma nota selecionada continua presa a ela
    set.add(r);
    return r;
  }) });
  selecionar(set, sel.anc, sel.notas);
  render(); ganchos.miniatura();
}
/** Fixa a seleção onde foi solta, no tamanho novo. Notas e links sobre a escrita vão junto. */
export function assentar() {
  const { r, novo, anc, notas } = ed.sel, pg = pagina(), extra = {};
  if (novo) return trocarSelecionados(() => novo);
  const b = caixaCrua();
  if (!r || r.every((v, i) => Math.abs(v - b[i]) < .05)) { ed.sel.r = null; return render(); }
  const { kx, ky, kw } = fator(), x = v => r1(r[0] + (v - b[0]) * kx), y = v => r1(r[1] + (v - b[1]) * ky);
  if (anc.size) extra.ancoras = pg.ancoras.map(a => anc.has(a.id) ? { ...a, b: [x(a.b[0]), y(a.b[1]), x(a.b[2]), y(a.b[3])] } : a);
  if (notas.size) extra.notas = pg.notas.map(n => notas.has(n.id) ? levada(n) : n);
  trocarSelecionados(s => transformado(s, b[0], b[1], r[0] - b[0], r[1] - b[1], kx, ky, kw), extra);
}
export const recolorir = c => { if (ed.sel) trocarSelecionados(s => ({ ...s, c })); };
export function duplicarSelecao() {
  if (!ed.sel) return;
  const pg = pagina(), { sel } = ed, ids = new Map([...sel.notas].map(id => [id, uid()]));
  const notas = [...(pg.notas || []), ...(pg.notas || []).filter(n => ids.has(n.id)).map(n => ({ ...n, id: ids.get(n.id), x: n.x + 30, y: n.y + 30 }))];
  const novos = [...sel.set].map(s => { const q = transformado(s, 0, 0, 30, 30, 1); return ids.has(s.n) ? { ...q, n: ids.get(s.n) } : vincular({ notas }, q); });
  mudar({ strokes: [...pg.strokes, ...novos], ...(ids.size && { notas }) });
  selecionar(new Set(novos), new Set(), new Set(ids.values()));
  render(); ganchos.miniatura();
}
export function excluirSelecao() {
  if (!ed.sel) return;
  const { set, anc, notas } = ed.sel, pg = pagina();
  ed.sel = null;
  mudar({ strokes: pg.strokes.filter(s => !set.has(s)), ...(anc.size && { ancoras: pg.ancoras.filter(a => !anc.has(a.id)) }), ...(notas.size && { notas: pg.notas.filter(n => !notas.has(n.id)) }) });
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
/** Dia da agenda sem nada: nem escrita, figura, nota, link ou item marcado. Hoje nunca conta, nem um dia para o qual outra página aponta. */
const diaVazio = pg => pg.kind === 'dia' && pg.data !== hoje() && !pg.titulo && !pg.strokes.length && !pg.notas?.length && !pg.ancoras?.length
  && !Object.keys(pg.marcas || {}).length && !Object.keys(pg.links || {}).length;
const apontadas = () => new Set(ed.pages.flatMap(p => [p.origem?.p, ...Object.values(p.links || {}), ...(p.notas || []).map(n => n.l), ...(p.ancoras || []).map(a => a.l)]));
/** Dia aberto e deixado em branco: some sozinho ao mudar de dia ou fechar o caderno. */
const descartavel = pg => diaVazio(pg) && !hist.get(pg.id)?.u.length && !apontadas().has(pg.id);
export function diasVazios() {
  const alvo = apontadas(), vazios = ed.pages.filter(p => diaVazio(p) && !alvo.has(p.id));
  return vazios.length === ed.pages.length ? vazios.filter(p => p !== pagina()) : vazios;      // o caderno nunca fica sem página
}
/** Apaga os dias sem nada, com "Desfazer". */
export function apagarDiasVazios() {
  ganchos.abortar(); ganchos.fecharTexto();
  const some = new Set(diasVazios());
  if (!some.size) return avisar('Não há dias vazios para apagar.');
  const dono = ed.book, atual = pagina(), antes = ed.pages.map(p => p.id);
  const fica = some.has(atual) ? ed.pages.slice(ed.at).find(p => !some.has(p)) || ed.pages.slice(0, ed.at).reverse().find(p => !some.has(p)) : atual;
  ed.pages = ed.pages.filter(p => !some.has(p));
  for (const p of some) sujas.delete(p);
  ordenar(); tocar(null);
  ed.at = ed.pages.indexOf(fica);
  ir(ed.at, { animada: false, manterVista: fica === atual });
  // Cada página volta para depois da que vinha antes dela, mesmo que o caderno tenha mudado nesse meio-tempo.
  const repor = (lista, idDe, itemDe) => { for (const p of some) { let i = antes.indexOf(p.id) - 1, j = -1; while (i >= 0 && (j = lista.findIndex(x => idDe(x) === antes[i])) < 0) i--; lista.splice(j + 1, 0, itemDe(p)); } };
  avisar(plural(some.size, 'dia vazio apagado', 'dias vazios apagados'), 'Desfazer', () => {
    if (ed.book !== dono) {                                              // o caderno já foi fechado
      repor(dono.pages, id => id, p => p.id);
      return gravar({ pages: [...some], books: [dono] }).catch(() => avisar('Não foi possível recuperar as páginas.'));
    }
    const aberta = pagina(), repetido = p => ed.pages.some(x => x.kind === 'dia' && x.data === p.data);
    for (const p of some) if (repetido(p)) some.delete(p);
    repor(ed.pages, p => p.id, p => p);
    for (const p of some) sujas.add(p);
    ordenar(); tocar(null);
    ed.at = ed.pages.indexOf(aberta);
    ir(ed.at, { animada: false, manterVista: true });
  });
}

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
  if (!manterVista) { noAlto(); enquadrar(); }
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
  if (ed.pages.length > 1 && descartavel(pagina())) {
    const [sai] = ed.pages.splice(ed.at, 1);
    sujas.delete(sai); ordenar(); tocar(null);
    ed.at = ed.book.last = limitar(ed.at, 0, ed.pages.length - 1);
  }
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
