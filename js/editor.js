// Editor: estado, desenho na tela, salvamento, histórico, seleção e navegação entre páginas.
import { W, H, $, r1, limitar } from './base.js';
import { gravar, lerPaginas, prefs, salvarPrefs, marcarMudanca } from './armazenamento.js';
import { desenharFolha, desenharTraco, forma, naFolha } from './tracos.js';
import { animar, avisar, cartao, fecharAviso, fecharPop } from './ui.js';

export const ed = {
  book: null, pages: [], at: 0,
  view: { s: 1, x: 0, y: 0 }, ajuste: 'largura',      // 'largura', 'inteira' ou null (zoom livre)
  cur: null, sel: null,                                // traço em andamento e seleção do laço
  movendo: false, SW: 0, SH: 0, dpr: 1, ins: { t: 0, r: 0, b: 0 },
};
/** Pontos de ligação preenchidos pelos outros módulos. */
export const ganchos = { abortar() {}, terminar() {}, paginas() {}, miniatura() {}, salvarCopia() {} };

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
const pronta = pg => chave?.s === pg.strokes && chave.k === pg.kind;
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
  chave = { s: pg.strokes, k: pg.kind };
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
  if (chave?.s !== antes || chave.k !== pg.kind) return;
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
  else desenharFolha(bc, pagina(), { clip: [-v.x / v.s, -v.y / v.s, (SW - v.x) / v.s, (SH - v.y) / v.s], sem: cur?.move ? sel.set : null });
  $('zoom').textContent = Math.round(v.s * 100) + '%';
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
  const { cur, sel, view: v, SW, SH, ins } = ed, px = 1 / v.s, sb = $('selecao');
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
  if (!sel) { sb.hidden = true; return; }
  if (cur?.move) naFolha(lc, () => {
    lc.translate(sel.dx, sel.dy);
    for (const t of ['hl', 'pen']) for (const s of sel.set) if (s.t === t) desenharTraco(lc, s);
  });
  const b = caixa();
  lc.lineWidth = 2 * px; lc.strokeStyle = '#2F5BFF'; lc.fillStyle = '#2F5BFF14';
  lc.setLineDash([7 * px, 6 * px]);
  lc.beginPath(); lc.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); lc.fill(); lc.stroke();
  lc.setLineDash([]);
  sb.hidden = !!cur;
  if (cur) return;
  const meia = sb.offsetWidth / 2 + 10, alt = sb.offsetHeight;
  let topo = b[1] * v.s + v.y - alt - 12;
  if (topo < ins.t) topo = b[3] * v.s + v.y + 12;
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

export function registrar(novos, antes, pg = pagina()) {
  const h = historico(pg);
  h.u.push(antes || pg.strokes);
  if (h.u.length > PASSOS) h.u.shift();
  h.r = [];
  pg.strokes = novos;
  tocar(pg);
  botoes();
}
function passo(a, b) {
  const pg = pagina(), h = historico(pg);
  if (!h[a].length || ed.cur) return;
  h[b].push(pg.strokes);
  pg.strokes = h[a].pop();
  ed.sel = null;
  tocar(); botoes(); render(); ganchos.miniatura();
}
export const desfazer = () => passo('u', 'r'), refazer = () => passo('r', 'u');
function botoes() { const h = historico(pagina()); $('bDesfazer').disabled = !h.u.length; $('bRefazer').disabled = !h.r.length; }

/* ---------- Seleção do laço ---------- */
export function caixa() {
  const { sel } = ed;
  let b = [1e9, 1e9, -1e9, -1e9];
  for (const s of sel.set) { const g = forma(s).b; b = [Math.min(b[0], g[0]), Math.min(b[1], g[1]), Math.max(b[2], g[2]), Math.max(b[3], g[3])]; }
  return [b[0] + sel.dx - 8, b[1] + sel.dy - 8, b[2] + sel.dx + 8, b[3] + sel.dy + 8];
}
export function soltarSelecao() { if (ed.sel) { ed.sel = null; render(); } }

function trocarSelecionados(fn) {
  const { sel } = ed, set = new Set();
  registrar(pagina().strokes.map(s => { if (!sel.set.has(s)) return s; const q = fn(s); set.add(q); return q; }));
  ed.sel = { set, dx: 0, dy: 0 };
  render(); ganchos.miniatura();
}
const deslocado = (s, dx, dy) => ({ ...s, p: s.p.map((v, i) => i % 3 === 0 ? r1(v + dx) : i % 3 === 1 ? r1(v + dy) : v) });
/** Fixa a seleção na posição para onde foi arrastada. */
export function assentar() {
  const { dx, dy } = ed.sel;
  if (dx || dy) trocarSelecionados(s => deslocado(s, dx, dy)); else render();
}
export const recolorir = c => { if (ed.sel) trocarSelecionados(s => ({ ...s, c })); };
export function duplicarSelecao() {
  if (!ed.sel) return;
  const novos = [...ed.sel.set].map(s => deslocado(s, 30, 30));
  registrar([...pagina().strokes, ...novos]);
  ed.sel = { set: new Set(novos), dx: 0, dy: 0 };
  render(); ganchos.miniatura();
}
export function excluirSelecao() {
  if (!ed.sel) return;
  const { set } = ed.sel;
  ed.sel = null;
  registrar(pagina().strokes.filter(s => !set.has(s)));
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
/** Vai para a página `n`. */
export function ir(n, { animada = true, manterVista = false } = {}) {
  ganchos.abortar();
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
export function trocarTipo(kind) { pagina().kind = kind; tocar(); render(); ganchos.miniatura(); }
export function limparPagina() {
  const pg = pagina(), antes = pg.strokes, vazia = [];
  if (!antes.length) return avisar('Esta página já está vazia.');
  ed.sel = null;
  registrar(vazia); render(); ganchos.miniatura();
  const dono = ed.book;
  avisar('Página limpa', 'Desfazer', () => {
    if (ed.book !== dono) return;
    registrar(pg.strokes === vazia ? antes : [...antes, ...pg.strokes], null, pg);
    render(); ganchos.paginas(); ganchos.miniatura();
  });
}

/* ---------- Abrir e fechar ---------- */
export async function abrirCaderno(b, origem) {
  const lidas = await lerPaginas(b.pages, 15000);                      // se a leitura falhar, não abre: nunca mostra folha em branco no lugar
  Object.assign(ed, {
    book: b, pages: lidas.map((p, i) => p || { id: b.pages[i], kind: 'blank', strokes: [] }),
    sel: null, cur: null, SW: 0, SH: 0, movendo: false, at: 0,
  });
  if (!ed.pages.length) throw new Error('caderno sem páginas');
  ed.at = limitar(b.last || 0, 0, ed.pages.length - 1);
  hist = new Map(); sujas.clear();
  b.used = Date.now(); livroSujo = true;
  prefs.book = b.id; salvarPrefs();
  $('estante').hidden = true; $('editor').hidden = false;
  $('nome').textContent = b.name;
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
  ganchos.abortar(); fecharPop();
  do { if (!await salvar()) { avisar('Ainda não foi possível salvar. O caderno continua aberto.'); return false; } } while (sujas.size || livroSujo);
  clearTimeout(salvarT);
  ed.book = null; ed.pages = []; ed.sel = null;
  chave = null;
  fecharAviso();
  prefs.book = null; salvarPrefs();
  document.title = 'Meus Cadernos';
  $('editor').hidden = true; $('estante').hidden = false;
  animar($('estante'), [{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'none' }], 200);
  return true;
}
