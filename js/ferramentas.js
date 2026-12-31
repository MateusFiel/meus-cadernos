// Barra de ferramentas e o painel de cor e espessura.
import { CORES, CORES_NOTA, $, el, icone } from './base.js';
import { FIGURAS, pontosDaFigura } from './figuras.js';
import { desenharTraco } from './tracos.js';
import { prefs, salvarPrefs } from './armazenamento.js';
import { ed, soltarSelecao, recolorir, duplicarSelecao, excluirSelecao, medir } from './editor.js';
import { abrirPop, avisar, escolha, fecharPop, posicionar } from './ui.js';

const NOMES = { pen: 'Caneta', hl: 'Marca-texto', era: 'Borracha', las: 'Laço', sel: 'Selecionar', fig: 'Figuras', nota: 'Nota adesiva' };
const SEM_OPCOES = ['las', 'sel'];                  // também são as que mantêm a seleção ao trocar
const botoes = [...document.querySelectorAll('[data-t]')];

export function desenharBarra() {
  for (const b of botoes) {
    const t = b.dataset.t, ativa = t === prefs.tool;
    b.setAttribute('aria-pressed', ativa);
    b.setAttribute('aria-label', NOMES[t] + (ativa && !SEM_OPCOES.includes(t) ? ', toque para mudar as opções' : ''));
    const cor = t === 'nota' ? prefs.corNota : prefs.color[t];
    if (cor) b.style.setProperty('--cor', cor);
  }
  $('bDedo').setAttribute('aria-pressed', prefs.finger);
  $('editor').dataset.barra = prefs.barra;
}

export function escolherFerramenta(t) {
  prefs.tool = t;
  if (!SEM_OPCOES.includes(t)) soltarSelecao();
  salvarPrefs(); desenharBarra();
}

/** Grade de cores com a opção de cor personalizada. */
export function gradeCores(lista, atual, extra, aoEscolher, aoPersonalizar) {
  const itens = lista.map(([valor, nome]) => ({ valor, nome: 'Cor ' + nome, conteudo: [], '--c': valor }));
  if (extra && !lista.some(([c]) => c.toLowerCase() === extra.toLowerCase())) itens.push({ valor: extra, nome: 'Cor personalizada', conteudo: [], '--c': extra });
  const g = escolha('Cor', 'cores', itens, atual, aoEscolher);
  const campo = el('input', { type: 'color', 'aria-label': 'Escolher outra cor', value: /^#[0-9a-f]{6}$/i.test(atual || '') ? atual : '#1f6feb' });
  campo.addEventListener('change', () => aoPersonalizar(campo.value));
  g.append(el('label', { className: 'outra' }, icone('mais'), campo));
  return g;
}

/** Grade de figuras; cada amostra é desenhada pela mesma função que risca na folha. */
function gradeFiguras(aoEscolher) {
  const g = escolha('Figura', 'figuras', Object.entries(FIGURAS).map(([valor, [nome]]) => ({ valor, nome, title: nome, conteudo: [el('canvas', { width: 80, height: 60 }), el('small', { textContent: nome })] })), prefs.fig, aoEscolher);
  const cor = getComputedStyle(document.body).color;
  [...g.querySelectorAll('canvas')].forEach((cv, i) => {
    const nome = Object.keys(FIGURAS)[i], alto = nome === 'linha' || nome === 'seta' || nome === 'dupla';
    desenharTraco(cv.getContext('2d'), { t: 'pen', c: cor, w: 7, p: pontosDaFigura(nome, alto ? 12 : 14, alto ? 46 : 8, alto ? 68 : 66, alto ? 14 : 52) });
  });
  return g;
}

function opcoes(botao) {
  const t = botao.dataset.t, corpo = el('div', { className: 'opcoes' });
  const mudar = fn => { fn(); salvarPrefs(); desenharBarra(); montar(); };
  function montar() {
    const partes = [el('h2', { textContent: NOMES[t] })];
    if (CORES[t]) partes.push(gradeCores(CORES[t], prefs.color[t], prefs.custom[t],
      c => mudar(() => { prefs.color[t] = c; }), c => mudar(() => { prefs.color[t] = prefs.custom[t] = c; })));
    if (t === 'fig') partes.splice(1, 0, gradeFiguras(v => mudar(() => { prefs.fig = v; })));
    if (t === 'nota') partes.push(escolha('Cor da nota', 'cores', CORES_NOTA.map(([valor, nome]) => ({ valor, nome: 'Nota ' + nome, conteudo: [], '--c': valor })), prefs.corNota, v => mudar(() => { prefs.corNota = v; })),
      escolha('Ao criar a nota', 'segmentos', [{ valor: true, nome: 'Vira texto' }, { valor: false, nome: 'À mão' }], prefs.notaTexto, v => mudar(() => { prefs.notaTexto = v; })),
      el('p', { textContent: prefs.notaTexto ? 'Escreva na nota com a Pencil e o iPad converte em texto. Precisa do Escrita à Mão ligado em Ajustes > Apple Pencil.' : 'O que você escrever sobre a nota fica preso nela e se move junto.' }));
    if (t === 'era') partes.push(escolha('Modo da borracha', 'segmentos',
      [{ valor: false, nome: 'Traço inteiro' }, { valor: true, nome: 'Só onde passa' }], prefs.part, v => mudar(() => { prefs.part = v; })));
    if (prefs.size[t] !== undefined) partes.push(escolha('Espessura', 'espessuras', ['Fina', 'Média', 'Grossa'].map((nome, i) => ({
      valor: i, nome, conteudo: [el('span', { className: t === 'era' ? 'bola' : 'risco', '--d': { fig: [3, 5, 9], pen: [3, 6, 11], hl: [10, 16, 24], era: [12, 20, 32] }[t][i] + 'px', '--c': prefs.color[t] || 'transparent' }), el('small', { textContent: nome })],
    })), prefs.size[t], v => mudar(() => { prefs.size[t] = v; })));
    if (t === 'pen') partes.push(
      el('button', { className: 'chave', role: 'switch', 'aria-checked': prefs.rabisco, onclick() { mudar(() => { prefs.rabisco = !prefs.rabisco; }); } }, el('span', { textContent: 'Rabiscar por cima apaga' }), el('i')),
      el('p', { textContent: 'Segure a caneta parada no fim do traço: vira reta, círculo, triângulo ou retângulo.' }));
    if (t === 'fig') partes.push(el('p', { textContent: 'Arraste na folha para desenhar, ou toque para o tamanho padrão. Depois, use Selecionar para mover e mudar o tamanho.' }));
    corpo.className = 'opcoes ' + t;
    const foco = corpo.contains(document.activeElement) && document.activeElement.getAttribute('aria-label') || '';
    corpo.replaceChildren(...partes);
    if (foco) [...corpo.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === foco)?.focus({ preventScroll: true });
    posicionar();
  }
  montar();
  abrirPop(botao, corpo, { rotulo: 'Opções de ' + NOMES[t].toLowerCase() });
}

for (const b of botoes) b.onclick = () => {
  const t = b.dataset.t;
  if (prefs.tool === t && !SEM_OPCOES.includes(t)) opcoes(b); else { fecharPop(); escolherFerramenta(t); }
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
