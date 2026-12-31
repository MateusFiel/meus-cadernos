// Agenda por dia, tarefas que viram páginas, links e calendário.
import { $, el, uid, hoje, somarDias, paraISO, deISO, dataCurta, plural } from './base.js';
import { AGENDA, linhasDeTarefa, naCaixa, nomeDaPagina } from './modelos.js';
import { desenharTraco, forma } from './tracos.js';
import { apagarDiasVazios, diasVazios, ed, ganchos, caixa, inserir, ir, irPara, medir, mudar, notaAtual, pagina, render, tocar, transformado } from './editor.js';
import { editarTexto, excluirNota, novaNota } from './notas.js';
import { modelosDeFolha } from './paginas.js';
import { abrirPop, avisar, fecharPop } from './ui.js';

export const agendaPadrao = () => structuredClone(AGENDA);

/* ---------- Dias ---------- */
const novoDia = iso => ({ id: uid(), kind: 'dia', data: iso, modelo: structuredClone(ed.book.agenda), strokes: [] });
/** Abre o dia pedido, criando a página no lugar certo da ordem se ela ainda não existir. */
export function irParaDia(iso) {
  const i = ed.pages.findIndex(p => p.kind === 'dia' && p.data === iso);
  if (i >= 0) return ir(i);
  const j = ed.pages.findIndex(p => p.kind === 'dia' && p.data > iso);
  inserir(novoDia(iso), j < 0 ? ed.pages.length : j);
}
export function adicionarAgenda() {
  ed.book.agenda = agendaPadrao();
  tocar(null);
  $('bCalendario').hidden = false;
  medir();
  irParaDia(hoje());
  avisar('Agenda adicionada. Use o botão de calendário para mudar de dia.');
}

let mes = null;
const temAlgo = p => p.strokes.length || p.notas?.length || Object.keys(p.marcas || {}).length || Object.keys(p.links || {}).length;
export function abrirCalendario(botao) {
  const atual = pagina().kind === 'dia' ? pagina().data : hoje();
  mes = deISO(atual); mes.setDate(1);
  const corpo = el('div', { className: 'opcoes calendario' });
  const vazios = diasVazios().length;
  const montar = () => {
    const nome = mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }), dias = new Map(ed.pages.filter(p => p.kind === 'dia').map(p => [p.data, p]));
    const passo = (n, t, rot) => el('button', { className: 'redondo', textContent: t, 'aria-label': rot, onclick() { mes.setMonth(mes.getMonth() + n); montar(); } });
    const grade = el('div', { className: 'dias' }, ...['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(t => el('small', { textContent: t })));
    for (let i = 0; i < mes.getDay(); i++) grade.append(el('span'));
    for (const d = new Date(mes); d.getMonth() === mes.getMonth(); d.setDate(d.getDate() + 1)) {
      const iso = paraISO(d), p = dias.get(iso);
      grade.append(el('button', { textContent: d.getDate(), 'aria-label': dataCurta(iso), 'aria-current': iso === atual ? 'date' : null,
        className: (iso === hoje() ? 'hoje ' : '') + (p && temAlgo(p) ? 'usado' : ''), onclick() { fecharPop(); irParaDia(iso); } }));
    }
    corpo.replaceChildren(el('div', { className: 'mes' }, passo(-1, '‹', 'Mês anterior'), el('h2', { textContent: nome }), passo(1, '›', 'Próximo mês')), grade,
      el('div', { className: 'acoes' }, el('button', { className: 'principal', textContent: 'Hoje', onclick() { fecharPop(); irParaDia(hoje()); } }),
        el('button', { className: 'suave', textContent: 'Configurar', onclick() { fecharPop(); configurar(); } }),
        vazios ? el('button', { className: 'suave', textContent: `Apagar ${plural(vazios, 'dia vazio', 'dias vazios')}`, onclick() { fecharPop(); apagarDiasVazios(); } }) : null));
  };
  montar();
  abrirPop(botao, corpo, { rotulo: 'Calendário' });
}
$('bCalendario').onclick = () => abrirCalendario($('bCalendario'));

/* ---------- Configuração ---------- */
const linhas = (id, max) => $(id).value.split('\n').map(t => t.trim().slice(0, 60)).filter(Boolean).slice(0, max);
function configurar() {
  const a = { ...AGENDA, ...ed.book.agenda };
  $('aRotina').value = a.rotina.join('\n'); $('aFecho').value = a.fecho.join('\n');
  $('aDaily').checked = a.daily; $('aHorarios').checked = a.horarios; $('aInicio').value = a.inicio;
  $('dlgAgenda').showModal();
}
$('aCancelar').onclick = () => $('dlgAgenda').close();
$('aSalvar').onclick = () => {
  $('dlgAgenda').close();
  if (!ed.book) return;
  ed.book.agenda = { rotina: linhas('aRotina', 8), fecho: linhas('aFecho', 6), daily: $('aDaily').checked, horarios: $('aHorarios').checked, inicio: +$('aInicio').value };
  for (const p of ed.pages) if (p.kind === 'dia' && p.data >= hoje()) { p.modelo = structuredClone(ed.book.agenda); tocar(p); }     // dias passados ficam como foram
  tocar(null); render(); ganchos.miniatura();
};

/* ---------- Tarefas ---------- */
const escritaEm = (pg, r) => pg.strokes.filter(s => {
  if (s.n) return false;
  let k = 0;
  for (let i = 0; i < s.p.length; i += 3) if (naCaixa(r, s.p[i], s.p[i + 1])) k++;
  return k / (s.p.length / 3) > .5;
});
/** Copia para o dia aberto as tarefas não concluídas do último dia que tiver alguma. */
function trazerPendentes() {
  const pg = pagina(), aqui = linhasDeTarefa(pg);
  const abertas = p => linhasDeTarefa(p).map(l => ({ ...l, tinta: escritaEm(p, l.r) })).filter(l => !p.marcas?.[l.k] && (l.tinta.length || p.links?.[l.k]));
  const origem = ed.pages.filter(p => p.kind === 'dia' && p.data < pg.data).sort((a, b) => a.data < b.data ? 1 : -1).find(p => abertas(p).length);
  if (!origem) return avisar('Nenhuma tarefa pendente nos dias anteriores.');
  const livres = aqui.filter(l => !pg.links?.[l.k] && !pg.marcas?.[l.k] && !escritaEm(pg, l.r).length), pend = abertas(origem), leva = pend.slice(0, livres.length);
  if (!leva.length) return avisar('Não há linha livre para as tarefas pendentes.');
  const novos = [], links = { ...pg.links }, marcas = { ...origem.marcas };
  leva.forEach((l, i) => {
    const d = livres[i];
    novos.push(...l.tinta.map(s => transformado(s, 0, 0, d.r[0] - l.r[0], d.r[1] - l.r[1], 1)));
    if (origem.links?.[l.k]) links[d.k] = origem.links[l.k];
    marcas[l.k] = 2;
  });
  mudar({ links, strokes: [...pg.strokes, ...novos] });
  mudar({ marcas }, null, origem);
  render(); ganchos.miniatura(); ganchos.paginas();
  const resto = pend.length - leva.length;
  avisar(`${plural(leva.length, 'tarefa trazida', 'tarefas trazidas')} de ${dataCurta(origem.data)}` + (resto ? `. ${plural(resto, 'ficou', 'ficaram')} por falta de linha.` : ''));
}

/* ---------- Criar página a partir de uma tarefa, seleção ou nota ---------- */
let pedido = null;
/** `ligar(id)` grava o link na origem; `tinta` é a escrita que vira título; `area` ajuda a nomear. */
function pedirPagina({ tinta = [], titulo = '', ligar }) {
  pedido = { tinta, ligar, kind: 'tarefa', de: pagina() };
  $('pTitulo').textContent = 'Criar página ligada';
  $('pNome').value = titulo;
  $('pNome').placeholder = tinta.length ? 'Opcional: sua letra vira o título' : 'Do que se trata?';
  $('pLetra').hidden = !tinta.length;
  if (tinta.length) {
    const cv = $('pLetra'), c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    for (const s of encaixar(tinta, [16, 12, cv.width - 16, cv.height - 12])) desenharTraco(c, s);
  }
  montarTipos();
  validar();
  $('dlgPagina').showModal();
  if (!navigator.maxTouchPoints) $('pNome').focus();
}
function montarTipos() { $('pTipos').replaceChildren(modelosDeFolha('Tipo da página', pedido.kind, k => { pedido.kind = k; montarTipos(); })); }
const validar = () => { $('pCriar').disabled = !pedido?.tinta.length && !$('pNome').value.trim(); };
$('pNome').oninput = validar;
$('pNome').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('pCriar').click(); } };
$('pCancelar').onclick = () => $('dlgPagina').close();

/** Reduz a escrita para caber em uma caixa, encostada à esquerda. */
function encaixar(tinta, [x0, y0, x1, y1]) {
  const b = tinta.map(s => forma(s).b).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
  const k = Math.min(1.15, (x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1]));
  return tinta.map(({ n: _, ...s }) => transformado(s, b[0], b[1], x0 - b[0], y0 + (y1 - y0 - (b[3] - b[1]) * k) / 2 - b[1], k));
}
$('pCriar').onclick = () => {
  if ($('pCriar').disabled || !$('dlgPagina').open) return;
  $('dlgPagina').close();
  const { tinta, ligar, kind, de } = pedido;
  if (!ed.book || pagina() !== de) return;
  const titulo = $('pNome').value.trim(), id = uid();
  const nova = { id, kind, strokes: titulo || !tinta.length ? [] : encaixar(tinta, [40, 44, 770, 106]), origem: { p: de.id, nome: nomeDaPagina(de).slice(0, 24) } };
  if (titulo) nova.titulo = titulo;
  ligar(id);
  let i = ed.at + 1;
  while (ed.pages[i]?.origem?.p === de.id) i++;                           // junto das outras páginas ligadas a esta
  inserir(nova, i);
};

function abrirLigada(l) {
  if (irPara(l.para)) return;
  const pg = pagina(), [tipo, id] = l.dono || [];
  if (tipo === 'origem') { delete pg.origem; tocar(); }
  else if (tipo === 'notas') mudar({ notas: pg.notas.map(({ l: alvo, ...n }) => n.id === id ? n : { ...n, ...(alvo && { l: alvo }) }) });
  else if (tipo === 'ancoras') mudar({ ancoras: pg.ancoras.filter(a => a.id !== id) });
  else { const links = { ...pg.links }; delete links[l.k]; mudar({ links }); }
  render();
  avisar('A página ligada foi excluída. Tirei o link.');
}
function tocarLink(l) {
  if (l.para) return abrirLigada(l);
  const pg = pagina(), linha = linhasDeTarefa(pg).find(x => x.k === l.k);
  pedirPagina({ tinta: linha ? escritaEm(pg, linha.r) : [], ligar: id => mudar({ links: { ...pg.links, [l.k]: id } }) });
}
$('sPagina').onclick = () => {
  if (!ed.sel) return;
  const pg = pagina(), set = ed.sel.set, tinta = pg.strokes.filter(s => set.has(s)), [x0, y0, x1, y1] = caixa();
  pedirPagina({ tinta, ligar: l => { ed.sel = null; mudar({ ancoras: [...(pg.ancoras || []), { id: uid(), b: [x0 + 8, y0 + 8, x1 - 8, y1 - 8].map(Math.round), l }] }); } });
};
$('nPagina').onclick = () => {
  const n = notaAtual(), pg = pagina();
  if (!n) return;
  if (n.l) return abrirLigada({ para: n.l, dono: ['notas', n.id] });
  pedirPagina({ titulo: (n.texto || '').trim().split('\n')[0].slice(0, 80), tinta: pg.strokes.filter(s => s.n === n.id), ligar: l => mudar({ notas: pg.notas.map(x => x.id === n.id ? { ...x, l } : x) }) });
};

/* ---------- Nome da página ---------- */
export function nomearPagina(pg = pagina()) {
  $('nomeCampo').value = pg.titulo || '';
  $('dlgNome').showModal();
  $('nomeSalvar').onclick = () => {
    $('dlgNome').close();
    if (!ed.pages.includes(pg)) return;
    const t = $('nomeCampo').value.trim();
    if (t) pg.titulo = t; else delete pg.titulo;
    tocar(pg); render(); ganchos.paginas(); ganchos.miniatura();
  };
}
$('nomeCampo').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('nomeSalvar').click(); } };
$('nomeCancelar').onclick = () => $('dlgNome').close();

/* ---------- Toques na folha ---------- */
const acoes = {
  pagina: abrirLigada, link: tocarLink, trazer: trazerPendentes, texto: editarTexto, excluirNota, novaNota: l => novaNota(l.x, l.y),
  marca({ k }) { const marcas = { ...pagina().marcas }; if (marcas[k]) delete marcas[k]; else marcas[k] = 1; mudar({ marcas }); render(); ganchos.miniatura(); },
  calendario: () => abrirCalendario($('bCalendario')),
  ontem: () => irParaDia(somarDias(pagina().data, -1)), amanha: () => irParaDia(somarDias(pagina().data, 1)),
};
ganchos.nomear = nomearPagina;
ganchos.tocar = l => acoes[l.tipo]?.(l);
