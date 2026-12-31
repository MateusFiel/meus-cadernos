// Backup local em JSON, compatível com o do protótipo.
import { W, H, CAPAS, CORES_NOTA, ESTAMPAS, uid, limitar, dataValida } from './base.js';
import { AGENDA, tipoValido } from './modelos.js';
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
  if (!p.length) return null;
  const r = { t: s.t, c: cor(s.c, '#17181C'), w: numero(s.w, .5, 200) ?? 4.5, p };
  if (typeof s.n === 'string' && /^\w{1,40}$/.test(s.n)) r.n = s.n;
  return r;
}

const objeto = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const texto = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const lista = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
const chaves = (v, fn) => { const r = {}; for (const [k, x] of Object.entries(objeto(v) || {})) if (/^[a-z]\d{1,2}$/.test(k)) { const y = fn(x); if (y) r[k] = y; } return r; };
function lerAgenda(v) {
  if (!objeto(v)) return null;
  const nomes = (a, max) => lista(a, max).map(t => texto(t, 60).trim()).filter(Boolean);
  return { rotina: nomes(v.rotina, 8), fecho: nomes(v.fecho, 6), daily: v.daily !== false, horarios: v.horarios !== false, inicio: Math.round(numero(v.inicio, 0, 13) ?? AGENDA.inicio) };
}
/** Página nova só com o que é conhecido. `alvo` troca o id antigo de um link pelo novo. */
function lerPagina(p, id, alvo) {
  const dia = p.kind === 'dia';
  const r = { id, kind: typeof p.kind === 'string' && tipoValido(p.kind) && (!dia || dataValida(p.data)) ? p.kind : dia ? 'ruled' : 'blank', strokes: p.strokes.map(lerTraco).filter(Boolean) };
  if (r.kind === 'dia') { r.data = p.data; r.modelo = lerAgenda(p.modelo) || structuredClone(AGENDA); }
  if (texto(p.titulo, 120).trim()) r.titulo = texto(p.titulo, 120).trim();
  if (objeto(p.origem) && alvo(p.origem.p)) r.origem = { p: alvo(p.origem.p), nome: texto(p.origem.nome, 24) };
  const marcas = chaves(p.marcas, v => v === 1 || v === 2 ? v : 0), links = chaves(p.links, alvo);
  if (Object.keys(marcas).length) r.marcas = marcas;
  if (Object.keys(links).length) r.links = links;
  const notas = lista(p.notas, 500).filter(n => objeto(n) && /^\w{1,40}$/.test(n.id)).map(n => ({
    id: String(n.id), x: numero(n.x, -1400, W) ?? 100, y: numero(n.y, -1800, H) ?? 100, w: numero(n.w, 60, 1400) ?? 250, h: numero(n.h, 40, 1800) ?? 210,
    cor: cor(n.cor, CORES_NOTA[0][0]), texto: texto(n.texto, 2000), ...(alvo(n.l) && { l: alvo(n.l) }) }));
  if (notas.length) r.notas = notas;
  const ancoras = lista(p.ancoras, 500).filter(a => objeto(a) && alvo(a.l) && Array.isArray(a.b)).map(a => ({ id: uid(), b: [0, 1, 2, 3].map(i => numero(a.b[i], -5000, 5000) ?? 0), l: alvo(a.l) }));
  if (ancoras.length) r.ancoras = ancoras;
  return r;
}

/** Converte o conteúdo do arquivo em cadernos e páginas novos, com ids novos. Lança erro se não for um backup. */
export function interpretar(d, nomes = []) {
  if (!d || typeof d !== 'object' || d.app !== 'cadernos' || !Array.isArray(d.books) || !Array.isArray(d.pages)) throw new Error('formato desconhecido');
  const origem = new Map(), usados = new Set(nomes), books = [], pages = [];
  for (const p of d.pages) if (p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.strokes)) origem.set(p.id, p);
  for (const b of d.books) {
    if (!b || typeof b !== 'object' || !Array.isArray(b.pages)) continue;
    const pares = b.pages.filter(a => origem.has(a)).map(a => [a, uid()]), novos = new Map(pares), ids = pares.map(([, id]) => id);
    for (const [antigo, id] of pares) pages.push(lerPagina(origem.get(antigo), id, v => novos.get(v)));
    if (!ids.length) continue;
    let name = (typeof b.name === 'string' && b.name.trim().slice(0, 100)) || 'Sem nome';
    if (usados.has(name)) {
      let n = 1;
      const raiz = name;
      do name = `${raiz} (cópia${n > 1 ? ' ' + n : ''})`; while (usados.has(name) && ++n);
    }
    usados.add(name);
    const updated = numero(b.updated, 0, Date.now()) ?? Date.now();
    const agenda = lerAgenda(b.agenda);
    books.push({
      ...(agenda && { agenda }), id: uid(), name, color: cor(b.color, CAPAS[4][0]), pattern: Object.hasOwn(ESTAMPAS, b.pattern) ? b.pattern : 'lisa',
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
