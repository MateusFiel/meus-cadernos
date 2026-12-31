// PDF, PNG e entrega de arquivos (folha de compartilhamento do iPad ou download).
import { W, H, el } from './base.js';
import { lugares } from './modelos.js';
import { desenharFolha } from './tracos.js';
import { avisar, janela } from './ui.js';

function baixar(arquivo) {
  const url = URL.createObjectURL(arquivo), a = el('a', { href: url, download: arquivo.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}

/** Entrega o arquivo à pessoa. `aoConcluir` só roda se ele foi mesmo salvo ou compartilhado. */
export async function entregar(nome, blob, aoConcluir) {
  nome = nome.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const arquivo = new File([blob], nome, { type: blob.type });
  const pronto = () => { aoConcluir?.(); avisar('Arquivo pronto: ' + nome); };
  const compartilhar = async repetindo => {
    try { await navigator.share({ files: [arquivo] }); pronto(); }
    catch (e) {
      if (e.name === 'AbortError') avisar('Nada foi salvo.');
      else if (e.name === 'NotAllowedError' && !repetindo)                // o Safari exige um toque recente para abrir o compartilhamento
        janela('Arquivo pronto', nome, [['Cancelar'], ['Salvar ou compartilhar', () => compartilhar(true), true]]);
      else { baixar(arquivo); pronto(); }
    }
  };
  if (navigator.share && navigator.canShare?.({ files: [arquivo] })) await compartilhar(false);
  else { baixar(arquivo); pronto(); }
}

function imagem(pg, k) {
  const c = el('canvas', { width: W * k, height: H * k }), x = c.getContext('2d');
  x.scale(k, k);
  desenharFolha(x, pg, { limpo: true });
  return c;
}
const paraBlob = (c, tipo, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('imagem vazia')), tipo, q));

export async function exportarPNG(pg, nome) {
  try { await entregar(nome + '.png', await paraBlob(imagem(pg, 2), 'image/png')); }
  catch (e) { console.error(e); avisar('Não foi possível gerar a imagem.'); }
}

/** Links entre páginas continuam funcionando no PDF. */
function linksDoPDF(pg, paginas) {
  const f = n => n.toFixed(1), kx = 595.28 / W, ky = 841.89 / H;
  const l = lugares(pg).filter(l => l.para).map(l => [l.r, paginas.findIndex(p => p.id === l.para)]).filter(([, i]) => i >= 0);
  return l.length ? `/Annots[${l.map(([r, i]) => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${f(r[0] * kx)} ${f((H - r[3]) * ky)} ${f(r[2] * kx)} ${f((H - r[1]) * ky)}]/Dest[${3 + i * 3} 0 R/Fit]>>`).join('')}]` : '';
}

/** PDF mínimo: uma imagem JPEG por página A4. */
export async function montarPDF(paginas, aoAvancar) {
  const enc = new TextEncoder(), saida = [], pos = [];
  let tam = 0;
  const add = v => { const b = typeof v === 'string' ? enc.encode(v) : v; saida.push(b); tam += b.length; };
  const obj = (n, ...v) => { pos[n] = tam; add(n + ' 0 obj\n'); v.forEach(add); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${paginas.length}/Kids[${paginas.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`);
  for (let i = 0; i < paginas.length; i++) {
    aoAvancar?.(i + 1);
    const c = imagem(paginas[i], 1.8), n = 3 + i * 3, d = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    const j = new Uint8Array(await (await paraBlob(c, 'image/jpeg', .9)).arrayBuffer());
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R${linksDoPDF(paginas[i], paginas)}>>`);
    obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`, j, '\nendstream');
    obj(n + 2, `<</Length ${d.length}>>stream\n${d}\nendstream`);
    c.width = c.height = 0;                                               // devolve a memória ao iPad
  }
  const x = tam;
  add(`xref\n0 ${pos.length}\n0000000000 65535 f \n` + pos.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')
    + `trailer<</Size ${pos.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(saida, { type: 'application/pdf' });
}
export async function exportarPDF(paginas, nome) {
  const copia = paginas.map(p => ({ ...p }));                             // o que for escrito durante a exportação não entra
  try { await entregar(nome + '.pdf', await montarPDF(copia, i => avisar(`Gerando PDF: página ${i} de ${copia.length}`))); }
  catch (e) { console.error(e); avisar('Não foi possível gerar o PDF.'); }
}
