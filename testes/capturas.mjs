// Capturas de tela nos 4 tamanhos, claro e escuro, em test-results/telas/.  Uso: node capturas.mjs
import { webkit } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { servir, RAIZ } from './servidor.mjs';

const dir = path.join(RAIZ, 'test-results', 'telas');
await fs.mkdir(dir, { recursive: true });
const srv = await servir(), nav = await webkit.launch();

const letra = (x, y, k, c, w = 4.5) => ({ t: 'pen', c, w, p: Array.from({ length: 46 }, (_, i) => [x + i * 9 * k + Math.sin(i * 1.3) * 7, y + Math.sin(i * .9) * 13 * k * (1 + .5 * Math.sin(i * .37)), .35 + .3 * Math.abs(Math.sin(i * .6))]).flat() });
const folha = (id, kind, n) => ({ id, kind, strokes: [{ t: 'hl', c: '#FFD400', w: 28, p: [130, 152, .5, 330, 150, .5, 520, 154, .5] }, letra(130, 150, 1, '#1F3FD1', 5), ...Array.from({ length: n }, (_, i) => letra(130, 236 + i * 42, .8 + (i % 3) * .5, i % 4 === 2 ? '#E5383B' : '#17181C', 4))] });
const cores = ['#FF5A5F', '#FF9F1C', '#FFD23F', '#2EC4B6', '#2F5BFF', '#7B4DFF', '#F45B9A', '#2B2D42'], est = ['lisa', 'listras', 'pontos', 'ondas'];
const nomes = ['Matemática', 'Biologia celular', 'Ideias', 'História do Brasil', 'Reuniões', 'Diário', 'Receitas da família e anotações de cozinha', 'Física II'];
const dados = { app: 'cadernos', v: 1, books: nomes.map((name, i) => ({ id: 'b' + i, name, color: cores[i], pattern: est[(i + 1) % 4], pages: i ? ['q' + i] : ['p0', 'p1', 'p2', 'p3'], updated: Date.now() - i * 3e7, last: 0 })),
  pages: [folha('p0', 'ruled', 14), folha('p1', 'grid', 6), folha('p2', 'dots', 9), folha('p3', 'blank', 3), ...nomes.map((_, i) => folha('q' + i, 'ruled', i))] };

async function tela([w, h], tema) {
  const p = await nav.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: tema, locale: 'pt-BR', hasTouch: true });
  const foto = n => p.screenshot({ path: path.join(dir, `${w}x${h}-${tema}-${n}.png`) });
  const pausa = (ms = 350) => p.waitForTimeout(ms);
  await p.goto(srv.url); await p.waitForSelector('[data-estado=pronta]');
  if (tema === 'light') await foto('0-vazia');
  await p.setInputFiles('#arquivo', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dados)) });
  await p.waitForFunction(() => document.querySelectorAll('.etiqueta').length === 8);
  await p.evaluate(() => { document.getElementById('toast').hidden = true; });
  await foto('1-estante');
  await p.click('#novoTopo'); await p.fill('#dNome', 'Química orgânica'); await pausa(); await foto('2-novo'); await p.click('#dCancelar');
  await p.getByLabel('Abrir Matemática').click(); await p.waitForSelector('#editor:not([hidden])'); await pausa(); await foto('3-editor');
  await p.click('[data-t=pen]'); await pausa(); await foto('4-caneta'); await p.keyboard.press('Escape');
  await p.click('#bPaginas'); await pausa(700); await foto('5-paginas'); await p.click('#fecharPainel'); await pausa();
  await p.click('#bOpcoes'); await pausa(); await foto('6-menu'); await p.getByText('Ferramentas embaixo').click(); await pausa(); await p.click('#bMais'); await pausa(); await foto('7-embaixo');
  // Versão 2: agenda, tarefa ligada, modelos, figuras e notas
  await p.keyboard.press('Escape'); await p.click('#voltar'); await p.waitForSelector('#estante:not([hidden])');
  await p.click('#novoTopo'); await p.getByRole('radio', { name: 'Agenda' }).click(); await pausa(); await foto('8-nova-agenda'); await p.click('#dSalvar');
  await p.waitForSelector('#editor:not([hidden])');
  await p.evaluate(async letra => {
    const m = await import('/meus-cadernos/js/editor.js'), { linhasDeTarefa } = await import('/meus-cadernos/js/modelos.js'), pg = m.pagina(), f = eval(letra);
    const l = linhasDeTarefa(pg);
    m.mudar({ marcas: { t1: 1, t3: 2, r0: 1, r1: 1 }, strokes: [0, 1, 2, 3].map(i => f(90, l[i].r[1] + 28, .5 + (i % 2) * .3, '#1F3FD1', 3.5)), notas: [{ id: 'n1', x: 620, y: 1010, w: 270, h: 210, cor: '#FFE98A', texto: 'Falar com a Ana sobre a partição de vendas antes da daily' }], links: { t0: 'x', t2: 'y' } });
    m.render();
  }, letra.toString());
  await pausa(); await foto('9-agenda');
  await p.click('#bCalendario'); await pausa(); await foto('a-calendario'); await p.keyboard.press('Escape');
  await p.evaluate(async () => { const m = await import('/meus-cadernos/js/editor.js'), { lugares } = await import('/meus-cadernos/js/modelos.js'), l = lugares(m.pagina()).find(l => l.k === 't1' && l.tipo === 'link'); m.ganchos.tocar(l); });
  await pausa(); await foto('b-criar-pagina'); await p.getByRole('radio', { name: 'Incidente' }).click(); await p.click('#pCriar'); await pausa(); await foto('c-incidente');
  await p.click('#bPaginas'); await pausa(); await p.getByRole('radio', { name: 'Índice' }).click(); await pausa(); await foto('d-indice'); await p.click('#fecharPainel'); await pausa();
  await p.click('[data-t=fig]'); await p.click('[data-t=fig]'); await pausa(); await foto('e-figuras'); await p.keyboard.press('Escape');
  await p.click('#bMais'); await pausa(); await foto('f-modelos'); await p.getByRole('radio', { name: 'Arquitetura' }).click(); await pausa();
  await p.evaluate(async () => {
    const m = await import('/meus-cadernos/js/editor.js'), { FIGURAS, pontosDaFigura } = await import('/meus-cadernos/js/figuras.js');
    m.mudar({ strokes: Object.keys(FIGURAS).map((n, i) => ({ t: 'pen', c: i % 2 ? '#1F3FD1' : '#17181C', w: 5, p: pontosDaFigura(n, 70 + (i % 4) * 225, 230 + Math.floor(i / 4) * 160, 220 + (i % 4) * 225, 340 + Math.floor(i / 4) * 160) })) }); m.render();
  });
  await p.click('[data-t=nota]'); await p.click('#palco', { position: { x: w / 2, y: h * .6 } }); await pausa(); await foto('g-nota');
  // Selecionar: nota, figura, seta e dias vazios
  await p.click('#notaPronta'); await p.click('[data-t=sel]');
  const pegar = (x, y) => p.evaluate(async ([x, y]) => { const m = await import('/meus-cadernos/js/editor.js'), { objetoEm } = await import('/meus-cadernos/js/objetos.js'); m.pegarObjeto(objetoEm(m.pagina(), x, y, 12)); m.render(); }, [x, y]);
  await p.evaluate(async () => { const m = await import('/meus-cadernos/js/editor.js'), n = m.pagina().notas[0]; m.selecionar(new Set(), new Set(), new Set([n.id])); m.render(); }); await pausa(); await foto('h-nota-selecionada');
  await pegar(145, 445); await pausa(); await foto('i-figura-selecionada'); await pegar(370, 285); await pausa(); await foto('j-seta-selecionada');
  await p.evaluate(async () => { const m = await import('/meus-cadernos/js/editor.js'); for (let i = 1; i < 4; i++) m.ed.pages.push({ id: 'v' + i, kind: 'dia', data: '2026-01-0' + i, modelo: structuredClone(m.ed.book.agenda), strokes: [] }); });
  await p.click('#bCalendario'); await pausa(); await foto('k-dias-vazios');
  await p.close();
}
async function modelos() {                                                 // todos os modelos em tamanho real
  const p = await nav.newPage({ viewport: { width: 1000, height: 1414 } });
  await p.goto(srv.url);
  for (const k of ['tarefa', 'reuniao', 'incidente', 'pipeline', 'mapa', 'reprocesso', 'decisao', 'semana', 'arquitetura', 'dia']) {
    const url = await p.evaluate(async k => { const { desenharFolha } = await import('/meus-cadernos/js/tracos.js'), c = document.createElement('canvas'); c.width = 1000; c.height = 1414; desenharFolha(c.getContext('2d'), { kind: k, data: '2026-12-31', titulo: 'Título da página', origem: { p: 'x', nome: 'qui, 31 dez' }, strokes: [] }); return c.toDataURL('image/png'); }, k);
    await fs.writeFile(path.join(dir, `modelo-${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await p.close();
}
await Promise.all([modelos(), ...[[820, 1180], [1180, 820], [1366, 1024], [390, 844]].map(async t => { for (const c of ['light', 'dark']) await tela(t, c); })]);
await nav.close(); await srv.parar();
console.log('ok');
