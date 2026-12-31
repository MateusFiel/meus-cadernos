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
  await p.close();
}
await Promise.all([[820, 1180], [1180, 820], [1366, 1024], [390, 844]].map(async t => { for (const c of ['light', 'dark']) await tela(t, c); }));
await nav.close(); await srv.parar();
console.log('ok');
