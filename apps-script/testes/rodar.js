/**
 * Testes do PCAN-BR (servidor + painel + planilha), sem o Google.
 *   node apps-script/testes/rodar.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { novoAmbiente, novaRelacao, T, RealDate } = require('./simulador');

let ok = 0, falhas = 0;
function teste(nome, fn) {
  return Promise.resolve().then(fn).then(() => { ok++; console.log('  ✔ ' + nome); })
    .catch(e => { falhas++; console.log('  ✘ ' + nome + '\n      ' + (e && e.stack || e).split('\n').slice(0, 4).join('\n      ')); });
}
function igual(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || 'diferente') + ': ' + x + ' ≠ ' + y); }
function verdade(c, msg) { if (!c) throw new Error(msg || 'falhou'); }

// ---------------------------------------------------------------- servidor: atalhos
const post = (amb, body) => JSON.parse(amb.ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
const get = (amb, p) => JSON.parse(amb.ctx.doGet({ parameter: p || {} }).getContent());
const gravar = (amb, por, regs) => post(amb, { v: 2, por, regs });
function base(amb, nPax) {
  const regs = [{ c: 'voos', id: 'v1', novo: true, s: { date: '2026-12-16', ac: 'C-97', ori: 'SBBR', dest: 'SBGL', st: 'aberto', ck: '' } }];
  for (let i = 0; i < nPax; i++) regs.push({ c: 'pax', id: 'p' + i, novo: true, s: { vid: 'v1', nome: 'PASSAGEIRO ' + i, posto: '', forca: 'FAB', cpf: '', wp: '', wb: '', bg: '', st: 'fila', ck: '', op: '' } });
  const r = gravar(amb, 'ADM', regs);
  verdade(r.ok, 'base: ' + r.erro);
  return r;
}
const rec = (amb, c, id) => amb.ctx.BANCO_esquecer_() || amb.ctx.BANCO_mapa_(c)[id];

// ---------------------------------------------------------------- painel: carrega o código de sincronização do index.html
const HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8').replace(/\r/g, '');
function trecho(a, b) { const i = HTML.indexOf(a); const j = HTML.indexOf(b, i); if (i < 0 || j < 0) throw new Error('trecho não achado: ' + a); return HTML.slice(i, j + b.length); }
const COD_H = HTML.split('\n').find(l => l.startsWith('const H=s=>{'));
const COD_SYNC = trecho("function save(){try{localStorage", "if(ch){softRender();stat()}});");

function novoPainel(amb, nome, dev) {
  const guardado = {};
  const ctx = {
    S: { voos: [], pax: [], users: [], postos: [], pris: [], acs: [], logs: [], cfg: { url: 'https://script/exec', dev: dev || '' } },
    TV: false, V: 'voos', console,
    $: () => ({ className: '', textContent: '', set innerHTML(x) {} }),
    document: { activeElement: null, querySelectorAll: () => [], addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {}, appendChild() {}, remove() {} }), body: { appendChild() {} } },
    addEventListener() {}, setInterval() {}, setTimeout() {}, clearTimeout() {}, scrollTo() {}, scrollY: 0,
    render() {}, softRender() {}, stat() {}, U: () => ({ n: nome, l: 'adm' }), opN: () => nome, hNome: p => p.nome, hVoo: v => v.id,
    localStorage: { getItem: k => guardado[k] || null, setItem: (k, v) => { guardado[k] = v; } },
    navigator: { onLine: true }, avisos: [],
    fetch: async (url, op) => {
      await null;
      let out;
      if (op && op.method === 'POST') out = amb.ctx.doPost({ postData: { contents: op.body } });
      else { const q = {}; new URL(url).searchParams.forEach((v, k) => { q[k] = v; }); out = amb.ctx.doGet({ parameter: q }); }
      const t = out.getContent();
      return { json: async () => JSON.parse(t) };
    }
  };
  vm.createContext(ctx);
  vm.runInContext(COD_H + '\n' + 'var S=this.S;' + COD_SYNC.replace(/^const (\w+)=/gm, 'var $1=').replace(/^let /gm, 'var ') + '\nthis.aviso=t=>avisos.push(t);', ctx);
  ctx.aviso = t => ctx.avisos.push(t);
  vm.runInContext('aviso=t=>avisos.push(t);', ctx);
  return ctx;
}
const sync = async P => { await vm.runInContext('sync()', P); };
const achar = (P, k, id) => vm.runInContext('S', P)[k].find(x => x.id === id);
const mudar = (P, k, id, campos) => { const o = achar(P, k, id); Object.assign(o, campos); vm.runInContext('up', P)(o, 0); };

// =====================================================================================
(async () => {
  console.log('\nSERVIDOR (banco, gravação campo a campo)');

  await teste('10 check-ins simultâneos em passageiros diferentes (todos com a mesma versão antiga): nenhum se perde', () => {
    const amb = novoAmbiente(); base(amb, 10);
    const bs = []; for (let i = 0; i < 10; i++) bs.push(rec(amb, 'pax', 'p' + i)._r);   // a versão que cada painel tinha
    const res = [];
    for (let i = 0; i < 10; i++) res.push(gravar(amb, 'OP' + i, [{ c: 'pax', id: 'p' + i, b: bs[i], s: { st: 'ok', ck: '2026-12-16T10:0' + i + ':00', op: 'OP' + i, wp: '80' } }]));
    res.forEach(r => { verdade(r.ok); igual(r.conflitos.length, 0, 'conflitos'); });
    for (let i = 0; i < 10; i++) { const p = rec(amb, 'pax', 'p' + i); igual([p.st, p.op, p.wp], ['ok', 'OP' + i, '80']); }
  });

  await teste('10 operadores fazem check-in do MESMO passageiro ao mesmo tempo: vale o primeiro, os outros 9 são avisados', () => {
    const amb = novoAmbiente(); base(amb, 1);
    const b = rec(amb, 'pax', 'p0')._r;
    const res = [];
    for (let i = 0; i < 10; i++) res.push(gravar(amb, 'OP' + i, [{ c: 'pax', id: 'p0', b, s: { st: 'ok', ck: '2026-12-16T10:0' + i + ':00', op: 'OP' + i } }]));
    const p = rec(amb, 'pax', 'p0');
    igual([p.op, p.ck], ['OP0', '2026-12-16T10:00:00'], 'ficou o primeiro');
    igual(res.slice(1).map(r => r.conflitos.length && r.conflitos[0].tipo), Array(9).fill('checkin'));
    igual(res.slice(1).map(r => r.regs[0].op), Array(9).fill('OP0'), 'cada um recebe o registro certo de volta');
  });

  await teste('Dois operadores, campos diferentes do mesmo passageiro (peso e malas): os dois ficam', () => {
    const amb = novoAmbiente(); base(amb, 1);
    const b = rec(amb, 'pax', 'p0')._r;
    const r1 = gravar(amb, 'ANA', [{ c: 'pax', id: 'p0', b, s: { wp: '75' } }]);
    const r2 = gravar(amb, 'BETO', [{ c: 'pax', id: 'p0', b, s: { bg: '2' } }]);
    igual([r1.conflitos.length, r2.conflitos.length], [0, 0]);
    const p = rec(amb, 'pax', 'p0'); igual([p.wp, p.bg], ['75', '2']);
  });

  await teste('Mesmo campo ao mesmo tempo: fica o mais recente e quem enviou é avisado (sem aviso se for o mesmo computador)', () => {
    const amb = novoAmbiente(); base(amb, 1);
    const b = rec(amb, 'pax', 'p0')._r;
    gravar(amb, 'ANA', [{ c: 'pax', id: 'p0', b, s: { wp: '75' } }]);
    const r2 = gravar(amb, 'BETO', [{ c: 'pax', id: 'p0', b, s: { wp: '90' } }]);
    igual(rec(amb, 'pax', 'p0').wp, '90'); igual(r2.conflitos[0].por, 'ANA');
    const r3 = gravar(amb, 'BETO', [{ c: 'pax', id: 'p0', b, s: { wp: '91' } }]);
    igual(r3.conflitos.length, 0, 'mesmo remetente');
  });

  await teste('Hora do 1º check-in do voo: fica a primeira, sem aviso', () => {
    const amb = novoAmbiente(); base(amb, 0);
    const b = rec(amb, 'voos', 'v1')._r;
    gravar(amb, 'ANA', [{ c: 'voos', id: 'v1', b, s: { ck: '2026-12-16T10:00:00' } }]);
    const r = gravar(amb, 'BETO', [{ c: 'voos', id: 'v1', b, s: { ck: '2026-12-16T10:00:05' } }]);
    igual(rec(amb, 'voos', 'v1').ck, '2026-12-16T10:00:00'); igual(r.conflitos.length, 0);
  });

  await teste('Consulta por nº de sequência nunca perde gravação (gravações intercaladas)', () => {
    const amb = novoAmbiente(); base(amb, 5);
    let seq = get(amb, {}).seq; const visto = {};
    for (let k = 0; k < 30; k++) {
      const i = k % 5;
      gravar(amb, 'OP', [{ c: 'pax', id: 'p' + i, b: rec(amb, 'pax', 'p' + i)._r, s: { wp: String(k) } }]);
      if (k % 3 === 0) { const R = get(amb, { seq: String(seq) }); (R.regs.pax || []).forEach(p => { visto[p.id] = p.wp; }); seq = R.seq; }
    }
    const R = get(amb, { seq: String(seq) }); (R.regs.pax || []).forEach(p => { visto[p.id] = p.wp; });
    for (let i = 0; i < 5; i++) igual(visto['p' + i], rec(amb, 'pax', 'p' + i).wp, 'p' + i);
  });

  await teste('Painel antigo (sem v:2) é recusado com aviso para recarregar — nada é gravado', () => {
    const amb = novoAmbiente(); base(amb, 1);
    const r = post(amb, { pax: [{ id: 'p0', wp: '1' }] });
    verdade(!r.ok && /recarregue/.test(r.erro)); igual(rec(amb, 'pax', 'p0').wp, '');
  });

  await teste('Chave de acesso: sem a chave certa, nada é lido nem gravado', () => {
    const amb = novoAmbiente(); base(amb, 1);
    amb.props.PAINEL_CHAVE = 'segredo123'; delete amb.cache.PAINEL_CHAVE;
    verdade(get(amb, {}).chave, 'leitura sem chave');
    verdade(post(amb, { v: 2, k: 'errada', regs: [] }).chave, 'gravação com chave errada');
    verdade(get(amb, { k: 'segredo123' }).ok, 'com a chave');
  });

  await teste('Dados do servidor não vazam campos internos (_fr, _fp, _pl)', () => {
    const amb = novoAmbiente(); base(amb, 1);
    const R = get(amb, {}); const p = R.regs.pax[0];
    verdade(!('_fr' in p) && !('_fp' in p) && !('_pl' in p) && p._r > 0);
  });

  // ===================================================================================
  console.log('\nPAINEL (index.html) ⇄ servidor');

  await teste('10 computadores fazem check-in ao mesmo tempo (passageiros diferentes): todos terminam iguais', async () => {
    const amb = novoAmbiente(); base(amb, 10);
    const P = []; for (let i = 0; i < 10; i++) P.push(novoPainel(amb, 'OP' + i, 'Balcão ' + i));
    await Promise.all(P.map(sync));
    P.forEach((p, i) => mudar(p, 'pax', 'p' + i, { st: 'ok', ck: '2026-12-16T10:00:00', op: 'OP' + i, wp: String(70 + i) }));
    await Promise.all(P.map(sync));
    await Promise.all(P.map(sync));
    P.forEach(p => { for (let i = 0; i < 10; i++) { const x = achar(p, 'pax', 'p' + i); igual([x.st, x.op, x.wp, !!x.d], ['ok', 'OP' + i, String(70 + i), false]); } });
  });

  await teste('10 computadores, check-in do MESMO passageiro: todos mostram o primeiro; os outros recebem aviso', async () => {
    const amb = novoAmbiente(); base(amb, 1);
    const P = []; for (let i = 0; i < 10; i++) P.push(novoPainel(amb, 'OP' + i));
    await Promise.all(P.map(sync));
    P.forEach((p, i) => mudar(p, 'pax', 'p0', { st: 'ok', ck: '2026-12-16T10:00:0' + i, op: 'OP' + i }));
    await Promise.all(P.map(sync)); await Promise.all(P.map(sync));
    const ops = P.map(p => achar(p, 'pax', 'p0').op);
    verdade(ops.every(o => o === ops[0]), 'todos iguais: ' + ops);
    igual(P.filter(p => p.avisos.length).length, 9, 'avisados');
  });

  await teste('Alteração feita enquanto o envio estava a caminho não se perde', async () => {
    const amb = novoAmbiente(); base(amb, 1);
    const A = novoPainel(amb, 'ANA'); await sync(A);
    mudar(A, 'pax', 'p0', { wp: '80' });
    const envio = sync(A);                       // sai o envio do peso...
    mudar(A, 'pax', 'p0', { bg: '3' });          // ...e a pessoa já digita as malas
    await envio; await sync(A);
    const p = rec(amb, 'pax', 'p0'); igual([p.wp, p.bg], ['80', '3']);
    igual(!!achar(A, 'pax', 'p0').d, false, 'sem pendência no final');
  });

  await teste('Campos diferentes em computadores diferentes: ninguém apaga o do outro', async () => {
    const amb = novoAmbiente(); base(amb, 1);
    const A = novoPainel(amb, 'ANA'), B = novoPainel(amb, 'BETO');
    await sync(A); await sync(B);
    mudar(A, 'pax', 'p0', { wp: '80' }); mudar(B, 'pax', 'p0', { cpf: '123.456.789-09' });
    await Promise.all([sync(A), sync(B)]); await sync(A); await sync(B);
    [A, B].forEach(X => { const p = achar(X, 'pax', 'p0'); igual([p.wp, p.cpf], ['80', '123.456.789-09']); });
  });

  await teste('Computador que ficou sem internet envia depois, sem apagar o que os outros fizeram', async () => {
    const amb = novoAmbiente(); base(amb, 2);
    const A = novoPainel(amb, 'ANA'), B = novoPainel(amb, 'BETO');
    await sync(A); await sync(B);
    A.navigator.onLine = false;
    mudar(A, 'pax', 'p0', { wp: '60' }); await sync(A);
    mudar(B, 'pax', 'p0', { bg: '1' }); mudar(B, 'pax', 'p1', { wp: '99' }); await sync(B);
    A.navigator.onLine = true; await sync(A); await sync(B);
    [A, B].forEach(X => { igual([achar(X, 'pax', 'p0').wp, achar(X, 'pax', 'p0').bg, achar(X, 'pax', 'p1').wp], ['60', '1', '99']); });
  });

  // ===================================================================================
  console.log('\nPLANILHA (relação) ⇄ painel: linhas nunca mudam de lugar');

  function cenarioPlanilha(nLinhas) {
    const amb = novoAmbiente();
    amb.ctx.CFG_ = (orig => () => Object.assign(orig(), {}))(amb.ctx.CFG_);
    const R = novaRelacao(amb, 'RELA C-97 BR-GL 16.12.26 AS 12H00', nLinhas || 15);
    gravar(amb, 'ADM', ['TB', 'MB', 'BRIG', 'CEL', 'TC', 'MAJ', 'CAP', '1T', '2T', 'SO', '1S', '2S', '3S', 'CB'].map((sig, i) => ({ c: 'postos', id: 'ps' + sig, novo: true, s: { forca: 'FAB', sig, ord: i + 1, gen: i < 3 ? '1' : '' } })));
    gravar(amb, 'ADM', [{ c: 'voos', id: 'v1', novo: true, s: { date: '2026-12-16', ac: 'C-97', ori: 'SBBR', dest: 'SBGL', st: 'aberto', ck: '', origem: 'planilha', planilhaId: R.arq.id, cha: '10:30', dec: '12:00' } }]);
    const rodada = () => { amb.cache.PLAN_chk && delete amb.cache.PLAN_chk; amb.ctx.CacheService.getScriptCache().put('PAINEL_pend', '1', 600); amb.props.PAINEL_pend = JSON.stringify(['v1']); get(amb, { acao: 'ver' }); };
    const nomes = () => { const o = {}; for (let r = 11; r < R.rod; r++) { const n = String(R.sh.get(r, 3)); if (n) o[r] = n; } return o; };
    const pax = () => { amb.ctx.BANCO_esquecer_(); return amb.ctx.BANCO_lista_('pax').filter(p => !p.del); };
    return { amb, R, rodada, nomes, pax };
  }
  const passa = s => { T.now += s * 1000; };

  await teste('Nome sendo digitado ("BRU" → "BRUNO CARVALHO") só vira passageiro depois de 20 s parado — e na mesma linha', () => {
    const { R, rodada, nomes, pax } = cenarioPlanilha();
    R.sh.set(15, 3, 'BRU'); rodada(); passa(5);
    igual(pax().length, 0, 'meio nome não vira passageiro');
    R.sh.set(15, 3, '1S BRUNO CARVALHO'); rodada(); passa(10); rodada();
    igual(pax().length, 0, 'ainda esperando');
    passa(15); rodada();
    igual(pax().map(p => p.nome), ['BRUNO CARVALHO']);
    igual(nomes(), { 15: '1S BRUNO CARVALHO' }, 'nome continua como foi digitado, na linha 15');
  });

  await teste('Passageiro incluído no painel vai para a primeira linha vazia; nada mais muda', () => {
    const { amb, R, rodada, nomes } = cenarioPlanilha();
    R.sh.set(11, 3, 'CEL JOAO SILVA'); R.sh.set(12, 3, 'MAJ PEDRO ALVES'); rodada(); passa(25); rodada();
    gravar(amb, 'ANA', [{ c: 'pax', id: 'pn1', novo: true, s: { vid: 'v1', nome: 'CARLA MENDES', posto: 'CAP', forca: 'FAB', cpf: '', st: 'fila', ck: '', op: '' } }]);
    rodada();
    igual(nomes(), { 11: 'CEL JOAO SILVA', 12: 'MAJ PEDRO ALVES', 13: 'CAP CARLA MENDES' });
  });

  await teste('Pessoa arrasta a linha 20 para a 12: o sistema NÃO desfaz, não duplica e não exclui ninguém', () => {
    const { R, rodada, nomes, pax } = cenarioPlanilha(15);
    const L = { 11: 'CEL JOAO SILVA', 12: 'MAJ PEDRO ALVES', 13: 'CAP ANA LIMA', 20: 'SO MARCOS VIANA' };
    Object.keys(L).forEach(r => R.sh.set(+r, 3, L[r])); rodada(); passa(25); rodada();
    igual(pax().length, 4);
    R.sh.moverLinha(20, 12);
    const depois = nomes(); rodada(); passa(25); rodada(); passa(25); rodada();
    igual(nomes(), depois, 'linhas ficaram onde a pessoa colocou');
    igual(pax().length, 4, 'ninguém excluído nem duplicado');
  });

  await teste('Check-in no painel escreve só a célula CHECK-IN da linha certa (mesmo depois de a linha ser movida)', () => {
    const { amb, R, rodada, pax } = cenarioPlanilha(15);
    R.sh.set(11, 3, 'CEL JOAO SILVA'); R.sh.set(14, 3, 'MAJ PEDRO ALVES'); rodada(); passa(25); rodada();
    R.sh.moverLinha(14, 12); rodada();
    const p = pax().find(x => x.nome === 'PEDRO ALVES');
    gravar(amb, 'ANA', [{ c: 'pax', id: p.id, b: p._r, s: { st: 'ok', ck: '2026-12-16T10:15:00', op: 'ANA' } }]);
    rodada();
    igual([R.sh.get(12, 3), R.sh.get(12, 14), R.sh.get(11, 14)], ['MAJ PEDRO ALVES', '10:15', '']);
  });

  await teste('Nome corrigido na planilha atualiza o painel (vale quem mudou por último), sem criar outra pessoa', () => {
    const { R, rodada, pax } = cenarioPlanilha();
    R.sh.set(11, 3, 'CEL JOAO SILVA'); rodada(); passa(25); rodada();
    R.sh.set(11, 3, 'CEL JOAO SILVA SOUZA'); rodada();
    igual(pax().map(p => p.nome), ['JOAO SILVA SOUZA']);
  });

  await teste('Nome apagado na planilha: só exclui no painel depois de 20 s (apagar e redigitar não perde nada)', () => {
    const { R, rodada, pax } = cenarioPlanilha();
    R.sh.set(11, 3, 'CEL JOAO SILVA'); rodada(); passa(25); rodada();
    R.sh.set(11, 3, ''); rodada(); passa(5); rodada();
    igual(pax().length, 1, 'ainda não excluiu');
    R.sh.set(11, 3, 'CEL JOAO SILVA'); rodada(); passa(25); rodada();
    igual(pax().length, 1, 'redigitado: continua o mesmo');
    R.sh.set(11, 3, ''); rodada(); passa(25); rodada();
    igual(pax().length, 0, 'apagado de verdade');
  });

  await teste('Alguém classifica só a coluna de nomes (códigos desalinham): ninguém é excluído, e o sistema avisa', () => {
    const { amb, R, rodada, pax } = cenarioPlanilha();
    ['CEL JOAO SILVA', 'MAJ PEDRO ALVES', 'CAP ANA LIMA', 'SO MARCOS VIANA'].forEach((n, i) => R.sh.set(11 + i, 3, n));
    rodada(); passa(25); rodada();
    const ordenados = ['CAP ANA LIMA', 'CEL JOAO SILVA', 'MAJ PEDRO ALVES', 'SO MARCOS VIANA'];
    ordenados.forEach((n, i) => R.sh.set(11 + i, 3, n));            // só a coluna C foi classificada
    rodada(); passa(25); rodada(); passa(25); rodada();
    igual(pax().length, 4, 'ninguém excluído');
    let cid = 0; for (let c = 1; c <= R.sh.maxC; c++) if (R.sh.get(10, c) === 'ID_PCAN') cid = c;
    for (let r = 11; r <= 14; r++) { const id = R.sh.get(r, cid); const p = pax().find(x => x.id === id); verdade(p && R.sh.get(r, 3).includes(p.nome), 'linha ' + r + ' com o código certo'); }
  });

  await teste('Chave geral desligada: a planilha não é tocada (e o check-in no painel continua)', () => {
    const { amb, R, rodada, nomes } = cenarioPlanilha();
    amb.ctx.AUTOMACAO_desligar();
    gravar(amb, 'ANA', [{ c: 'pax', id: 'pn1', novo: true, s: { vid: 'v1', nome: 'CARLA MENDES', posto: 'CAP', forca: 'FAB', st: 'ok', ck: '2026-12-16T10:00:00', op: 'ANA' } }]);
    R.sh.set(11, 3, 'CEL JOAO SILVA'); rodada(); passa(30); rodada();
    igual(nomes(), { 11: 'CEL JOAO SILVA' }, 'planilha sem nenhuma escrita do sistema');
    igual(R.sh.get(11, 18) || R.sh.get(11, 19), '', 'nenhum código gravado');
  });

  await teste('Pessoa digitando na linha enquanto o sistema quer escrever nela: o sistema desiste e não grava por cima', () => {
    const { amb, R } = cenarioPlanilha();
    const sh = R.sh, C = amb.ctx.PAINEL_colunas_(sh);
    sh.set(13, C.nome, 'NOME NOVO DIGITADO');                         // mudou depois da leitura
    const feitas = amb.ctx.PLAN_gravarLinha_(sh, 13, 18, null, [{ col: C.nome, antes: '', valor: 'SISTEMA' }, { col: C.cpf, antes: '', valor: '1' }]);
    igual([sh.get(13, C.nome), feitas.length], ['NOME NOVO DIGITADO', 1]);
    const f2 = amb.ctx.PLAN_gravarLinha_(sh, 13, 18, null, [{ col: C.nome, antes: '', soConfere: true }, { col: C.resp, antes: '', valor: 'X' }]);
    igual([f2.length, sh.get(13, C.resp)], [0, '']);
  });

  // ===================================================================================
  console.log('\nNOME REPETIDO (planilha e painel)');
  const AM = '#fff2cc';
  const fundo = (sh, r) => sh.fundo[sh.k(r, 3)] || '#ffffff', nota = (sh, r) => sh.nota[sh.k(r, 3)] || '';
  const avisoVoo = amb => { amb.ctx.BANCO_esquecer_(); return amb.ctx.BANCO_mapa_('voos').v1.avisoPl || ''; };

  await teste('Dois nomes iguais digitados ao mesmo tempo: só um entra no painel; as duas células ficam amarelas com nota; o painel avisa', () => {
    const { amb, R, rodada, pax } = cenarioPlanilha();
    R.sh.set(12, 3, '1S BRUNO CARVALHO'); R.sh.set(16, 3, '1S BRUNO CARVALHO'); rodada(); passa(25); rodada(); passa(25); rodada();
    igual(pax().length, 1, 'um passageiro só');
    igual([fundo(R.sh, 12), fundo(R.sh, 16)], [AM, AM]);
    verdade(/linha 16/.test(nota(R.sh, 12)) && /linha 12/.test(nota(R.sh, 16)), 'nota aponta a outra linha');
    verdade(/1S BRUNO CARVALHO \(linhas 12 e 16\)/.test(avisoVoo(amb)), 'aviso no painel: ' + avisoVoo(amb));
    igual(R.sh.get(12, 3) + R.sh.get(16, 3), '1S BRUNO CARVALHO1S BRUNO CARVALHO', 'nada apagado');
  });

  await teste('Nome digitado igual a um passageiro que já está na lista: não duplica e marca as duas linhas', () => {
    const { R, rodada, pax } = cenarioPlanilha();
    R.sh.set(11, 3, 'CEL JOAO SILVA'); rodada(); passa(25); rodada();
    R.sh.set(15, 3, 'CEL JOÃO SILVA'); rodada(); passa(25); rodada();
    igual(pax().length, 1); igual([fundo(R.sh, 11), fundo(R.sh, 15)], [AM, AM]);
  });

  await teste('Com e sem posto ("1S BRUNO" e "BRUNO") é repetido; postos diferentes ("1S" e "CAP") não é', () => {
    const { R, rodada } = cenarioPlanilha();
    R.sh.set(11, 3, '1S BRUNO CARVALHO'); R.sh.set(12, 3, 'BRUNO CARVALHO'); R.sh.set(13, 3, 'CAP ANA LIMA'); R.sh.set(14, 3, '1T ANA LIMA');
    rodada();
    igual([fundo(R.sh, 11), fundo(R.sh, 12), fundo(R.sh, 13), fundo(R.sh, 14)], [AM, AM, '#d9d9d9', '#ffffff']);   // 13 e 14 sem amarelo (cinza/branco da sequência)
  });

  await teste('Repetição resolvida: a cor e a nota saem sozinhas, o aviso some e a outra pessoa entra no painel normalmente', () => {
    const { amb, R, rodada, pax } = cenarioPlanilha();
    R.sh.set(12, 3, 'MAJ PEDRO ALVES'); R.sh.set(13, 3, 'MAJ PEDRO ALVES'); rodada(); passa(25); rodada();
    R.sh.set(13, 3, 'MAJ PEDRO ALVES NETO'); rodada(); passa(25); rodada();
    igual([fundo(R.sh, 12), fundo(R.sh, 13), nota(R.sh, 12), nota(R.sh, 13)], ['#ffffff', '#d9d9d9', '', '']);
    igual(avisoVoo(amb), ''); igual(pax().length, 2);
  });

  await teste('Cor pintada à mão não é trocada (só a nota é colocada); nota do sistema "Incluído pelo PCAN-BR" é mantida', () => {
    const { amb, R, rodada } = cenarioPlanilha();
    gravar(amb, 'ANA', [{ c: 'pax', id: 'pn1', novo: true, s: { vid: 'v1', nome: 'CARLA MENDES', posto: 'CAP', forca: 'FAB', st: 'fila', ck: '', op: '' } }]);
    rodada();
    igual(R.sh.get(11, 3), 'CAP CARLA MENDES');
    R.sh.fundo[R.sh.k(11, 3)] = '#ff0000';
    R.sh.set(14, 3, 'CAP CARLA MENDES'); rodada();
    igual([fundo(R.sh, 11), fundo(R.sh, 14)], ['#ff0000', AM]);
    verdade(/Nome repetido com a linha 14/.test(nota(R.sh, 11)) && /Incluído pelo sistema PCAN-BR/.test(nota(R.sh, 11)), nota(R.sh, 11));
    R.sh.set(14, 3, ''); rodada();
    verdade(!/Nome repetido/.test(nota(R.sh, 11)) && /Incluído pelo sistema PCAN-BR/.test(nota(R.sh, 11)), 'nota do sistema ficou');
  });

  await teste('Painel: marca ⚠ REPETIDO entre passageiros do mesmo voo (mesmo nome; mesmo posto ou um sem posto)', () => {
    const linhas = HTML.split('\n').filter(l => l.startsWith('const nkey=') || l.startsWith('const dupPax='));
    const c = { S: { pax: [
      { id: 'a', vid: 'v', nome: 'Bruno Carvalho', posto: '1S' }, { id: 'b', vid: 'v', nome: 'BRUNO  CARVALHO', posto: '' },
      { id: 'c', vid: 'v', nome: 'ANA LIMA', posto: 'CAP' }, { id: 'd', vid: 'v', nome: 'ANA LIMA', posto: '1T' },
      { id: 'e', vid: 'w', nome: 'BRUNO CARVALHO', posto: '1S' }, { id: 'f', vid: 'v', nome: 'JOÃO', posto: '', del: 1 }, { id: 'g', vid: 'v', nome: 'JOAO', posto: '' } ] } };
    vm.createContext(c); vm.runInContext('var S=this.S;' + linhas.join('\n').replace(/^const /gm, 'var '), c);
    const d = id => vm.runInContext('dupPax', c)(c.S.pax.find(p => p.id === id)).map(p => p.id);
    igual([d('a'), d('b'), d('c'), d('d'), d('e'), d('g')], [['b'], ['a'], [], [], [], []]);
  });

  // ===================================================================================
  console.log('\nACABAMENTO E RELAÇÕES DOS PRÓXIMOS DIAS');

  await teste('Passageiro escrito pelo painel ganha a fórmula do Nº na linha dele (como quando a pessoa digita)', () => {
    const { amb, R, rodada } = cenarioPlanilha();
    amb.props.RELA_spans = '[]';
    R.sh.set(10, 17, 'AUX_NUM');                                    // relação com numeração automática (criada pela agenda)
    gravar(amb, 'ANA', [{ c: 'pax', id: 'pn1', novo: true, s: { vid: 'v1', nome: 'CARLA MENDES', posto: 'CAP', forca: 'FAB', st: 'fila', ck: '', op: '' } }]);
    rodada();
    igual(R.sh.get(11, 3), 'CAP CARLA MENDES');
    verdade(/SUBTOTAL/.test(R.sh.f[R.sh.k(11, 2)] || ''), 'fórmula do Nº na linha 11: ' + (R.sh.f[R.sh.k(11, 2)] || '(nada)'));
    verdade(/SUBTOTAL/.test(R.sh.f[R.sh.k(12, 2)] || ''), 'linhas vazias também ficam com a fórmula do Nº (como no modelo)');
    igual(R.sh.get(12, 3), '', 'nenhum dado escrito nas outras linhas');
  });

  function relacaoFutura(dias) {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', ['CEL', 'MAJ', 'CAP', '1S'].map((sig, i) => ({ c: 'postos', id: 'ps' + sig, novo: true, s: { forca: 'FAB', sig, ord: i + 1 } })));
    const d = new Date(T.now + dias * 864e5), iso = d.toISOString().slice(0, 10), [y, m, dd] = iso.split('-');
    const R = novaRelacao(amb, 'RELA C-97 BR-GL ' + dd + '.' + m + '.' + y.slice(2) + ' AS 12H00', 15);
    R.sh.set(5, 3, new RealDate(+y, +m - 1, +dd));                  // DATA DO VOO no cabeçalho
    gravar(amb, 'ADM', [{ c: 'voos', id: 'v1', novo: true, s: { date: iso, ac: 'C-97', ori: 'SBBR', dest: 'SBGL', st: 'aberto', origem: 'planilha', planilhaId: R.arq.id } }]);
    const ver = () => { delete amb.cache.PLAN_chk; get(amb, { acao: 'ver' }); };
    const editar = (lin, col, txt) => { R.sh.set(lin, col, txt); amb.ctx.RELA_aoEditar({ range: R.sh.getRange(lin, col), source: R.arq }); };
    const leituras = () => { let n = 0; const o = amb.ctx.SpreadsheetApp.open; amb.ctx.SpreadsheetApp.open = f => { n++; return o(f); }; return () => n; };
    ver();                                                          // o voo acabou de entrar no painel: primeira leitura
    return { amb, R, ver, editar, leituras };
  }

  await teste('Relação de daqui a 3 dias: nome colado (gatilho de edição) é lido na rodada e o repetido é marcado', () => {
    const { amb, R, ver, editar } = relacaoFutura(3);
    editar(11, 3, 'MAJ PEDRO ALVES'); editar(13, 3, 'MAJ PEDRO ALVES'); ver(); passa(31); ver();
    igual([R.sh.fundo[R.sh.k(11, 3)], R.sh.fundo[R.sh.k(13, 3)]], ['#fff2cc', '#fff2cc']);
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').length, 1);
    passa(5); ver();
    igual((amb.cache.PLAN_alt || [])[0], '0', 'depois de lida, a relação deixa de estar marcada');
  });

  await teste('Relação de daqui a 3 dias que ninguém editou: nunca é aberta (nem pela rodada nem pelo gatilho de 15 min)', () => {
    const { amb, R, ver, leituras } = relacaoFutura(3);
    passa(31); ver();
    const n = leituras();
    R.sh.set(11, 3, 'MAJ PEDRO ALVES');                              // mudança sem gatilho de edição: não deve ser lida
    for (let k = 0; k < 20; k++) { passa(31); ver(); }
    amb.ctx.PAINEL_importarAuto();
    igual(n(), 0, 'planilhas abertas');
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').length, 0);
  });

  await teste('Relação de daqui a 5 dias editada sem nenhum painel aberto: o gatilho de 15 min lê só ela', () => {
    const { amb, editar, leituras } = relacaoFutura(5);
    editar(11, 3, 'CAP JOANA LIMA'); passa(31);
    const n = leituras();
    amb.ctx.PAINEL_importarAuto();
    verdade(n() >= 1, 'a relação editada foi aberta');
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').map(p => p.nome), ['JOANA LIMA']);
    const m = leituras(); passa(60); amb.ctx.PAINEL_importarAuto(); igual(m(), 0, 'sem edição nova, não abre de novo');
  });

  await teste('Relação sem gatilho de edição, editada: a vigia do Drive marca, e o nome entra depois de 20 s estável', () => {
    const { amb, R, ver } = relacaoFutura(4);
    R.sh.set(11, 3, 'CAP JOANA LIMA'); R.sh.set(12, 3, '1S MARIA SOUZA');          // sem RELA_aoEditar (relação fora das 8)
    passa(300); amb.ctx.PLAN_marcarAlterada_(R.arq.id, true);                       // vigia do Drive, minutos depois
    ver();
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').length, 0, 'marcada pela vigia: espera os 20 s');
    passa(25); ver();
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').map(p => p.nome).sort(), ['JOANA LIMA', 'MARIA SOUZA']);
    passa(10); ver(); igual((amb.cache.PLAN_alt || [])[0], '0', 'lida: marca tirada');
  });

  await teste('Relação sem gatilho de edição: nome digitado ganha caixa alta, Nº, DEST e cinza/branco pela sincronização', () => {
    const { amb, R, rodada } = cenarioPlanilha();
    amb.props.RELA_spans = '[]';
    R.sh.set(10, 17, 'AUX_NUM');
    for (let r = 11; r <= 25; r++) R.sh.fundo[R.sh.k(r, 3)] = '#ffffff';
    R.sh.set(12, 3, 'cap joana lima');                              // digitado direto, sem RELA_aoEditar
    rodada();
    igual(R.sh.get(12, 3), 'CAP JOANA LIMA');
    verdade(/SUBTOTAL/.test(R.sh.f[R.sh.k(12, 2)] || ''), 'Nº na linha 12');
    igual(R.sh.get(12, 7), 'SBGL', 'DEST');
    igual([R.sh.fundo[R.sh.k(11, 3)], R.sh.fundo[R.sh.k(12, 3)]], ['#d9d9d9', '#ffffff']);
    igual(R.sh.get(13, 7), '', 'linha sem nome: DEST não é preenchido');
  });

  await teste('Relação copiada do modelo à mão (sem numeração automática): nome digitado liga a numeração (Nº por fórmula)', () => {
    const { amb, R, rodada } = cenarioPlanilha();
    amb.props.RELA_spans = '[]';
    R.sh.set(11, 3, 'CAP JOANA LIMA');                              // digitado direto; a relação não tem a coluna AUX_NUM
    amb.ctx.RELA_aoEditar({ range: R.sh.getRange(11, 3), source: R.arq });
    const cab = []; for (let c = 1; c <= R.sh.maxC; c++) cab.push(R.sh.get(10, c));
    verdade(cab.indexOf('AUX_NUM') >= 0, 'coluna AUX_NUM criada');
    verdade(/SUBTOTAL/.test(R.sh.f[R.sh.k(11, 2)] || ''), 'fórmula do Nº na linha 11');
    igual(R.sh.get(11, 3), 'CAP JOANA LIMA', 'nome não mexido');
    rodada();
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').length, 0, 'nome ainda esperando 20 s');
  });

  await teste('Relação fora do painel: nome colado repetido fica amarelo, com nota e aviso na planilha, pelo gatilho de edição', () => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', ['CEL', 'MAJ', 'CAP', '1S'].map((sig, i) => ({ c: 'postos', id: 'ps' + sig, novo: true, s: { forca: 'FAB', sig, ord: i + 1 } })));
    amb.props.RELA_spans = '[]';
    const R = novaRelacao(amb, 'RELA C-97 BR-GL 17.12.26 AS 12H00', 15);     // nenhum voo do painel ligado a ela
    const ed = (l, t) => { R.sh.set(l, 3, t); amb.ctx.RELA_aoEditar({ range: R.sh.getRange(l, 3), source: R.arq }); };
    ed(11, 'CAP ANA LIMA'); ed(14, 'CAP ANA LIMA');
    igual([R.sh.fundo[R.sh.k(11, 3)], R.sh.fundo[R.sh.k(14, 3)]], ['#fff2cc', '#fff2cc']);
    verdade(/Nome repetido com a linha 14/.test(R.sh.getRange(11, 3).getNote()), 'nota na linha 11');
    verdade((R.arq.toasts || []).some(t => /Nome repetido/.test(t) && /11, 14/.test(t)), 'aviso no canto da planilha');
    ed(14, 'CAP BIA SOUZA');
    igual(R.sh.fundo[R.sh.k(11, 3)] === '#fff2cc', false, 'corrigido: a cor sai');
    igual(R.sh.getRange(11, 3).getNote(), '', 'corrigido: a nota sai');
  });

  await teste('Relação fora do painel e sem gatilho: a vigia do Drive marca e o nome repetido é pintado na rodada', () => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', ['CEL', 'MAJ', 'CAP', '1S'].map((sig, i) => ({ c: 'postos', id: 'ps' + sig, novo: true, s: { forca: 'FAB', sig, ord: i + 1 } })));
    amb.props.RELA_spans = '[]';
    const R = novaRelacao(amb, 'RELA C-97 BR-GL 17.12.26 AS 12H00', 15);
    R.sh.set(12, 3, 'MAJ PEDRO ALVES'); R.sh.set(15, 3, 'PEDRO ALVES');
    amb.ctx.PLAN_marcarAlterada_(R.arq.id, true);
    delete amb.cache.PLAN_chk; get(amb, { acao: 'ver' });
    igual([R.sh.fundo[R.sh.k(12, 3)], R.sh.fundo[R.sh.k(15, 3)]], ['#fff2cc', '#fff2cc']);
    amb.ctx.BANCO_esquecer_(); igual(amb.ctx.BANCO_lista_('pax').length, 0, 'nada vai para o painel');
  });

  await teste('Impressão na antiguidade: autoridade no topo, depois posto (FAB/EB/MB), prioridade e nome; civis no fim', () => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', [
      { c: 'postos', id: 'p1', novo: true, s: { forca: 'FAB', sig: 'TB', ord: 1, gen: '1' } },
      { c: 'postos', id: 'p2', novo: true, s: { forca: 'FAB', sig: 'CEL', ord: 6 } },
      { c: 'postos', id: 'p3', novo: true, s: { forca: 'EB', sig: 'MAJ', ord: 7 } },
      { c: 'postos', id: 'p4', novo: true, s: { forca: 'FAB', sig: 'CAP', ord: 8 } },
      { c: 'postos', id: 'p5', novo: true, s: { forca: 'FAB', sig: '3S', ord: 14 } },
      { c: 'pris', id: 'r2', novo: true, s: { cod: '2', ord: 2 } }, { c: 'pris', id: 'r5', novo: true, s: { cod: '5', ord: 5 } }]);
    const r = amb.ctx.PLAN_ordenarAntiguidade_([
      { nome: 'SRA ANA LIMA', pri: '2' }, { nome: '3S BRUNO DIAS', pri: '5' }, { nome: 'CAP JOAO ALVES', pri: '5' },
      { nome: 'CAP CARLA MOTA', pri: '2' }, { nome: 'MAJ PEDRO REIS', pri: '5' }, { nome: 'TB AUGUSTO NOGUEIRA', pri: '5' }, { nome: 'CEL RUI COSTA', pri: '5' }]);
    igual(r.map(x => x.nome), ['TB AUGUSTO NOGUEIRA', 'CEL RUI COSTA', 'MAJ PEDRO REIS', 'CAP CARLA MOTA', 'CAP JOAO ALVES', '3S BRUNO DIAS', 'SRA ANA LIMA']);
  });

  await teste('Abreviações das relações: CL, MJ, CP e BR são reconhecidas (CL sobe na antiguidade; BR é oficial-general)', () => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', [['TB', 2, '1'], ['MB', 3, '1'], ['BRIG', 4, '1'], ['CEL', 5, ''], ['TC', 6, ''], ['MAJ', 7, ''], ['CAP', 8, ''], ['3S', 15, '']]
      .map(([sig, ord, gen], i) => ({ c: 'postos', id: 'pp' + i, novo: true, s: { forca: 'FAB', sig, ord, gen } })));
    const sep = n => { const r = amb.ctx.PAINEL_separarPosto_(n, amb.ctx.PLAN_postos_()); return (r.posto ? r.posto.sig : '-') + '|' + r.nome; };
    igual(['CL LARISSA', 'CL R1 DARCTO', 'MJ MAIA', 'CP CASTRO', 'BR SERGIO', 'SRTA ANA'].map(sep), ['CEL|LARISSA', 'CEL|DARCTO', 'MAJ|MAIA', 'CAP|CASTRO', 'BRIG|SERGIO', '-|SRTA ANA']);
    const r = amb.ctx.PLAN_ordenarAntiguidade_([{ nome: '3S BRUNO DIAS' }, { nome: 'CP CASTRO' }, { nome: 'CL LARISSA' }, { nome: 'MJ MAIA' }, { nome: 'TC FELIPE' }, { nome: 'BR SERGIO' }]);
    igual(r.map(x => x.nome), ['BR SERGIO', 'CL LARISSA', 'TC FELIPE', 'MJ MAIA', 'CP CASTRO', '3S BRUNO DIAS']);
  });

  await teste('Impressão na antiguidade: só os presentes + 1 linha em branco; linha de totais e rodapé ficam como estão', () => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', [['TB', 2, '1'], ['CEL', 5, ''], ['TC', 6, ''], ['3S', 15, '']]
      .map(([sig, ord, gen], i) => ({ c: 'postos', id: 'pp' + i, novo: true, s: { forca: 'FAB', sig, ord, gen } })));
    amb.props.RELA_spans = '[]';
    const R = novaRelacao(amb, 'RELA C-97 BR-GL 17.12.26 AS 12H00', 20);   // lista 11..30, rodapé em 31
    R.sh.set(10, 9, 'PAX'); R.sh.set(10, 10, 'BAG'); R.sh.set(10, 15, 'SITUAÇÃO');
    const dados = [['3S BRUNO DIAS', 80, 'PRESENTE'], ['SR PAULO', 70, ''], ['CL ROBERTO LIMA', 90, 'PRESENTE'], ['TB AUGUSTO', 85, 'PRESENTE'], ['TC ANA', 60, '']];
    dados.forEach(([n, p, s], i) => { R.sh.set(11 + i, 3, n); R.sh.set(11 + i, 9, p); if (s) R.sh.set(11 + i, 15, s); });
    R.sh.set(30, 9, 385); R.sh.f[R.sh.k(30, 9)] = '=SUM(I11:I29)';        // linha cinza de totais (última da lista)
    R.sh.fundo[R.sh.k(30, 3)] = '#cccccc';
    amb.ctx.PLAN_gerarAbaImpressao_(R.arq, R.sh);
    const T2 = R.arq.getSheetByName('🖨 IMPRESSÃO (antiguidade)');
    verdade(!!T2, 'aba de impressão criada');
    igual([11, 12, 13].map(r => T2.get(r, 3)), ['TB AUGUSTO', 'CL ROBERTO LIMA', '3S BRUNO DIAS'], 'presentes na antiguidade');
    igual([11, 12, 13].map(r => T2.get(r, 2)), [1, 2, 3], 'Nº');
    igual(T2.get(14, 3), '', '1 linha em branco');
    igual(T2.get(15, 9), 385, 'linha de totais logo depois da linha em branco (mantida)');
    igual(T2.f[T2.k(15, 9)] || '', '=SUM(I11:I29)', 'fórmula dos totais mantida');
    igual(T2.fundo[T2.k(15, 3)], '#cccccc', 'cor da linha de totais mantida');
    igual(T2.get(16, 2), 'CHEFE DO PCAN:', 'rodapé logo depois dos totais');
    igual(R.sh.get(31, 2), 'CHEFE DO PCAN:', 'relação original não perdeu linhas');
    igual(R.sh.get(11, 3), '3S BRUNO DIAS', 'relação original na mesma ordem');
    verdade(/Ir para a impressão \(presentes/.test(R.sh.get(3, 19)), 'link em S3');
    // só até a coluna N sai no papel: O em diante oculta só na aba de impressão
    igual([1, 3, 14].map(c => T2.isColumnHiddenByUser(c)), [false, false, false], 'A até N visíveis');
    igual(Array.from({ length: T2.getMaxColumns() - 14 }, (_, i) => T2.isColumnHiddenByUser(15 + i)).every(Boolean), true, 'O em diante ocultas na impressão');
    igual(R.sh.isColumnHiddenByUser(15) || R.sh.isColumnHiddenByUser(17), false, 'relação original: SITUAÇÃO e lacres continuam visíveis');
    igual(T2.get(11, 15), 'PRESENTE', 'dados da coluna O continuam na aba (só ocultos)');
  });

  // ---------- voo que já passou: impressão só quando marcam R2, sem gatilho ----------
  const cenarioAntigo = (nome) => {
    const amb = novoAmbiente();
    gravar(amb, 'ADM', [['TB', 2, '1'], ['CEL', 5, ''], ['3S', 15, '']]
      .map(([sig, ord, gen], i) => ({ c: 'postos', id: 'pp' + i, novo: true, s: { forca: 'FAB', sig, ord, gen } })));
    amb.props.RELA_spans = '[]';
    amb.props.drive_tok = 't1';
    amb.props.RELA_gatilhos_dia = '2026-12-16';                       // a troca diária de gatilhos já rodou hoje
    const criados = [];
    const cadeia = id => ({ onEdit: () => ({ create: () => criados.push(['edit', id]) }), onChange: () => ({ create: () => criados.push(['change', id]) }) });
    amb.ctx.ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ forSpreadsheet: id => cadeia(id) }), deleteTrigger: () => {} };
    const R = novaRelacao(amb, nome, 10);
    R.sh.set(10, 15, 'SITUAÇÃO');
    [['3S BRUNO DIAS', 'PRESENTE'], ['cap joana lima', ''], ['TB AUGUSTO', 'PRESENTE']].forEach(([n, s], i) => { R.sh.set(11 + i, 3, n); if (s) R.sh.set(11 + i, 15, s); });
    amb.ctx.PLAN_garantirCaixaImpressao_(R.sh);
    let mudou = [];
    amb.ctx.Drive = { Changes: { list: () => ({ changes: mudou.map(a => ({ fileId: a.id, file: { name: a.nome, mimeType: 'application/vnd.google-apps.spreadsheet' } })), newStartPageToken: 't2' }) } };
    const vigia = (...arqs) => { mudou = arqs; amb.ctx.RELA_vigiaDrive(); };
    return { amb, R, vigia, criados };
  };
  const ABA = '🖨 IMPRESSÃO (antiguidade)';

  await teste('Voo que já passou: marcou R2 → a vigia monta a impressão na antiguidade; nada mais na relação muda e nenhum gatilho é criado', () => {
    const { amb, R, vigia, criados } = cenarioAntigo('RELA C-97 BR-GL 10.12.26 AS 12H00');
    R.sh.getRange('R2').setValue(true);
    vigia(R.arq);
    const T2 = R.arq.getSheetByName(ABA);
    verdade(!!T2, 'aba de impressão criada');
    igual([11, 12].map(r => T2.get(r, 3)), ['TB AUGUSTO', '3S BRUNO DIAS'], 'presentes na antiguidade');
    igual(R.sh.get(2, 18), false, 'caixinha R2 desmarcada depois de montar');
    igual(criados.length, 0, 'nenhum gatilho criado para voo que já passou');
    get(amb, { acao: 'ver' });                                          // rodada do DASHBOARD lê as relações alteradas
    igual(R.sh.get(12, 3), 'cap joana lima', 'relação antiga não recebe acabamento (nem caixa alta)');
    igual(R.sh.get(12, 7), '', 'nem DEST');
  });

  await teste('Voo que já passou, editado sem marcar R2: nada é feito (sem impressão, sem gatilho)', () => {
    const { amb, R, vigia, criados } = cenarioAntigo('RELA C-97 BR-GL 10.12.26 AS 12H00');
    R.sh.set(13, 3, 'TB AUGUSTO LIMA');
    vigia(R.arq);
    igual(R.arq.getSheetByName(ABA), null, 'sem aba de impressão');
    igual(criados.length, 0, 'sem gatilho');
    get(amb, { acao: 'ver' });
    igual(R.sh.get(12, 3), 'cap joana lima', 'relação não mexida');
  });

  await teste('Voo antes de 04/12/2026: nem marcando R2 a impressão é montada (regra de segurança)', () => {
    const { R, vigia } = cenarioAntigo('RELA C-97 BR-GL 01.12.26 AS 12H00');
    R.sh.getRange('R2').setValue(true);
    vigia(R.arq);
    igual(R.arq.getSheetByName(ABA), null, 'sem aba de impressão');
  });

  await teste('Voo futuro editado continua ganhando o gatilho de edição; o de voo que já passou não', () => {
    const { amb, R, vigia, criados } = cenarioAntigo('RELA C-97 BR-GL 10.12.26 AS 12H00');
    const F = novaRelacao(amb, 'RELA C-97 BR-GL 20.12.26 AS 12H00', 10);
    vigia(R.arq, F.arq);
    verdade(criados.some(c => c[1] === F.arq.id), 'voo futuro: gatilho criado');
    igual(criados.filter(c => c[1] === R.arq.id).length, 0, 'voo que já passou: nenhum gatilho');
    amb.props.RELA_em_uso = JSON.stringify({ [R.arq.id]: Date.now(), [F.arq.id]: Date.now() });
    criados.length = 0; amb.ctx.RELA_sincronizarGatilhosRelas_();
    igual(criados.filter(c => c[1] === R.arq.id).length, 0, 'troca diária de gatilhos também não liga o voo que já passou');
  });

  await teste('Impressão: linha oculta no cabeçalho da relação (linha 10) continua oculta; a lista começa no 1º passageiro', () => {
    const { R, vigia } = cenarioAntigo('RELA C-97 BR-GL 10.12.26 AS 12H00');
    R.sh.hideRows(9); R.sh.hideRows(14);                                 // 9: no cabeçalho; 14: dentro da lista
    R.sh.getRange('R2').setValue(true);
    vigia(R.arq);
    const T2 = R.arq.getSheetByName(ABA);
    igual(T2.isRowHiddenByUser(9), true, 'linha oculta do cabeçalho continua oculta');
    igual([11, 12, 13].map(r => T2.isRowHiddenByUser(r)), [false, false, false], 'linhas da lista na impressão ficam visíveis');
    igual(T2.get(11, 3), 'TB AUGUSTO', '1º passageiro logo na primeira linha da lista');
  });

  console.log('\n' + ok + ' teste(s) ok, ' + falhas + ' falha(s).');
  process.exit(falhas ? 1 : 0);
})();
