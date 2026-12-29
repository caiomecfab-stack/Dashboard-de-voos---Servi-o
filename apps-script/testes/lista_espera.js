// Testes da caixa EMBARCAR (50_LISTA_ESPERA.gs) no simulador. Rodar: node apps-script/testes/lista_espera.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { novoAmbiente, novaRelacao, RealDate } = require('./simulador');
let ok = 0, falhas = 0;
function teste(nome, fn) { try { fn(); ok++; console.log('  ✔ ' + nome); } catch (e) { falhas++; console.log('  ✘ ' + nome + '\n      ' + e.stack.split('\n').slice(0, 5).join('\n      ')); } }
function verdade(x, m) { if (!x) throw new Error(m || 'falso'); }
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

// ======================= LINHAS OCULTAS, LINHA DE TOTAL E CPF COM MÁSCARA =======================
const MASCARA = '000"."000"."000"-"00';
// Relação como a do PCAN: visíveis 11..(10+vis), bloco oculto, linha de total (soma do PAX até o fim do bloco), CHEFE DO PCAN.
function montarReal(vis, ocul, op) {
  op = op || {};
  const total = op.semTotal ? 0 : 1, s = montar(vis + ocul + total), sh = s.rel.sh;
  const ult = 10 + vis + ocul;                                   // última linha antes da de total
  if (ocul) sh.hideRows(11 + vis, ocul);
  if (op.mascara !== false) sh.getRange(11, 6, vis + ocul, 1).setNumberFormat(MASCARA);
  if (op.textoCpf) sh.getRange(11, 6, vis + ocul, 1).setNumberFormat('@');
  if (total) { sh.set(ult + 1, 9, 0); sh.f[sh.k(ult + 1, 9)] = '=SUM(I11:I' + ult + ')'; sh.fundo[sh.k(ult + 1, 3)] = '#cccccc'; }
  for (let i = 0; i < (op.cheias || 0); i++) { sh.set(11 + i, 3, 'PAX ' + (i + 1)); sh.set(11 + i, 6, 10000000000 + i); }
  return s;
}
const linhaDe = (sh, nome) => { for (let r = 11; r <= sh.getMaxRows(); r++) if (sh.get(r, 3) === nome) return r; return 0; };
const quantas = (sh, nome) => { let n = 0; for (let r = 11; r <= sh.getMaxRows(); r++) if (sh.get(r, 3) === nome) n++; return n; };
const ocultas = sh => Object.keys(sh.linOculta).map(Number).sort((a, b) => a - b);
const linhaTotal = sh => { for (let r = 11; r <= sh.getMaxRows(); r++) if (sh.f[sh.k(r, 9)]) return r; return 0; };

teste('Visíveis com vaga: vai para a primeira linha VISÍVEL vazia, nunca para a oculta', () => {
  const s = montarReal(10, 9, { cheias: 4 }); s.marcar(s.pessoa('JOAO SILVA'));
  igual(linhaDe(s.rel.sh, 'CP JOAO SILVA'), 15); igual(ocultas(s.rel.sh), [21, 22, 23, 24, 25, 26, 27, 28, 29]);
});
teste('O caso de hoje: visíveis todas cheias e bloco oculto vazio → linha nova ACIMA do bloco oculto, visível', () => {
  const s = montarReal(10, 9, { cheias: 10 }), sh = s.rel.sh; s.marcar(s.pessoa('JOAO SILVA'));
  const l = linhaDe(sh, 'CP JOAO SILVA');
  igual(l, 21, 'logo depois da última visível'); igual(sh.isRowHiddenByUser(l), false, 'a linha nova aparece');
  igual(ocultas(sh), [22, 23, 24, 25, 26, 27, 28, 29, 30], 'o bloco oculto continua oculto (desceu 1)');
  for (let r = 22; r <= 30; r++) igual(sh.get(r, 3), '', 'ninguém escrito nas ocultas');
  igual(sh.f[sh.k(31, 9)], '=SUM(I11:I30)', 'o total passa a contar a linha nova');
  igual(sh.get(32, 2), 'CHEFE DO PCAN:', 'rodapé desceu'); igual(s.lista(), [], 'saiu da lista de espera');
  for (let i = 1; i <= 10; i++) igual(sh.get(10 + i, 3), 'PAX ' + i, 'ninguém perdido');
});
teste('A linha nova copia o formato da linha de cima (cor e máscara do CPF)', () => {
  const s = montarReal(10, 9, { cheias: 10 }), sh = s.rel.sh; sh.fundo[sh.k(20, 3)] = '#eeeeee';
  s.marcar(s.pessoa('JOAO SILVA')); igual(sh.fmt[sh.k(21, 6)], MASCARA);
});
teste('Linha de total nunca é usada como "vazia" (relação sem bloco oculto)', () => {
  const s = montarReal(10, 0, { cheias: 9 }), sh = s.rel.sh; s.marcar(s.pessoa('JOAO SILVA'));
  igual(linhaDe(sh, 'CP JOAO SILVA'), 20); igual(sh.get(21, 3), ''); igual(sh.f[sh.k(21, 9)], '=SUM(I11:I20)');
});
teste('Sem bloco oculto e lista cheia: linha nova dentro da lista, o total continua contando todos', () => {
  const s = montarReal(10, 0, { cheias: 10 }), sh = s.rel.sh; s.marcar(s.pessoa('JOAO SILVA'));
  const l = linhaDe(sh, 'CP JOAO SILVA'); verdade(l >= 11 && l <= 21, 'dentro da lista: ' + l);
  igual(sh.f[sh.k(22, 9)], '=SUM(I11:I21)'); igual(sh.get(23, 2), 'CHEFE DO PCAN:');
});
teste('Linha oculta no meio da lista também não é usada', () => {
  const s = montarReal(10, 9, { cheias: 2 }), sh = s.rel.sh; sh.hideRows(13, 1);
  s.marcar(s.pessoa('JOAO SILVA')); igual(linhaDe(sh, 'CP JOAO SILVA'), 14);
});
teste('SITUAÇÃO da linha nova recebe a mesma lista suspensa das outras', () => {
  const s = montarReal(10, 9, { cheias: 2 }), sh = s.rel.sh;
  const col = 15; sh.set(9, col, 'SITUAÇÃO');
  sh._dv = { ['11,' + col]: 'lista' };
  s.marcar(s.pessoa('JOAO SILVA')); igual(sh._dv[linhaDe(sh, 'CP JOAO SILVA') + ',' + col], 'lista');
});
teste('Motivo longo vai curto para a relação; dependente sem o militar vira PARTICULAR', () => {
  const vm2 = {}; vm.createContext(vm2); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '50_LISTA_ESPERA.gs'), 'utf8') + ';this.f=LE_motivo_', vm2);
  igual(['SEM O MILITAR', 'SEM O MILITAR (SEM PRIORIDADE ESPECÍFICA NA ICA)', 'A SERVIÇO (SOLICITAÇÃO DO CMT DA OM)', 'CONSULTA OU TRATAMENTO MÉDICO EM OUTRA LOCALIDADE', 'FÉRIAS'].map(vm2.f),
    ['PARTICULAR', 'PARTICULAR', 'A SERVIÇO', 'TRATAMENTO MÉDICO', 'FÉRIAS']);
});
teste('Rapidez: com vaga visível, quase não pergunta se as linhas estão ocultas', () => {
  const s = montarReal(30, 80, { cheias: 10 }), sh = s.rel.sh; let n = 0; const f = sh.isRowHiddenByUser.bind(sh);
  sh.isRowHiddenByUser = r => { n++; return f(r); };
  s.marcar(s.pessoa('JOAO SILVA')); igual(linhaDe(sh, 'CP JOAO SILVA'), 21); verdade(n <= 2, 'perguntou ' + n + ' vezes');
});
teste('CPF que já está numa linha oculta: não escreve de novo', () => {
  const s = montarReal(10, 9, { cheias: 3 }), sh = s.rel.sh; sh.set(25, 3, 'CP JOAO S.'); sh.set(25, 6, 12345678901);
  s.marcar(s.pessoa('JOAO SILVA', { cpf: '123.456.789-01' })); igual(quantas(sh, 'CP JOAO SILVA'), 0); igual(s.lista(), []);
});
teste('Todas as linhas da lista ocultas: não escreve e avisa', () => {
  const s = montarReal(0, 9), sh = s.rel.sh, l = s.pessoa('JOAO SILVA'); s.marcar(l);
  igual(quantas(sh, 'CP JOAO SILVA'), 0); igual(s.lista(), ['JOAO SILVA']); verdade(/linha visível/.test(s.tela.avisos.join()), s.tela.avisos.join());
});
teste('Cinco seguidas com a lista cheia: todas visíveis, em ordem, acima do bloco oculto; total conta todas', () => {
  const s = montarReal(10, 9, { cheias: 10 }), sh = s.rel.sh;
  const nomes = ['A', 'B', 'C', 'D', 'E']; nomes.forEach(n => s.pessoa(n)); nomes.forEach(() => s.marcar(2));
  igual(nomes.map(n => linhaDe(sh, 'CP ' + n)), [21, 22, 23, 24, 25]);
  nomes.forEach(n => igual(sh.isRowHiddenByUser(linhaDe(sh, 'CP ' + n)), false));
  igual(ocultas(sh), [26, 27, 28, 29, 30, 31, 32, 33, 34]); igual(sh.f[sh.k(35, 9)], '=SUM(I11:I34)');
});
teste('CPF: relação com máscara → grava NÚMERO e aparece 000.000.000-00', () => {
  const s = montarReal(10, 9); s.marcar(s.pessoa('JOAO SILVA', { cpf: '123.456.789-01' }));
  const sh = s.rel.sh; igual(sh.get(11, 6), 12345678901); igual(sh.getRange(11, 6).getDisplayValue(), '123.456.789-01');
});
teste('CPF que começa com 0 e chegou da lista de espera só com números (perdeu o zero): aparece 012.345.678-90', () => {
  const s = montarReal(10, 9); s.marcar(s.pessoa('JOAO SILVA', { cpf: 1234567890 }));
  igual(s.rel.sh.getRange(11, 6).getDisplayValue(), '012.345.678-90');
});
teste('CPF só com números (string com 11 dígitos): aparece formatado', () => {
  const s = montarReal(10, 9); s.marcar(s.pessoa('JOAO SILVA', { cpf: '12345678901' }));
  igual(s.rel.sh.getRange(11, 6).getDisplayValue(), '123.456.789-01');
});
teste('CPF: relação com coluna em TEXTO → grava 000.000.000-00 como texto', () => {
  const s = montarReal(10, 9, { textoCpf: true }); s.marcar(s.pessoa('JOAO SILVA', { cpf: 1234567890 }));
  igual(s.rel.sh.get(11, 6), '012.345.678-90'); igual(s.rel.sh.fmt[s.rel.sh.k(11, 6)], '@');
});
teste('CPF: célula sem formato, mas as outras linhas com máscara → usa a mesma máscara', () => {
  const s = montarReal(10, 9), sh = s.rel.sh; delete sh.fmt[sh.k(11, 6)];
  s.marcar(s.pessoa('JOAO SILVA', { cpf: '123.456.789-01' })); igual(sh.fmt[sh.k(11, 6)], MASCARA); igual(sh.getRange(11, 6).getDisplayValue(), '123.456.789-01');
});
teste('CPF: relação sem formato nenhum → texto 000.000.000-00', () => {
  const s = montarReal(10, 9, { mascara: false }); s.marcar(s.pessoa('JOAO SILVA', { cpf: '12345678901' }));
  igual(s.rel.sh.get(11, 6), '123.456.789-01');
});
teste('CPF já na relação com máscara (número) e na lista de espera só com números: reconhece, não duplica', () => {
  const s = montarReal(10, 9), sh = s.rel.sh; sh.set(11, 3, 'CP JOAO S.'); sh.set(11, 6, 1234567890);
  s.marcar(s.pessoa('JOAO SILVA', { cpf: '01234567890' })); igual(quantas(sh, 'CP JOAO SILVA'), 0);
});
teste('Documento que não é CPF (outra quantidade de dígitos): vai como veio, sem inventar zeros', () => {
  const s = montarReal(10, 9); s.marcar(s.pessoa('JOHN DOE', { cpf: 'AB123456' }));
  igual(s.rel.sh.get(11, 6), 'AB123456');
});
teste('Embarcados: CPF guardado só com números vira 000.000.000-00', () => {
  const s = montarReal(10, 9); s.marcar(s.pessoa('JOAO SILVA', { cpf: 1234567890 })); igual(s.hist()[0][2], '012.345.678-90');
});
teste('Estresse: 400 relações sorteadas (visíveis, ocultas, cheias, total ou não, ocultas no meio)', () => {
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let t = 0; t < 400; t++) {
    const vis = 1 + rnd(15), ocul = rnd(10), cheias = rnd(vis + 1), semTotal = rnd(4) === 0;
    const s = montarReal(vis, ocul, { cheias, semTotal }), sh = s.rel.sh;
    if (vis > 3 && rnd(3) === 0) sh.hideRows(11 + rnd(vis), 1);            // às vezes uma oculta no meio
    const antes = []; for (let r = 11; r <= sh.getMaxRows(); r++) if (sh.get(r, 3)) antes.push(sh.get(r, 3));
    const ocAntes = ocultas(sh).length, cpf = String(10000000000 + t + 500);
    s.marcar(s.pessoa('PESSOA ' + t, { cpf }));
    const l = linhaDe(sh, 'CP PESSOA ' + t), ctx = ' [caso ' + t + ': vis ' + vis + ', ocul ' + ocul + ', cheias ' + cheias + (semTotal ? ', sem total' : '') + ']';
    if (!l) { verdade(s.tela.avisos.length > 0, 'não escreveu e não avisou' + ctx); continue; }
    igual(quantas(sh, 'CP PESSOA ' + t), 1, 'escrito uma vez' + ctx);
    igual(sh.isRowHiddenByUser(l), false, 'linha escrita visível' + ctx);
    igual(sh.f[sh.k(l, 9)] || '', '', 'não escreveu na linha de total' + ctx);
    let rod = 0; for (let r = 11; r <= sh.getMaxRows(); r++) if (sh.get(r, 2) === 'CHEFE DO PCAN:') rod = r;
    verdade(l < rod, 'acima do CHEFE DO PCAN' + ctx);
    const lt = linhaTotal(sh);
    if (lt) { verdade(l < lt, 'acima da linha de total' + ctx); const m = sh.f[sh.k(lt, 9)].match(/I(\d+):I(\d+)/); verdade(l >= +m[1] && l <= +m[2], 'o total conta a linha nova ' + sh.f[sh.k(lt, 9)] + ' l=' + l + ctx); }
    igual(ocultas(sh).length, ocAntes, 'quantidade de ocultas igual' + ctx);
    antes.forEach(n => igual(quantas(sh, n), 1, 'não perdeu ' + n + ctx));
    igual(sh.getRange(l, 6).getDisplayValue(), cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'), 'CPF formatado' + ctx);
  }
});
console.log('\n' + ok + ' teste(s) ok, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
