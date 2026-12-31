// Entrada: a caneta escreve, os dedos movem e dão zoom.
import { W, H, ESPESSURAS, $, r1, limitar } from './base.js';
import { lugarEm, naCaixa } from './modelos.js';
import { formaFechada, pontosDaFigura } from './figuras.js';
import { apagarRabiscado } from './rabisco.js';
import { prefs, salvarPrefs } from './armazenamento.js';
import { tinta, forma, esquecer, desenharTraco, naFolha, distancia, dentro, vincular } from './tracos.js';
import { avisar, animar, fechouPainel } from './ui.js';
import {
  ed, ganchos, pagina, palco, bc, lc, aplicar, limpar, render, depois, redesenhar, remendar, pararMovimento, sobrepor, enquadrar, zoomEm,
  registrar, caixa, selecionar, soltarSelecao, assentar, notaAtual, assentarNota, excluirSelecao, desfazer, refazer, ir, cabeNaLargura,
} from './editor.js';
import { escolherFerramenta, desenharBarra } from './ferramentas.js';

const PARADA = 600, TREMOR = 5;                   // reta: tempo parado (ms) e tremor aceito (px)
const agora = () => performance.now();
const local = e => { const r = palco.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const naPagina = e => { const [x, y] = local(e), v = ed.view; return [(x - v.x) / v.s, (y - v.y) / v.s]; };
const pressao = e => e.pointerType === 'pen' && e.pressure > 0 ? Math.min(1, Math.pow(e.pressure, .7) * 1.15) : .5;
const TOQUE = 8;                                  // até quantos px um toque pode tremer
const perto = (e, [x, y], d = TOQUE) => Math.hypot(e.clientX - x, e.clientY - y) < d;
const p2 = n => Math.round(n * 100) / 100;

/* ---------- Traço em andamento ---------- */
function comecar(e) {
  const textoAberto = ganchos.fecharTexto();
  const [x, y] = naPagina(e);
  let tool = prefs.tool;
  if (e.buttons & 32) tool = 'era';                                  // ponta-borracha de outras canetas
  const cur = ed.cur = { id: e.pointerId, tool, pg: pagina(), antes: pagina().strokes, por: e.pointerType, ini: [e.clientX, e.clientY], dispensa: fechouPainel(e) || textoAberto, t: agora() };
  cur.alvo = lugarEm(cur.pg, x, y);
  if (tool === 'nota') { comecarNota(cur, x, y); return; }
  if (ed.nota) { ed.nota = null; render(); }
  if (tool === 'las') {
    if (ed.sel) { const b = caixa(); if (Math.hypot(x - b[2], y - b[3]) < 24 / ed.view.s) { cur.move = [x, y]; cur.escala = b; render(); sobrepor(); return; } if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) { cur.move = [x, y]; render(); sobrepor(); return; } }
    ed.sel = null; cur.poly = [[x, y]]; sobrepor();
    return;
  }
  soltarSelecao();
  if (tool === 'era') {
    cur.r = ESPESSURAS.era[prefs.size.era] / 2 / Math.max(.6, ed.view.s);
    cur.ult = [x, y]; apagar(x, y); sobrepor();
    return;
  }
  if (tool === 'fig') {
    Object.assign(cur, { fig: [x, y], s: { t: 'pen', c: prefs.color.fig, w: ESPESSURAS.fig[prefs.size.fig], p: [r1(x), r1(y), .5] } });
    return;
  }
  const pr = pressao(e);
  Object.assign(cur, { x, y, pr, n: 0, s: { t: tool, c: prefs.color[tool], w: ESPESSURAS[tool][prefs.size[tool]], p: [r1(x), r1(y), p2(pr)] } });
  vigiar(e); pintar();
}

function comecarNota(cur, x, y) {
  const n = notaAtual();
  cur.ponto = [x, y];
  if (n && Math.hypot(x - n.x - n.w, y - n.y - n.h) < 24 / ed.view.s) cur.nota = 'tamanho';
  else if (cur.alvo?.tipo === 'nota') { cur.nota = 'mover'; cur.jaEra = ed.nota?.id === cur.alvo.id; ed.nota = { id: cur.alvo.id }; }
  else { ed.nota = null; cur.criar = !n; }
  render(); sobrepor();
}

function continuar(e) {
  const { cur, sel } = ed;
  if (cur.tool === 'nota') {
    if (!cur.nota) return;
    const [x, y] = naPagina(e), dx = x - cur.ponto[0], dy = y - cur.ponto[1];
    Object.assign(ed.nota, cur.nota === 'mover' ? { dx, dy } : { dw: dx, dh: dy });
    sobrepor();
    return;
  }
  if (cur.fig) {
    cur.s.p = pontosDaFigura(prefs.fig, ...cur.fig, ...naPagina(e));
    pintar();
    return;
  }
  if (cur.s) {
    if (cur.fixa) return;
    if (cur.reta) { cur.bruto = naPagina(e); endireitar(); return; }
    const lista = e.getCoalescedEvents?.() || [];
    for (const q of (lista.length ? lista : [e])) {
      const [x, y] = naPagina(q);
      cur.bruto = [x, y];
      const nx = cur.x + (x - cur.x) * .62, ny = cur.y + (y - cur.y) * .62;
      if (Math.hypot(nx - cur.x, ny - cur.y) < .35) continue;
      cur.x = nx; cur.y = ny; cur.pr += (pressao(q) - cur.pr) * .4;
      cur.s.p.push(r1(nx), r1(ny), p2(cur.pr));
    }
    if (Math.hypot(e.clientX - cur.parado[0], e.clientY - cur.parado[1]) > TREMOR) vigiar(e);
    pintar();
    return;
  }
  const [x, y] = naPagina(e);
  if (cur.tool === 'era') {
    const [a, b] = cur.ult, n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / cur.r));
    for (let i = 1; i <= n; i++) apagar(a + (x - a) * i / n, b + (y - b) * i / n);
    cur.ult = [x, y];
  } else if (cur.move) {
    if (cur.escala) {                                                 // alça do canto: aumenta ou diminui sem deformar
      const b = cur.escala, w = b[2] - b[0] - 16, h = b[3] - b[1] - 16;
      sel.k = limitar(1 + ((x - cur.move[0]) * w + (y - cur.move[1]) * h) / (w * w + h * h || 1), .1, 8);
      sobrepor();
      return;
    }
    sel.dx = sel.dy = 0;                                              // sempre deixa um pedaço da seleção dentro da folha
    const b = caixa();
    sel.dx = limitar(x - cur.move[0], 30 - b[2], W - 30 - b[0]);
    sel.dy = limitar(y - cur.move[1], 30 - b[3], H - 30 - b[1]);
  } else cur.poly.push([x, y]);
  sobrepor();
}

/** Desenha só o trecho novo na camada de cima, para reduzir o atraso. */
function pintar() {
  const { cur } = ed, { s } = cur, n = s.p.length / 3;
  if (s.t === 'pen' && !cur.reta && !cur.fixa && !cur.fig) {
    if (cur.n === n) return;
    const path = new Path2D();
    tinta(path, s.p, s.w, cur.n, false);
    cur.n = n;
    aplicar(lc);
    naFolha(lc, () => { lc.fillStyle = s.c; lc.fill(path); });
    return;
  }
  esquecer(s); limpar(lc); aplicar(lc);
  naFolha(lc, () => desenharTraco(lc, s));
}

/* Segurar parado no fim do traço: forma fechada vira triângulo, retângulo ou círculo; o resto vira linha reta, e continuar arrastando ajusta a ponta. */
function vigiar(e) {
  const { cur } = ed;
  cur.parado = [e.clientX, e.clientY];
  clearTimeout(cur.espera);
  cur.espera = setTimeout(() => { if (ed.cur === cur) endireitar(); }, PARADA);
}
function endireitar() {
  const { cur } = ed, { p } = cur.s, [x1, y1] = cur.bruto || [cur.x, cur.y];
  if (!cur.reta) {
    const limpa = cur.s.t === 'pen' && formaFechada(p);
    if (limpa) { cur.s.p = limpa; cur.fixa = true; pintar(); return; }
    if (Math.hypot(x1 - p[0], y1 - p[1]) * ed.view.s < 30) return;      // só um ponto ou uma forma fechada
    let soma = 0;
    for (let i = 2; i < p.length; i += 3) soma += p[i];
    cur.reta = [p[0], p[1], p2(soma / (p.length / 3))];
  }
  const [x0, y0, pr] = cur.reta, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 20)), q = [];
  for (let i = 0; i <= n; i++) q.push(r1(x0 + (x1 - x0) * i / n), r1(y0 + (y1 - y0) * i / n), pr);
  cur.s.p = q;
  pintar();
}

function terminar(e) {
  const c = ed.cur;
  if (!c) return;
  clearTimeout(c.espera);
  const toque = e && perto(e, c.ini) && (c.fig || !(c.s?.p.length > 24));
  if (toque && c.dispensa) return abortar();                              // toque que só fechou um painel
  if (c.alvo && c.alvo.tipo !== 'nota' && ((toque && agora() - c.t < 600) || riscouCaixinha(c))) { abortar(); ganchos.tocar(c.alvo); return; }
  if (c.fig && toque) c.s.p = pontosDaFigura(prefs.fig, c.fig[0] - 75, c.fig[1] - 50, c.fig[0] + 75, c.fig[1] + 50);
  ed.cur = null;
  if (c.tool === 'nota') {
    if (toque) { ed.nota = ed.nota && { id: ed.nota.id }; render(); if (c.jaEra) ganchos.tocar({ tipo: 'texto' }); else if (c.criar) ganchos.tocar({ tipo: 'novaNota', x: c.ponto[0], y: c.ponto[1] }); }
    else if (c.nota) assentarNota();
    return;
  }
  if (c.s) {
    let { s } = c;
    if (!c.reta && !c.fixa && c.bruto && Math.hypot(c.bruto[0] - c.x, c.bruto[1] - c.y) > .3) s.p.push(r1(c.bruto[0]), r1(c.bruto[1]), s.p.at(-1));
    esquecer(s);
    let vale = false;
    for (let i = 0; i < s.p.length && !vale; i += 3) vale = s.p[i] > 0 && s.p[i] < W && s.p[i + 1] > 0 && s.p[i + 1] < H;
    if (vale) {
      s = vincular(pagina(), s);
      registrar([...pagina().strokes, s]);
      if (c.tool === 'pen' && prefs.rabisco && !c.reta && !c.fixa && rabiscou(s, c.antes)) { limpar(lc); ganchos.miniatura(); return; }
      if (s.t === 'pen' && !s.n) { aplicar(bc); naFolha(bc, () => desenharTraco(bc, s)); } else redesenhar(forma(s).b);
      remendar(c.antes, forma(s).b);
    }
    limpar(lc);
  } else if (c.tool === 'era') {
    if (pagina().strokes !== c.antes) registrar(pagina().strokes, c.antes);
    sobrepor();
  } else if (c.move) assentar();
  else {
    const set = new Set(pagina().strokes.filter(s => {
      const n = s.p.length / 3;
      let k = 0;
      for (let i = 0; i < n; i++) if (dentro(c.poly, s.p[i * 3], s.p[i * 3 + 1])) k++;
      return k / n > .6;
    }));
    if (set.size) selecionar(set, new Set((pagina().ancoras || []).filter(a => dentro(c.poly, (a.b[0] + a.b[2]) / 2, (a.b[1] + a.b[3]) / 2)).map(a => a.id)));
    sobrepor();
  }
  ganchos.miniatura();
}
/** Um tique desenhado dentro da caixinha marca a tarefa, em vez de virar tinta. */
function riscouCaixinha(c) {
  if (c.alvo.tipo !== 'marca' || c.tool !== 'pen' || !c.s) return false;
  const [x0, y0, x1, y1] = c.alvo.r, r = [x0 - 6, y0 - 12, x1 + 12, y1 + 6];
  for (let i = 0; i < c.s.p.length; i += 3) if (!naCaixa(r, c.s.p[i], c.s.p[i + 1])) return false;
  return true;
}
/** Rabisco por cima da escrita: apaga o que está embaixo. O rabisco fica um passo antes no histórico, para dar como voltar se foi engano. */
function rabiscou(s, antes) {
  const sobram = apagarRabiscado(s, antes);
  if (!sobram) return false;
  const ficou = new Set(sobram), some = antes.filter(t => !ficou.has(t)).concat(s).map(t => forma(t).b);
  registrar(sobram);
  const area = some.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  redesenhar(area); remendar(antes, area);
  if (!prefs.viuRabisco) { prefs.viuRabisco = true; salvarPrefs(); avisar('Você rabiscou por cima e a escrita foi apagada.', 'Desfazer', () => { desfazer(); desfazer(); }); }
  return true;
}
function abortar() {
  const c = ed.cur;
  if (!c) return;
  clearTimeout(c.espera);
  ed.cur = null;
  c.pg.strokes = c.antes;
  if (c.move && ed.sel) { ed.sel.dx = ed.sel.dy = 0; ed.sel.k = 1; }
  if (ed.nota) ed.nota = { id: ed.nota.id };
  limpar(lc); render();
}
Object.assign(ganchos, { abortar, terminar });

/* ---------- Borracha ---------- */
function apagar(x, y) {
  const { r } = ed.cur, sai = [], sobreNota = pagina().notas?.some(n => naCaixa([n.x, n.y, n.x + n.w, n.y + n.h], x, y));
  let area = null;
  for (const s of pagina().strokes) {
    if (sobreNota && !s.n) { sai.push(s); continue; }                     // o que está escondido embaixo da nota fica
    const b = forma(s).b, R = r + s.w / 3;
    if (x < b[0] - R || x > b[2] + R || y < b[1] - R || y > b[3] + R) { sai.push(s); continue; }
    const p = s.p, n = p.length / 3;
    let perto = n === 1 && Math.hypot(p[0] - x, p[1] - y) < R;
    for (let i = 1; i < n && !perto; i++) perto = distancia(x, y, p[i * 3 - 3], p[i * 3 - 2], p[i * 3], p[i * 3 + 1]) < R;
    if (!perto) { sai.push(s); continue; }
    area = area ? [Math.min(area[0], b[0]), Math.min(area[1], b[1]), Math.max(area[2], b[2]), Math.max(area[3], b[3])] : b;
    if (!prefs.part) continue;
    let run = [];
    const cortar = () => { if (run.length >= 6) sai.push({ ...s, p: run }); run = []; };
    for (let i = 0; i < n; i++) {
      const k = i ? Math.max(1, Math.ceil(Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]) / (r / 2))) : 1;
      for (let j = 1; j <= k; j++) {
        const t = j / k, g = z => i ? p[i * 3 - 3 + z] + (p[i * 3 + z] - p[i * 3 - 3 + z]) * t : p[z], a = g(0), d = g(1);
        if (Math.hypot(a - x, d - y) < R) cortar(); else run.push(r1(a), r1(d), p2(g(2)));
      }
    }
    cortar();
  }
  if (area) { const pg = pagina(), antes = pg.strokes; pg.strokes = sai; redesenhar(area); remendar(antes, area); }
}

/* ---------- Dedos: mover, zoom e trocar de página ---------- */
const dedos = new Map();
let gesto = null, ultimo = null, canetaEm = -1e9, paradaT;
const cena = $('cena');

const centro = f => f.length > 1 ? [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2] : f[0];
const abertura = f => f.length > 1 ? Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]) : 0;

function ancorar() {
  const f = [...dedos.values()];
  if (!f.length) { gesto = null; return; }
  gesto = {
    de: gesto?.de || { ...ed.view }, ajuste: gesto ? gesto.ajuste : ed.ajuste, t: gesto?.t || agora(), dois: gesto?.dois || f.length > 1,
    v: { ...ed.view }, c: centro(f), d: abertura(f), dx: 0, dy: 0,
  };
}
function soltarFolha(animada) {
  const t = cena.style.transform;
  if (!t) return;
  cena.style.transform = '';
  if (animada) animar(cena, [{ transform: t }, { transform: 'none' }], 180);
}
/** Toque de dedo em link, caixinha ou nota. Espera um instante: se a caneta vier logo atrás, era a palma. */
let toqueT;
function tocouComDedo(e) {
  const [x, y] = naPagina(e);
  if (fechouPainel(e)) return;
  clearTimeout(toqueT);
  toqueT = setTimeout(() => {
    if (!ed.book || ed.cur || gesto || document.querySelector('dialog[open]')) return;
    const fechou = ganchos.fecharTexto(), alvo = lugarEm(pagina(), x, y);
    if (fechou) return;
    if (alvo?.tipo === 'nota') { ed.sel = null; ed.nota = { id: alvo.id }; render(); }
    else if (alvo) ganchos.tocar(alvo);
    else soltarSelecao();
  }, 140);
}
/** A palma encostou antes da caneta: volta a folha para onde estava. */
function desfazerPalma() {
  const t = agora();
  if (gesto) {
    const pequeno = Math.hypot(ed.view.x - gesto.de.x, ed.view.y - gesto.de.y) < 60;
    if (t - gesto.t < 1000 || pequeno) { ed.view = gesto.de; ed.ajuste = gesto.ajuste; }
  } else if (ultimo && t - ultimo.t < 250) {
    if (ultimo.at !== ed.at) ir(ultimo.at, { animada: false, manterVista: true });
    ed.view = ultimo.view; ed.ajuste = ultimo.ajuste;
  } else return;
  gesto = ultimo = null;
  dedos.clear(); soltarFolha(false);
  if (ed.movendo) { render(); pararMovimento(); }
}

palco.addEventListener('pointerdown', e => {
  if (!ed.book || (e.pointerType === 'mouse' && e.button)) return;
  try { palco.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
  if (e.pointerType === 'pen') {
    canetaEm = agora();
    clearTimeout(toqueT);
    if (!prefs.pen) {
      prefs.pen = true;
      if (prefs.finger) { prefs.finger = false; avisar('Caneta detectada: agora o dedo só move a folha e dá zoom.'); }
      salvarPrefs(); desenharBarra();
    }
    abortar(); desfazerPalma(); comecar(e);
    return;
  }
  if (e.pointerType === 'touch') {
    if (ed.cur?.por === 'pen' || agora() - canetaEm < 200) return;      // palma enquanto a caneta escreve
    dedos.set(e.pointerId, local(e));
    if (dedos.size === 1 && prefs.finger) { comecar(e); return; }
    abortar(); ancorar();
    return;
  }
  if (!ed.cur) comecar(e);
});

palco.addEventListener('pointermove', e => {
  const { cur } = ed;
  if (cur && e.pointerId === cur.id) { if (cur.por === 'pen') canetaEm = agora(); continuar(e); return; }
  if (!gesto || !dedos.has(e.pointerId)) return;
  dedos.set(e.pointerId, local(e));
  const g = gesto, f = [...dedos.values()], c = centro(f);
  g.dx = c[0] - g.c[0]; g.dy = c[1] - g.c[1];
  if (Math.hypot(g.dx, g.dy) > TOQUE) g.andou = true;
  if ((!g.andou && !g.dois) || !$('textoNota').hidden) return;                // toque parado, ou palma apoiada ao escrever na nota
  const s = g.d && f.length > 1 ? limitar(g.v.s * abertura(f) / g.d, .25, 6) : g.v.s, k = s / g.v.s;
  if (s !== g.v.s) ed.ajuste = null;
  ed.view = { s, x: c[0] - (g.c[0] - g.v.x) * k, y: c[1] - (g.c[1] - g.v.y) * k };
  ed.movendo = true;
  enquadrar(); depois();
  if (!g.dois && cabeNaLargura() && Math.abs(g.dx) > 12 && Math.abs(g.dx) > 1.5 * Math.abs(g.dy)) cena.style.transform = `translateX(${g.dx * .4}px)`;
  else if (cena.style.transform) cena.style.transform = '';
});

function soltou(e) {
  const { cur } = ed;
  if (cur && e.pointerId === cur.id) {
    dedos.delete(e.pointerId);
    if (cur.por === 'pen') canetaEm = agora();
    // Se o sistema interromper a caneta, a tinta já escrita fica; com o dedo, é um gesto cancelado.
    if (e.type === 'pointercancel' && cur.por !== 'pen') abortar(); else terminar(e);
    return;
  }
  if (!dedos.delete(e.pointerId) || !gesto) return;
  if (dedos.size) { ancorar(); return; }
  const g = gesto, t = agora(), at = ed.at;
  gesto = null;
  if (e.type === 'pointerup' && !g.dois && !g.andou && t - g.t < 350 && t - canetaEm > 500 && (e.width || 0) < 60) tocouComDedo(e);
  if (e.type === 'pointercancel') {                                    // o iPadOS cancela o toque quando reconhece a palma
    if (t - g.t < 1000) { ed.view = g.de; ed.ajuste = g.ajuste; }
    soltarFolha(false); depois(); pararMovimento();
    return;
  }
  ultimo = { view: g.de, ajuste: g.ajuste, at, t };
  const passou = !g.dois && cabeNaLargura() && Math.abs(g.dx) > 80 && Math.abs(g.dx) > 2 * Math.abs(g.dy) && t - g.t < 600 && t - canetaEm > 700;
  const n = at + (g.dx < 0 ? 1 : -1);
  if (ed.movendo) pararMovimento();
  if (passou && ed.pages[n]) { soltarFolha(false); ir(n); } else soltarFolha(true);
}
palco.addEventListener('pointerup', soltou);
palco.addEventListener('pointercancel', soltou);

/* ---------- Bloqueios do Safari sobre a folha ---------- */
for (const t of ['touchstart', 'touchmove', 'touchend']) palco.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => { if (ed.book) e.preventDefault(); }, { passive: false });
for (const t of ['contextmenu', 'selectstart', 'dragstart']) $('editor').addEventListener(t, e => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });

/* ---------- Mouse, trackpad e teclado ---------- */
palco.addEventListener('wheel', e => {
  e.preventDefault();
  if (ed.cur) return;
  ed.movendo = true;
  clearTimeout(paradaT); paradaT = setTimeout(pararMovimento, 100);
  if (e.ctrlKey || e.metaKey) { const [x, y] = local(e); zoomEm(Math.exp(-e.deltaY * .01), x, y); return; }
  ed.view.x -= e.deltaX; ed.view.y -= e.deltaY;
  enquadrar(); depois();
}, { passive: false });

addEventListener('keydown', e => {
  if (!ed.book || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) refazer(); else desfazer(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'backspace' || k === 'delete') { e.preventDefault(); if (ed.sel) excluirSelecao(); else if (ed.nota) ganchos.tocar({ tipo: 'excluirNota' }); }
  else if (k === 'escape') soltarSelecao();
  else if (k === 'arrowright' && ed.pages[ed.at + 1]) ir(ed.at + 1);
  else if (k === 'arrowleft' && ed.at) ir(ed.at - 1);
  else { const t = { p: 'pen', h: 'hl', e: 'era', l: 'las', f: 'fig', n: 'nota' }[k]; if (t) escolherFerramenta(t); }
});
