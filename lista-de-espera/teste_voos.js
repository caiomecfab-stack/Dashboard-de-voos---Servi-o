// Testes da lista de voos do formulário (Voos.gs). Rodar: node lista-de-espera/teste_voos.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const le = n => fs.readFileSync(path.join(__dirname, n), 'utf8');
const DEST = le('Code.gs').match(/const DEST="([^"]+)"/)[1].split('|');
function voos(hoje, linhas) {
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(...hoje); } }
  const rg = { getValues: () => linhas, getDisplayValues: () => linhas };
  const app = { getActiveSpreadsheet: () => ({ getSheetByName: () => ({ getLastRow: () => linhas.length + 1, getRange: () => rg }) }) };
  return new Function('SpreadsheetApp', 'Date', 'DEST', 'ORIG', 'ABA_VOOS', le('Voos.gs') + ';return voosDoDia()')(app, D, DEST, 'SBBR', 'Voos do dia');
}
const L = (data, hora, ativo = 'SIM', ate = '') => ['DEP BR-GR C-99 1/2GT, Sábado, ' + data + ', ' + hora + ' – ' + hora, ativo, ate];
const nomes = r => r.map(v => v.hora);
const HOJE = [2026, 11, 24, 14, 0];
assert.deepStrictEqual(nomes(voos(HOJE, [L('26 de dezembro', '08:00'), L('24 de dezembro', '18:00')])), ['24/12 18:00', '26/12 08:00']);
assert.deepStrictEqual(nomes(voos(HOJE, [L('23 de dezembro', '18:00'), L('24 de dezembro', '08:00')])), [], 'voo que já decolou');
assert.deepStrictEqual(nomes(voos(HOJE, [L('26 de dezembro', '08:00', 'NÃO')])), [], 'inativo');
const jan = voos(HOJE, [L('2 de janeiro', '09:00')]); assert.strictEqual(new Date(jan[0].dec).getFullYear(), 2027, 'virada do ano');
assert.deepStrictEqual(nomes(voos(HOJE, [L('24 de dezembro', '18:00', 'SIM', '13:00')])), [], 'prazo de inscrição encerrado');
assert.strictEqual(voos(HOJE, [L('26 de dezembro', '08:00')])[0].k, '2026-12-26|C-99|SBGR');
console.log('voos: 6 verificações ok');
