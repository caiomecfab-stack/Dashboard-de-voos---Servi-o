// Testes da lista de espera. Rodar: node lista-de-espera/teste.js [caminho/Code.gs]
const fs = require('fs'), path = require('path'), assert = require('assert');
const arq = process.argv[2] || path.join(__dirname, 'Code.gs');

function planilha() {                         // aba Respostas em memória: g[linha][coluna], começando em 0
  const g = [Array(22).fill('')];
  const nova = () => Array(22).fill('');
  const vazia = r => r.every((x, i) => i === 0 || x === '');
  const sh = {
    g,
    getMaxColumns: () => 26,
    getMaxRows: () => 1000, fundo: {}, borda: [],
    getLastColumn: () => g[0][22] ? 23 : 22,
    getLastRow() { let n = g.length; while (n > 1 && vazia(g[n - 1])) n--; return n; },
    insertRowBefore(l) { g.splice(l - 1, 0, nova()); },
    deleteRow(l) { g.splice(l - 1, 1); },
    getRange(l, c, nl = 1, nc = 1) {
      while (g.length < l + nl - 1) g.push(nova());
      const rg = {
        getValues: () => g.slice(l - 1, l - 1 + nl).map(r => r.slice(c - 1, c - 1 + nc)),
        getValue: () => g[l - 1][c - 1],
        setValues(v) { assert.strictEqual(v.length, nl); v.forEach((r, i) => { assert.strictEqual(r.length, nc); r.forEach((x, j) => g[l - 1 + i][c - 1 + j] = x); }); return rg; },
        setFormula(f) { g[l - 1][c - 1] = f; return rg; },
        setFormulas(v) { return rg.setValues(v); },
        setValue(x) { g[l - 1][c - 1] = x; return rg; },
        setNumberFormat(x) { sh.fmt = sh.fmt || {}; for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) sh.fmt[(l + i) + ',' + (c + j)] = x; return rg; },
        setBackground(x) { for (let i = 0; i < nl; i++) delete sh.fundo[l + i]; return rg; },
        setBackgrounds(m) { assert.strictEqual(m.length, nl); m.forEach((x, i) => { sh.fundo[l + i] = x[0]; }); return rg; },
        setBorder(topo) { if (topo === false) sh.borda.length = 0; else sh.borda.push(l); return rg; },
        insertCheckboxes() { if (g[l - 1][c - 1] === '') g[l - 1][c - 1] = false; return rg; },
        sort(crit) {
          const k = x => x instanceof Date ? x.getTime() : x;
          const bloco = g.slice(l - 1, l - 1 + nl).sort((a, b) => {
            if (!a[1] || !b[1]) return (!a[1]) - (!b[1]);
            for (const s of crit) { const x = k(a[s.column - 1]), y = k(b[s.column - 1]); if (x !== y) return x < y ? -1 : 1; }
            return 0;
          });
          g.splice(l - 1, nl, ...bloco); return rg;
        }
      };
      return rg;
    }
  };
  return sh;
}

function sistema() {
  const sh = planilha();
  let relogio = Date.UTC(2026, 11, 24, 8);
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(relogio += 1000); } }
  const env = {
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { BorderStyle: {}, getActiveSpreadsheet: () => ({ getSheetByName: n => n === 'Embarcados' ? null : sh }), getActive: () => ({ toast() {} }), getUi: () => ({ alert() {} }), flush() {} },
    Utilities: { formatDate: () => '24/12/2026 às 08:00' },
    Session: { getScriptTimeZone: () => 'America/Sao_Paulo' },
    Date: D
  };
  const voos = ['C-99', 'KC-30'].map((a, i) => ({ k: a, aeronave: a, destino: 'SBGR - GUARULHOS - SP', dec: Date.UTC(2026, 11, 24, 18 - i) }));
  const api = new Function(...Object.keys(env), 'voosDoDia', fs.readFileSync(arq, 'utf8') +
    ';return{enviarInscricao,reordenarInscricoes,excluirPorChave_,base,opcoes,POSTOS,segundos}')(...Object.values(env), () => voos);
  return { sh, api };
}

let seq = 100000000;
function cpf() { const d = String(++seq).split('').map(Number); for (const t of [9, 10]) d.push(d.reduce((s, x, k) => s + x * (t + 1 - k), 0) * 10 % 11 % 10); return d.join(''); }
const letras = n => String(n).split('').map(c => 'ABCDEFGHIJ'[c]).join('');
function inscrever(s, nome, extra) {
  const d = Object.assign({ nome: nome + ' TESTE', cpf: cpf(), peso: '70', resp: 'RESPONSAVEL TESTE', vooId: 'C-99', ciente: 'SIM', tipo: 'MILITAR', sit: 'ATIVA', motivo: 'DEMAIS MOTIVOS', par: 'ESPOSA' }, extra);
  const r = s.api.enviarInscricao(d); assert.ok(r.ok, nome + ': ' + r.msg);
}
const linhas = s => s.sh.g.slice(1).filter(r => r[1]);
const nomes = s => linhas(s).map(r => r[1].replace(' TESTE', ''));
const mil = (forca, posto, x) => Object.assign({ forca, posto }, x);

let ok = 0, falhas = 0;
function teste(t, f) { try { f(); ok++; console.log('  ok  ', t); } catch (e) { falhas++; console.log('  FALHA', t, '\n        ', e.message.split('\n').slice(0, 6).join('\n         ')); } }

teste('Prioridade 10: capitão do Exército antes de 3º sargento da Marinha', () => {
  const s = sistema(); inscrever(s, 'SGT MARINHA', mil('MB', '3SG')); inscrever(s, 'CAP EXERCITO', mil('EB', 'CAP'));
  assert.deepStrictEqual(nomes(s), ['CAP EXERCITO', 'SGT MARINHA']);
});
teste('Prioridade 10: tenente antes de suboficial, de forças diferentes', () => {
  const s = sistema(); inscrever(s, 'SUBOFICIAL', mil('MB', 'SO')); inscrever(s, 'TENENTE', mil('EB', '2º TEN'));
  assert.deepStrictEqual(nomes(s), ['TENENTE', 'SUBOFICIAL']);
});
teste('Capitão de corveta (major) antes de capitão do Exército', () => {
  const s = sistema(); inscrever(s, 'CAP EB', mil('EB', 'CAP')); inscrever(s, 'CC MB', mil('MB', 'CC'));
  assert.deepStrictEqual(nomes(s), ['CC MB', 'CAP EB']);
});
teste('Posto equivalente: vale quem se inscreveu primeiro', () => {
  const s = sistema(); inscrever(s, 'CAP EB', mil('EB', 'CAP')); inscrever(s, 'CT MB', mil('MB', 'CT'));
  assert.deepStrictEqual(nomes(s), ['CAP EB', 'CT MB']);
});
teste('Dependente de sargento da FAB antes de capitão do Exército', () => {
  const s = sistema(); inscrever(s, 'CAP EB', mil('EB', 'CAP'));
  inscrever(s, 'ESPOSA SGT FAB', mil('FAB', '2S', { tipo: 'DEPENDENTE DE MILITAR', par: 'ESPOSA', acomp: 'NÃO', motivo: 'PARTICULAR' }));
  assert.deepStrictEqual(nomes(s), ['ESPOSA SGT FAB', 'CAP EB']);
});
teste('Dependente de servidor sem o servidor (12): depois de Marinha/Exército, antes da 13', () => {
  const s = sistema(); inscrever(s, 'CIDADAO', { tipo: 'CIVIL', cat: 'DEMAIS CIDADÃOS' });
  inscrever(s, 'DEP SERVIDOR', { tipo: 'CIVIL', cat: 'DEPENDENTE DE SERVIDOR CIVIL DO COMAER', motivo: 'SEM O SERVIDOR' });
  inscrever(s, 'MN MARINHA', mil('MB', 'MN'));
  assert.deepStrictEqual(nomes(s), ['MN MARINHA', 'DEP SERVIDOR', 'CIDADAO']);
});
teste('Cada voo em um bloco, o que decola antes primeiro', () => {
  const s = sistema(); inscrever(s, 'A', mil('EB', 'CB')); inscrever(s, 'B', mil('EB', 'CEL', { vooId: 'KC-30' }));
  inscrever(s, 'C', mil('EB', 'CEL')); inscrever(s, 'D', mil('EB', 'CB', { vooId: 'KC-30' }));
  assert.deepStrictEqual(nomes(s), ['B', 'D', 'C', 'A']);
  assert.deepStrictEqual(linhas(s).map(r => r[8]), [1, 2, 1, 2]);
  const b = linhas(s)[0]; s.api.excluirPorChave_([b[2] + '|' + s.api.segundos(b[18])]);
  assert.deepStrictEqual(linhas(s).map(r => r[8]), [1, 1, 2]);
});
teste('Reordenar corrige inscrições antigas (números antigos gravados e fora de ordem)', () => {
  const s = sistema(); inscrever(s, 'SGT MARINHA', mil('MB', '3SG')); inscrever(s, 'CAP EXERCITO', mil('EB', 'CAP'));
  const g = s.sh.g; [g[1], g[2]] = [g[2], g[1]]; [g[1], g[2]] = [g[2], g[1]];
  const sgt = g.find(r => String(r[1]).startsWith('SGT')), cap = g.find(r => String(r[1]).startsWith('CAP'));
  sgt[16] = 2; sgt[17] = 14; cap[16] = 3; cap[17] = 7; g.splice(1, 2, sgt, cap);   // como o código antigo gravou
  s.api.reordenarInscricoes();
  assert.deepStrictEqual(nomes(s), ['CAP EXERCITO', 'SGT MARINHA']);
});
teste('Prioridade 4 posta à mão vai para o lugar certo ao reordenar', () => {
  const s = sistema(); inscrever(s, 'MILITAR FAB', mil('FAB', 'CB')); inscrever(s, 'ESPECIAL', mil('EB', 'CB'));
  linhas(s).find(r => r[1].startsWith('ESPECIAL'))[4] = '4'; s.api.reordenarInscricoes();
  assert.deepStrictEqual(nomes(s), ['ESPECIAL', 'MILITAR FAB']);
});
teste('CPF repetido no mesmo voo continua recusado; excluir remove só a marcada', () => {
  const s = sistema(), c = cpf(); inscrever(s, 'UM', mil('EB', 'CAP', { cpf: c })); inscrever(s, 'DOIS', mil('EB', 'CB'));
  const r = s.api.enviarInscricao({ nome: 'UM TESTE', cpf: c, peso: '70', resp: 'RESPONSAVEL TESTE', vooId: 'C-99', ciente: 'SIM', tipo: 'MILITAR', forca: 'EB', posto: 'CAP', motivo: 'DEMAIS MOTIVOS' });
  assert.ok(!r.ok);
  const um = linhas(s)[0]; s.api.excluirPorChave_([um[2] + '|' + s.api.segundos(um[18])]);
  assert.deepStrictEqual(nomes(s), ['DOIS']);
});

teste('Dependente: pergunta do acompanhamento é obrigatória, define a prioridade e o texto do motivo', () => {
  const s = sistema();
  const dep = (forca, posto, motivo, acomp) => s.api.enviarInscricao({ nome: 'DEP TESTE', cpf: cpf(), peso: '60', resp: 'RESPONSAVEL TESTE', vooId: 'C-99', ciente: 'SIM', tipo: 'DEPENDENTE DE MILITAR', forca, posto, par: 'FILHA', motivo, acomp });
  assert.ok(!dep('FAB', '2S', 'PARTICULAR', '').ok, 'aceitou sem responder');
  assert.ok(!dep('FAB', '2S', 'SEM O MILITAR', 'NÃO').ok, 'aceitou motivo antigo');
  const casos = [['FAB', '2S', 'FÉRIAS', 'SIM', 6, 'FÉRIAS - ACOMP. MILITAR'], ['FAB', '2S', 'FÉRIAS', 'NÃO', 7, 'FÉRIAS'],
    ['MB', 'CC', 'PARTICULAR', 'SIM', 10, 'ACOMPANHANDO O MILITAR'], ['EB', 'CAP', 'PARTICULAR', 'NÃO', 13, 'PARTICULAR'],
    ['FORÇAS AUXILIARES', 'CB', 'PARTICULAR', 'SIM', 11, 'ACOMPANHANDO O MILITAR']];
  for (const [f, p, m, a, pri, texto] of casos) {
    const antes = linhas(s).length, r = dep(f, p, m, a); assert.ok(r.ok, f + ' ' + m + ': ' + r.msg); assert.ok(r.registrado !== undefined);
    assert.strictEqual(linhas(s).length, antes + 1);
    assert.ok(linhas(s).some(l => l[4] === pri && l[7] === texto), f + ' ' + m + ' ' + a);
  }
});

teste('Responsável: nada é recusado por causa de posto ou quantidade de nomes; só o vazio', () => {
  const s = sistema();
  const tentar = resp => s.api.enviarInscricao({ nome: 'PAX TESTE', cpf: cpf(), peso: '70', resp, vooId: 'C-99', ciente: 'SIM', tipo: 'MILITAR', forca: 'EB', posto: 'CB', motivo: 'DEMAIS MOTIVOS' });
  for (const resp of ['Cel Av João Silva', 'SO BMA Carlos Lima', 'Capitão de Corveta João Silva', 'Maria Aparecida da Silva', 'Cap/Av João, Silva', 'X'.repeat(70)]) {
    const r = tentar(resp); assert.ok(r.ok, resp + ': ' + r.msg);
  }
  assert.ok(linhas(s).every(r => r[6].length <= 40 && !/[\/,]/.test(r[6])), 'limpeza e tamanho');
  for (const resp of ['', '   ', '///']) assert.ok(!tentar(resp).ok, 'aceitou vazio');
});

teste('Cada voo com a sua cor e uma linha grossa na troca; a cor se mantém quando o primeiro voo esvazia', () => {
  const s = sistema(); inscrever(s, 'A', mil('EB', 'CB')); inscrever(s, 'B', mil('EB', 'CEL', { vooId: 'KC-30' })); inscrever(s, 'C', mil('EB', 'CEL'));
  assert.deepStrictEqual([s.sh.fundo[2], s.sh.fundo[3], s.sh.fundo[4], s.sh.borda], ['#d6e6ff', '#d9f2df', '#d9f2df', [3]]);
  const b = linhas(s)[0]; s.api.excluirPorChave_([b[2] + '|' + s.api.segundos(b[18])]);
  assert.deepStrictEqual([s.sh.fundo[2], s.sh.fundo[3], s.sh.fundo[4], s.sh.borda], ['#d9f2df', '#d9f2df', undefined, []]);
});

// Carga: 40 rodadas de 80 inscrições sorteadas. Confere a regra em cada par de linhas vizinhas.
teste('3.200 inscrições sorteadas, em 2 voos: a ordem da regra nunca é quebrada', () => {
  const ESC = { 'MAR AR': 1, 'TEN BRIG': 2, AE: 2, 'GEN EX': 2, 'MAJ BRIG': 3, VA: 3, 'GEN DIV': 3, BRIG: 4, CA: 4, 'GEN BDA': 4, CEL: 5, CMG: 5, TC: 6, CF: 6, MAJ: 7, CC: 7, CAP: 8, CT: 8, '1T': 9, '1º TEN': 9, '2T': 10, '2º TEN': 10, TEN: 10, ASP: 11, GM: 11, SO: 12, ST: 12, '1S': 13, '1SG': 13, '1º SGT': 13, '2S': 14, '2SG': 14, '2º SGT': 14, '3S': 15, '3SG': 15, '3º SGT': 15, SGT: 15, CB: 16, SD: 17, MN: 17 };
  let semente = 7; const sorte = a => a[(semente = (semente * 48271) % 2147483647) % a.length];
  for (let rodada = 0; rodada < 40; rodada++) {
    const s = sistema();
    for (let i = 0; i < 80; i++) {
      const tipo = sorte(['MILITAR', 'MILITAR', 'DEPENDENTE DE MILITAR', 'CIVIL', 'FORÇAS AUXILIARES']);
      const d = { tipo, vooId: sorte(['C-99', 'KC-30']) };
      if (tipo === 'CIVIL') d.cat = sorte(['SERVIDOR CIVIL DO COMAER', 'DEPENDENTE DE SERVIDOR CIVIL DO COMAER', 'DEMAIS CIDADÃOS']);
      else {
        if (tipo === 'FORÇAS AUXILIARES') { d.cat = 'POLÍCIA MILITAR'; d.forca = 'FORÇAS AUXILIARES'; }
        else d.forca = sorte(tipo === 'MILITAR' ? ['FAB', 'MB', 'EB'] : ['FAB', 'MB', 'EB', 'FORÇAS AUXILIARES']);
        d.posto = sorte(s.api.POSTOS[d.forca].filter(p => p !== 'NÃO SE APLICA'));
        if (tipo === 'MILITAR' && d.forca === 'FAB') d.sit = sorte(['ATIVA', 'VETERANO']);
      }
      if (tipo === 'DEPENDENTE DE MILITAR') { d.par = 'FILHO'; d.acomp = sorte(['SIM', 'NÃO']); }
      d.motivo = sorte(s.api.opcoes(d)).l;
      inscrever(s, 'P ' + letras(i), d);
      if (i === 40 && rodada % 2) s.api.reordenarInscricoes();
    }
    const ch = r => [r[10].getTime(), r[9], Number(r[4]), r[12] === 'FAB' || (r[12] === 'CIVIL' && r[4] !== 13) ? 1 : 2, ESC[r[13]] || 99, r[18].getTime()];
    const l = linhas(s); assert.strictEqual(l.length, 80);
    for (let i = 1; i < l.length; i++) {
      const a = ch(l[i - 1]), b = ch(l[i]), k = a.findIndex((x, j) => x !== b[j]);
      assert.ok(k < 0 || a[k] < b[k], 'rodada ' + rodada + ' linha ' + (i + 2) + ': ' + JSON.stringify([a, b]));
    }
    const porVoo = {}; l.forEach(r => assert.strictEqual(r[8], porVoo[r[9]] = (porVoo[r[9]] || 0) + 1));
    const antes = JSON.stringify(nomes(s)); s.api.reordenarInscricoes();
    assert.strictEqual(JSON.stringify(nomes(s)), antes, 'reordenar mudou uma lista que já estava certa');
  }
});

// CPF válido que começa com 0 (o caso que perdia o zero e os pontos)
function cpfComZero() { const b = '012345678'.split('').map(Number); for (let t = 9; t < 11; t++) { let s2 = 0; for (let k = 0; k < t; k++) s2 += b[k] * (t + 1 - k); b.push((s2 * 10) % 11 % 10); } return b.join(''); }
teste('CPF na aba Respostas: sempre 000.000.000-00, gravado como TEXTO (não perde o zero da frente)', () => {
  const s = sistema(), c = cpfComZero(); inscrever(s, 'UM', mil('EB', 'CAP', { cpf: c }));
  const lin = linhas(s).findIndex(r => r[1].startsWith('UM')) + 2;
  assert.strictEqual(linhas(s)[lin - 2][2], c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'));
  assert.strictEqual(s.sh.fmt[lin + ',3'], '@');
});
teste('CPF que já ficou só com números (sem o zero) na planilha ainda conta como repetido', () => {
  const s = sistema(), c = cpfComZero(); inscrever(s, 'UM', mil('EB', 'CAP', { cpf: c }));
  linhas(s).find(r => r[1].startsWith('UM'))[2] = Number(c);     // como o Sheets deixava: número, sem o 0
  const r = s.api.enviarInscricao({ nome: 'UM TESTE', cpf: c, peso: '70', resp: 'RESPONSAVEL TESTE', vooId: 'C-99', ciente: 'SIM', tipo: 'MILITAR', forca: 'EB', posto: 'CAP', motivo: 'DEMAIS MOTIVOS' });
  assert.ok(!r.ok, 'deveria recusar o CPF repetido');
});
console.log('\n' + ok + ' teste(s) ok, ' + falhas + ' falha(s).');
process.exit(falhas ? 1 : 0);
