// Testes da caixa EMBARCAR (50_LISTA_ESPERA.gs) no simulador. Rodar: node apps-script/testes/lista_espera.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { novoAmbiente, novaRelacao, RealDate } = require('./simulador');
let ok = 0, falhas = 0;
function teste(nome, fn) { try { fn(); ok++; console.log('  ✔ ' + nome); } catch (e) { falhas++; console.log('  ✘ ' + nome + '\n      ' + e.stack.split('\n').slice(0, 5).join('\n      ')); } }
function igual(a, b, m) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((m || 'diferente') + ': ' + x + ' ≠ ' + y); }

const NOME = 'RELA C-97 BR-GL 16.12.26 AS 12H00';
const CODE = fs.readFileSync(path.join(__dirname, '..', '..', 'lista-de-espera', 'Code.gs'), 'utf8');
function montar(nLinhas, nomeRel) {
  const amb = novoAmbiente();
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '50_LISTA_ESPERA.gs'), 'utf8'), amb.ctx);
  amb.props.DB_ID = 'banco';
  const rel = novaRelacao(amb, nomeRel || NOME, nLinhas);
  const qr = amb.ctx.SpreadsheetApp.create('QR'); const sh = qr.insertSheet('Respostas');
  sh.deleteRow = function (l) { this.deleteRows(l, 1); };
  sh.setFrozenRows = () => {};
  const insert = qr.insertSheet.bind(qr); qr.insertSheet = n => { const a = insert(n); a.setFrozenRows = () => {}; return a; };
  sh.getRange(1, 1, 1, 22).setValues([['EMBARCAR', 'NOME', 'CPF', 'DESTINO', 'PRIORIDADE', 'PESO (KG)', 'RESP', 'MOTIVO', 'ORDEM', 'AERONAVE', 'DECOLAGEM', 'TIPO', 'FORÇA', 'POSTO', 'PAR', 'SIT', 'G', 'A', 'DATA', 'STATUS', 'X', 'Y']]);
  const tela = { perguntas: [], avisos: [], resposta: 'SIM', antes: null };
  const ui = { ButtonSet: { YES_NO: 1, OK: 2 }, Button: { YES: 'SIM' }, alert(...a) { if (a[2] === 1) { tela.perguntas.push(a[0] + ' / ' + a[1]); if (tela.antes) tela.antes(); return tela.resposta; } tela.avisos.push(a.join(' | ')); } };
  const app = { BorderStyle: {}, getUi: () => ui, getActiveSpreadsheet: () => qr, getActive: () => qr, flush() {} };
  const painel = { EMBARQUE_nome: d => amb.ctx.EMBARQUE_nome(d), EMBARQUE_enviar: d => amb.ctx.EMBARQUE_enviar(d) };
  const script = new Function('SpreadsheetApp', 'LockService', 'Utilities', 'Session', 'PAINEL', 'Date', CODE + ';return{aoEditar,embarcados_}')(
    app, { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, amb.ctx.Utilities, { getScriptTimeZone: () => 'America/Sao_Paulo' }, painel, amb.ctx.Date);
  let seq = 0;
  const pessoa = (nome, extra) => {
    seq++; const x = Object.assign({ cpf: '000.000.000-' + String(seq).padStart(2, '0'), dest: 'SBGL', tipo: 'MILITAR', posto: 'CAP', dec: new amb.ctx.Date(2026, 11, 16, 12, 0), status: 'PENDENTE', ac: 'C-97' }, extra);
    const lin = sh.getLastRow() + 1;
    sh.getRange(lin, 1, 1, 22).setValues([[false, nome, x.cpf, x.dest, 10, 70, 'MARIA SILVA', 'DEMAIS MOTIVOS', 1, x.ac, x.dec, x.tipo, 'EB', x.posto, '', '', 2, 8, new amb.ctx.Date(2026, 11, 16, 8, seq), x.status, '', '']]);
    return lin;
  };
  const clicar = l => script.aoEditar({ range: sh.getRange(l, 1) });
  const marcar = l => { sh.getRange(l, 1).setValue(true); clicar(l); };
  const nomes = () => { const r = amb.ctx.RELA_linhaRodape_(rel.sh); return rel.sh.getRange(11, 3, r - 11, 1).getValues().map(l => l[0]); };
  const lista = () => sh.getRange(2, 2, Math.max(1, sh.getLastRow() - 1), 1).getValues().map(l => l[0]).filter(Boolean);
  const hist = () => { const h = qr.getSheetByName('Embarcados'); return h ? h.getRange(2, 1, h.getLastRow() - 1, 23).getValues() : []; };
  return { amb, rel, sh, qr, tela, script, pessoa, clicar, marcar, nomes, lista, hist, q: (l, c) => sh.getRange(l, c).getValue() };
}

teste('Marcou e disse SIM: pergunta com nome e voo, escreve todos os campos, sai da lista e vai para Embarcados', () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA'); s.marcar(l);
  igual(s.tela.perguntas, ['VOO C-97 · SBGL · 16/12 às 12:00 / Incluir CP JOAO SILVA neste voo?']);
  igual([3, 6, 7, 8, 9, 12, 13].map(c => s.rel.sh.getRange(11, c).getValue()), ['CP JOAO SILVA', '000.000.000-01', 'SBGL', 10, 70, 'MARIA SILVA', 'DEMAIS MOTIVOS']);
  igual(s.lista(), []); igual([s.hist()[0][1], s.hist()[0][19]], ['JOAO SILVA', 'EMBARCADO']); if (!/linha 11/.test(s.hist()[0][22])) throw new Error(s.hist()[0][22]);
});
teste('Disse NÃO: nada é escrito, a caixa é desmarcada e a pessoa continua na lista', () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA'); s.tela.resposta = 'NAO'; s.marcar(l);
  igual([s.nomes().filter(Boolean), s.lista(), s.q(l, 1), s.hist()], [[], ['JOAO SILVA'], false, []]);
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
teste('CPF que já está na relação não é escrito de novo', () => {
  const s = montar(5); s.rel.sh.set(11, 3, 'CAP JOAO S.'); s.rel.sh.set(11, 6, '00000000001');
  s.marcar(s.pessoa('JOAO SILVA')); igual(s.nomes().filter(Boolean), ['CAP JOAO S.']); igual(s.lista(), []);
});
teste('Três seguidas: cada uma com a sua pergunta, a numeração da lista se ajusta', () => {
  const s = montar(5); s.pessoa('UM'); s.pessoa('DOIS'); s.pessoa('TRES'); s.marcar(2);
  igual(s.lista(), ['DOIS', 'TRES']); igual([s.q(2, 9), s.q(3, 9)], [1, 2]); s.marcar(2); s.marcar(2);
  igual(s.nomes().filter(Boolean), ['CP UM', 'CP DOIS', 'CP TRES']); igual(s.tela.perguntas.length, 3);
});
teste('Inscrição nova entra acima antes do gatilho rodar: vai a pessoa marcada, não a vizinha', () => {
  const s = montar(5), l = s.pessoa('MARCADA'); s.sh.getRange(l, 1).setValue(true);
  s.sh.insertRowsAfter(1, 1); s.sh.getRange(2, 2).setValue('NOVATA'); s.sh.getRange(2, 3).setValue('111');
  s.clicar(l); igual(s.nomes().filter(Boolean), ['CP MARCADA']); igual(s.lista(), ['NOVATA']);
});
teste('Inscrição nova entra enquanto a pergunta está aberta: sai da lista a pessoa certa', () => {
  const s = montar(5), l = s.pessoa('MARCADA');
  s.tela.antes = () => { s.sh.insertRowsAfter(1, 1); s.sh.getRange(2, 2).setValue('NOVATA'); s.sh.getRange(2, 3).setValue('111'); };
  s.marcar(l); igual(s.nomes().filter(Boolean), ['CP MARCADA']); igual(s.lista(), ['NOVATA']);
});
const recusa = (nome, preparar, motivo) => teste(nome, () => {
  const s = montar(5), l = s.pessoa('JOAO SILVA', preparar(s)); s.marcar(l);
  igual(s.nomes().filter(Boolean), [], 'não podia escrever'); igual([s.lista(), s.q(l, 1), s.hist()], [['JOAO SILVA'], false, []], 'continua na lista');
  if (!motivo.test(s.tela.avisos.join())) throw new Error('aviso: ' + s.tela.avisos);
});
recusa('Sem relação para o voo: não escreve, avisa e a pessoa fica', () => ({ dest: 'SBSP' }), /Não achei a relação/);
recusa('Outra aeronave: não escreve', () => ({ ac: 'C-99' }), /Não achei a relação/);
recusa('Outro dia: não escreve', s => ({ dec: new s.amb.ctx.Date(2026, 11, 17, 12, 0) }), /Não achei a relação/);
recusa('Duas relações do mesmo voo: não escolhe', s => { novaRelacao(s.amb, NOME, 5); return {}; }, /mais de uma/);
recusa('Automação geral desligada', s => { s.amb.ctx.AUTOMACAO_desligar(); return {}; }, /desligada/);
recusa('Inscrição cancelada', () => ({ status: 'CANCELADO' }), /CANCELADA/);
recusa('Biblioteca sem os dados do painel: recusa em vez de escrever', s => { delete s.amb.props.DB_ID; return {}; }, /não está certa/);
teste('Voo de vários trechos (BR-GL-GR): o passageiro do último trecho acha a relação', () => {
  const s = montar(5, 'RELA C-97 BR-GL-GR 16.12.26 AS 12H00'); s.marcar(s.pessoa('JOAO SILVA', { dest: 'SBGR' })); igual(s.nomes()[0], 'CP JOAO SILVA');
});
teste('Horário ajustado na agenda (1 h): ainda acha a única relação do voo', () => {
  const s = montar(5, 'RELA C-97 BR-GL 16.12.26 AS 13H00'); s.marcar(s.pessoa('JOAO SILVA')); igual(s.nomes()[0], 'CP JOAO SILVA');
});
teste('A trava é liberada e o painel é avisado de que a relação mudou', () => {
  const s = montar(5); s.marcar(s.pessoa('JOAO SILVA')); igual(s.amb.travas.rela, 0);
  if (!s.amb.props['SUJA_' + s.rel.arq.id]) throw new Error('relação não foi marcada como alterada');
});
teste('Quem já embarcou continua contando para o CPF repetido', () => {
  const s = montar(5); s.marcar(s.pessoa('JOAO SILVA')); igual(s.script.embarcados_()[0][1], '000.000.000-01');
});
console.log('\n' + ok + ' teste(s) ok, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
