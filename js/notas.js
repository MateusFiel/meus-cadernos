// Notas adesivas: texto reconhecido pelo iPad (Escrita à Mão) ou escrita presa à nota.
import { W, H, CORES_NOTA, $, el, uid, limitar } from './base.js';
import { TEXTO_NOTA } from './modelos.js';
import { prefs } from './armazenamento.js';
import { ed, ganchos, mudar, notaAtual, pagina, render, tocar } from './editor.js';
import { abrirPop, escolha, fecharPop } from './ui.js';

const campo = $('textoNota'), pronto = $('notaPronta');
let mudou = false;

/* ---------- Texto ---------- */
// O campo é um <textarea> comum por cima da nota: é nele que o iPad converte a letra em texto, sem enviar nada.
function posicionar() {
  const n = notaAtual();
  if (campo.hidden || !n) return;
  const { s, x, y } = ed.view;
  Object.assign(campo.style, { left: n.x * s + x + 'px', top: n.y * s + y + 'px', width: Math.max(150, n.w * s) + 'px', height: Math.max(90, n.h * s) + 'px', fontSize: Math.max(16, TEXTO_NOTA.s * s) + 'px', lineHeight: TEXTO_NOTA.linha / TEXTO_NOTA.s, padding: `${TEXTO_NOTA.m * s}px`, backgroundColor: n.cor });
  Object.assign(pronto.style, { left: limitar(n.x * s + x + Math.max(150, n.w * s) - 88, 8, ed.SW - 100) + 'px', top: limitar(n.y * s + y + Math.max(90, n.h * s) + 10, ed.ins.t, ed.SH - 60) + 'px' });
}
export function editarTexto() {
  const n = notaAtual();
  if (!n) return;
  campo.hidden = pronto.hidden = false;
  campo.value = n.texto || '';
  mudou = false;
  render();
  $('barraNota').hidden = true;
  if (!prefs.pen && !navigator.maxTouchPoints) campo.focus();              // no iPad, focar abriria o teclado à toa
}
function fecharTexto() {
  if (campo.hidden) return false;
  campo.blur();
  campo.hidden = pronto.hidden = true;
  scrollTo(0, 0);                                                         // o teclado do iPad pode ter empurrado a tela
  render(); ganchos.miniatura(); ganchos.paginas();
  return true;
}
campo.addEventListener('input', () => {
  const n = notaAtual();
  if (!n) return;
  const notas = pagina().notas.map(x => x === n ? { ...n, texto: campo.value.slice(0, 2000) } : x);
  if (mudou) { pagina().notas = notas; tocar(); } else mudar({ notas });      // a digitação toda conta como um passo só
  mudou = true;
});
campo.addEventListener('keydown', e => { if (e.key === 'Escape') fecharTexto(); });
pronto.onclick = fecharTexto;
Object.assign(ganchos, { fecharTexto, notaMudou: posicionar });

/* ---------- Criar, colorir e excluir ---------- */
const trocar = novo => { const n = notaAtual(); if (n) { mudar({ notas: pagina().notas.map(x => x === n ? { ...n, ...novo } : x) }); render(); ganchos.miniatura(); } };

export function novaNota(x, y) {
  const w = 250, h = 210, n = { id: uid(), x: Math.round(limitar(x - w / 2, 0, W - w)), y: Math.round(limitar(y - h / 2, 0, H - h)), w, h, cor: prefs.corNota, texto: '' };
  mudar({ notas: [...(pagina().notas || []), n] });
  ed.nota = { id: n.id };
  render(); ganchos.miniatura();
  if (prefs.notaTexto) editarTexto();
}
export function excluirNota() {
  const n = notaAtual();
  if (!n) return;
  ed.nota = null;
  mudar({ notas: pagina().notas.filter(x => x !== n), strokes: pagina().strokes.filter(s => s.n !== n.id) });
  render(); ganchos.miniatura();
}
$('nTexto').onclick = editarTexto;
$('nExcluir').onclick = excluirNota;
$('nCor').onclick = () => abrirPop($('nCor'), el('div', { className: 'opcoes' }, el('h2', { textContent: 'Cor da nota' }),
  escolha('Cor da nota', 'cores', CORES_NOTA.map(([valor, nome]) => ({ valor, nome: 'Nota ' + nome, conteudo: [], '--c': valor })), notaAtual()?.cor, cor => { fecharPop(); trocar({ cor }); })), { rotulo: 'Cor da nota' });
