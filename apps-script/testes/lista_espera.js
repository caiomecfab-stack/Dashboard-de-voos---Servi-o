// Testes da caixa EMBARCAR (50_LISTA_ESPERA.gs) no simulador. Rodar: node apps-script/testes/lista_espera.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { novoAmbiente, novaRelacao, RealDate } = require('./simulador');
let ok = 0, falhas = 0;
function teste(nome, fn) { try { fn(); ok++; console.log('  ✔ ' + nome); } catch (e) { falhas++; console.log('  ✘ ' + nome + '\n      ' + e.stack.split('\n').slice(0, 5).join('\n      ')); } }
function igual(a, b, m) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((m || 'diferente') + ': ' + x + ' ≠ ' + y); }

const NOME = 'RELA C-97 BR-GL 16.12.26 AS 12H00';
function montar(nLinhas, nomeRel) {
  const amb = novoAmbiente();
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '50_LISTA_ESPERA.gs'), 'utf8'), amb.ctx);
  const rel = novaRelacao(amb, nomeRel || NOME, nLinhas);
  const qr = amb.ctx.SpreadsheetApp.create('QR'); const sh = qr.insertSheet('Respostas');
  sh.getRange(1, 1, 1, 23).setValues([['EXCLUIR', 'NOME', 'CPF', 'DESTINO', 'PRIORIDADE', 'PESO (KG)', 'RESP', 'MOTIVO', 'ORDEM', 'AERONAVE', 'DECOLAGEM', 'TIPO', 'FORÇA', 'POSTO', 'PAR', 'SIT', 'G', 'A', 'DATA', 'STATUS', 'X', 'Y', 'EMBARCAR']]);
  let seq = 0;
  const pessoa = (nome, extra) => {
    seq++; const x = Object.assign({ cpf: '000.000.000-' + String(seq).padStart(2, '0'), dest: 'SBGL', tipo: 'MILITAR', posto: 'CAP', dec: new RealDate(2026, 11, 16, 12, 0), status: 'PENDENTE', ac: 'C-97' }, extra);
    const lin = sh.getLastRow() + 1;
    sh.getRange(lin, 1, 1, 23).setValues([[false, nome, x.cpf, x.dest, 10, 70, 'MARIA SILVA', 'DEMAIS MOTIVOS', 1, x.ac, x.dec, x.tipo, 'EB', x.posto, '', '', 2, 8, new RealDate(2026, 11, 16, 8, seq), x.status, '', '', false]]);
    return lin;
  };
  const marcar = (...ls) => { ls.forEach(l => sh.getRange(l, 23).setValue(true)); amb.ctx.LE_aoEditar({ range: sh.getRange(Math.min(...ls), 23, Math.max(...ls) - Math.min(...ls) + 1, 1) }); };
  const nomes = () => { const r = amb.ctx.RELA_linhaRodape_(rel.sh); return rel.sh.getRange(11, 3, r - 11, 1).getValues().map(l => l[0]); };
  const q = (l, c) => sh.getRange(l, c).getValue();
  return { amb, rel, sh, qr, pessoa, marcar, nomes, q };
}

teste('Marcou: todos os campos vão para a primeira linha vazia, com o posto abreviado', () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA'); s.marcar(l);
  igual([3, 6, 7, 8, 9, 12, 13].map(c => s.rel.sh.getRange(11, c).getValue()), ['CP JOAO SILVA', '000.000.000-01', 'SBGL', 10, 70, 'MARIA SILVA', 'DEMAIS MOTIVOS']);
  igual([s.q(l, 20), s.q(l, 23)], ['EMBARCADO', true]);
});
teste('Dependente vai sem o posto do militar titular', () => {
  const s = montar(5); s.marcar(s.pessoa('ANA SILVA', { tipo: 'DEPENDENTE DE MILITAR', posto: '2S' })); igual(s.nomes()[0], 'ANA SILVA');
});
teste('Não usa linha com nome, nem linha reservada PAX OFRAG sem nome', () => {
  const s = montar(5); s.rel.sh.set(11, 3, 'TB FULANO'); s.rel.sh.set(12, 12, 'PAX OFRAG');
  s.marcar(s.pessoa('JOAO SILVA')); igual(s.nomes().slice(0, 3), ['TB FULANO', '', 'CP JOAO SILVA']); igual(s.rel.sh.get(12, 12), 'PAX OFRAG');
});
teste('Lista cheia: cria a linha dentro da lista, sem perder ninguém, e o rodapé desce', () => {
  const s = montar(3); ['A', 'B', 'C'].forEach((n, i) => s.rel.sh.set(11 + i, 3, n));
  s.marcar(s.pessoa('JOAO SILVA')); igual(s.nomes(), ['A', 'B', 'CP JOAO SILVA', 'C']); igual(s.rel.sh.get(15, 2), 'CHEFE DO PCAN:');
});
teste('Marcar duas vezes, ou desmarcar e marcar, não duplica', () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA'); s.marcar(l); s.marcar(l); s.sh.getRange(l, 23).setValue(false); s.marcar(l);
  igual(s.nomes().filter(Boolean).length, 1);
});
teste('CPF que já está na relação não é escrito de novo', () => {
  const s = montar(5); s.rel.sh.set(11, 3, 'CAP JOAO S.'); s.rel.sh.set(11, 6, '00000000001');
  const l = s.pessoa('JOAO SILVA'); s.marcar(l); igual(s.nomes().filter(Boolean), ['CAP JOAO S.']); igual(s.q(l, 20), 'EMBARCADO');
});
teste('Várias marcadas de uma vez: todas entram, na ordem da lista', () => {
  const s = montar(5), a = s.pessoa('UM'), b = s.pessoa('DOIS'), c = s.pessoa('TRES'); s.marcar(a, b, c);
  igual(s.nomes().filter(Boolean), ['CP UM', 'CP DOIS', 'CP TRES']);
});
teste('Inscrição nova entra acima antes do gatilho rodar: vai a pessoa marcada, não a vizinha', () => {
  const s = montar(5), l = s.pessoa('MARCADA'); s.sh.getRange(l, 23).setValue(true);
  s.sh.insertRowsAfter(1, 1); s.sh.getRange(2, 2).setValue('NOVATA');
  s.amb.ctx.LE_aoEditar({ range: s.sh.getRange(l, 23) }); igual(s.nomes().filter(Boolean), ['CP MARCADA']); igual(s.q(3, 20), 'EMBARCADO');
});
const recusa = (nome, preparar, motivo) => teste(nome, () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA', preparar(s)); s.marcar(l);
  igual(s.nomes().filter(Boolean), [], 'não podia escrever'); igual(s.q(l, 23), false, 'caixa desmarcada');
  const nota = s.sh.getRange(l, 23).getNote(); if (!motivo.test(nota)) throw new Error('nota: ' + nota);
  if (s.q(l, 20) === 'EMBARCADO') throw new Error('marcou EMBARCADO');
});
recusa('Sem relação para o voo: não escreve e explica', () => ({ dest: 'SBSP' }), /Não achei a relação/);
recusa('Outra aeronave: não escreve', () => ({ ac: 'C-99' }), /Não achei a relação/);
recusa('Outro dia: não escreve', () => ({ dec: new RealDate(2026, 11, 17, 12, 0) }), /Não achei a relação/);
recusa('Duas relações do mesmo voo: não escolhe', s => { novaRelacao(s.amb, NOME, 5); return {}; }, /mais de uma/);
recusa('Automação geral desligada', s => { s.amb.ctx.AUTOMACAO_desligar(); return {}; }, /desligada/);
recusa('Inscrição cancelada', () => ({ status: 'CANCELADO' }), /CANCELADA/);
teste('Voo de vários trechos (BR-GL-GR): o passageiro do último trecho acha a relação', () => {
  const s = montar(5, 'RELA C-97 BR-GL-GR 16.12.26 AS 12H00'); s.marcar(s.pessoa('JOAO SILVA', { dest: 'SBGR' })); igual(s.nomes()[0], 'CP JOAO SILVA');
});
teste('Horário ajustado na agenda (1 h): ainda acha a única relação do voo', () => {
  const s = montar(5, 'RELA C-97 BR-GL 16.12.26 AS 13H00'); s.marcar(s.pessoa('JOAO SILVA')); igual(s.nomes()[0], 'CP JOAO SILVA');
});
teste('A trava das relações é liberada depois de cada envio', () => {
  const s = montar(5); s.marcar(s.pessoa('JOAO SILVA')); igual(s.amb.travas.rela, 0);
});
teste('O painel recebe o passageiro depois que a relação é lida', () => {
  const s = montar(5); s.marcar(s.pessoa('JOAO SILVA'));
  if (!s.amb.props['SUJA_' + s.rel.arq.id]) throw new Error('relação não foi marcada como alterada');
});
teste('LE_instalar acha a planilha sozinho; com duas, pede o link; sem nenhuma, avisa', () => {
  const s = montar(5); s.qr.insertSheet('Voos do dia'); s.sh.getRange(2, 2).setValue('');
  const lista = arqs => () => { let i = 0; return { hasNext: () => i < arqs.length, next: () => arqs[i++] }; };
  const gat = []; s.amb.ctx.ScriptApp = { getProjectTriggers: () => gat, newTrigger: fn => ({ forSpreadsheet: id => ({ onEdit: () => ({ create: () => gat.push({ getHandlerFunction: () => fn, getTriggerSourceId: () => id }) }) }) }) };
  s.amb.ctx.DriveApp.searchFiles = lista([s.rel.arq, s.qr]); s.amb.ctx.LE_instalar(); s.amb.ctx.LE_instalar();
  igual([s.amb.props.LE_PLANILHA_ID, gat.length], [s.qr.getId(), 1]);
  const erro = re => { delete s.amb.props.LE_PLANILHA_ID; try { s.amb.ctx.LE_instalar(); } catch (e) { if (re.test(e.message)) return; throw e; } throw new Error('não deu erro'); };
  const outra = s.amb.ctx.SpreadsheetApp.create('QR cópia'); outra.insertSheet('Respostas'); outra.insertSheet('Voos do dia');
  s.amb.ctx.DriveApp.searchFiles = lista([s.qr, outra]); erro(/Achei 2/);
  s.amb.ctx.DriveApp.searchFiles = lista([]); erro(/Não achei a planilha/);
});
teste('Coluna W ocupada por OBSERVAÇÕES: vai para X com o conteúdo, e EMBARCAR entra em W', () => {
  const s = montar(5); const l = s.pessoa('JOAO SILVA'); s.sh.getRange(1, 23).setValue('OBSERVAÇÕES'); s.sh.getRange(l, 23).setValue('anotação');
  s.sh.insertColumnBefore = c => { const W = s.sh.getMaxColumns(); for (let r = 1; r <= s.sh.getLastRow(); r++) for (let k = W; k >= c; k--) { s.sh.set(r, k + 1, s.sh.get(r, k)); s.sh.set(r, k, ''); } };
  const proto = Object.getPrototypeOf(s.sh.getRange(1, 1)); proto.clearDataValidations = function () { return this; };
  s.amb.ctx.ScriptApp = { getProjectTriggers: () => [{ getHandlerFunction: () => 'LE_aoEditar', getTriggerSourceId: () => s.qr.getId() }] };
  s.amb.props.LE_PLANILHA_ID = s.qr.getId(); s.amb.ctx.LE_instalar(); s.amb.ctx.LE_instalar();
  igual([s.q(1, 23), s.q(1, 24), s.q(l, 24), s.q(1, 25)], ['EMBARCAR', 'OBSERVAÇÕES', 'anotação', '']);
  s.marcar(l); igual(s.nomes()[0], 'CP JOAO SILVA'); igual(s.q(l, 24), 'anotação');
});
console.log('\n' + ok + ' teste(s) ok, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
