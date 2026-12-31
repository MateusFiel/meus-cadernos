// Estante: grade de cadernos, busca, criação, edição, exclusão e backup.
import { CAPAS, ESTAMPAS, $, el, icone, uid, plural, quando, diasDesde, hoje, paraISO } from './base.js';
import { gravar, apagarCaderno, local, marcarMudanca } from './armazenamento.js';
import { abrirCaderno, ed, fecharCaderno } from './editor.js';
import { salvarBackup, restaurarBackup, ultimoBackup, precisaLembrar, adiarLembrete } from './backup.js';
import { agendaPadrao, irParaDia } from './agenda.js';
import { tiposDeFolha } from './paginas.js';
import { avisar, escolha, menu } from './ui.js';

let livros = [];
const usoDe = b => Math.max(b.used || 0, b.updated || 0);
const simples = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const buscarLivro = id => livros.find(b => b.id === id);
export function definirLivros(lista) { livros = lista; }

/* ---------- Capas ---------- */
export const capa = (b, tag = 'span', props = {}) => el(tag, { className: 'capa', '--c': b.color, ...props },
  el('span', { className: 'estampa ' + (Object.hasOwn(ESTAMPAS, b.pattern || '') ? b.pattern : 'lisa') }),
  el('span', { className: 'etiqueta' }, el('b', { textContent: b.name || 'Sem nome' })),
  b.agenda ? el('span', { className: 'selo' }, icone('calendario')) : null);

function cartaoCaderno(b) {
  const c = capa(b, 'button', { 'aria-label': 'Abrir ' + b.name, onclick() { abrir(b, c.getBoundingClientRect()); } });
  const mais = el('button', { className: 'redondo', 'aria-label': 'Opções de ' + b.name, onclick() {
    menu(mais, [['lapis', 'Nome e capa', () => editar(b)], null, ['lixeira', 'Excluir caderno', () => excluir(b), { perigo: true }]]);
  } }, icone('opcoes'));
  return el('li', { className: 'caderno' }, c, el('div', { className: 'legenda' },
    el('p', {}, plural(b.pages.length, 'página', 'páginas'), el('br'), quando(usoDe(b))), mais));
}

export async function abrir(b, origem) {
  const outroDia = b.agenda && paraISO(new Date(usoDe(b))) !== hoje();
  try {
    await abrirCaderno(b, origem);
    if (outroDia) irParaDia(hoje());                                       // a agenda abre no dia de hoje; no mesmo dia, continua onde estava
  }
  catch (e) { console.error(e); avisar('Não foi possível abrir este caderno. Tente de novo.'); }
}

/* ---------- Telas da estante ---------- */
const aviso = (icon, titulo, texto, ...acoes) => el('section', { className: 'vazio' }, icone(icon), el('h2', { textContent: titulo }), el('p', { textContent: texto }), el('div', { className: 'acoes' }, ...acoes));
const botao = (texto, onclick, principal) => el('button', { textContent: texto, className: principal ? 'principal' : 'suave', onclick });

export function mostrarErro(e, denovo) {
  $('estante').dataset.estado = 'erro';
  $('conteudo').replaceChildren(aviso('alerta', 'Não foi possível abrir seus cadernos',
    `O armazenamento do navegador não respondeu (${e?.message || 'motivo desconhecido'}). Seus cadernos não foram apagados. Tente de novo; se continuar, feche o app por completo e abra outra vez. Em aba privada o app não consegue guardar nada.`,
    botao('Tentar de novo', denovo, true)));
}

export function mostrar() {
  $('estante').dataset.estado = 'pronta';
  const q = simples($('busca').value.trim()), lista = livros.filter(b => simples(b.name).includes(q)).sort((a, b) => usoDe(b) - usoDe(a));
  let corpo;
  if (livros.length && !lista.length) corpo = aviso('buscar', 'Nenhum caderno encontrado', `Não há caderno com “${$('busca').value.trim()}” no nome.`, botao('Limpar busca', () => { $('busca').value = ''; mostrar(); }));
  else if (!livros.length && local.ler('qtd', 0) > 0) corpo = aviso('alerta', 'Os cadernos deste aparelho não estão aqui',
    'Havia cadernos guardados neste navegador, mas o armazenamento está vazio. O sistema pode ter limpado os dados. Se você tem um backup, restaure-o agora.',
    botao('Restaurar backup', escolherArquivo, true), botao('Começar de novo', () => { local.gravar('qtd', 0); mostrar(); }));
  else if (!livros.length) corpo = aviso('caderno', 'Seu primeiro caderno', 'Escolha um nome e uma capa e comece a escrever.', botao('Criar caderno', () => editar(), true), botao('Restaurar backup', escolherArquivo));
  else {
    corpo = el('ul', { className: 'grade' }, ...lista.map(cartaoCaderno));
    if (!q) corpo.append(el('li', { className: 'caderno' }, el('button', { className: 'novo', onclick() { editar(); } }, icone('mais'), 'Novo caderno')));
    local.gravar('qtd', livros.length);
  }
  $('conteudo').replaceChildren(corpo);
  mostrarBackup();
}
function mostrarBackup() {
  const t = ultimoBackup(), d = t && diasDesde(t);
  const ha = !t ? 'Nenhum backup salvo ainda.' : `Último backup: ${d < 2 ? quando(t) : `${quando(t)}, há ${d} dias`}.`;
  $('ultimoBackup').textContent = ha;
  $('lembrete').hidden = !precisaLembrar();
  $('lembreteTexto').textContent = t ? `Há mudanças sem backup. O último foi há ${d} dias.` : 'Você ainda não salvou um backup dos seus cadernos.';
}

/* ---------- Criar, editar e excluir ---------- */
const dlg = $('dlg');
let editado = null, rascunho = {};
const nomePadrao = () => rascunho.agenda && !editado ? 'Agenda' : 'Sem nome';

function desenharDialogo() {
  if (!editado) $('dQual').replaceChildren(escolha('O que criar', 'segmentos', [{ valor: false, nome: 'Caderno' }, { valor: true, nome: 'Agenda' }], !!rascunho.agenda, v => { rascunho.agenda = v ? agendaPadrao() : null; desenharDialogo(); }));
  $('dQual').hidden = !!editado;
  $('dTiposBloco').hidden = !!editado || !!rascunho.agenda;
  $('dAgendaBloco').hidden = !!editado || !rascunho.agenda;
  $('dNome').placeholder = rascunho.agenda ? 'Agenda' : 'Ex.: Matemática';
  const previa = capa({ ...rascunho, name: $('dNome').value.trim() || nomePadrao() });
  $('dPrevia').replaceChildren(previa);
  const cores = CAPAS.map(([valor, nome]) => ({ valor, nome: 'Capa ' + nome, conteudo: [], '--c': valor }));
  if (editado && !CAPAS.some(([c]) => c === editado.color)) cores.push({ valor: editado.color, nome: 'Capa original', conteudo: [], '--c': editado.color });
  $('dCores').replaceChildren(escolha('Cor da capa', 'cores', cores, rascunho.color, v => { rascunho.color = v; desenharDialogo(); }));
  $('dEstampas').replaceChildren(escolha('Estampa', 'estampas', Object.entries(ESTAMPAS).map(([valor, nome]) => ({
    valor, nome, conteudo: [el('span', { className: 'tecido', '--c': rascunho.color }, el('span', { className: 'estampa ' + valor })), el('small', { textContent: nome })],
  })), rascunho.pattern, v => { rascunho.pattern = v; desenharDialogo(); }));
  $('dTipos').replaceChildren(tiposDeFolha('Primeira página', rascunho.kind, v => { rascunho.kind = v; desenharDialogo(); }));
}
export function editar(b = null) {
  editado = b;
  rascunho = b ? { color: b.color, pattern: b.pattern || 'lisa', agenda: b.agenda } : { color: CAPAS[(livros.length + 4) % CAPAS.length][0], pattern: Object.keys(ESTAMPAS)[livros.length % 4], kind: 'ruled' };
  $('dTitulo').textContent = b ? 'Nome e capa' : 'Novo caderno';
  $('dNome').value = b?.name || '';
  $('dSalvar').textContent = b ? 'Salvar' : 'Criar';
  desenharDialogo();
  dlg.showModal();
  dlg.scrollTop = 0;
  if (!b) $('dNome').focus();
}
$('dNome').oninput = () => { $('dPrevia').querySelector('b').textContent = $('dNome').value.trim() || nomePadrao(); };
$('dNome').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('dSalvar').click(); } };
$('dCancelar').onclick = () => dlg.close();
$('dSalvar').onclick = async () => {
  if (!dlg.open) return;
  const name = $('dNome').value.trim() || nomePadrao(), { color, pattern, kind, agenda } = rascunho;
  dlg.close();
  try {
    if (editado) {
      await gravar({ books: [{ ...editado, name, color, pattern }] });
      Object.assign(editado, { name, color, pattern });
      marcarMudanca();
      if (ed.book) $('nome').textContent = name; else mostrar();
      return;
    }
    const agora = Date.now(), p = agenda ? { id: uid(), kind: 'dia', data: hoje(), modelo: structuredClone(agenda), strokes: [] } : { id: uid(), kind, strokes: [] };
    const b = { ...(agenda && { agenda }), id: uid(), name, color, pattern, pages: [p.id], updated: agora, used: agora, last: 0 };
    await gravar({ pages: [p], books: [b] });
    livros.push(b);
    if (!local.ler('inicio')) local.gravar('inicio', agora);
    marcarMudanca();
    local.gravar('qtd', livros.length);
    await abrir(b);
  } catch (e) { console.error(e); avisar('Não foi possível salvar o caderno. Tente de novo.'); }
};

export async function excluir(b) {
  if (ed.book && !await voltar()) return;
  try { await apagarCaderno(b.id); } catch (e) { console.error(e); return avisar('Não foi possível excluir o caderno.'); }
  livros = livros.filter(x => x !== b);
  local.gravar('qtd', livros.length);
  marcarMudanca();
  mostrar();
  avisar(`“${b.name}” excluído`, 'Desfazer', async () => {                 // as páginas só são limpas na próxima abertura do app
    try { await gravar({ books: [b] }); livros.push(b); mostrar(); } catch (e) { console.error(e); avisar('Não foi possível recuperar o caderno.'); }
  });
}
export async function voltar() {
  if (!await fecharCaderno()) return false;
  mostrar();
  return true;
}

/* ---------- Backup ---------- */
const arquivo = $('arquivo');
function escolherArquivo() { arquivo.click(); }
async function fazerBackup() {
  if (!livros.length) return avisar('Ainda não há cadernos para salvar.');
  avisar('Preparando backup…');
  try { await salvarBackup(livros); } catch (e) { console.error(e); avisar('Não foi possível ler os cadernos para o backup.'); }
  mostrarBackup();
}
arquivo.onchange = async () => {
  const f = arquivo.files[0];
  arquivo.value = '';
  if (!f) return;
  avisar('Lendo backup…');
  try {
    const novos = await restaurarBackup(f, livros.map(b => b.name));
    livros.push(...novos);
    if (!local.ler('inicio')) local.gravar('inicio', Date.now());
    marcarMudanca();
    $('busca').value = '';
    mostrar();
    avisar(plural(novos.length, 'caderno restaurado', 'cadernos restaurados') + ' como cópia');
  } catch (e) { console.error(e); avisar(e.claro ? e.message : 'Não foi possível guardar os cadernos do backup. Nada foi alterado.'); }
};
$('bkSalvar').onclick = $('lembreteSalvar').onclick = fazerBackup;
$('bkRestaurar').onclick = escolherArquivo;
$('lembreteFechar').onclick = () => { adiarLembrete(); $('lembrete').hidden = true; };
addEventListener('backup-salvo', mostrarBackup);
$('novoTopo').onclick = () => editar();
$('busca').oninput = mostrar;
