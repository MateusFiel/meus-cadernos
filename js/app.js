// Início do app, menu do editor, instalação e atualizações.
import { $, el } from './base.js';
import { abrir as abrirBanco, lerCadernos, limparOrfas, pedirPersistencia, local, prefs, salvarPrefs } from './armazenamento.js';
import { ed, ganchos, pagina, salvar, desfazer, refazer, alternarAjuste, apagarDiasVazios, limparPagina } from './editor.js';
import './entrada.js';
import { desenharBarra, trocarPosicao } from './ferramentas.js';
import { escolherTipo } from './paginas.js';
import { adicionarAgenda, nomearPagina } from './agenda.js';
import { exportarPDF, exportarPNG } from './exportacao.js';
import { salvarCopia } from './backup.js';
import { abrir, buscarLivro, definirLivros, editar, mostrar, mostrarErro, voltar } from './estante.js';
import { avisar, cartao, menu } from './ui.js';

/* ---------- Botões do editor ---------- */
$('voltar').onclick = voltar;
$('bDesfazer').onclick = desfazer;
$('bRefazer').onclick = refazer;
$('zoom').onclick = alternarAjuste;
$('bOpcoes').onclick = () => {
  const nome = ed.book.name, n = ed.at + 1;
  menu($('bOpcoes'), [
    ['pdf', 'Caderno em PDF', () => exportarPDF(ed.pages, nome)],
    ['pdf', 'Esta página em PDF', () => exportarPDF([pagina()], `${nome} - página ${n}`)],
    ['imagem', 'Esta página em imagem', () => exportarPNG(pagina(), `${nome} - página ${n}`)],
    null,
    ...(pagina().kind === 'dia' ? [] : [['lapis', 'Nome da página', () => nomearPagina()], ['folha', 'Trocar tipo da página', () => escolherTipo($('bOpcoes'))]]),
    ['limpar', 'Limpar página', limparPagina],
    null,
    ['barra', prefs.barra === 'cima' ? 'Ferramentas embaixo' : 'Ferramentas em cima', trocarPosicao],
    ...(ed.book.agenda ? [['calendario', 'Apagar dias vazios', apagarDiasVazios]] : [['calendario', 'Adicionar agenda ao caderno', adicionarAgenda]]),
    ['caderno', 'Nome e capa', () => editar(ed.book)],
  ]);
};
ganchos.salvarCopia = () => salvarCopia(ed.book, ed.pages);

/* ---------- Início ---------- */
async function iniciar() {
  $('estante').dataset.estado = 'abrindo';
  $('conteudo').replaceChildren(el('p', { className: 'abrindo', textContent: 'Abrindo seus cadernos…' }));
  try { await abrirBanco(); definirLivros(await lerCadernos()); }
  catch (e) { console.error(e); mostrarErro(e, iniciar); return; }
  pedirPersistencia();
  await limparOrfas().catch(e => console.warn('Limpeza adiada', e));
  const ultimo = prefs.book && buscarLivro(prefs.book);
  mostrar();
  if (ultimo) await abrir(ultimo);
  else if (prefs.book) { prefs.book = null; salvarPrefs(); }
}

/* ---------- Dica de instalação ---------- */
function dicaDeInstalacao() {
  const ios = /iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (!ios || instalado || local.ler('dica')) return;
  $('dica').hidden = false;
  $('dicaFechar').onclick = () => { local.gravar('dica', true); $('dica').hidden = true; };
}

/* ---------- Outra aba aberta ---------- */
function vigiarAbas(tentativa = 0) {
  navigator.locks?.request('meus-cadernos-app', { ifAvailable: true }, trava => {
    if (trava) return new Promise(() => {});                             // segura enquanto esta aba existir
    if (tentativa < 2) setTimeout(() => vigiarAbas(tentativa + 1), 1500);
    else cartao('outraAba', 'O app está aberto em outra aba. Use só uma, para não misturar as mudanças.', [], () => {});
  }).catch(() => {});
}

/* ---------- Service worker ---------- */
async function prepararOffline() {
  if (!('serviceWorker' in navigator)) return;
  let recarregar = false, vista = 0;
  const oferecer = sw => cartao('atualizacao', 'Atualização disponível', [['Atualizar', async () => {
    ganchos.terminar();
    if (ed.book && !await salvar()) return avisar('Salve suas mudanças antes de atualizar.');
    recarregar = true;
    if (sw.state === 'activated') location.reload(); else sw.postMessage('atualizar');
  }]], () => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recarregar) location.reload(); });     // só depois do toque em "Atualizar"
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    if (reg.waiting && navigator.serviceWorker.controller) oferecer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo?.addEventListener('statechange', () => { if (novo.state === 'installed' && navigator.serviceWorker.controller) oferecer(novo); });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - vista < 36e5) return;
      vista = Date.now();
      reg.update().catch(() => {});
    });
  } catch (e) { console.warn('Uso sem internet indisponível', e); }
}

document.body.classList.add('pronto');
desenharBarra();
dicaDeInstalacao();
vigiarAbas();
iniciar();
prepararOffline();
