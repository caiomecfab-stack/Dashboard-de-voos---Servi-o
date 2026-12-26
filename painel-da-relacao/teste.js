// Roda: node painel-da-relacao/teste.js  (planilha inventada; confere a leitura e a tela)
const fs = require('fs'), assert = require('assert'), D = __dirname + '/';
const { chromium } = require('playwright');
const L = Array.from({ length: 30 }, () => Array(26).fill(''));
const p = (r, c, v) => { L[r][c] = v; };
p(3, 2, 'MODELO:  '); p(3, 3, 'C - 97'); p(3, 10, 'DATA DO VOO:'); p(3, 11, '26 12 2026'); p(4, 10, 'CHAMADA:'); p(4, 11, '06:00'); p(5, 5, '   ROTA:'); p(5, 6, 'SBBR- SBGR'); p(5, 10, 'DECOLAGEM:'); p(5, 11, '08:00');
[[0, 'N°'], [2, 'NOME DO PASSAGEIRO'], [5, 'CPF:'], [6, 'DEST'], [7, 'PRIORIDADE'], [8, 'PESO'], [10, 'N°\nBAGAGEM'], [11, 'RESPONSAVEL PELA INSCRIÇÃO'], [12, 'MOTIVO']].forEach(([c, v]) => p(7, c, v));
p(8, 8, 'PAX'); p(8, 9, 'BAG'); p(8, 14, 'SITUAÇÃO');
[['CB JOSE TESTE', 'SBGR', '10', '70', '8', '1', 'PRESENTE'], ['TC ANA TESTE', 'SBGL', '4', '60,5', '10', '2', 'PRESENTE'], ['<img src=x onerror=alert(1)>', 'SBGR', '2', '80', '', '', '-'], ['RITA TESTE', 'SBGL', '13', '', '', '', 'FALTOU']]
  .forEach((x, i) => { const r = 10 + i; p(r, 2, x[0]); p(r, 6, x[1]); p(r, 7, x[2]); p(r, 8, x[3]); p(r, 9, x[4]); p(r, 10, x[5]); p(r, 14, x[6]); });
p(20, 0, 'CHEFE DO PCAN:'); p(21, 2, 'DEPOIS DO RODAPÉ');
let escritas = 0;
const sheet = { getMaxRows: () => 700, getMaxColumns: () => 26, getLastRow: () => L.length,
  getRange: (r, c, nl, nc) => ({
    getDisplayValues: () => L.slice(r - 1, r - 1 + nl).map(l => l.slice(c - 1, c - 1 + nc).map(String)),
    getValue: () => L[r - 1][c - 1],
    activate: () => {},
    setValue: v => { if (v === 'DESTINO INVALIDO') throw new Error('validação'); escritas++; L[r - 1][c - 1] = typeof v === 'string' ? v.replace(/^'/, '') : v; }
  }) };
const cache = {};
const CacheService = { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, getAll: ks => Object.fromEntries(ks.filter(k => cache[k]).map(k => [k, cache[k]])) }) };
const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
const ss = { getId: () => 'REL', getUrl: () => 'https://exemplo/planilha', getActiveSheet: () => sheet, getSheets: () => [sheet], getName: () => 'RELA TESTE', getSpreadsheetTimeZone: () => 'America/Sao_Paulo' };
const api = new Function('SpreadsheetApp', 'Utilities', 'HtmlService', 'CacheService', 'LockService', fs.readFileSync(D + 'PainelVoo.gs', 'utf8') + ';return{PV_vigiar,PV_BARRA_,PV_selecionado,PV_ler,PV_segurar,PV_soltar,PV_salvar,PV_excluir}')({ getActiveSpreadsheet: () => ss, getActiveSheet: () => sheet, flush() {} }, { formatDate: () => '10:00:00' }, {}, CacheService, LockService);
const d = api.PV_ler();
// lista de relações (App da Web): só "RELA ... dd.mm.aa" de hoje em diante, em ordem
const nomes = ['RELA C-99 BR-GR 26.12.26 AS 08H00', 'RELA C-97 BR-GL 24.12.26', 'RELA C-97 BR-GL 23.12.26', 'RELA C-95 BR-AN 02.01.27 AS 07H30', 'Cópia de RELA C-99 27.12.26', 'RELATORIO 30.12.26', 'PIA MODELO RELA C-XX 00.00.26'];
let i = 0;
const web = new Function('SpreadsheetApp', 'Utilities', 'HtmlService', 'Session', 'DriveApp', fs.readFileSync(D + 'PainelVoo.gs', 'utf8') + ';return{PV_listar,PV_ler}')(
  { getActiveSpreadsheet: () => null, openById: id => id === 'outro' ? { getName: () => 'Folha de pagamento' } : ss }, { formatDate: () => '20261224' }, {}, { getScriptTimeZone: () => 'America/Sao_Paulo' },
  { searchFiles: () => ({ hasNext: () => i < nomes.length, next: () => { const n = nomes[i++]; return { getName: () => n, getId: () => 'id' + i }; } }) });
assert.deepStrictEqual(web.PV_listar().map(r => r.nome), [nomes[1], nomes[0], nomes[3]]);
assert.throws(() => web.PV_ler('outro'));
assert.deepStrictEqual([d.modelo, d.rota, d.data, d.chamada, d.decolagem, d.pax.length], ['C - 97', 'SBBR- SBGR', '26 12 2026', '06:00', '08:00', 4]);
assert.strictEqual(escritas, 0);
// edição: EM USO, conflito, número inteiro, sem fórmula, excluir sem apagar a linha
const semExtra = p => { const c = { ...p }; delete c.lin; delete c.uso; return c; };
const original = L.map(l => l.slice());
const jose = d.pax[0], antes = semExtra(jose);
assert.strictEqual(jose.lin, 11);
assert.strictEqual(api.PV_segurar(null, 11, 'A'), true);
assert.strictEqual(api.PV_segurar(null, 11, 'B'), false);
assert.strictEqual(api.PV_ler(null, 'B').pax[0].uso, true);
assert.strictEqual(api.PV_ler(null, 'A').pax[0].uso, false);
assert.strictEqual(api.PV_salvar(null, 11, 'B', antes, { bag: '20' }).ok, false);
assert.strictEqual(escritas, 0);
assert.strictEqual(api.PV_salvar(null, 11, 'A', antes, { bag: '20', nome: '=HYPERLINK("x")' }).ok, true);
assert.deepStrictEqual([L[10][9], L[10][2], escritas], [20, '=HYPERLINK("x")', 2]);
assert.strictEqual(api.PV_salvar(null, 11, 'A', antes, { bag: '1' }).ok, false, 'dado velho não sobrescreve');
const atual = semExtra(api.PV_ler(null, 'A').pax[0]);
assert.throws(() => api.PV_salvar(null, 11, 'A', atual, { kg: '70,5' }), /inteiro/);
assert.throws(() => api.PV_salvar(null, 11, 'A', atual, { kg: '75', dest: 'DESTINO INVALIDO' }), /nada foi mudado/);
assert.strictEqual(String(L[10][8]), '70', 'volta o que já tinha escrito');
assert.throws(() => api.PV_salvar(null, 500, 'A', atual, { kg: '1' }), /Linha/);
const outras = JSON.stringify(L.filter((_, i) => i !== 10));
assert.strictEqual(api.PV_excluir(null, 11, 'A', atual).ok, true);
assert.deepStrictEqual([L[10][2], L[10][6], L[10][14], L.length], ['', '', '-', 30]);
assert.strictEqual(JSON.stringify(L.filter((_, i) => i !== 10)), outras, 'não toca nas outras linhas');
api.PV_soltar(null, 11, 'A');
assert.strictEqual(api.PV_segurar(null, 11, 'B'), true);
original.forEach((l, i) => { L[i] = l; });
// caixa "Editar passageiro": pega a linha selecionada na planilha
let linha = 12;
sheet.getName = () => 'RELA'; sheet.getActiveRange = () => ({ getRow: () => linha });
const faixa = sheet.getRange;
sheet.getRange = (...a) => Object.assign(faixa(...a), { getDataValidation: () => a[1] === 7 ? { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [['SBGR', 'SBCO']] } : null });
const sel = api.PV_selecionado();
assert.deepStrictEqual([sel.lin, sel.antes.nome, sel.opcoes.dest], [12, 'TC ANA TESTE', ['SBGR', 'SBCO', 'SBGL']]);
linha = 16; assert.strictEqual(api.PV_selecionado().antes.nome, '', 'linha vazia: incluir');
linha = 5; assert.throws(() => api.PV_selecionado(), /Clique primeiro/);
sheet.getRange = faixa;
// um clique: só dispara em nome preenchido da lista
let col = 3, altura = 1; linha = 12;
sheet.getActiveRange = () => ({ getRow: () => linha, getColumn: () => col, getNumRows: () => altura, getNumColumns: () => 1, getA1Notation: () => 'X' });
ss.getActiveSheet = () => sheet;
assert.strictEqual(api.PV_vigiar().lin, 12);
col = 7; assert.strictEqual(api.PV_vigiar().lin, 0, 'outra coluna');
col = 3; altura = 4; assert.strictEqual(api.PV_vigiar().lin, 0, 'várias linhas');
altura = 1; linha = 16; assert.strictEqual(api.PV_vigiar().lin, 0, 'linha vazia');
linha = 22; assert.strictEqual(api.PV_vigiar().lin, 0, 'rodapé');
linha = 8; assert.strictEqual(api.PV_vigiar().lin, 0, 'cabeçalho');
let ativada = null; linha = 12;
sheet.getRange = (...a) => Object.assign(faixa(...a), { activate: () => { ativada = a.slice(0, 2); }, getDataValidation: () => null });
api.PV_selecionado(); assert.deepStrictEqual(ativada, [12, 2], 'ao abrir, sai do nome');
sheet.getRange = faixa;
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 820 }, deviceScaleFactor: 1.5 }), erros = [];
  pg.on('pageerror', e => erros.push(e.message)); pg.on('dialog', x => { erros.push('alert'); x.dismiss(); });
  await pg.addInitScript(dados => { window.google = { script: { run: { withSuccessHandler(f) { this.f = f; return this; }, withFailureHandler() { return this; }, PV_escolhidos() { const f = this.f; setTimeout(() => f([]), 10); }, PV_escolher(x) { window.escolheu = x; }, PV_url() { const f = this.f; setTimeout(() => f('https://exemplo/exec'), 10); }, PV_listar() { const f = this.f; setTimeout(() => f([{ id: 'a', nome: 'RELA C-99 BR-GR 26.12.26 AS 08H00' }, { id: 'b', nome: 'RELA C-97 BR-GL 28.12.26' }]), 10); }, PV_ler() { const f = this.f; setTimeout(() => f(JSON.parse(JSON.stringify(dados))), 10); }, PV_segurar() { const f = this.f; setTimeout(() => f(true), 10); }, PV_soltar() { const f = this.f; setTimeout(() => f(), 10); }, PV_salvar(...x) { window.gravou = x; const f = this.f; setTimeout(() => f({ ok: true }), 10); }, PV_excluir(...x) { window.apagou = x; const f = this.f; setTimeout(() => f({ ok: true }), 10); } } } }; }, d);
  await pg.goto('file://' + D + 'Painel.html'); await pg.waitForSelector('#esc', { state: 'visible' });
  await pg.click('#okv'); assert.ok(await pg.isVisible('#esc'), 'sem voo marcado não fecha');
  for (const c of await pg.$$('#lv input')) await c.check();
  await pg.click('#okv'); await pg.waitForSelector('.t tbody tr');
  assert.deepStrictEqual(await pg.evaluate(() => window.escolheu), ['a', 'b']);
  assert.strictEqual(await pg.$$eval('#voos button', x => x.length), 2);
  assert.strictEqual(await pg.getAttribute('#imp', 'href'), 'https://exemplo/planilha');
  // posto e nomes começam todos na mesma margem, com ou sem posto
  assert.strictEqual(new Set(await pg.$$eval('.nm', x => x.map(td => { const r = document.createRange(); r.selectNodeContents(td); return Math.round(r.getClientRects()[0].left); }))).size, 1);
  const n = () => pg.$$eval('.t tbody tr', x => x.length);
  assert.ok((await pg.textContent('#tot')).includes('TOTAL DE PESO149kg'));
  assert.strictEqual(await pg.evaluate(() => document.documentElement.scrollWidth <= 1600), true);
  assert.ok(!/\d[.,]\d+ ?kg/.test(await pg.textContent('body > .pn')), 'peso é sempre inteiro');
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  await pg.click('[data-loc=SBGL]'); assert.strictEqual(await n(), 2);
  await pg.click('[data-todas]'); await pg.click('[data-s1=PRESENTE]');
  assert.deepStrictEqual(await pg.$$eval('.po', x => x.map(e => e.textContent)), ['TC', 'CB']);
  await pg.click('[data-voo=b]'); await pg.waitForSelector('.t tbody tr'); assert.strictEqual(await n(), 4);
  await pg.addInitScript(() => { window.google.script.url = { getLocation: f => f({ parameter: { id: 'b' } }) }; });
  await pg.reload(); await pg.waitForSelector('.t tbody tr');
  assert.strictEqual(await pg.getAttribute('#voos .on', 'data-voo'), 'b', 'o link com ?id abre aquela relação');
  await pg.waitForSelector('tr[data-lin="12"]'); await pg.click('tr[data-lin="12"]'); await pg.waitForSelector('#ed', { state: 'visible' });
  if (process.argv[3]) await pg.screenshot({ path: process.argv[3] });
  await pg.click('#sits [data-v=FALTOU]'); await pg.click('#sits [data-v=PRESENTE]');
  await pg.fill('[name=bag]', '15'); await pg.click('#sal'); await pg.waitForSelector('#ed', { state: 'hidden' });
  assert.deepStrictEqual(await pg.evaluate(() => [window.gravou[1], window.gravou[3].kg, window.gravou[4]]), [12, '60,5', { bag: '15' }], 'só manda o que mudou');
  await pg.click('tr[data-lin="12"]'); await pg.waitForSelector('#ed', { state: 'visible' });
  pg.removeAllListeners('dialog'); pg.on('dialog', x => x.accept());
  await pg.click('#sits [data-v=FALTOU]'); await pg.click('#sal'); await pg.waitForSelector('#ed', { state: 'hidden' });
  assert.deepStrictEqual(await pg.evaluate(() => window.gravou[4]), { sit: 'FALTOU' });
  assert.strictEqual(await pg.getAttribute('#nova', 'href'), 'https://exemplo/exec?id=b');
  await pg.waitForTimeout(200);
  await pg.evaluate(() => { P.forEach(p => p.dest = 'SBGR'); tela(); });
  assert.strictEqual(await pg.$$eval('#loc button', x => x.length), 0, 'um destino só: sem filtro');
  await pg.click('tr[data-lin="12"]'); await pg.waitForSelector('#ed', { state: 'visible' });
  await pg.click('#exc'); await pg.waitForSelector('#ed', { state: 'hidden' });
  assert.strictEqual(await pg.evaluate(() => window.apagou[1]), 12);
  // a barrinha: abre o nome que já estava selecionado e uma vez a cada novo clique
  const bar = await b.newPage(); bar.on('pageerror', e => erros.push(e.message));
  await bar.addInitScript(() => { window.sel = 12; window.abriu = 0; window.google = { script: { run: { withSuccessHandler(f) { this.f = f; return this; }, withFailureHandler() { return this; }, PV_vigiar() { const f = this.f; setTimeout(() => f({ lin: window.sel, ve: '' }), 5); }, PV_editar() { window.abriu++; } } } }; });
  await bar.route('http://barra/', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: api.PV_BARRA_ }));
  await bar.goto('http://barra/'); await bar.waitForTimeout(1500);
  assert.strictEqual(await bar.evaluate(() => window.abriu), 1, 'abre o que já estava selecionado, uma vez só');
  await bar.evaluate(() => { window.sel = 0; }); await bar.waitForTimeout(1200);
  await bar.evaluate(() => { window.sel = 12; }); await bar.waitForTimeout(1500);
  assert.strictEqual(await bar.evaluate(() => window.abriu), 2, 'o mesmo nome abre de novo');
  await bar.click('#a'); assert.strictEqual(await bar.evaluate(() => window.abriu), 3, 'botão de abrir');
  await bar.evaluate(() => { window.abriu = 2; });
  await bar.click('#b'); await bar.evaluate(() => { window.sel = 13; }); await bar.waitForTimeout(1500);
  assert.strictEqual(await bar.evaluate(() => window.abriu), 2, 'pausada não abre');
  // a caixa dentro da relação
  const cx = await b.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 1.5 });
  cx.on('pageerror', e => erros.push(e.message));
  await cx.addInitScript(r => { window.google = { script: { host: { close: () => { window.fechou = true; } }, run: { withSuccessHandler(f) { this.f = f; return this; }, withFailureHandler() { return this; }, PV_selecionado() { const f = this.f; setTimeout(() => f(r), 10); }, PV_segurar() { const f = this.f; setTimeout(() => f(true), 10); }, PV_soltar() { const f = this.f; setTimeout(() => f(), 10); }, PV_salvar(...x) { window.gravou = x; const f = this.f; setTimeout(() => f({ ok: true }), 10); } } } }; }, sel);
  await cx.goto('file://' + D + 'EditarPax.html'); await cx.waitForSelector('#sal:not([disabled])');
  if (process.argv[4]) await cx.screenshot({ path: process.argv[4] });
  await cx.click('#sits [data-v=FALTOU]'); await cx.click('#sal'); await cx.waitForFunction(() => window.fechou);
  assert.deepStrictEqual(await cx.evaluate(() => [window.gravou[0], window.gravou[1], window.gravou[4]]), ['', 12, { sit: 'FALTOU' }]);
  assert.deepStrictEqual(erros, []); await b.close(); console.log('painel da relação: ok');
})();
