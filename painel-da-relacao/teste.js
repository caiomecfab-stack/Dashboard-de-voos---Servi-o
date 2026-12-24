// Roda: node painel-da-relacao/teste.js  (planilha inventada; confere a leitura e a tela)
const fs = require('fs'), assert = require('assert'), D = __dirname + '/';
const { chromium } = require('playwright');
const L = Array.from({ length: 30 }, () => Array(26).fill(''));
const p = (r, c, v) => { L[r][c] = v; };
p(3, 2, 'MODELO:  '); p(3, 3, 'C - 97'); p(3, 10, 'DATA DO VOO:'); p(3, 11, '26 12 2026'); p(4, 10, 'CHAMADA:'); p(4, 11, '06:00'); p(5, 5, '   ROTA:'); p(5, 6, 'SBBR- SBGR'); p(5, 10, 'DECOLAGEM:'); p(5, 11, '08:00');
[[0, 'N°'], [2, 'NOME DO PASSAGEIRO'], [5, 'CPF:'], [6, 'DEST'], [7, 'PRIORIDADE'], [8, 'PESO'], [10, 'N°\nBAGAGEM'], [11, 'RESPONSAVEL PELA INSCRIÇÃO'], [12, 'MOTIVO']].forEach(([c, v]) => p(7, c, v));
p(8, 8, 'PAX'); p(8, 9, 'BAG'); p(8, 14, 'SITUAÇÃO');
[['CB JOSE TESTE', 'SBGR', '10', '70', '8', '1', 'PRESENTE'], ['TC ANA TESTE', 'SBGL', '4', '61', '10', '2', 'PRESENTE'], ['<img src=x onerror=alert(1)>', 'SBGR', '2', '80', '', '', '-'], ['RITA TESTE', 'SBGL', '13', '', '', '', 'FALTOU']]
  .forEach((x, i) => { const r = 10 + i; p(r, 2, x[0]); p(r, 6, x[1]); p(r, 7, x[2]); p(r, 8, x[3]); p(r, 9, x[4]); p(r, 10, x[5]); p(r, 14, x[6]); });
p(20, 0, 'CHEFE DO PCAN:'); p(21, 2, 'DEPOIS DO RODAPÉ');
let escritas = 0;
const sheet = new Proxy({ getMaxRows: () => 700, getMaxColumns: () => 26, getLastRow: () => L.length,
  getRange: (r, c, nl, nc) => ({ getDisplayValues: () => L.slice(r - 1, r - 1 + nl).map(l => l.slice(c - 1, c - 1 + nc)) }) },
  { get: (o, k) => k in o ? o[k] : (() => { escritas++; }) });
const ss = { getActiveSheet: () => sheet, getSheets: () => [sheet], getName: () => 'RELA TESTE', getSpreadsheetTimeZone: () => 'America/Sao_Paulo' };
const api = new Function('SpreadsheetApp', 'Utilities', 'HtmlService', fs.readFileSync(D + 'PainelVoo.gs', 'utf8') + ';return{PV_ler}')({ getActiveSpreadsheet: () => ss }, { formatDate: () => '10:00:00' }, {});
const d = api.PV_ler();
assert.deepStrictEqual([d.modelo, d.rota, d.data, d.chamada, d.decolagem, d.pax.length], ['C - 97', 'SBBR- SBGR', '26 12 2026', '06:00', '08:00', 4]);
assert.strictEqual(escritas, 0);
assert.ok(!/setValue|setValues|clearContent|insertRow|deleteRow|setBackground|appendRow/.test(fs.readFileSync(D + 'PainelVoo.gs', 'utf8')), 'o painel não pode escrever');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 820 }, deviceScaleFactor: 1.5 }), erros = [];
  pg.on('pageerror', e => erros.push(e.message)); pg.on('dialog', x => { erros.push('alert'); x.dismiss(); });
  await pg.addInitScript(dados => { window.google = { script: { run: { withSuccessHandler(f) { this.f = f; return this; }, withFailureHandler() { return this; }, PV_ler() { setTimeout(() => this.f(dados), 10); } } } }; }, d);
  await pg.goto('file://' + D + 'PainelVoo.html'); await pg.waitForSelector('.t tbody tr');
  const n = () => pg.$$eval('.t tbody tr', x => x.length);
  assert.ok((await pg.textContent('#tot')).includes('PESO DE PAX131'));
  assert.deepStrictEqual(await pg.$$eval('.t3d b', x => x.filter(e => e.scrollWidth > e.parentElement.clientWidth - 8).length), 0);
  assert.ok(!/\d[.,]\d+ ?kg/.test(await pg.textContent('body > .pn')), 'peso é sempre inteiro');
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  await pg.click('[data-loc=SBGL]'); assert.strictEqual(await n(), 2);
  await pg.click('[data-todas]'); await pg.click('[data-s1=PRESENTE]');
  assert.deepStrictEqual(await pg.$$eval('.po', x => x.map(e => e.textContent)), ['TC', 'CB']);
  assert.deepStrictEqual(erros, []); await b.close(); console.log('painel da relação: ok');
})();
