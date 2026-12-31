// IndexedDB e localStorage.
//   books: {id, name, color, pattern, pages:[ids], updated, used, last}
//   pages: {id, kind, strokes:[{t:'pen'|'hl', c, w, p:[x, y, pressão, ...]}]}
const NOME = 'meus-cadernos-app', PREFIXO = 'meus-cadernos:';
const LIMITE = 4000;

let db = null, abrindo = null;

const comLimite = (p, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error('o armazenamento demorou demais para responder')), ms);
  p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); });
});

export function abrir() {
  if (db) return Promise.resolve(db);
  if (abrindo) return abrindo;
  let desistiu = false;
  const pedido = new Promise((ok, no) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('books', { keyPath: 'id' });
      r.result.createObjectStore('pages', { keyPath: 'id' });
    };
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const d = r.result;
      if (desistiu) return d.close();
      d.onversionchange = () => { d.close(); if (db === d) db = null; };
      d.onclose = () => { if (db === d) db = null; };      // o iPadOS pode derrubar a conexão em segundo plano
      ok(d);
    };
  });
  abrindo = comLimite(pedido, LIMITE)
    .then(d => (db = d), e => { desistiu = true; throw e; })
    .finally(() => { abrindo = null; });
  return abrindo;
}

const operar = (lojas, modo, fn) => new Promise((ok, no) => {
  const t = db.transaction(lojas, modo), ler = fn(t);
  t.oncomplete = () => ok(ler?.());
  t.onerror = () => no(t.error);
  t.onabort = () => no(t.error || new Error('a gravação foi interrompida'));
});

// Com o banco aberto, a transação começa na hora: é o que permite salvar em "pagehide".
// Se a conexão tiver caído, reabre e tenta mais uma vez.
function transacao(lojas, modo, fn, ms = LIMITE) {
  const denovo = () => abrir().then(() => operar(lojas, modo, fn));
  const p = db ? operar(lojas, modo, fn).catch(e => {
    if (e?.name === 'QuotaExceededError') throw e;
    try { db?.close(); } catch { /* já estava fechada */ }
    db = null;
    return denovo();
  }) : denovo();
  return comLimite(p, ms);
}

export const lerCadernos = () => transacao('books', 'readonly', t => {
  const r = t.objectStore('books').getAll();
  return () => r.result;
});

/** Devolve as páginas na ordem pedida; `undefined` no lugar das que não existem. */
export const lerPaginas = (ids, ms) => transacao('pages', 'readonly', t => {
  const s = t.objectStore('pages'), rs = ids.map(id => s.get(id));
  return () => rs.map(r => r.result);
}, ms);

/** Grava tudo em uma única transação: ou entra tudo, ou não entra nada. */
export const gravar = ({ books = [], pages = [] }, ms) => transacao(['books', 'pages'], 'readwrite', t => {
  for (const p of pages) t.objectStore('pages').put(p);
  for (const b of books) t.objectStore('books').put(b);
  t.commit?.();
}, ms);

export const apagarCaderno = id => transacao('books', 'readwrite', t => { t.objectStore('books').delete(id); });

/** Remove páginas que não pertencem a nenhum caderno (sobras de exclusões antigas). */
export const limparOrfas = () => transacao(['books', 'pages'], 'readwrite', t => {
  const livros = t.objectStore('books').getAll();
  livros.onsuccess = () => {
    const usadas = new Set(livros.result.flatMap(b => b.pages)), s = t.objectStore('pages'), chaves = s.getAllKeys();
    chaves.onsuccess = () => { for (const k of chaves.result) if (!usadas.has(k)) s.delete(k); };
  };
});

export const pedirPersistencia = () => navigator.storage?.persist?.().catch(() => false);

/* ---------- Preferências ---------- */
export const local = {
  ler(chave, padrao = null) {
    try { const v = localStorage.getItem(PREFIXO + chave); return v === null ? padrao : JSON.parse(v); } catch { return padrao; }
  },
  gravar(chave, v) { try { localStorage.setItem(PREFIXO + chave, JSON.stringify(v)); } catch { /* sem espaço ou bloqueado */ } },
};

const PADRAO = {
  tool: 'pen', color: { pen: '#1F3FD1', hl: '#FFD400', fig: '#17181C' }, custom: {}, size: { pen: 1, hl: 1, era: 1, fig: 0 },
  fig: 'ret', corNota: '#FFE98A', notaTexto: true, rabisco: true,
  part: false, finger: true, pen: false, barra: 'cima', book: null,
};
const salvas = local.ler('prefs') || {};
export const prefs = { ...PADRAO, ...salvas };
for (const k of ['color', 'custom', 'size']) prefs[k] = { ...PADRAO[k], ...salvas[k] };
export const salvarPrefs = () => local.gravar('prefs', prefs);

/** Registra que houve mudança nos cadernos, para o lembrete de backup. */
export const marcarMudanca = () => local.gravar('mudanca', Date.now());
