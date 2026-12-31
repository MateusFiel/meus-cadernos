// Backup local em JSON, compatível com o do protótipo.
import { TIPOS, CAPAS, ESTAMPAS, uid, limitar } from './base.js';
import { gravar, lerPaginas, local } from './armazenamento.js';
import { entregar } from './exportacao.js';

const DIA = 864e5;

function nomeDoArquivo() {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  return `cadernos-backup-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`;
}
const cabecalho = livros => `{"app":"cadernos","v":1,"books":${JSON.stringify(livros)},"pages":[`;

export async function salvarBackup(livros) {
  const em = Date.now(), partes = [cabecalho(livros)];
  let primeira = true;
  for (const b of livros) for (const p of await lerPaginas(b.pages, 30000)) {
    if (!p) continue;
    partes.push((primeira ? '' : ',') + JSON.stringify(p));
    primeira = false;
  }
  partes.push(']}');
  await entregar(nomeDoArquivo(), new Blob(partes, { type: 'application/json' }), () => { local.gravar('backup', em); dispatchEvent(new Event('backup-salvo')); });
}
/** Cópia do caderno aberto a partir da memória, para quando o armazenamento falhar. */
export const salvarCopia = (livro, paginas) =>
  entregar(nomeDoArquivo(), new Blob([cabecalho([livro]), paginas.map(p => JSON.stringify(p)).join(','), ']}'], { type: 'application/json' }));

/* ---------- Leitura e validação ---------- */
const numero = (v, a, b) => typeof v === 'number' && Number.isFinite(v) ? limitar(v, a, b) : null;
const cor = (v, padrao) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)
  ? (v.length === 4 ? '#' + [...v.slice(1)].map(c => c + c).join('') : v) : padrao;

function lerTraco(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.p) || (s.t !== 'pen' && s.t !== 'hl')) return null;
  const p = [];
  for (let i = 0; i + 2 < s.p.length; i += 3) {
    const x = numero(s.p[i], -5000, 5000), y = numero(s.p[i + 1], -5000, 5000), pr = numero(s.p[i + 2], 0, 1);
    if (x !== null && y !== null) p.push(x, y, pr ?? .5);
  }
  return p.length ? { t: s.t, c: cor(s.c, '#17181C'), w: numero(s.w, .5, 200) ?? 4.5, p } : null;
}

/** Converte o conteúdo do arquivo em cadernos e páginas novos, com ids novos. Lança erro se não for um backup. */
export function interpretar(d, nomes = []) {
  if (!d || typeof d !== 'object' || d.app !== 'cadernos' || !Array.isArray(d.books) || !Array.isArray(d.pages)) throw new Error('formato desconhecido');
  const origem = new Map(), usados = new Set(nomes), books = [], pages = [];
  for (const p of d.pages) if (p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.strokes)) origem.set(p.id, p);
  for (const b of d.books) {
    if (!b || typeof b !== 'object' || !Array.isArray(b.pages)) continue;
    const ids = [];
    for (const antigo of b.pages) {
      const p = origem.get(antigo);
      if (!p) continue;
      const id = uid();
      pages.push({ id, kind: Object.hasOwn(TIPOS, p.kind) ? p.kind : 'blank', strokes: p.strokes.map(lerTraco).filter(Boolean) });
      ids.push(id);
    }
    if (!ids.length) continue;
    let name = (typeof b.name === 'string' && b.name.trim().slice(0, 100)) || 'Sem nome';
    if (usados.has(name)) {
      let n = 1;
      const raiz = name;
      do name = `${raiz} (cópia${n > 1 ? ' ' + n : ''})`; while (usados.has(name) && ++n);
    }
    usados.add(name);
    const updated = numero(b.updated, 0, Date.now()) ?? Date.now();
    books.push({
      id: uid(), name, color: cor(b.color, CAPAS[4][0]), pattern: Object.hasOwn(ESTAMPAS, b.pattern) ? b.pattern : 'lisa',
      pages: ids, updated, used: numero(b.used, 0, Date.now()) ?? updated, last: Math.round(numero(b.last, 0, ids.length - 1) ?? 0),
    });
  }
  if (!books.length) throw new Error('nenhum caderno no arquivo');
  return { books, pages };
}

/** Lê o arquivo e grava as cópias de uma vez só. Devolve os cadernos novos. */
export async function restaurarBackup(arquivo, nomes) {
  let novos;
  try { novos = interpretar(JSON.parse(await arquivo.text()), nomes); }
  catch (e) { throw Object.assign(new Error('Este arquivo não é um backup do Meus Cadernos.'), { cause: e, claro: true }); }
  await gravar(novos, 60000);
  return novos.books;
}

/* ---------- Lembrete ---------- */
export const ultimoBackup = () => local.ler('backup');
export function precisaLembrar() {
  const mudanca = local.ler('mudanca'), ultimo = ultimoBackup(), desde = ultimo ?? local.ler('inicio');
  return !!mudanca && !!desde && mudanca > desde && Date.now() - desde > 7 * DIA && Date.now() > (local.ler('adiado') || 0);
}
export const adiarLembrete = () => local.gravar('adiado', Date.now() + DIA);
