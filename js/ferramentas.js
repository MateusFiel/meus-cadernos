// Barra de ferramentas e o painel de cor e espessura.
import { CORES, $, el, icone } from './base.js';
import { prefs, salvarPrefs } from './armazenamento.js';
import { ed, soltarSelecao, recolorir, duplicarSelecao, excluirSelecao, medir } from './editor.js';
import { abrirPop, avisar, escolha, fecharPop, posicionar } from './ui.js';

const NOMES = { pen: 'Caneta', hl: 'Marca-texto', era: 'Borracha', las: 'Laço' };
const botoes = [...document.querySelectorAll('[data-t]')];

export function desenharBarra() {
  for (const b of botoes) {
    const t = b.dataset.t, ativa = t === prefs.tool;
    b.setAttribute('aria-pressed', ativa);
    b.setAttribute('aria-label', NOMES[t] + (ativa && t !== 'las' ? ', toque para mudar as opções' : ''));
    if (prefs.color[t]) b.style.setProperty('--cor', prefs.color[t]);
  }
  $('bDedo').setAttribute('aria-pressed', prefs.finger);
  $('editor').dataset.barra = prefs.barra;
}

export function escolherFerramenta(t) {
  prefs.tool = t;
  if (t !== 'las') soltarSelecao();
  salvarPrefs(); desenharBarra();
}

/** Grade de cores com a opção de cor personalizada. */
function gradeCores(lista, atual, extra, aoEscolher, aoPersonalizar) {
  const itens = lista.map(([valor, nome]) => ({ valor, nome: 'Cor ' + nome, conteudo: [], '--c': valor }));
  if (extra && !lista.some(([c]) => c.toLowerCase() === extra.toLowerCase())) itens.push({ valor: extra, nome: 'Cor personalizada', conteudo: [], '--c': extra });
  const g = escolha('Cor', 'cores', itens, atual, aoEscolher);
  const campo = el('input', { type: 'color', 'aria-label': 'Escolher outra cor', value: /^#[0-9a-f]{6}$/i.test(atual || '') ? atual : '#1f6feb' });
  campo.addEventListener('change', () => aoPersonalizar(campo.value));
  g.append(el('label', { className: 'outra' }, icone('mais'), campo));
  return g;
}

function opcoes(botao) {
  const t = botao.dataset.t, corpo = el('div', { className: 'opcoes' });
  const mudar = fn => { fn(); salvarPrefs(); desenharBarra(); montar(); };
  function montar() {
    const partes = [el('h2', { textContent: NOMES[t] })];
    if (CORES[t]) partes.push(gradeCores(CORES[t], prefs.color[t], prefs.custom[t],
      c => mudar(() => { prefs.color[t] = c; }), c => mudar(() => { prefs.color[t] = prefs.custom[t] = c; })));
    if (t === 'era') partes.push(escolha('Modo da borracha', 'segmentos',
      [{ valor: false, nome: 'Traço inteiro' }, { valor: true, nome: 'Só onde passa' }], prefs.part, v => mudar(() => { prefs.part = v; })));
    partes.push(escolha('Espessura', 'espessuras', ['Fina', 'Média', 'Grossa'].map((nome, i) => ({
      valor: i, nome, conteudo: [el('span', { className: t === 'era' ? 'bola' : 'risco', '--d': { pen: [3, 6, 11], hl: [10, 16, 24], era: [12, 20, 32] }[t][i] + 'px', '--c': prefs.color[t] || 'transparent' }), el('small', { textContent: nome })],
    })), prefs.size[t], v => mudar(() => { prefs.size[t] = v; })));
    if (t === 'pen') partes.push(el('p', { textContent: 'Segure a caneta parada no fim do traço para fazer uma linha reta.' }));
    corpo.className = 'opcoes ' + t;
    const foco = corpo.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
    corpo.replaceChildren(...partes);
    if (foco) [...corpo.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === foco)?.focus({ preventScroll: true });
    posicionar();
  }
  montar();
  abrirPop(botao, corpo, { rotulo: 'Opções de ' + NOMES[t].toLowerCase() });
}

for (const b of botoes) b.onclick = () => {
  const t = b.dataset.t;
  if (prefs.tool === t && t !== 'las') opcoes(b); else { fecharPop(); escolherFerramenta(t); }
};
$('bDedo').onclick = () => {
  prefs.finger = !prefs.finger;
  salvarPrefs(); desenharBarra();
  avisar(prefs.finger ? 'O dedo desenha. Use dois dedos para mover e dar zoom.' : 'O dedo só move a folha. Escreva com a caneta.');
};
export function trocarPosicao() {
  prefs.barra = prefs.barra === 'cima' ? 'baixo' : 'cima';
  salvarPrefs(); desenharBarra(); medir();
}

/* ---------- Ações da seleção ---------- */
$('sDuplicar').onclick = duplicarSelecao;
$('sExcluir').onclick = excluirSelecao;
$('sCor').onclick = () => {
  if (!ed.sel) return;
  const tracos = [...ed.sel.set], cor = c => { fecharPop(); recolorir(c); };
  const lista = tracos.every(s => s.t === 'hl') ? CORES.hl : CORES.pen;
  const unica = tracos.every(s => s.c === tracos[0].c) ? tracos[0].c : null;
  abrirPop($('sCor'), el('div', { className: 'opcoes' }, el('h2', { textContent: 'Recolorir' }), gradeCores(lista, unica, null, cor, cor)), { rotulo: 'Recolorir seleção' });
};
