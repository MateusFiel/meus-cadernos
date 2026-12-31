// Testes do app em WebKit (motor do Safari) e Chromium.  Uso: npm test -- [webkit|chromium] [parte do nome do teste]
import * as pw from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { servir, RAIZ } from './servidor.mjs';

const args = process.argv.slice(2), motores = ['webkit', 'chromium'];
const quais = args.some(a => motores.includes(a)) ? args.filter(a => motores.includes(a)) : motores;
const filtro = args.find(a => !motores.includes(a));
const dir = path.join(RAIZ, 'test-results');
await fs.mkdir(dir, { recursive: true });
const PRE = () => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); };
const espera = ms => new Promise(ok => setTimeout(ok, ms));
let falhas = 0;

for (const nome of quais) {
  const nav = await pw[nome].launch();
  const srv = await servir();
  console.log(`\n== ${nome} ${nav.version()} ==`);

  async function abrir({ pre = [PRE], url = srv.url, tolerar = false, ...op } = {}) {
    const ctx = await nav.newContext({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, locale: 'pt-BR', acceptDownloads: true, ...op });
    for (const f of pre) await ctx.addInitScript(f);
    const p = await ctx.newPage();
    p.erros = [];
    p.on('pageerror', e => p.erros.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') p.erros.push('console: ' + m.text()); });
    p.on('request', r => { if (!r.url().startsWith(url) && !/^(blob|data):/.test(r.url())) p.erros.push('pedido externo: ' + r.url()); });
    await p.goto(url);
    p.fim = async () => { if (!tolerar) assert.deepEqual(p.erros, []); await ctx.close(); };
    return p;
  }
  const criar = async (p, titulo = 'Caderno A') => {
    await p.click('#novoTopo'); await p.fill('#dNome', titulo); await p.click('#dSalvar');
    await p.waitForSelector('#editor:not([hidden])'); await espera(300);
  };
  const voltar = async p => { await p.click('#voltar'); await p.waitForSelector('#estante:not([hidden])'); };
  const ed = (p, corpo, arg) => p.evaluate(`(async()=>{const m=await import('/meus-cadernos/js/editor.js'),ed=m.ed,arg=${JSON.stringify(arg ?? null)};${corpo}})()`);
  const tracos = p => ed(p, 'return m.pagina().strokes');
  const banco = p => p.evaluate(async () => { const m = await import('/meus-cadernos/js/armazenamento.js'), b = await m.lerCadernos(); return { b, p: await m.lerPaginas(b.flatMap(x => x.pages)) }; });
  /** Dispara um evento de ponteiro em coordenadas da folha (0-1000 x 0-1414) ou, com `tela`, em px. */
  const ponto = (p, tipo, x, y, o = {}) => ed(p, `
    const s=document.getElementById('palco'),r=s.getBoundingClientRect(),v=ed.view,o=arg.o;
    const X=o.tela?arg.x:arg.x*v.s+v.x+r.left,Y=o.tela?arg.y:arg.y*v.s+v.y+r.top;
    s.dispatchEvent(new PointerEvent(arg.tipo,{bubbles:true,cancelable:true,pointerId:o.id||7,pointerType:o.por||'pen',pressure:o.pr??.5,clientX:X,clientY:Y,buttons:arg.tipo==='pointerup'?0:1,button:arg.tipo==='pointermove'?-1:0,isPrimary:o.id!==3}))`, { tipo, x, y, o });
  const riscar = async (p, pts, o = {}) => {
    const n = pts.length;
    await ponto(p, 'pointerdown', ...pts[0], { pr: .2, ...o });
    for (let i = 1; i < n; i++) await ponto(p, 'pointermove', ...pts[i], { pr: .2 + .7 * i / n, ...o });
    await ponto(p, 'pointerup', ...pts[n - 1], { pr: 0, ...o });
  };
  const onda = (x, y, n = 20, passo = 15) => Array.from({ length: n }, (_, i) => [x + i * passo, y + Math.sin(i / 2) * 20]);
  const opcoes = (p, item) => p.click('#bOpcoes').then(() => p.getByRole('menuitem', { name: item, exact: true }).click());
  const baixar = async (p, fn, arq) => { const [d] = await Promise.all([p.waitForEvent('download'), fn()]); const f = path.join(dir, `${nome}-${arq || d.suggestedFilename()}`); await d.saveAs(f); return { nome: d.suggestedFilename(), f }; };
  const vagas = Array.from({ length: 3 }, () => Promise.resolve());      // até 3 testes ao mesmo tempo, cada um no seu contexto
  const teste = (t, fn) => { if (filtro && !t.includes(filtro)) return; const i = proxima++ % 3; vagas[i] = vagas[i].then(() => executar(t, fn)); };
  let proxima = 0;
  const executar = async (t, fn) => { try { await fn(); console.log('  ok    ' + t); } catch (e) { falhas++; console.log('  FALHA ' + t + '\n        ' + String(e.stack).split('\n').slice(0, 6).join('\n        ')); } };

  teste('criar caderno, escrever com caneta e pressão, recarregar e manter', async () => {
    const p = await abrir();
    await criar(p, 'Matemática');
    await riscar(p, onda(200, 300));
    const [s] = await tracos(p), pr = s.p.filter((_, i) => i % 3 === 2);
    assert.equal(s.t, 'pen'); assert.ok(pr.at(-1) > pr[0] + .3, 'a pressão varia');
    assert.equal(await p.textContent('#salvo'), 'Salvando…');
    await p.waitForFunction(() => document.getElementById('salvo').textContent === 'Salvo');
    const azul = await ed(p, `const v=ed.view,k=ed.dpr,c=document.getElementById('base').getContext('2d'),q=m.pagina().strokes[0].p;return [...c.getImageData((q[15]*v.s+v.x)*k,(q[16]*v.s+v.y)*k,1,1).data]`);
    assert.ok(azul[2] > 150 && azul[0] < 90, 'tinta visível: ' + azul);
    await p.reload(); await p.waitForSelector('#editor:not([hidden])');
    assert.equal(await p.textContent('#nome'), 'Matemática');
    assert.deepEqual(await tracos(p), [s]);
    await p.fim();
  });

  teste('palma antes e durante a caneta; dedo só move', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, onda(200, 200)); await espera(300);
    const vista = () => ed(p, 'return {...ed.view}');
    const v0 = await vista();
    await ponto(p, 'pointerdown', 500, 900, { id: 2, por: 'touch', tela: true });
    await ponto(p, 'pointermove', 500, 870, { id: 2, por: 'touch', tela: true });
    assert.notDeepEqual(await vista(), v0, 'a palma moveu a folha');
    await ponto(p, 'pointerdown', 200, 500);
    assert.deepEqual(await vista(), v0, 'movimento da palma desfeito');
    await ponto(p, 'pointermove', 480, 700, { id: 2, por: 'touch', tela: true });
    await ponto(p, 'pointerdown', 300, 800, { id: 3, por: 'touch', tela: true });
    for (let i = 1; i < 10; i++) { await ponto(p, 'pointermove', 200 + i * 20, 500); await ponto(p, 'pointermove', 300, 800 - i * 20, { id: 3, por: 'touch', tela: true }); }
    await ponto(p, 'pointerup', 380, 500);
    await ponto(p, 'pointermove', 300, 500, { id: 3, por: 'touch', tela: true });
    assert.deepEqual(await vista(), v0); assert.equal((await tracos(p)).length, 2);
    // palma que encosta, move e solta logo antes da caneta
    await espera(300);
    await ponto(p, 'pointerdown', 500, 900, { id: 4, por: 'touch', tela: true });
    await ponto(p, 'pointermove', 500, 850, { id: 4, por: 'touch', tela: true });
    await ponto(p, 'pointerup', 500, 850, { id: 4, por: 'touch', tela: true });
    await ponto(p, 'pointerdown', 200, 600);
    assert.deepEqual(await vista(), v0, 'movimento logo antes desfeito');
    await ponto(p, 'pointerup', 200, 600);
    await p.fim();
  });

  teste('dedo desenha antes da caneta; pinça, limites de zoom e deslizar de página', async () => {
    const p = await abrir(), T = { por: 'touch', tela: true };
    await criar(p);
    await riscar(p, onda(200, 300), { por: 'touch', id: 2 });
    assert.equal((await tracos(p)).length, 1, 'dedo desenha');
    await riscar(p, onda(200, 500)); await espera(300);                    // caneta detectada
    await riscar(p, onda(200, 700), { por: 'touch', id: 2 });
    assert.equal((await tracos(p)).length, 2, 'dedo não desenha mais');
    const pinca = async (d0, d1) => {
      await ponto(p, 'pointerdown', 400 - d0, 600, { ...T, id: 2 }); await ponto(p, 'pointerdown', 400 + d0, 600, { ...T, id: 3 });
      await ponto(p, 'pointermove', 400 - d1, 600, { ...T, id: 2 }); await ponto(p, 'pointermove', 400 + d1, 600, { ...T, id: 3 });
      await ponto(p, 'pointerup', 400 - d1, 600, { ...T, id: 2 }); await ponto(p, 'pointerup', 400 + d1, 600, { ...T, id: 3 });
    };
    await pinca(20, 390); assert.equal(await ed(p, 'return ed.view.s'), 6);
    await pinca(390, 5); assert.equal(await ed(p, 'return ed.view.s'), .25);
    await p.click('#zoom'); await p.click('#prox'); await espera(800);
    assert.equal(await p.textContent('#pos'), '2 de 2');
    const deslizar = async (a, b) => { await ponto(p, 'pointerdown', a, 600, { ...T, id: 5 }); await ponto(p, 'pointermove', b, 604, { ...T, id: 5 }); await ponto(p, 'pointerup', b, 604, { ...T, id: 5 }); };
    await deslizar(200, 400); assert.equal(await p.textContent('#pos'), '1 de 2');
    await deslizar(400, 200); assert.equal(await p.textContent('#pos'), '2 de 2');
    await p.fim();
  });

  teste('desfazer e refazer, com mais de 100 passos', async () => {
    const p = await abrir();
    await criar(p);
    for (let i = 0; i < 120; i++) await riscar(p, [[100 + i * 5, 300], [104 + i * 5, 340]]);
    for (let i = 0; i < 110; i++) await p.evaluate(() => document.getElementById('bDesfazer').click());
    assert.equal((await tracos(p)).length, 10);
    for (let i = 0; i < 5; i++) await p.click('#bRefazer');
    assert.equal((await tracos(p)).length, 15);
    await p.fim();
  });

  teste('segurar parado 600ms vira linha reta', async () => {
    const p = await abrir();
    await criar(p);
    const pts = onda(200, 400);
    await ponto(p, 'pointerdown', ...pts[0]);
    for (const q of pts.slice(1)) await ponto(p, 'pointermove', ...q);
    await espera(750); await ponto(p, 'pointerup', ...pts.at(-1));
    const reta = (await tracos(p))[0].p, [x0, y0] = reta, [x1, y1] = reta.slice(-3);
    for (let i = 0; i < reta.length; i += 3) assert.ok(Math.abs((y1 - y0) * reta[i] - (x1 - x0) * reta[i + 1] + x1 * y0 - y1 * x0) / Math.hypot(x1 - x0, y1 - y0) < .2);
    await riscar(p, onda(200, 600)); assert.ok(new Set((await tracos(p))[1].p.filter((_, i) => i % 3 === 1)).size > 8, 'sem pausa continua curvo');
    await p.fim();
  });

  teste('borracha: só onde passa e traço inteiro; marca-texto abaixo da tinta', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, [[100, 300], [300, 300], [500, 300], [700, 300]]);
    await p.click('[data-t=hl]'); await riscar(p, [[100, 300], [400, 300], [700, 300]]);
    assert.deepEqual((await tracos(p)).map(s => s.t), ['pen', 'hl']);
    const cor = await ed(p, `const v=ed.view,k=ed.dpr;return [...document.getElementById('base').getContext('2d').getImageData((300*v.s+v.x)*k,(300*v.s+v.y)*k,1,1).data]`);
    assert.ok(cor[2] > cor[0], 'a tinta fica por cima: ' + cor);
    await p.click('#bDesfazer');
    await p.click('[data-t=era]'); await p.click('[data-t=era]');           // segundo toque abre as opções
    await p.getByRole('radio', { name: 'Só onde passa' }).click(); await p.keyboard.press('Escape');
    await riscar(p, [[400, 250], [400, 350]]);
    assert.equal((await tracos(p)).length, 2, 'dividiu o traço');
    await p.click('#bDesfazer'); assert.equal((await tracos(p)).length, 1);
    await p.click('[data-t=era]'); await p.getByRole('radio', { name: 'Traço inteiro' }).click(); await p.keyboard.press('Escape');
    await riscar(p, [[400, 250], [400, 350]]);
    assert.equal((await tracos(p)).length, 0);
    await p.fim();
  });

  teste('laço: mover, duplicar, recolorir e excluir', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, onda(300, 400, 10)); await riscar(p, onda(300, 900, 10));
    await p.click('[data-t=las]');
    const volta = [[250, 330], [500, 330], [500, 470], [250, 470], [250, 335]];
    await riscar(p, volta);
    const antes = await tracos(p);
    await riscar(p, [[350, 400], [400, 450], [450, 500]]);
    let t = await tracos(p);
    assert.ok(Math.abs(t[0].p[0] - antes[0].p[0] - 100) < 1 && Math.abs(t[0].p[1] - antes[0].p[1] - 100) < 1, 'moveu');
    assert.deepEqual(t[1], antes[1]);
    await p.click('#sDuplicar'); assert.equal((await tracos(p)).length, 3);
    await p.click('#sCor'); await p.getByRole('radio', { name: 'Cor vermelho' }).click();
    assert.equal((await tracos(p))[2].c, '#E5383B');
    await p.click('#sExcluir'); t = await tracos(p);
    assert.equal(t.length, 2);
    await p.click('#bDesfazer'); assert.equal((await tracos(p)).length, 3);
    await p.fim();
  });

  teste('cor, cor personalizada, espessura; toque que fecha o painel não risca', async () => {
    const p = await abrir();
    await criar(p);
    await p.click('[data-t=pen]');
    await p.getByRole('radio', { name: 'Cor verde' }).click(); await p.getByRole('radio', { name: 'Grossa' }).click();
    await riscar(p, [[300, 1000], [300, 1000]]);
    assert.ok(await p.isHidden('#pop')); assert.equal((await tracos(p)).length, 0);
    await riscar(p, onda(200, 300));
    assert.deepEqual((await tracos(p)).map(s => [s.c, s.w]), [['#1F9D55', 9]]);
    await p.click('[data-t=pen]');
    await p.evaluate(() => { const i = document.querySelector('.outra input'); i.value = '#123456'; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.keyboard.press('Escape'); await riscar(p, onda(200, 500));
    assert.equal((await tracos(p))[1].c, '#123456');
    await p.fim();
  });

  teste('páginas: tipos, adicionar, arrastar, duplicar, excluir e desfazer', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, onda(200, 300));
    const add = async (onde, tipo) => { await p.click('#bMais'); await p.getByRole('radio', { name: onde }).click(); await p.getByRole('radio', { name: tipo }).click(); await espera(250); };
    await add('No fim', 'Quadriculada'); await add('No fim', 'Pontilhada'); await p.click('#ant'); await p.click('#ant'); await add('Depois desta', 'Em branco');
    const tipos = () => ed(p, 'return ed.pages.map(x=>x.kind)');
    assert.deepEqual(await tipos(), ['ruled', 'blank', 'grid', 'dots']);
    assert.equal(await p.textContent('#pos'), '2 de 4');
    await p.click('#bPaginas'); await espera(400);
    const a = await p.locator('.mini .alca').nth(0).boundingBox(), passo = await p.evaluate(() => { const m = document.querySelectorAll('.mini'); return m[1].offsetTop - m[0].offsetTop; });
    await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 20, a.y + 80, { steps: 4 }); await p.mouse.move(a.x + 20, a.y + 20 + passo, { steps: 6 }); await p.mouse.up();
    assert.deepEqual(await tipos(), ['blank', 'ruled', 'grid', 'dots']);
    assert.equal(await p.textContent('#pos'), '1 de 4', 'continua na mesma página');
    await p.getByLabel('Opções da página 2').click(); await p.getByRole('menuitem', { name: 'Duplicar' }).click();
    assert.deepEqual(await tipos(), ['blank', 'ruled', 'ruled', 'grid', 'dots']); assert.equal((await tracos(p)).length, 1);
    await p.getByLabel('Opções da página 1').click(); await p.getByRole('menuitem', { name: 'Excluir página' }).click();
    assert.equal((await tipos()).length, 4);
    await p.click('#toast button'); assert.deepEqual(await tipos(), ['blank', 'ruled', 'ruled', 'grid', 'dots']);
    await opcoes(p, 'Trocar tipo da página'); await p.getByRole('radio', { name: 'Pontilhada' }).click();
    assert.equal((await tipos())[0], 'dots');
    await p.getByLabel('Ir para a página 2').click(); await opcoes(p, 'Limpar página'); assert.equal((await tracos(p)).length, 0);
    await p.click('#toast button'); assert.equal((await tracos(p)).length, 1);
    await espera(600); await p.reload(); await p.waitForSelector('#editor:not([hidden])');
    assert.deepEqual(await tipos(), ['dots', 'ruled', 'ruled', 'grid', 'dots']); assert.equal(await p.textContent('#pos'), '2 de 5');
    await p.fim();
  });

  teste('estante: renomear, capa, busca sem acento, ordem, excluir e desfazer', async () => {
    const p = await abrir();
    await criar(p, 'Física'); await voltar(p); await criar(p, 'História'); await voltar(p);
    const nomes = () => p.locator('.caderno .etiqueta b').allTextContents();
    assert.deepEqual(await nomes(), ['História', 'Física']);
    await p.getByLabel('Abrir Física').click(); await p.waitForSelector('#editor:not([hidden])'); await voltar(p);
    assert.deepEqual(await nomes(), ['Física', 'História'], 'mais recente primeiro');
    await p.fill('#busca', 'historia'); assert.deepEqual(await nomes(), ['História']);
    await p.fill('#busca', 'zzz'); assert.match(await p.textContent('#conteudo'), /Nenhum caderno/); await p.fill('#busca', '');
    await p.getByLabel('Opções de Física').click(); await p.getByRole('menuitem', { name: 'Nome e capa' }).click();
    await p.fill('#dNome', '<img src=x onerror=alert(1)>'); await p.getByRole('radio', { name: 'Capa rosa' }).click(); await p.getByRole('radio', { name: 'Ondas' }).click(); await p.click('#dSalvar');
    await p.waitForFunction(() => document.querySelector('.etiqueta b').textContent.startsWith('<img'));
    const b = (await banco(p)).b.find(x => x.name.startsWith('<')); assert.deepEqual([b.color, b.pattern], ['#F45B9A', 'ondas']);
    await p.getByLabel('Opções de História').click(); await p.getByRole('menuitem', { name: 'Excluir caderno' }).click(); await p.waitForSelector('#toast button');
    assert.equal((await nomes()).length, 1);
    await p.click('#toast button'); await p.waitForFunction(() => document.querySelectorAll('.caderno .etiqueta').length === 2);
    assert.equal((await banco(p)).p.filter(Boolean).length, 2);
    await p.fim();
  });

  teste('backup e restauração como cópia', async () => {
    const p = await abrir();
    await criar(p, 'Química'); await riscar(p, onda(200, 300)); await voltar(p);
    assert.match(await p.textContent('#ultimoBackup'), /Nenhum backup/);
    const d = await baixar(p, () => p.click('#bkSalvar'), 'copia.json'), h = new Date();
    assert.equal(d.nome, `cadernos-backup-${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}.json`);
    const j = JSON.parse(await fs.readFile(d.f, 'utf8'));
    assert.equal(j.app, 'cadernos'); assert.equal(j.v, 1); assert.equal(j.pages[0].strokes.length, 1);
    await p.waitForFunction(() => /Último backup: hoje/.test(document.getElementById('ultimoBackup').textContent));
    await p.setInputFiles('#arquivo', d.f); await p.waitForFunction(() => document.querySelectorAll('.etiqueta').length === 2);
    const k = await banco(p);
    assert.deepEqual(k.b.map(b => b.name).sort(), ['Química', 'Química (cópia)']);
    assert.equal(new Set(k.b.flatMap(b => b.pages)).size, 2); assert.deepEqual(k.p[0].strokes, k.p[1].strokes);
    await p.fim();
  });

  teste('importar backup do protótipo; arquivo inválido é recusado', async () => {
    const p = await abrir();
    const velho = { app: 'cadernos', v: 1, books: [
      { id: 'b1', name: '<b>Aula</b>', color: '#e5383b', pages: ['p1', 'p2', 'p3', 'p4', 'sumiu'], updated: 1700000000000, last: 2 },
      { id: 'b2', name: 'Ruim', color: 'red;background:url(//x)', pages: ['p5'], updated: 'x' }, { id: 'b3', name: 'Sem páginas', pages: [] }],
      pages: [...['ruled', 'blank', 'grid', 'dots'].map((kind, i) => ({ id: 'p' + (i + 1), kind, strokes: [{ t: 'pen', c: '#1f3fd1', w: 4.5, p: [100, 100, .5, 200, 200, .7] }, { t: 'hl', c: '#ffd400', w: 28, p: [100, 100, .5] }] })),
        { id: 'p5', kind: 'constructor', strokes: [{ t: 'x', p: [1, 2, 3] }, { t: 'pen', c: 'url(x)', w: 1e9, p: [1, 'a', 3, 5, 6, 9] }, null] }] };
    const mandar = c => p.setInputFiles('#arquivo', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(c) });
    await mandar(JSON.stringify(velho)); await p.waitForFunction(() => document.querySelectorAll('.etiqueta').length === 2);
    const k = await banco(p), a = k.b.find(b => b.name === '<b>Aula</b>'), r = k.b.find(b => b.name === 'Ruim');
    assert.deepEqual([a.color, a.last, a.updated, a.pages.length], ['#e5383b', 2, 1700000000000, 4]);
    assert.deepEqual(k.p.filter(x => a.pages.includes(x.id)).map(x => x.kind), ['ruled', 'blank', 'grid', 'dots']);
    assert.deepEqual(k.p.find(x => x.id === a.pages[0]).strokes, velho.pages[0].strokes);
    assert.equal(r.color, '#2F5BFF'); assert.deepEqual(k.p.find(x => x.id === r.pages[0]), { id: r.pages[0], kind: 'blank', strokes: [{ t: 'pen', c: '#17181C', w: 200, p: [5, 6, 1] }] });
    assert.equal(await p.locator('.etiqueta b b').count(), 0);
    assert.deepEqual(p.erros, []);
    for (const ruim of ['nada', '{"app":"outro"}', '{"app":"cadernos","books":[],"pages":[]}']) { await mandar(ruim); await p.waitForFunction(() => /não é um backup/.test(document.getElementById('toast').textContent)); await p.evaluate(() => { document.getElementById('toast').textContent = ''; }); }
    assert.equal((await banco(p)).b.length, 2);
    p.erros = []; await p.fim();
  });

  teste('exportar PDF do caderno, PDF e PNG da página', async () => {
    const p = await abrir();
    await criar(p, 'Prova: 1/2'); await riscar(p, onda(200, 300)); await p.click('#prox');
    const c = await baixar(p, () => opcoes(p, 'Caderno em PDF'), 'caderno.pdf'), u = await baixar(p, () => opcoes(p, 'Esta página em PDF'), 'pagina.pdf'), i = await baixar(p, () => opcoes(p, 'Esta página em imagem'), 'pagina.png');
    assert.equal(c.nome, 'Prova 1 2.pdf');
    for (const [f, n] of [[c.f, 2], [u.f, 1]]) {
      const b = (await fs.readFile(f)).toString('latin1');
      assert.ok(b.startsWith('%PDF-1.4') && b.endsWith('%%EOF')); assert.ok(b.includes(`/Count ${n}/`)); assert.equal(b.split('/MediaBox[0 0 595.28 841.89]').length - 1, n);
      const x = +b.match(/startxref\n(\d+)/)[1]; assert.equal(b.slice(x, x + 4), 'xref');
      for (const m of b.slice(x).matchAll(/(\d{10}) 00000 n/g)) assert.match(b.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
    }
    const png = await fs.readFile(i.f); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2000, 2828]);
    await p.fim();
  });

  teste('compartilhar: sucesso, cancelamento e toque expirado', async () => {
    const p = await abrir({ pre: [() => {
      window.envios = []; window.modo = 'ok';
      Object.defineProperty(navigator, 'canShare', { value: d => !!d.files, configurable: true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { if (window.modo !== 'ok') { const n = window.modo; window.modo = 'ok'; throw new DOMException('x', n); } window.envios.push(d.files[0].name); } });
    }] });
    await criar(p); await voltar(p);
    await p.evaluate(() => { window.modo = 'AbortError'; }); await p.click('#bkSalvar'); await espera(200);
    assert.match(await p.textContent('#ultimoBackup'), /Nenhum/, 'cancelar não conta como backup');
    await p.evaluate(() => { window.modo = 'NotAllowedError'; }); await p.click('#bkSalvar'); await p.click('#mensagem .principal');
    await p.waitForFunction(() => window.envios.length === 1 && /hoje/.test(document.getElementById('ultimoBackup').textContent));
    await p.fim();
  });

  teste('banco travado ou com erro avisa; falha ao salvar é mostrada e se recupera', async () => {
    let p = await abrir({ tolerar: true, pre: [PRE, () => { const o = IDBFactory.prototype.open; let n = 0; IDBFactory.prototype.open = function (...a) { return n++ ? o.apply(this, a) : {}; }; }] });
    await p.waitForSelector('[data-estado=erro]', { timeout: 6000 });
    assert.match(await p.textContent('#conteudo'), /Não foi possível abrir/); assert.ok(await p.isHidden('#novoTopo'));
    await p.click('#conteudo .principal'); await p.waitForSelector('[data-estado=pronta]'); await p.fim();
    p = await abrir({ tolerar: true, pre: [PRE, () => { const o = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (l, m) { if (window.quebrado && m === 'readwrite') throw new DOMException('x', 'UnknownError'); return o.apply(this, arguments); }; }] });
    await criar(p); await p.evaluate(() => { window.quebrado = true; }); await riscar(p, onda(200, 300));
    await p.waitForSelector('#falha'); assert.match(await p.textContent('#salvo'), /Não foi possível/);
    await p.click('#voltar'); await espera(300); assert.ok(await p.isVisible('#editor'), 'não fecha sem salvar');
    await baixar(p, () => p.click('#falha button:nth-of-type(2)'), 'emergencia.json');
    await p.evaluate(() => { window.quebrado = false; }); await p.click('#falha button:nth-of-type(1)');
    await p.waitForFunction(() => document.getElementById('salvo').textContent === 'Salvo' && !document.getElementById('falha'));
    assert.equal((await banco(p)).p[0].strokes.length, 1);
    await p.fim();
  });

  teste('salva ao sair, sem esperar os 350ms', async () => {
    const p = await abrir();
    await criar(p); await espera(500); await riscar(p, onda(200, 300));
    await p.evaluate(() => dispatchEvent(new Event('pagehide'))); await espera(60);
    assert.equal((await banco(p)).p[0].strokes.length, 1);
    await p.fim();
  });

  teste('dica de instalação, lembrete de backup e aviso de dados sumidos', async () => {
    const p = await abrir({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
    await p.waitForSelector('#dica:not([hidden])'); await p.click('#dicaFechar');
    await criar(p); await voltar(p); assert.ok(await p.isHidden('#lembrete'));
    await p.evaluate(() => localStorage.setItem('meus-cadernos:backup', Date.now() - 9 * 864e5));
    await p.reload(); await p.waitForSelector('#lembrete:not([hidden])'); assert.ok(await p.isHidden('#dica'));
    assert.match(await p.textContent('#lembrete'), /há 9 dias/);
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => !k.startsWith('meus-cadernos:'))), []);
    assert.deepEqual(await p.evaluate(async () => (await indexedDB.databases()).map(d => d.name)), ['meus-cadernos-app']);
    await p.evaluate(async () => { const m = await import('/meus-cadernos/js/armazenamento.js'); for (const b of await m.lerCadernos()) await m.apagarCaderno(b.id); });
    await p.reload(); await p.waitForFunction(() => /não estão aqui/.test(document.getElementById('conteudo').textContent));
    await p.fim();
  });

  const temSW = await (async () => { const p = await abrir(); const r = await p.evaluate(() => 'serviceWorker' in navigator); await p.fim(); return r; })();
  if (!temSW) console.log('  --    sem service worker nesta compilação do ' + nome + ': uso sem internet testado só no outro navegador');
  else teste('abre sem internet (servidor desligado) e oferece atualização sem recarregar sozinho', async () => {
    let versao = null;
    const s2 = await servir(0, (arq, c) => versao && arq === 'sw.js' ? Buffer.from(c.toString().replace(/VERSAO = '[^']+'/, `VERSAO = '${versao}'`)) : c), porta = s2.porta;
    const p = await abrir({ url: s2.url, tolerar: true });
    await p.evaluate(() => navigator.serviceWorker.ready); await criar(p); await riscar(p, onda(200, 300)); await espera(600);
    await s2.parar();
    await p.reload(); await p.waitForSelector('#editor:not([hidden])'); assert.equal((await tracos(p)).length, 1);
    assert.deepEqual(p.erros.filter(e => e.startsWith('pageerror')), []);
    versao = '9.9.9';
    const s3 = await servir(porta, (arq, c) => arq === 'sw.js' ? Buffer.from(c.toString().replace(/VERSAO = '[^']+'/, `VERSAO = '${versao}'`)) : c);
    await p.evaluate(async () => { window.marca = 1; await (await navigator.serviceWorker.getRegistration()).update(); });
    await p.waitForSelector('#atualizacao'); await espera(800);
    assert.equal(await p.evaluate(() => window.marca), 1, 'não recarregou sozinho');
    await riscar(p, onda(200, 500));
    await Promise.all([p.waitForEvent('load'), p.click('#atualizacao button')]);
    await p.waitForSelector('#editor:not([hidden])'); assert.equal((await tracos(p)).length, 2);
    assert.deepEqual(await p.evaluate(() => caches.keys()), ['meus-cadernos-app-9.9.9']);
    await p.fim(); await s3.parar();
  });

  /* ---------- Versão 2 ---------- */
  const vaivem = (x0, y0, x1, y1, n = 9) => Array.from({ length: n * 8 + 1 }, (_, i) => { const k = i / 8, f = k % 1, d = Math.floor(k) % 2 ? 1 - f : f; return [x0 + (x1 - x0) * i / (n * 8), y0 + (y1 - y0) * d]; });
  const letras = (x, y, n = 6) => Array.from({ length: n }, (_, i) => Array.from({ length: 12 }, (_, j) => [x + i * 24 + 9 * Math.cos(j / 1.8), y + 14 * Math.sin(j / 1.8)]));
  const tocar = (p, x, y, o) => riscar(p, [[x, y], [x, y]], o);
  const meio = (p, tipo, k) => p.evaluate(async ([tipo, k]) => { const m = await import('/meus-cadernos/js/editor.js'), { lugares } = await import('/meus-cadernos/js/modelos.js'), r = lugares(m.pagina()).find(l => l.tipo === tipo && (!k || l.k === k)).r; return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; }, [tipo, k]);
  const criarAgenda = async p => { await p.click('#novoTopo'); await p.getByRole('radio', { name: 'Agenda' }).click(); await p.click('#dSalvar'); await p.waitForSelector('#editor:not([hidden])'); await espera(300); };
  const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  teste('rabiscar por cima apaga; vizinhos ficam; desfazer volta; dá para desligar', async () => {
    const p = await abrir();
    await criar(p);
    for (const l of [...letras(200, 300), ...letras(420, 300), ...letras(200, 380)]) await riscar(p, l);
    const antes = await tracos(p); assert.equal(antes.length, 18);
    await riscar(p, vaivem(185, 280, 335, 322));                           // em pé, avançando
    assert.deepEqual(await tracos(p), antes.slice(6), 'só a primeira palavra saiu');
    await p.click('#bDesfazer'); assert.equal((await tracos(p)).length, 19, 'volta a escrita e o rabisco');
    await p.click('#bDesfazer'); assert.deepEqual(await tracos(p), antes);
    await riscar(p, vaivem(280, 405, 322, 185, 1).map(([, y], i) => [i, y]).slice(0, 0).concat(Array.from({ length: 73 }, (_, i) => { const k = i / 8, f = k % 1; return [Math.floor(k) % 2 ? 335 - 150 * f : 185 + 150 * f, 360 + i * .55]; })));   // deitado, descendo
    assert.deepEqual(await tracos(p), antes.slice(0, 12), 'rabisco deitado também apaga');
    const n = 12;
    await riscar(p, vaivem(200, 700, 420, 740)); assert.equal((await tracos(p)).length, n + 1, 'no espaço vazio é só um desenho');
    await riscar(p, vaivem(200, 335, 420, 352, 13)); assert.equal((await tracos(p)).length, n + 2, 'escrever entre as linhas não apaga');
    await riscar(p, [[190, 300], [340, 300]]); assert.equal((await tracos(p)).length, n + 3, 'riscar com uma linha não apaga');
    // letra cursiva longa: sai só o pedaço rabiscado; a linha de cima, só esbarrada, fica
    const cursiva = y => Array.from({ length: 120 }, (_, i) => [150 + i * 5, y + 14 * Math.sin(i / 1.6)]);
    await riscar(p, cursiva(1000)); await riscar(p, cursiva(1060)); const c0 = await tracos(p);
    await riscar(p, vaivem(450, 1008, 640, 1085, 11)); const c1 = await tracos(p);
    assert.deepEqual(c1.slice(0, n + 4), c0.slice(0, n + 4), 'vizinha intacta'); assert.equal(c1.length, n + 6); assert.ok(Math.max(...c1[n + 4].p.filter((_, i) => i % 3 === 0)) < 455);
    for (let i = 0; i < 4; i++) await p.click('#bDesfazer');
    await p.click('[data-t=pen]'); await p.getByRole('switch', { name: 'Rabiscar por cima apaga' }).click(); await p.keyboard.press('Escape');
    await riscar(p, vaivem(405, 280, 555, 322)); assert.equal((await tracos(p)).length, n + 4, 'desligado');
    await p.fim();
  });

  teste('agenda: tarefa vira página com link, volta, e índice', async () => {
    const p = await abrir();
    await criarAgenda(p);
    assert.deepEqual(await ed(p, 'const g=m.pagina();return [g.kind,g.data]'), ['dia', iso()]);
    const caixa = await meio(p, 'marca', 't0'), elo = await meio(p, 'link', 't0');
    for (const l of letras(100, caixa[1], 8)) await riscar(p, l);
    await tocar(p, ...elo); await p.waitForSelector('#dlgPagina[open]');
    assert.ok(await p.isVisible('#pLetra')); assert.ok(await p.isEnabled('#pCriar'));
    await p.getByRole('radio', { name: 'Incidente' }).click(); await p.click('#pCriar'); await espera(300);
    let g = await ed(p, 'return {...m.pagina(), strokes:m.pagina().strokes.length}');
    assert.deepEqual([g.kind, g.strokes], ['incidente', 8], 'a letra virou o título'); assert.ok(g.origem.p);
    assert.equal((await tracos(p)).every(s => s.p.every((v, i) => i % 3 !== 1 || (v > 30 && v < 112))), true);
    await tocar(p, ...await meio(p, 'pagina')); assert.equal(await ed(p, 'return m.pagina().kind'), 'dia', 'voltar');
    assert.equal((await tracos(p)).length, 8, 'o toque não deixou ponto');
    await tocar(p, ...elo); assert.equal(await ed(p, 'return m.pagina().id'), g.id, 'link abre a página');
    await tocar(p, ...await meio(p, 'pagina'));
    // sem escrita na linha, exige um nome
    await tocar(p, ...await meio(p, 'link', 't3')); await p.waitForSelector('#dlgPagina[open]'); assert.ok(await p.isDisabled('#pCriar'));
    await p.fill('#pNome', 'Migrar tabela de vendas'); await p.click('#pCriar'); await espera(300);
    assert.equal(await p.textContent('#pos'), '3 de 3');
    await p.click('#bPaginas'); await espera(300); await p.getByRole('radio', { name: 'Índice' }).click();
    assert.equal(await p.locator('.linha').count(), 3); assert.equal(await p.locator('.linha canvas').count(), 1);
    await p.fill('#buscaPagina', 'migrár'); assert.equal(await p.locator('.linha').count(), 1);
    // página ligada excluída: o toque avisa e tira o link
    await p.fill('#buscaPagina', ''); await p.getByRole('radio', { name: 'Folhas' }).click();
    await p.getByLabel('Opções da página 2').click(); await p.getByRole('menuitem', { name: 'Excluir página' }).click(); await p.click('#fecharPainel'); await espera(300);
    await ed(p, 'm.ir(0)'); await espera(250); await tocar(p, ...elo); assert.match(await p.textContent('#toast'), /foi excluída/); assert.deepEqual(Object.keys(await ed(p, 'return m.pagina().links')), ['t3']);
    await p.fim();
  });

  teste('agenda: marcar com toque ou tique, trazer pendentes, calendário e dias vazios', async () => {
    const p = await abrir();
    await criarAgenda(p);
    await ed(p, `const a=await import('/meus-cadernos/js/agenda.js');a.irParaDia('${iso(-3)}')`); await espera(250);
    for (const k of ['t0', 't1', 't2']) { const [, y] = await meio(p, 'marca', k); for (const l of letras(100, y, 3)) await riscar(p, l); }
    const [x, y] = await meio(p, 'marca', 't1');
    await riscar(p, [[x - 8, y], [x - 2, y + 8], [x + 12, y - 12]]);
    assert.deepEqual(await ed(p, 'return m.pagina().marcas'), { t1: 1 }, 'tique marca'); assert.equal((await tracos(p)).length, 9);
    await tocar(p, ...await meio(p, 'marca', 'r0')); await tocar(p, ...await meio(p, 'marca', 'r1')); await tocar(p, ...await meio(p, 'marca', 'r1'));
    assert.deepEqual(await ed(p, 'return m.pagina().marcas'), { t1: 1, r0: 1 });
    await p.click('#bDesfazer'); assert.deepEqual(await ed(p, 'return m.pagina().marcas'), { t1: 1, r0: 1, r1: 1 }); await p.click('#bRefazer');
    await tocar(p, ...await meio(p, 'amanha')); assert.equal(await ed(p, 'return m.pagina().data'), iso(-2));
    await p.click('#bCalendario'); await p.getByRole('button', { name: 'Hoje', exact: true }).click(); await espera(250);
    assert.deepEqual(await ed(p, 'return ed.pages.map(x=>x.data)'), [iso(-3), iso()], 'o dia vazio sumiu');
    await tocar(p, ...await meio(p, 'trazer'));
    assert.equal((await tracos(p)).length, 6, 'só as duas não feitas'); assert.match(await p.textContent('#toast'), /2 tarefas trazidas/);
    assert.deepEqual(await ed(p, 'return ed.pages[0].marcas'), { t0: 2, t1: 1, t2: 2, r0: 1 });
    await tocar(p, ...await meio(p, 'trazer')); assert.match(await p.textContent('#toast'), /Nenhuma tarefa pendente/);
    await p.click('#bCalendario'); await p.getByRole('button', { name: 'Configurar' }).click(); await p.fill('#aRotina', 'Ver o Airflow\nVer custos'); await p.uncheck('#aDaily'); await p.click('#aSalvar');
    assert.deepEqual(await ed(p, 'return ed.pages.map(x=>x.modelo.rotina.length)'), [7, 2], 'o passado não muda');
    // toque de dedo também marca; palma seguida da caneta, não
    await espera(600); await tocar(p, ...await meio(p, 'marca', 'r0'), { por: 'touch', id: 2 }); await espera(250);
    assert.deepEqual(await ed(p, 'return m.pagina().marcas'), { r0: 1 });
    await tocar(p, ...await meio(p, 'marca', 'r1'), { por: 'touch', id: 2 }); await riscar(p, letras(100, 1300, 1)[0]); await espera(250);
    assert.deepEqual(await ed(p, 'return m.pagina().marcas'), { r0: 1 });
    // em outro dia, reabre em hoje
    await espera(500); await ed(p, 'm.ir(0)'); await espera(600); await voltar(p);
    await p.evaluate(async () => { const a = await import('/meus-cadernos/js/armazenamento.js'), [b] = await a.lerCadernos(); b.used = b.updated = Date.now() - 2 * 864e5; await a.gravar({ books: [b] }); });
    await p.reload(); await p.waitForSelector('[data-estado=pronta]'); await p.getByLabel('Abrir Agenda').click(); await p.waitForSelector('#editor:not([hidden])'); await espera(300);
    assert.equal(await ed(p, 'return m.pagina().data'), iso());
    await p.fim();
  });

  teste('figuras: todas desenham; segurar parado reconhece círculo, retângulo e triângulo', async () => {
    const p = await abrir();
    await criar(p);
    await p.click('[data-t=fig]'); await p.click('[data-t=fig]');
    const nomes = await p.locator('.figuras button').evaluateAll(b => b.map(x => x.getAttribute('aria-label')));
    assert.equal(nomes.length, 20);
    for (const [i, n] of nomes.entries()) {
      if (i) await p.click('[data-t=fig]');
      await p.getByRole('radio', { name: n, exact: true }).click(); await p.keyboard.press('Escape');
      const x = 120 + (i % 4) * 210, y = 160 + Math.floor(i / 4) * 200;
      await riscar(p, [[x, y], [x + 60, y + 60], [x + 150, y + 110]]);
    }
    let t = await tracos(p); assert.equal(t.length, 20);
    t.forEach((s, i) => { const x = 120 + (i % 4) * 210, y = 160 + Math.floor(i / 4) * 200; assert.ok(s.p.every((v, j) => Number.isFinite(v) && (j % 3 || (v >= x - 16 && v <= x + 166)) && (j % 3 !== 1 || (v >= y - 16 && v <= y + 126))), nomes[i]); });
    await tocar(p, 500, 1300); assert.equal((await tracos(p)).length, 21, 'toque cria no tamanho padrão');
    await p.click('#prox'); await espera(300); await p.click('[data-t=pen]');
    const segurar = async pts => { await ponto(p, 'pointerdown', ...pts[0]); for (const q of pts.slice(1)) await ponto(p, 'pointermove', ...q); await espera(720); await ponto(p, 'pointerup', ...pts.at(-1)); };
    const lados = (...v) => v.slice(1).flatMap((b, i) => Array.from({ length: 10 }, (_, j) => [v[i][0] + (b[0] - v[i][0]) * j / 10 + Math.sin(j) * 3, v[i][1] + (b[1] - v[i][1]) * j / 10 + Math.cos(j) * 3]));
    await segurar(Array.from({ length: 40 }, (_, i) => [300 + 100 * Math.cos(i / 6.4) + Math.sin(i) * 3, 300 + 90 * Math.sin(i / 6.4)]));
    await segurar(lados([200, 500], [420, 505], [415, 650], [205, 645], [200, 505])); await segurar(lados([300, 800], [420, 960], [180, 955], [300, 805]));
    t = await tracos(p);
    const cantos = s => { let c = 0; for (let i = 3; i < s.p.length; i += 3) if (s.p[i] === s.p[i - 3] && s.p[i + 1] === s.p[i - 2]) c++; return c; };
    assert.deepEqual(t.map(cantos), [0, 5, 4], 'elipse, retângulo, triângulo');
    await p.fim();
  });

  teste('notas: texto, escrita presa que se move junto, cor, página ligada e exclusão', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, onda(300, 500, 12)); await p.click('[data-t=nota]'); await tocar(p, 400, 500);
    assert.ok(await p.isVisible('#textoNota'));
    await p.fill('#textoNota', 'Revisar partição de vendas\nfalar com a Ana');
    await ponto(p, 'pointerdown', 700, 1100, { id: 9, por: 'touch' }); assert.ok(await p.isVisible('#textoNota'), 'a palma não fecha o texto'); await ponto(p, 'pointercancel', 700, 1100, { id: 9, por: 'touch' });
    await p.click('#notaPronta'); await p.click('#bDesfazer'); assert.equal((await ed(p, 'return m.pagina().notas'))[0].texto, ''); await p.click('#bRefazer');
    await p.click('[data-t=pen]'); await riscar(p, onda(320, 560, 8, 10)); await riscar(p, onda(150, 560, 14));
    let t = await tracos(p); const [n0] = await ed(p, 'return m.pagina().notas');
    assert.deepEqual(t.map(s => s.n), [undefined, n0.id, 'topo']);
    await p.click('[data-t=nota]'); await riscar(p, [[400, 450], [450, 500], [500, 650]]);
    const [n1] = await ed(p, 'return m.pagina().notas'), t2 = await tracos(p);
    assert.deepEqual([n1.x - n0.x, n1.y - n0.y], [100, 200]); assert.equal(Math.round(t2[1].p[0] - t[1].p[0]), 100); assert.deepEqual(t2[0], t[0]); assert.deepEqual(t2[2], t[2]);
    await p.click('#nCor'); await p.getByRole('radio', { name: 'Nota azul' }).click(); assert.equal((await ed(p, 'return m.pagina().notas'))[0].cor, '#BFE3FF');
    await p.click('#nPagina'); assert.equal(await p.inputValue('#pNome'), 'Revisar partição de vendas'); await p.click('#pCriar'); await espera(300);
    assert.equal(await ed(p, 'return m.pagina().titulo'), 'Revisar partição de vendas');
    await tocar(p, ...await meio(p, 'pagina')); await p.click('[data-t=pen]'); await tocar(p, ...await meio(p, 'pagina')); assert.equal(await p.textContent('#pos'), '2 de 2', 'o elo da nota abre a página');
    await ed(p, 'm.ir(0)'); await espera(700); await tocar(p, 450, 650, { por: 'touch', id: 2 }); await espera(250); assert.ok(await p.isVisible('#barraNota'), 'dedo seleciona a nota');
    await p.click('#nExcluir'); assert.deepEqual([(await tracos(p)).length, (await ed(p, 'return m.pagina().notas')).length], [2, 0]);
    await p.click('#bDesfazer'); assert.equal((await tracos(p)).length, 3);
    await p.fim();
  });

  teste('laço: redimensionar e transformar a escrita em link', async () => {
    const p = await abrir();
    await criar(p);
    await riscar(p, onda(300, 400, 10)); await p.click('[data-t=las]');
    await riscar(p, [[250, 330], [500, 330], [500, 470], [250, 470], [250, 335]]);
    const b = await ed(p, 'return m.caixa()'), [s0] = await tracos(p);
    await riscar(p, [[b[2], b[3]], [b[2] + 60, b[3] + 20], [b[2] * 2 - b[0] - 16, b[3] * 2 - b[1] - 16]]);
    const [s1] = await tracos(p), larg = s => { const x = s.p.filter((_, i) => i % 3 === 0); return Math.max(...x) - Math.min(...x); };
    assert.ok(Math.abs(larg(s1) / larg(s0) - 2) < .15, 'dobrou: ' + larg(s1) / larg(s0)); assert.ok(s1.w > s0.w * 1.8);
    await p.click('#sPagina'); await p.fill('#pNome', 'Detalhes'); await p.click('#pCriar'); await espera(300);
    await tocar(p, ...await meio(p, 'pagina')); await p.click('[data-t=pen]'); await tocar(p, ...await meio(p, 'pagina'));
    assert.equal(await ed(p, 'return m.pagina().titulo'), 'Detalhes'); await ed(p, 'm.ir(0)');
    const c = await baixar(p, () => opcoes(p, 'Caderno em PDF'), 'links.pdf'), pdf = (await fs.readFile(c.f)).toString('latin1');
    assert.equal(pdf.split('/Subtype/Link').length - 1, 2, 'ida e volta também no PDF'); assert.match(pdf, /\/Dest\[6 0 R\/Fit\]/);
    await p.fim();
  });

  teste('zoom: a folha desce além do topo, anda com o texto da nota aberto e não trava com dedo perdido', async () => {
    const p = await abrir(), T = { por: 'touch', tela: true }, vista = () => ed(p, 'return {...ed.view}');
    await criar(p); await riscar(p, onda(200, 1000)); await espera(300);
    const arrastar = async (x, a, b, o = {}) => { await ponto(p, 'pointerdown', x, a, { ...T, id: 2, ...o }); await ponto(p, 'pointermove', x, (a + b) / 2, { ...T, id: 2, ...o }); await ponto(p, 'pointermove', x, b, { ...T, id: 2, ...o }); await ponto(p, 'pointerup', x, b, { ...T, id: 2, ...o }); };
    const v0 = await vista();
    await arrastar(400, 400, 700); assert.equal((await vista()).y, v0.y + 300, 'desce além do topo');
    await arrastar(400, 200, 1100); await arrastar(400, 200, 1100); const v1 = await vista(); assert.ok(v1.y < 760, 'mas não some da tela: ' + v1.y);
    await arrastar(400, 1100, 100); await arrastar(400, 1100, 100); await arrastar(400, 1100, 100); const v2 = await vista(); assert.ok(v2.y + 1414 * v2.s > 420, 'nem por cima: ' + v2.y);
    await p.click('#zoom'); await p.click('#zoom'); assert.ok(Math.abs((await vista()).y - v0.y) < 1, 'o botão de zoom volta ao topo');
    await espera(300);                                                    // fora do prazo em que a caneta desfaz a palma
    // texto da nota aberto
    await ed(p, 'm.zoomEm(2,400,600)'); await p.click('[data-t=nota]'); await ponto(p, 'pointerdown', 500, 400, { tela: true }); await ponto(p, 'pointerup', 500, 400, { tela: true });
    assert.ok(await p.isVisible('#textoNota')); await espera(600);
    const v3 = await vista(), c3 = await p.locator('#textoNota').boundingBox();
    await arrastar(60, 900, 700); await espera(80); const v4 = await vista(), c4 = await p.locator('#textoNota').boundingBox();
    assert.equal(v4.y, v3.y - 200, 'um dedo move com o texto aberto'); assert.ok(Math.abs(c4.y - c3.y + 200) < 1, 'o campo acompanha');
    await ponto(p, 'pointerdown', 100, 900, { ...T, id: 2 }); await ponto(p, 'pointerdown', 700, 900, { ...T, id: 3 }); await ponto(p, 'pointermove', 250, 900, { ...T, id: 2 }); await ponto(p, 'pointermove', 550, 900, { ...T, id: 3 }); await ponto(p, 'pointerup', 250, 900, { ...T, id: 2 }); await ponto(p, 'pointerup', 550, 900, { ...T, id: 3 });
    assert.ok(Math.abs((await vista()).s - v4.s / 2) < .01, 'pinça com o texto aberto'); assert.ok(await p.isVisible('#textoNota'));
    // palma mexe e a caneta chega na nota: volta
    const v5 = await vista(); await espera(300);
    await ponto(p, 'pointerdown', 60, 900, { ...T, id: 2 }); await ponto(p, 'pointermove', 60, 850, { ...T, id: 2 }); assert.notDeepEqual(await vista(), v5);
    await p.evaluate(() => document.getElementById('textoNota').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'pen', pointerId: 9 }))); assert.deepEqual(await vista(), v5);
    await ponto(p, 'pointerup', 60, 850, { ...T, id: 2 }); await p.click('#notaPronta'); await espera(700);
    // arraste longo e caneta logo em seguida: foi de propósito, fica
    await p.click('[data-t=pen]'); const v8 = await vista(); await ponto(p, 'pointerdown', 60, 900, { ...T, id: 2 }); await ponto(p, 'pointermove', 60, 850, { ...T, id: 2 }); await espera(1050); await ponto(p, 'pointermove', 60, 800, { ...T, id: 2 }); await ponto(p, 'pointerup', 60, 800, { ...T, id: 2 }); await ponto(p, 'pointerdown', 300, 500, { tela: true }); await ponto(p, 'pointerup', 300, 500, { tela: true }); assert.equal((await vista()).y, v8.y - 100); await espera(700);
    // dedo que ficou "preso": o próximo toque volta a mover com um dedo só, sem virar pinça
    await p.click('[data-t=pen]'); await ponto(p, 'pointerdown', 60, 1000, { ...T, id: 5 }); await espera(50);
    const v6 = await vista(); await arrastar(60, 900, 800); const v7 = await vista(); assert.equal(v7.s, v6.s); assert.equal(v7.y, v6.y - 100);
    await p.fim();
  });

  teste('selecionar: tocar pega figura, palavra ou nota; arrastar move; alças mudam largura e altura', async () => {
    const p = await abrir(), notas = () => ed(p, 'return m.pagina().notas'), cx = () => ed(p, 'return ed.sel&&m.caixa().map(Math.round)');
    const lim = s => { const x = s.p.filter((_, i) => i % 3 === 0), y = s.p.filter((_, i) => i % 3 === 1); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map(Math.round); };
    await criar(p);
    await ed(p, "const a=await import('/meus-cadernos/js/armazenamento.js');a.prefs.fig='ret'"); await p.click('[data-t=fig]'); await riscar(p, [[200, 300], [300, 380], [400, 420]]);
    await ed(p, "const a=await import('/meus-cadernos/js/armazenamento.js');a.prefs.fig='seta'"); await riscar(p, [[500, 300], [600, 380], [700, 420]]);
    await p.click('[data-t=pen]'); await riscar(p, onda(200, 600, 6, 6)); await riscar(p, onda(240, 600, 6, 6)); await riscar(p, onda(400, 600, 6, 6));
    await p.click('[data-t=sel]'); assert.equal(await p.getAttribute('[data-t=sel]', 'aria-pressed'), 'true');
    // figura: toque no meio, arraste, canto livre e lado
    await tocar(p, 300, 360); assert.equal(await ed(p, 'return ed.sel.set.size'), 1); assert.ok(await p.isVisible('#selecao'));
    await riscar(p, [[300, 360], [320, 380], [350, 400]]); let t = await tracos(p); assert.deepEqual(lim(t[0]), [250, 340, 450, 460], 'moveu');
    let b = await cx(); await riscar(p, [[b[2], b[3]], [b[2] + 50, b[3] + 5], [b[2] + 100, b[3] + 10]]); t = await tracos(p);
    let l = lim(t[0]); assert.ok(l[2] - l[0] > 290 && l[3] - l[1] < 140, 'largura muda sem a altura: ' + l); assert.equal(t[0].w, 3, 'a espessura fica');
    b = await cx(); await riscar(p, [[(b[0] + b[2]) / 2, b[1]], [(b[0] + b[2]) / 2, b[1] - 40], [(b[0] + b[2]) / 2, b[1] - 80]]); const l2 = lim((await tracos(p))[0]); assert.ok(Math.abs(l2[1] - l[1] + 80) < 4 && l2[0] === l[0] && l2[3] === l[3], 'lado de cima: ' + l2);
    await p.click('#bDesfazer'); assert.deepEqual(lim((await tracos(p))[0]), l);
    // seta: puxar a ponta
    await tocar(p, 600, 360); assert.equal(await ed(p, 'return ed.sel.pontas&&ed.sel.pontas.nome'), 'seta');
    await riscar(p, [[700, 420], [750, 350], [800, 303]]); t = await tracos(p); assert.deepEqual([t[1].p[0], t[1].p[1], ...t[1].p.slice(-3, -1)], [500, 300, 800, 300], 'a ponta foi e encaixou na horizontal');
    // palavra: pega as letras vizinhas e não a outra palavra
    await tocar(p, 212, 612); assert.equal(await ed(p, 'return ed.sel.set.size'), 2);
    await tocar(p, 700, 900); assert.equal(await cx(), null, 'tocar no vazio solta');
    // nota: criar, mover, todas as alças, texto no segundo toque
    await p.click('[data-t=nota]'); await tocar(p, 600, 900); await p.fill('#textoNota', 'oi'); await p.click('#notaPronta');
    const [n0] = await notas(); await p.click('[data-t=pen]'); await riscar(p, onda(n0.x + 60, n0.y + 120, 6, 10)); const tinta0 = (await tracos(p)).at(-1); assert.equal(tinta0.n, n0.id);
    await p.click('[data-t=sel]'); await riscar(p, [[600, 900], [560, 950], [500, 1000]]); let [n] = await notas(); assert.deepEqual([n.x - n0.x, n.y - n0.y, n.w, n.h], [-100, 100, n0.w, n0.h]); assert.equal(Math.round((await tracos(p)).at(-1).p[0] - tinta0.p[0]), -100, 'a escrita vai junto');
    const puxar = async (x, y, dx, dy) => { const [a] = await notas(); await riscar(p, [[x(a), y(a)], [x(a) + dx / 2, y(a) + dy / 2], [x(a) + dx, y(a) + dy]]); const [d] = await notas(); return [d.x - a.x, d.y - a.y, d.w - a.w, d.h - a.h].map(Math.round); };
    const E = a => a.x, D = a => a.x + a.w, M = a => a.x + a.w / 2, C = a => a.y, B = a => a.y + a.h, N = a => a.y + a.h / 2;
    assert.deepEqual(await puxar(D, B, 120, 30), [0, 0, 120, 30]); assert.deepEqual(await puxar(E, C, -50, -20), [-50, -20, 50, 20]); assert.deepEqual(await puxar(D, N, -80, 0), [0, 0, -80, 0]); assert.deepEqual(await puxar(M, B, 0, -60), [0, 0, 0, -60]);
    await tocar(p, 480, 960); assert.ok(await p.isVisible('#textoNota'), 'segundo toque abre o texto'); await p.click('#notaPronta');
    // dedo: move a nota selecionada em qualquer ferramenta; fora dela, move a folha
    await p.click('[data-t=pen]'); await espera(700); [n] = await notas(); await tocar(p, n.x + 80, n.y + 40, { por: 'touch', id: 2 }); await espera(250); assert.ok(await p.isVisible('#barraNota'));
    await riscar(p, [[n.x + 80, n.y + 40], [n.x + 100, n.y], [n.x + 130, n.y - 60]], { por: 'touch', id: 2 }); const [n2] = await notas(); assert.deepEqual([Math.round(n2.x - n.x), Math.round(n2.y - n.y)], [50, -100]);
    const y0 = await ed(p, 'return ed.view.y'); await riscar(p, [[150, 1000], [150, 950], [150, 900]], { por: 'touch', id: 2 }); assert.notEqual(await ed(p, 'return ed.view.y'), y0); assert.deepEqual((await notas())[0], n2);
    // palma sobre a nota selecionada e caneta logo depois: a nota não sai do lugar
    await espera(300); await ponto(p, 'pointerdown', n2.x + 60, n2.y + 60, { por: 'touch', id: 2 }); await ponto(p, 'pointermove', n2.x + 90, n2.y + 90, { por: 'touch', id: 2 }); await riscar(p, onda(200, 800, 5)); assert.deepEqual((await notas())[0], n2);
    // caixa com nota e figuras juntas
    await p.click('[data-t=sel]'); await tocar(p, 950, 1390); const antes = await tracos(p); await riscar(p, [[60, 180], [500, 900], [980, 1300]]);
    assert.deepEqual(await ed(p, 'return [ed.sel.set.size,ed.sel.notas.size]'), [antes.length, 1]);
    b = await cx(); await riscar(p, [[500, 700], [505, 720], [510, 740]]); assert.deepEqual([(await notas())[0].x - n2.x, (await notas())[0].y - n2.y].map(Math.round), [10, 40]); assert.equal(Math.round((await tracos(p))[0].p[1] - antes[0].p[1]), 40);
    await p.click('#sDuplicar'); assert.equal((await tracos(p)).length, antes.length * 2); const [na, nb] = await notas(); assert.notEqual(na.id, nb.id); assert.ok((await tracos(p)).some(s => s.n === nb.id));
    await p.click('#sExcluir'); assert.deepEqual([(await tracos(p)).length, (await notas()).length], [antes.length, 1]);
    await p.waitForFunction(() => document.getElementById('salvo').textContent === 'Salvo'); const fim = [await tracos(p), await notas()]; await p.reload(); await p.waitForSelector('#editor:not([hidden])'); assert.deepEqual([await tracos(p), await notas()], fim);
    await p.fim();
  });

  teste('agenda: apagar dias vazios poupa hoje e o que tem conteúdo; desfazer; fechar descarta o dia em branco', async () => {
    const p = await abrir();
    await criar(p, 'Trabalho'); await opcoes(p, 'Adicionar agenda ao caderno'); await espera(300);
    // 6 dias passados: vazio, com marca, com escrita, com nota, vazio, apontado por outra página
    await ed(p, `const {somarDias,hoje}=await import('/meus-cadernos/js/base.js');const d=(n,o={})=>({id:'d'+n,kind:'dia',data:somarDias(hoje(),-n),modelo:structuredClone(ed.book.agenda),strokes:[],...o});
      const novos=[d(6),d(5,{marcas:{t0:1}}),d(4,{strokes:[{t:'pen',c:'#000000',w:3,p:[100,300,.5,200,300,.6]}]}),d(3,{notas:[{id:'n1',x:100,y:100,w:200,h:200,cor:'#FFE98A',texto:'x'}]}),d(2),d(1),{id:'lig',kind:'tarefa',titulo:'T',strokes:[],origem:{p:'d1',nome:'x'}}];
      ed.pages.splice(1,0,...novos);ed.book.pages=ed.pages.map(q=>q.id);novos.forEach(q=>m.tocar(q));ed.at=ed.pages.length-1;m.ir(5,{animada:false})`);
    const ids = () => ed(p, 'return ed.pages.map(q=>q.id)'), antes = await ids(); assert.equal(antes[5], 'd2');
    await p.click('#bCalendario'); await p.click('text=Apagar 2 dias vazios');
    assert.deepEqual(await ids(), antes.filter(i => i !== 'd6' && i !== 'd2')); assert.match(await p.textContent('#toast'), /2 dias vazios apagados/);
    await p.click('#toast button'); assert.deepEqual(await ids(), antes, 'desfazer devolve na mesma ordem');
    await opcoes(p, 'Apagar dias vazios'); await p.waitForFunction(() => document.getElementById('salvo').textContent === 'Salvo');
    assert.deepEqual((await banco(p)).b[0].pages, antes.filter(i => i !== 'd6' && i !== 'd2'));
    await p.click('#bCalendario'); assert.equal(await p.locator('text=/Apagar .* vazio/').count(), 0, 'sem vazios, sem botão'); await p.keyboard.press('Escape');
    const n = (await ids()).length; await ed(p, "const a=await import('/meus-cadernos/js/agenda.js');a.irParaDia('2031-05-05')"); assert.equal((await ids()).length, n + 1);
    await voltar(p); assert.equal((await banco(p)).b[0].pages.length, n, 'o dia em branco não fica');
    await p.fim();
  });

  teste('adicionar agenda a um caderno; modelos; backup da versão 2 mantém links e filtra o resto', async () => {
    const p = await abrir();
    await criar(p, 'Projeto'); await riscar(p, onda(200, 300));
    await opcoes(p, 'Adicionar agenda ao caderno'); await espera(300);
    assert.deepEqual(await ed(p, 'return ed.pages.map(x=>x.kind)'), ['ruled', 'dia']);
    await tocar(p, ...await meio(p, 'marca', 'r2')); await tocar(p, ...await meio(p, 'link', 't1')); await p.fill('#pNome', 'Ligada'); await p.click('#pCriar'); await espera(300);
    await p.click('[data-t=nota]'); await tocar(p, 500, 900); await p.fill('#textoNota', '<b>oi</b>'); await p.click('#notaPronta');
    await p.click('#bMais'); assert.equal(await p.locator('#pop .previa').count(), 9); await p.getByRole('radio', { name: 'De-para' }).click(); await espera(300);
    await voltar(p); assert.ok(await p.isVisible('.selo'));
    const d = await baixar(p, () => p.click('#bkSalvar'), 'v2.json'), j = JSON.parse(await fs.readFile(d.f, 'utf8'));
    j.pages.push({ id: 'mau', kind: 'dia', data: '2026-02-31', strokes: [], links: { __proto__: 'x', t0: 'nada', 'x y': 'mau' }, marcas: { t0: 7 }, notas: [{ id: '<x>', x: 1 }, { id: 'ok', x: 1e9, cor: 'url(x)', texto: 5, l: 'nada' }], ancoras: [{ l: 'nada', b: [] }], origem: { p: 'nada' }, titulo: { a: 1 } });
    j.books[0].pages.push('mau'); await fs.writeFile(d.f, JSON.stringify(j));
    await p.setInputFiles('#arquivo', d.f); await p.waitForFunction(() => document.querySelectorAll('.etiqueta').length === 2);
    const k = await banco(p), c = k.b.find(b => b.name === 'Projeto (cópia)'), pg = c.pages.map(id => k.p.find(x => x.id === id));
    assert.deepEqual(pg.map(x => x.kind), ['ruled', 'dia', 'tarefa', 'mapa', 'ruled']); assert.equal(c.agenda.rotina.length, 7);
    assert.equal(pg[1].links.t1, pg[2].id); assert.equal(pg[2].origem.p, pg[1].id); assert.deepEqual(pg[1].marcas, { r2: 1 }); assert.equal(pg[2].notas[0].texto, '<b>oi</b>');
    const { id, ...mau } = pg[4]; assert.deepEqual(mau, { kind: 'ruled', strokes: [], notas: [{ id: 'ok', x: 1000, y: 100, w: 250, h: 210, cor: '#FFE98A', texto: '' }] });
    await p.fim();
  });

  await Promise.all(vagas);
  await nav.close(); await srv.parar();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
