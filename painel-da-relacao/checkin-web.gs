// CHECK-IN pelo link (gerado por gerar-checkin-web.js).
// Projeto novo em script.google.com, na conta do serviço: colar aqui e Implantar como App da Web
// (Executar como: eu). Para outras pessoas: criar a propriedade SENHA_CHECKIN antes de liberar o acesso.
// o atalho do serviço é o link + ?chave=SENHA: entra sem digitar (a senha continua sendo conferida em cada pedido)
function doGet(e) {
  const chave = JSON.stringify(String((e && e.parameter && e.parameter.chave) || '')).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput(PV_CHECKIN_.replace("SENHA = '';", () => 'SENHA = ' + chave + ';')).setTitle('Check-in PCAN-BR')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}


/** Única entrada da página. Todo pedido precisa da senha (propriedade do script SENHA_CHECKIN). */
function PV_porta(senha, fn, args) {
  PV_conferir_(senha);
  const f = { PV_listar: PV_listar_, PV_ler: PV_ler_, PV_segurar: PV_segurar_, PV_soltar: PV_soltar_, PV_salvar: PV_salvar_, PV_incluir: PV_incluir_, PV_excluir: PV_excluir_ };
  if (!Object.prototype.hasOwnProperty.call(f, fn)) throw new Error('Pedido desconhecido.');
  return f[fn].apply(null, args || []);
}
function PV_conferir_(senha) {
  const certa = PropertiesService.getScriptProperties().getProperty('SENHA_CHECKIN');
  if (!certa || certa.length < 8) throw new Error('SENHA: o dono precisa criar a SENHA_CHECKIN (8 ou mais caracteres) no projeto.');
  const cache = CacheService.getScriptCache(), erros = Number(cache.get('erros_senha') || 0);
  if (erros >= 10) throw new Error('SENHA: muitas tentativas erradas. Aguarde 10 minutos.');
  if (String(senha) === certa) return;
  if (senha) cache.put('erros_senha', String(erros + 1), 600);
  throw new Error('SENHA: senha incorreta.');
}

/** Relações "RELA ... dd.mm.aa" de hoje em diante. Dentro de uma planilha devolve null (usa a aberta). */
function PV_listar_() {
  if (SpreadsheetApp.getActiveSpreadsheet()) return null;
  const hoje = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  const it = DriveApp.searchFiles("title contains 'RELA' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  const L = [];
  while (it.hasNext()) {
    const f = it.next(), d = PV_data_(f.getName());
    if (d && d.slice(0, 8) >= hoje) L.push({ id: f.getId(), nome: f.getName(), quando: d });
  }
  return L.sort((a, b) => a.quando.localeCompare(b.quando) || a.nome.localeCompare(b.nome));
}

/** "RELA C-99 BR-GR 26.12.26 AS 08H00" -> "202612260800"; fora do padrão -> ''. */
function PV_data_(nome) {
  const m = /^\s*RELA\b.*?(\d{2})\.(\d{2})\.(\d{2})(?!\d)(?:.*?(\d{2})H(\d{2}))?/i.exec(nome);
  return m ? '20' + m[3] + m[2] + m[1] + (m[4] || '00') + (m[5] || '00') : '';
}

function PV_sa_(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }

function PV_abrirRelacao_(id) {
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (id && !/\bRELA\b/i.test(ss.getName())) throw new Error('Este arquivo não é uma relação.');
  const ehRelacao = sh => sh.getRange(1, 1, Math.min(12, sh.getMaxRows()), Math.min(26, sh.getMaxColumns())).getDisplayValues()
    .some(l => l.some(c => PV_sa_(c) === 'NOME DO PASSAGEIRO'));
  const sh = [ss.getActiveSheet()].concat(ss.getSheets()).find(ehRelacao);
  if (!sh) throw new Error('Não achei a lista de passageiros nesta planilha.');
  const v = sh.getRange(1, 1, sh.getLastRow(), Math.min(26, sh.getMaxColumns())).getDisplayValues();
  const topo = v.slice(0, 10);
  const col = re => { for (const l of topo) for (let c = 0; c < l.length; c++) if (re.test(PV_sa_(l[c]))) return c; return -1; };
  const C = {
    nome: col(/^NOME DO PASSAGEIRO$/), cpf: col(/^CPF ?:?$/), dest: col(/^DEST(INO)? ?:?$/), pri: col(/^PRIORIDADE$/),
    kg: col(/^PAX$/), bag: col(/^BAG$/), vol: col(/^N ?[°ºO]?\.? ?(DE )?BAGAGE(M|NS)$/),
    resp: col(/^RESPONS/), mot: col(/^MOTIVO$/), sit: col(/^SITUACAO\b/), lacre: col(/^LACRE$/)
  };
  // cores dos lacres: tabela DESTINO | COR na própria relação
  const cores = {};
  for (let i = 0; i < Math.min(40, v.length); i++) {
    const c = v[i].findIndex((t, j) => PV_sa_(t) === 'DESTINO' && PV_sa_(v[i][j + 1]) === 'COR');
    if (c < 0) continue;
    v.slice(i + 1, i + 32).forEach(l => { const d = String(l[c]).trim().toUpperCase(), cor = String(l[c + 1]).trim().toUpperCase(); if (d && cor) cores[d] = cor; });
    break;
  }
  const aoLado = re => {
    for (const l of topo) for (let c = 0; c < l.length; c++) if (re.test(PV_sa_(l[c])))
      for (let d = c + 1; d <= c + 4 && d < l.length; d++) if (String(l[d]).trim()) return String(l[d]).trim();
    return '';
  };
  let fim = v.findIndex((l, i) => i >= 10 && l.some(c => /HEFE DO (PCAN|POSTO)|^SOMA ?:?$|^DESPACHANTE ?(:|$)|^TOTAL DE PAX/.test(PV_sa_(c))));
  if (fim < 0) fim = v.length;
  const oculta = (metodo, r) => { try { return sh[metodo](r); } catch (e) { return false; } };
  // a lista acaba antes da linha de total e do bloco oculto das fórmulas
  const colsTot = [C.kg, C.bag, C.vol].filter(c => c >= 0);
  let formulas = [];
  try { formulas = sh.getRange(1, 1, v.length, v[0].length).getFormulas(); } catch (e) {}
  const semNome = i => C.nome >= 0 && !String(v[i][C.nome]).trim();
  const comSoma = i => colsTot.some(c => formulas[i] && formulas[i][c]);
  const soma = v.findIndex((l, i) => i >= 10 && i < fim && semNome(i) && comSoma(i));
  if (soma >= 0) fim = soma;
  while (fim > 10 && semNome(fim - 1) && colsTot.some(c => String(v[fim - 1][c]).trim())) fim--;
  while (fim > 10 && oculta('isRowHiddenByUser', fim)) fim--;
  const escondida = lin => oculta('isRowHiddenByUser', lin);
  const visivel = lin => !escondida(lin) && !oculta('isRowHiddenByFilter', lin);
  const txt = (l, c) => c < 0 ? '' : String(l[c]).trim();
  return { ss: ss, sh: sh, v: v, C: C, fim: fim, aoLado: aoLado, escondida: escondida, visivel: visivel, cores: cores };
}

const PV_CAMPOS = ['nome', 'cpf', 'dest', 'pri', 'kg', 'bag', 'vol', 'resp', 'mot', 'sit', 'lacre'];

function PV_pax_(l, C) {
  const p = {};
  PV_CAMPOS.forEach(k => { p[k] = C[k] < 0 ? '' : String(l[C[k]]).trim(); });
  p.dest = p.dest.toUpperCase();
  p.sit = PV_sa_(p.sit) || '-';
  return p;
}

function PV_ler_(id, eu) {
  const R = PV_abrirRelacao_(id), ss = R.ss, C = R.C, aoLado = R.aoLado;
  const pax = [];
  R.v.slice(10, R.fim).forEach((l, i) => {
    const p = PV_pax_(l, C);
    if (p.nome && !R.escondida(i + 11)) { p.lin = i + 11; pax.push(p); }
  });
  const uso = pax.length ? CacheService.getScriptCache().getAll(pax.map(p => PV_chave_(ss, p.lin))) : {};
  pax.forEach(p => { const dono = uso[PV_chave_(ss, p.lin)]; p.uso = !!dono && dono !== eu; });
  return {
    titulo: ss.getName(), url: ss.getUrl(), modelo: aoLado(/^MODELO ?:/), rota: aoLado(/^ROTA ?:/), data: aoLado(/^DATA DO VOO/),
    semSit: C.sit < 0, semLacre: C.lacre < 0, cores: R.cores, chamada: aoLado(/^CHAMADA ?:/), decolagem: aoLado(/^DECOLAGEM ?:/), pax: pax,
    lido: Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'HH:mm:ss')
  };
}

// ======================= EDIÇÃO =======================
function PV_chave_(ss, lin) { return 'PVUSO_' + ss.getId() + '_' + lin; }

/**
 * Marca o passageiro como EM USO por 90 s (a tela renova). false = outra tela está com ele.
 * assumir = true: fica com ele mesmo assim (quem abre por último salva), para uma tela fechada nunca travar ninguém.
 */
function PV_segurar_(id, lin, eu, assumir) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const ss = PV_abrirRelacao_(id).ss, c = CacheService.getScriptCache(), k = PV_chave_(ss, lin), dono = c.get(k);
    const outro = !!dono && dono !== eu;
    if (!outro || assumir) c.put(k, eu, 90);
    return !outro;
  } finally { trava.releaseLock(); }
}

function PV_soltar_(id, lin, eu) {
  const R = PV_abrirRelacao_(id), c = CacheService.getScriptCache(), k = PV_chave_(R.ss, lin);
  if (c.get(k) === eu) c.remove(k);
}

/** Valor como deve ir para a célula. Nunca deixa um texto virar fórmula. */
function PV_valor_(k, t) {
  t = String(t == null ? '' : t).trim();
  if (k === 'kg' || k === 'bag' || k === 'vol') {
    if (t === '') return '';
    if (!/^\d{1,4}$/.test(t)) throw new Error('Peso e número de bagagens: use só número inteiro.');
    return Number(t);
  }
  if (k === 'lacre') {
    const n = t.split(/[\s,;\/]+/).filter(Boolean);
    if (n.some(x => !/^\d{1,7}$/.test(x))) throw new Error('Lacre: use só números, com até 7 dígitos, separados por espaço.');
    return n.length === 1 ? Number(n[0]) : n.join(' ');
  }
  if (k === 'sit') return t || '-';
  if (k === 'cpf' && /^\d{11}$/.test(t)) return t.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (/^[=+\-@]/.test(t) || (k === 'cpf' && /^\d+$/.test(t))) return "'" + t;
  return t;
}

/** Trava, confere se a linha ainda está como a tela mostrava e só então escreve. */
function PV_gravar_(id, lin, eu, antes, fazer) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const R = PV_abrirRelacao_(id);
    if (!(lin >= 11 && lin <= R.fim && lin === Math.floor(lin))) throw new Error('Linha inválida.');
    const dono = CacheService.getScriptCache().get(PV_chave_(R.ss, lin));
    if (dono && dono !== eu) return { ok: false, motivo: 'Este passageiro está EM USO por outra pessoa.' };
    const agora = PV_pax_(R.v[lin - 1], R.C);
    if (PV_CAMPOS.some(k => agora[k] !== antes[k]))
      return { ok: false, motivo: 'Alguém mudou este passageiro na planilha. Nada foi gravado: confira e tente de novo.' };
    fazer(R, agora);
    SpreadsheetApp.flush();
    return { ok: true };
  } finally { trava.releaseLock(); }
}

/**
 * Deixa a célula SITUAÇÃO com o mesmo visual das outras (lista suspensa colorida):
 * copia a formatação e a lista de outra linha que já tem a lista. Não copia valor.
 */
function PV_reporLista_(R, lin) {
  try {
    const col = R.C.sit + 1, cel = R.sh.getRange(lin, col);
    for (let l = 11; l <= R.fim; l++) {
      const modelo = R.sh.getRange(l, col);
      if (l === lin || !modelo.getDataValidation()) continue;
      modelo.copyTo(cel, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      modelo.copyTo(cel, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
      return;
    }
  } catch (e) { console.warn('Lista da SITUAÇÃO: ' + e.message); }   // o dado é mais importante que a aparência
}

function PV_escrever_(R, lin, novos, agora) {
  if (novos.sit !== undefined) PV_reporLista_(R, lin);
  const feitos = [];
  try {
    Object.keys(novos).forEach(k => {
      const cel = R.sh.getRange(lin, R.C[k] + 1), velho = cel.getValue();
      if (k === 'lacre' && typeof novos[k] === 'number') { try { cel.setNumberFormat('0000000'); } catch (e) {} }
      cel.setValue(novos[k]);
      feitos.push([cel, velho]);
    });
    SpreadsheetApp.flush();
  } catch (e) {
    feitos.forEach(x => x[0].setValue(x[1]));
    throw new Error('A planilha não aceitou o valor, nada foi mudado. ' + e.message);
  }
}

function PV_salvar_(id, lin, eu, antes, depois) {
  return PV_gravar_(id, lin, eu, antes, (R, agora) => {
    const novos = {};
    PV_CAMPOS.forEach(k => {
      if (depois[k] === undefined || String(depois[k]).trim() === agora[k]) return;
      if (R.C[k] < 0) throw new Error('Não achei a coluna de ' + (k === 'sit' ? 'SITUAÇÃO' : k.toUpperCase()) + ' nesta relação. Nada foi gravado.');
      novos[k] = PV_valor_(k, depois[k]);
    });
    if (novos.nome === '') throw new Error('O nome não pode ficar vazio. Para retirar a pessoa, use Excluir.');
    // situação confirmada sem mudar: só conserta o visual da célula
    if (depois.sit !== undefined && novos.sit === undefined && R.C.sit >= 0) PV_reporLista_(R, lin);
    PV_escrever_(R, lin, novos, agora);
  });
}

/**
 * Inclui um passageiro na primeira linha livre da lista, já como PRESENTE. Não cria linhas.
 * Prefere linha sem nome e sem responsável; se não houver, usa uma reservada (ex.: PAX OFRAG) sem nome.
 */
function PV_incluir_(id, d) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const R = PV_abrirRelacao_(id), C = R.C;
    const nome = String(d.nome || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!nome) throw new Error('Escreva o nome do passageiro.');
    const cpf = String(d.cpf || '').replace(/\D/g, '');
    const txt = (l, k) => C[k] < 0 ? '' : String(l[C[k]]).trim();
    const linhas = R.v.slice(10, R.fim);
    const igual = linhas.find((l, n) => !R.escondida(n + 11) && (PV_sa_(txt(l, 'nome')) === PV_sa_(nome) || (cpf.length === 11 && txt(l, 'cpf').replace(/\D/g, '') === cpf)));
    if (igual) return { ok: false, motivo: 'Já está nesta relação: ' + txt(igual, 'nome') + '. Procure pelo nome.' };
    // só linha que a equipe enxerga
    const livre = (l, n) => !txt(l, 'nome') && R.visivel(n + 11);
    let i = linhas.findIndex((l, n) => livre(l, n) && !txt(l, 'resp'));
    if (i < 0) i = linhas.findIndex(livre);
    let lin = i + 11;
    if (i < 0) lin = PV_linhaNova_(R);
    if (!lin) return { ok: false, motivo: 'Não achei linha visível na lista desta relação. Nada foi gravado.' };
    const rota = R.aoLado(/^ROTA ?:/).split('-').pop().trim();
    const dados = Object.assign({}, d, { nome: nome, sit: 'PRESENTE', dest: String(d.dest || txt(linhas[i], 'dest') || rota).trim().toUpperCase() });
    const novos = {};
    PV_CAMPOS.forEach(k => {
      const t = String(dados[k] == null ? '' : dados[k]).trim();
      if (!t) return;
      if (C[k] < 0) { if (k === 'sit') return; throw new Error('Não achei a coluna de ' + k.toUpperCase() + ' nesta relação. Nada foi gravado.'); }
      novos[k] = PV_valor_(k, k === 'resp' || k === 'mot' ? t.toUpperCase() : t);
    });
    PV_escrever_(R, lin, novos);
    return { ok: true, lin: lin, criada: i < 0 };
  } finally { trava.releaseLock(); }
}

/**
 * Lista cheia: cria uma linha visível, fora do bloco oculto e dentro do intervalo das somas.
 * Copia o formato, as listas e as fórmulas (Nº) da última linha visível. Devolve o número dela (0 = não deu).
 */
function PV_linhaNova_(R) {
  const visiveis = [];
  for (let l = 11; l <= R.fim; l++) if (R.visivel(l)) visiveis.push(l);
  if (!visiveis.length) return 0;
  const ultima = visiveis[visiveis.length - 1];
  // com bloco oculto depois: logo abaixo da última visível; sem ele: acima da última, para a soma continuar contando
  const bloco = ultima < R.fim || R.escondida(R.fim + 1) || !R.visivel(R.fim + 1) && R.escondida(R.fim + 2);
  const depois = bloco || visiveis.length < 2 ? ultima : visiveis[visiveis.length - 2];
  const sh = R.sh, larg = sh.getMaxColumns();
  sh.insertRowsAfter(depois, 1);
  const lin = depois + 1;
  sh.showRows(lin, 1);
  const origem = ultima > depois ? ultima + 1 : ultima;
  const modelo = sh.getRange(origem, 1, 1, larg), nova = sh.getRange(lin, 1, 1, larg), T = SpreadsheetApp.CopyPasteType;
  modelo.copyTo(nova, T.PASTE_FORMAT, false);
  modelo.copyTo(nova, T.PASTE_DATA_VALIDATION, false);
  modelo.getFormulas()[0].forEach((f, c) => { if (f && !/ARRAYFORMULA/i.test(f)) sh.getRange(origem, c + 1).copyTo(sh.getRange(lin, c + 1), T.PASTE_FORMULA, false); });
  SpreadsheetApp.flush();
  return lin;
}

/** Excluir = esvaziar os dados daquele passageiro. A linha continua no lugar. */
function PV_excluir_(id, lin, eu, antes) {
  return PV_gravar_(id, lin, eu, antes, (R, agora) => {
    const novos = {};
    PV_CAMPOS.forEach(k => { if (R.C[k] >= 0 && agora[k] !== '') novos[k] = k === 'sit' ? '-' : ''; });
    PV_escrever_(R, lin, novos, agora);
  });
}

// A tela fica aqui dentro, para ser um arquivo só.
const PV_CHECKIN_ = [
"<!DOCTYPE html>",
"<html><head><base target=\"_top\"><meta charset=\"utf-8\"><style>",
"*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#0b2a52;background:#fff}button,input{font:inherit;color:inherit}button{cursor:pointer}[hidden]{display:none!important}",
"#top{background:#0b2a52;color:#fff;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;font-size:17px;font-weight:bold}",
"#top button{color:#fff;background:none;border:1px solid #8aa0c4;border-radius:7px;padding:5px 12px;font-size:14px}",
"main{padding:14px 20px}#q{width:100%;border:3px solid #c5cede;border-radius:10px;padding:10px 16px;font-size:24px}",
"#st{min-height:22px;margin-top:8px;font-size:16px;font-weight:bold;color:#137333}#st.mal{color:#b3261e}",
"#voos button{display:block;width:100%;text-align:left;margin-top:10px;padding:18px 20px;font-size:24px;font-weight:bold;border:3px solid #c5cede;border-radius:10px;background:#fff}",
"#filtros{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px}#filtros button{border:2px solid #c5cede;background:#fff;border-radius:16px;padding:4px 12px;font-size:15px;font-weight:bold}#filtros button.on{background:#0b2a52;border-color:#0b2a52;color:#fff}",
"#lista{max-height:calc(100vh - 320px);min-height:150px;overflow-y:auto}",
"#lista div{padding:9px 14px;font-size:22px;font-weight:bold;border-bottom:1px solid #e3e8f2;display:flex;justify-content:space-between;cursor:pointer}",
"#lista div.on{background:#dbe8fd}#lista small{font-size:14px;color:#5b6b88;align-self:center;white-space:nowrap;margin-left:12px}",
"#lista b{display:inline-block;min-width:130px;text-align:center;border-radius:12px;padding:3px 10px;margin-left:8px;color:#fff;background:#5b6b88}",
"#lista .s-p{background:#e6f4ea}#lista .s-p b{background:#137333}#lista .s-f{background:#fce8e6}#lista .s-f b{background:#b3261e}",
"#lista .s-v{background:#fef0d9}#lista .s-v b{background:#b45309}#lista .s-c{background:#eceef1;color:#6b7280}#lista .s-c b{background:#374151}",
"#lista div.on{box-shadow:inset 0 0 0 3px #1a73e8}",
"#nome{font-size:46px;font-weight:bold;margin:4px 0;line-height:1.1}#dados{font-size:21px;color:#5b6b88;margin-bottom:12px}#dados b{color:#0b2a52}",
".tres{display:flex;gap:16px}.tres label{flex:1;font-size:15px;font-weight:bold;color:#5b6b88}",
".tres input{display:block;width:100%;margin-top:6px;border:3px solid #c5cede;border-radius:10px;height:80px;font-size:50px;font-weight:bold;text-align:center;color:#0b2a52}",
".tres.txt{margin-top:12px}.tres label{min-width:0}.tres.txt input{height:52px;font-size:22px;text-transform:uppercase}",
"#mais{display:block;margin:0 0 10px auto;border:2px solid #0b2a52;background:#fff;border-radius:8px;font-size:18px;font-weight:bold;padding:9px 18px}",
".novo{margin-bottom:12px}",
"input:focus{outline:none;border-color:#1a73e8!important;box-shadow:0 0 0 5px #cfe0fb}",
"#semp{display:block;width:100%;margin-top:10px;background:#fff;color:#b3261e;border:3px solid #b3261e;border-radius:10px;font-size:19px;font-weight:bold;padding:11px}",
"#ok{display:block;width:100%;margin-top:16px;background:#137333;color:#fff;border:0;border-radius:12px;font-size:28px;font-weight:bold;padding:16px}",
".outros{display:flex;gap:12px;margin-top:12px}.outros button{flex:1;border:2px solid #c5cede;background:#fff;border-radius:8px;font-size:19px;font-weight:bold;padding:12px}",
"button:disabled{opacity:.5}",
".caixa{position:fixed;inset:0;background:rgba(11,42,82,.55);display:flex;align-items:center;justify-content:center;z-index:9}",
".caixa>div{background:#fff;border-radius:14px;padding:24px;width:90%;max-width:520px;text-align:center;font-size:22px}",
".caixa button{border:2px solid #0b2a52;background:#fff;border-radius:10px;font-size:20px;font-weight:bold;padding:12px 22px;margin:14px 6px 0}",
".caixa input{width:100%;margin-top:12px;border:3px solid #c5cede;border-radius:10px;padding:10px;font-size:24px;text-align:center}",
"#sim{border-color:#b3261e;color:#b3261e}",
"#lac{display:flex;gap:16px;margin-top:12px;align-items:stretch}#lac label{flex:2;font-size:15px;font-weight:bold;color:#5b6b88}",
"#lac input{display:block;width:100%;margin-top:6px;border:3px solid #c5cede;border-radius:10px;height:52px;font-size:30px;font-weight:bold;text-align:center;color:#0b2a52}",
"#cor{flex:1;border-radius:10px;border:3px solid #c5cede;display:flex;align-items:center;justify-content:center;text-align:center;font-size:26px;font-weight:bold}",
"#linfo{display:flex;gap:12px;align-items:center;justify-content:space-between;min-height:30px;margin-top:4px;font-size:18px;font-weight:bold}",
"#linfo.mal{color:#b3261e}#prox{border:2px solid #0b2a52;background:#fff;border-radius:8px;font-size:16px;font-weight:bold;padding:3px 10px;white-space:nowrap}",
"@media (max-height:749px){main{padding-top:8px}#nome{font-size:36px}#dados{margin-bottom:6px;font-size:18px}.tres input{height:58px;font-size:38px}.tres.txt{margin-top:8px}.tres.txt input{height:40px}#lac{margin-top:8px}#lac input{height:40px;font-size:24px}#ok{margin-top:6px;padding:10px;font-size:24px}#semp{margin-top:6px;padding:7px}.outros{margin-top:8px}.outros button{padding:8px}}",
"#abas{display:flex;flex-wrap:wrap;gap:4px;background:#e3e8f2;padding:6px 20px 0}",
"#abas span{display:flex;border-radius:8px 8px 0 0;background:#c5cede}#abas span.on{background:#fff}",
"#abas button{background:none;border:0;font-size:16px;font-weight:bold;padding:8px 12px}#abas button+button{padding:8px 10px;color:#5b6b88}",
"/* ficha do passageiro grande, quando a tela tem altura para ela */",
"@media (min-height:750px){",
"#fm{max-width:1400px;margin:0 auto}",
"#nome{font-size:64px}#dados{font-size:28px;margin-bottom:22px}",
".tres{gap:22px}.tres label{font-size:20px}",
".tres input{height:130px;font-size:84px;border-width:4px;margin-top:8px}",
".tres.txt{margin-top:22px}.tres.txt input{height:80px;font-size:32px}",
"#ok{font-size:38px;padding:26px;margin-top:28px}#semp{font-size:26px;padding:16px}",
".outros{gap:18px;margin-top:20px}.outros button{font-size:25px;padding:20px}",
"}",
"</style></head><body>",
"<div id=\"top\"><span id=\"voo\">CHECK-IN</span><span><span id=\"cont\"></span> &nbsp; <button id=\"fec\" type=\"button\">Fechar</button></span></div>",
"<div id=\"abas\" hidden></div>",
"<main>",
"<div id=\"voos\" hidden></div>",
"<button type=\"button\" id=\"mais\">+ Incluir passageiro</button>",
"<input id=\"q\" autocomplete=\"off\" placeholder=\"Digite parte do nome ou do CPF e aperte Enter\">",
"<div id=\"st\">Carregando a lista…</div>",
"<div id=\"filtros\" hidden></div>",
"<div id=\"lista\"></div>",
"<form id=\"fm\" autocomplete=\"off\" hidden>",
"<div id=\"nome\"></div><div id=\"dados\"></div>",
"<div class=\"tres txt novo\" hidden><label style=\"flex:3\">NOME (com posto)<input name=\"nome\"></label><label>DESTINO<input name=\"dest\"></label><label>PRIORIDADE<input name=\"pri\" inputmode=\"numeric\"></label></div>",
"<div class=\"tres\"><label>PESO DO PASSAGEIRO (kg)<input name=\"kg\" inputmode=\"numeric\"></label><label>PESO DA BAGAGEM (kg)<input name=\"bag\" inputmode=\"numeric\"></label><label>Nº BAGAGEM<input name=\"vol\" inputmode=\"numeric\"></label></div>",
"<div class=\"tres txt\"><label>CPF<input name=\"cpf\"></label><label>RESPONSÁVEL PELA INSCRIÇÃO<input name=\"resp\"></label><label>MOTIVO<input name=\"mot\"></label></div>",
"<div id=\"lac\"><label>LACRE (1º número; fora de sequência, separe com espaço)<input name=\"lacre\" inputmode=\"numeric\"></label><div id=\"cor\"></div></div>",
"<div id=\"linfo\"><span id=\"ltxt\"></span><button type=\"button\" id=\"prox\" hidden></button></div>",
"<button id=\"ok\">✔ PRESENTE — salvar e chamar o próximo (Enter)</button>",
"<button type=\"button\" id=\"semp\" hidden>Marcar presente SEM o peso do passageiro</button>",
"<div class=\"outros\"><button type=\"button\" data-v=\"FALTOU\">Faltou</button><button type=\"button\" data-v=\"VOLTAR A FILA\">Voltar à fila</button><button type=\"button\" data-v=\"CANCELAR\">Cancelar embarque</button><button type=\"button\" id=\"volta\">Voltar sem salvar (Esc)</button></div>",
"</form>",
"</main>",
"<div id=\"conf\" class=\"caixa\" hidden><div><div id=\"pergunta\"></div><button type=\"button\" id=\"nao\">Não, manter presente</button><button type=\"button\" id=\"sim\">Sim, tirar o presente</button></div></div>",
"<div id=\"porta\" class=\"caixa\" hidden><div><form id=\"fs\">Senha do check-in<input id=\"senha\" type=\"password\" autocomplete=\"current-password\"><label style=\"display:flex;justify-content:center;align-items:center;gap:8px;margin-top:10px;font-size:17px\"><input id=\"ver\" type=\"checkbox\" style=\"width:20px;height:20px;margin:0\">Mostrar senha</label><div id=\"serro\" style=\"color:#b3261e;font-size:16px;margin-top:8px\"></div><button>Entrar</button></form></div></div>",
"<script>",
"// ID vazio = a planilha aberta; na página (link) é a relação escolhida",
"var ID = '', NA_WEB = false, RELAS = [];",
"// na página (link) toda chamada passa pela porta, que confere a senha de quem não é o dono",
"var PORTA = true, SENHA = '';",
"try { SENHA = SENHA || localStorage.getItem('pcan_senha') || ''; } catch (e) {}",
"var EU = Math.random().toString(36).slice(2) + Date.now();",
"var D = null, E = null, escolheu = false, achados = [], sel = 0, pendentes = 0, renova = null;",
"var FILTROS = [['', 'TODOS'], ['PRESENTE', 'PRESENTES'], ['-', 'AGUARDANDO'], ['FALTOU', 'FALTOU'], ['VOLTAR A FILA', 'VOLTA À FILA'], ['CANCELAR', 'CANCELADOS']];",
"var FILTRO = '';",
"function doFiltro(f) { return D.pax.filter(function (p) { return !f || p.sit === f; }); }",
"var ROTULO = { 'PRESENTE': 'PRESENTE', 'FALTOU': 'FALTOU', 'VOLTAR A FILA': 'VOLTA À FILA', 'CANCELAR': 'CANCELADO' };",
"function el(i) { return document.getElementById(i); }",
"function esc(t) { return String(t).replace(/[&<>\"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }",
"function sem(t) { return String(t).toUpperCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); }",
"function inteiro(t) { return t === '' ? '' : String(Math.round(Number(String(t).replace(',', '.').replace(/[^\\d.]/g, '')) || 0)); }",
"function aviso(t, mal) { el('st').textContent = t; el('st').className = mal ? 'mal' : ''; }",
"function chama(fn, args, ok, falha) {",
"  var r = google.script.run.withSuccessHandler(ok || function () {}).withFailureHandler(falha || function (e) { aviso('Erro: ' + e.message, true); });",
"  if (PORTA) r.PV_porta(SENHA, fn, args); else r[fn].apply(null, args);",
"}",
"function carregar(depois) {",
"  var de = ID;",
"  chama('PV_ler', [ID, EU], function (d) {",
"    if (de !== ID) return;",
"    D = d;",
"    el('voo').textContent = 'CHECK-IN · ' + d.modelo + ' · ' + d.rota;",
"    el('cont').textContent = 'PRESENTES ' + d.pax.filter(function (p) { return p.sit === 'PRESENTE'; }).length + ' de ' + d.pax.length;",
"    filtros();",
"    if (!E) listar(true);",
"    if (depois) depois();",
"  });",
"}",
"// botões de filtro com a quantidade de cada grupo",
"function filtros() {",
"  el('filtros').innerHTML = FILTROS.map(function (f) {",
"    return '<button type=\"button\" data-f=\"' + f[0] + '\"' + (f[0] === FILTRO ? ' class=\"on\"' : '') + '>' + f[1] + ' ' + doFiltro(f[0]).length + '</button>';",
"  }).join('');",
"  el('filtros').hidden = false;",
"}",
"function listar(atualizando) {",
"  if (!D) return;",
"  var antes = atualizando === true ? { sel: sel, escolheu: escolheu, rolagem: el('lista').scrollTop } : null;",
"  var termos = sem(el('q').value).split(/\\s+/).filter(Boolean), num = el('q').value.replace(/\\D/g, '');",
"  achados = D.pax.filter(function (p) {",
"    if (!termos.length) return !FILTRO || p.sit === FILTRO;",
"    if (num.length >= 3 && p.cpf.replace(/\\D/g, '').indexOf(num) >= 0) return true;",
"    var n = sem(p.nome);",
"    return termos.every(function (t) { return n.indexOf(t) >= 0; });",
"  });",
"  sel = antes ? Math.min(antes.sel, Math.max(0, achados.length - 1)) : 0;",
"  escolheu = antes ? antes.escolheu : false;",
"  pintar();",
"  el('lista').scrollTop = antes ? antes.rolagem : 0;",
"}",
"var CLASSE = { 'PRESENTE': 's-p', 'FALTOU': 's-f', 'VOLTAR A FILA': 's-v', 'CANCELAR': 's-c' };",
"function pintar() {",
"  el('lista').innerHTML = achados.map(function (p, i) {",
"    var classes = (CLASSE[p.sit] || '') + (i === sel && (escolheu || el('q').value.trim()) ? ' on' : '');",
"    return '<div data-i=\"' + i + '\" class=\"' + classes + '\"><span>' + esc(p.nome) + '</span><small>' + esc(p.dest) + (p.uso ? ' · aberto em outra tela' : '') +",
"      ' <b>' + esc(p.sit === '-' ? 'aguardando' : ROTULO[p.sit] || p.sit) + '</b></small></div>';",
"  }).join('') || (D.pax.length ? (el('q').value ? '<div>Nenhum nome encontrado</div>' : '<div>Ninguém neste filtro</div>') : '<div>A relação está vazia</div>');",
"}",
"function rolar() { var d = el('lista').children[sel]; if (d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest' }); }",
"function abrir(p) {",
"  if (!p) return;",
"  aviso('');",
"  modo(false);",
"  E = { p: p, ini: {} };",
"  var f = el('fm').elements;",
"  ['kg', 'bag', 'vol'].forEach(function (k) { E.ini[k] = f[k].value = inteiro(p[k]); });",
"  ['cpf', 'resp', 'mot'].forEach(function (k) { E.ini[k] = f[k].value = p[k]; });",
"  E.ini.lacre = f.lacre.value = partes(p.lacre).map(function (x) { return /^\\d{1,7}$/.test(x) ? sete(x) : x; }).join(' ');",
"  lacres();",
"  el('nome').textContent = p.nome;",
"  el('dados').innerHTML = 'DESTINO <b>' + esc(p.dest || '—') + '</b> · PRIORIDADE <b>' + esc(p.pri || '—') + '</b> · ' + esc(p.sit === '-' ? 'aguardando' : p.sit);",
"  el('lista').hidden = el('q').hidden = el('mais').hidden = el('filtros').hidden = true;",
"  el('fm').hidden = false;",
"  desenharAbas();",
"  travar(false);",
"  f.kg.focus();",
"  f.kg.select();",
"  var meu = E;",
"  el('semp').hidden = true;",
"  travar(true);",
"  chama('PV_segurar', [ID, p.lin, EU, true], function (livre) {",
"    if (E !== meu) return chama('PV_soltar', [ID, p.lin, EU]);",
"    travar(false);",
"    if (!livre) aviso('Atenção: este passageiro foi aberto em outra tela há pouco. Confira antes de salvar.', true);",
"  }, function (e) { if (E === meu) travar(false); aviso('Erro: ' + e.message, true); });",
"  renova = setInterval(function () { chama('PV_segurar', [ID, p.lin, EU]); }, 30000);",
"}",
"function travar(v) {",
"  [el('ok'), el('semp')].concat([].slice.call(document.querySelectorAll('[data-v]'))).forEach(function (b) { b.disabled = v; });",
"  if (!v && E && E.fila) { var x = E.fila; E.fila = null; salvar(x[0], x[1]); }",
"}",
"function voltar() {",
"  el('conf').hidden = true;",
"  clearInterval(renova);",
"  E = null;",
"  el('fm').hidden = true;",
"  el('lista').hidden = el('q').hidden = el('mais').hidden = el('filtros').hidden = false;",
"  el('q').value = '';",
"  desenharAbas();",
"  listar();",
"  el('q').focus();",
"}",
"// mesma ficha para quem não está na relação",
"function modo(novo) {",
"  el('nome').hidden = el('dados').hidden = novo;",
"  document.querySelector('.novo').hidden = !novo;",
"  [].forEach.call(document.querySelectorAll('[data-v]'), function (b) { b.hidden = novo; });",
"  el('ok').textContent = novo ? '✔ INCLUIR como PRESENTE (Enter)' : '✔ PRESENTE — salvar e chamar o próximo (Enter)';",
"  el('semp').textContent = novo ? 'Incluir SEM o peso do passageiro' : 'Marcar presente SEM o peso do passageiro';",
"  el('semp').hidden = true;",
"}",
"function novoPassageiro() {",
"  if (!D) return;",
"  var digitado = el('q').value.trim(), f = el('fm').elements;",
"  el('fm').reset();",
"  aviso('');",
"  modo(true);",
"  E = { novo: true };",
"  if (!/\\d/.test(digitado)) f.nome.value = digitado.toUpperCase();",
"  f.dest.value = String(D.rota).split('-').pop().trim();",
"  lacres();",
"  el('lista').hidden = el('q').hidden = el('mais').hidden = el('filtros').hidden = true;",
"  el('fm').hidden = false;",
"  desenharAbas();",
"  el('ok').disabled = el('semp').disabled = false;",
"  (f.nome.value ? f.kg : f.nome).focus();",
"}",
"el('mais').onclick = novoPassageiro;",
"function confirmarLacre(segue) {",
"  var r = repetido();",
"  respondeu = segue;",
"  el('pergunta').innerHTML = 'O lacre <b>' + sete(r.n) + '</b> já está em<br><b>' + esc(r.nome) + '</b>.<br>Salvar mesmo assim?';",
"  el('nao').textContent = 'Não, corrigir'; el('sim').textContent = 'Sim, salvar';",
"  el('conf').hidden = false;",
"  el('nao').focus();",
"}",
"function incluir(semPeso, confirmado) {",
"  var f = el('fm').elements, d = {}, meu = E;",
"  if (el('ok').disabled) return;",
"  ['nome', 'cpf', 'dest', 'pri', 'kg', 'bag', 'vol', 'resp', 'mot', 'lacre'].forEach(function (k) { d[k] = f[k].value.trim(); });",
"  if (!d.nome) { f.nome.focus(); return aviso('Escreva o nome do passageiro.', true); }",
"  if (['kg', 'bag', 'vol'].some(function (k) { return !/^\\d{0,4}$/.test(d[k]); })) return aviso('Peso e bagagem: use só número inteiro.', true);",
"  if (!semPeso && !(Number(d.kg) > 0)) { el('semp').hidden = false; f.kg.focus(); return aviso('Falta o peso do passageiro. Digite o peso e aperte Enter.', true); }",
"  if (D.semLacre) d.lacre = '';",
"  if (partes(d.lacre).some(function (x) { return !/^\\d{1,7}$/.test(x); })) return aviso('Lacre: use só números, até 7 dígitos.', true);",
"  if (!confirmado && d.lacre && repetido()) return confirmarLacre(function () { incluir(semPeso, true); });",
"  el('ok').disabled = el('semp').disabled = true;",
"  pendentes++;",
"  aviso('Incluindo ' + d.nome + '…');",
"  var falhou = function (motivo) { pendentes--; if (E === meu) el('ok').disabled = el('semp').disabled = false; aviso('NÃO INCLUIU ' + d.nome + ': ' + motivo, true); };",
"  chama('PV_incluir', [ID, d], function (r) {",
"    if (!r.ok) return falhou(r.motivo);",
"    pendentes--;",
"    if (E === meu) voltar();",
"    aviso('✔ ' + d.nome.toUpperCase() + ' incluído e PRESENTE (linha ' + r.lin + (r.criada ? ', criada agora' : '') + ')');",
"    carregar();",
"  }, function (e) { falhou(e.message); });",
"}",
"",
"// salva em segundo plano: a busca volta na hora para o próximo",
"function salvar(sit, semPeso, confirmado, lacreOk) {",
"  if (!E) return;",
"  if (E.novo) return incluir(semPeso);",
"  // ainda confirmando a linha: guarda o Enter e salva assim que liberar",
"  if (el('ok').disabled) { E.fila = [sit, semPeso]; return; }",
"  // tirar o PRESENTE de quem já fez o check-in pede confirmação",
"  if (!confirmado && E.p.sit === 'PRESENTE' && sit !== 'PRESENTE') return perguntar(sit, semPeso);",
"  var p = E.p, f = el('fm').elements, d = {}, ruim = false;",
"  ['kg', 'bag', 'vol'].forEach(function (k) {",
"    var v = f[k].value.trim();",
"    if (!/^\\d{0,4}$/.test(v)) ruim = true;",
"    if (v !== E.ini[k]) d[k] = v;",
"  });",
"  // texto em CAIXA ALTA: o que a tela grava não passa pela automação da planilha",
"  ['cpf', 'resp', 'mot'].forEach(function (k) {",
"    var v = f[k].value.trim();",
"    if (v !== E.ini[k]) d[k] = v.toUpperCase();",
"  });",
"  if (ruim) return aviso('Peso e bagagem: use só número inteiro.', true);",
"  if (sit === 'PRESENTE' && !semPeso && !(Number(f.kg.value) > 0)) {",
"    el('semp').hidden = false;",
"    f.kg.focus();",
"    return aviso('Falta o peso do passageiro. Digite o peso e aperte Enter.', true);",
"  }",
"  if (!D.semLacre && f.lacre.value.trim() !== E.ini.lacre) {",
"    if (partes(f.lacre.value).some(function (x) { return !/^\\d{1,7}$/.test(x); })) return aviso('Lacre: use só números, até 7 dígitos.', true);",
"    d.lacre = f.lacre.value.trim();",
"  }",
"  if (!lacreOk && !D.semLacre && sit === 'PRESENTE' && f.lacre.value.trim() && repetido()) return confirmarLacre(function () { salvar(sit, semPeso, confirmado, true); });",
"  if (!D.semSit) d.sit = sit;",
"  var de = ID, onde = ABAS.length > 1 ? ' [' + curto(ABAS.filter(function (a) { return a.id === ID; })[0].nome) + ']' : '';",
"  var solta = function () { chama('PV_soltar', [de, p.lin, EU]); };",
"  voltar();",
"  if (!Object.keys(d).length) { solta(); return aviso(p.nome + ': nada a mudar.'); }",
"  pendentes++;",
"  aviso('Salvando ' + p.nome + '…');",
"  var falhou = function (motivo) { pendentes--; aviso('NÃO SALVOU ' + p.nome + onde + ': ' + motivo, true); solta(); carregar(); };",
"  chama('PV_salvar', [de, p.lin, EU, p, d], function (r) {",
"    if (!r.ok) return falhou(r.motivo);",
"    pendentes--;",
"    aviso('✔ ' + p.nome + ' — ' + ROTULO[sit] + ' salvo' + (D.semSit ? ' (esta relação não tem coluna SITUAÇÃO)' : ''));",
"    solta();",
"    carregar();",
"  }, function (e) { falhou(e.message); });",
"}",
"var respondeu = null;",
"function perguntar(sit, semPeso) {",
"  el('nao').textContent = 'Não, manter presente'; el('sim').textContent = 'Sim, tirar o presente';",
"  respondeu = function () { salvar(sit, semPeso, true); };",
"  el('pergunta').innerHTML = 'Deseja realmente <b>tirar o PRESENTE</b> de<br><b>' + esc(E.p.nome) + '</b>?<br>Ficará como <b>' + esc(ROTULO[sit]) + '</b>.';",
"  el('conf').hidden = false;",
"  el('nao').focus();",
"}",
"el('nao').onclick = function () { el('conf').hidden = true; respondeu = null; };",
"el('sim').onclick = function () { el('conf').hidden = true; if (respondeu) respondeu(); respondeu = null; };",
"el('conf').onkeydown = function (e) { if (e.key === 'Escape') el('nao').onclick(); };",
"var CORES = { 'AMARELO': '#fde047', 'AMARELA': '#fde047', 'AZUL': '#1d4ed8', 'AZUL CLARO': '#7dd3fc', 'VERDE': '#15803d', 'VERMELHO': '#c81e1e', 'VERMELHA': '#c81e1e',",
"  'LARANJA': '#f97316', 'ROXO': '#6d28d9', 'ROXA': '#6d28d9', 'LILAS': '#c4b5fd', 'ROSA': '#f9a8d4', 'BRANCO': '#ffffff', 'BRANCA': '#ffffff', 'PRETO': '#111111', 'PRETA': '#111111', 'CINZA': '#9ca3af', 'MARROM': '#7c4a21' };",
"var ESCUROS = ['#1d4ed8', '#15803d', '#c81e1e', '#6d28d9', '#111111', '#7c4a21'];",
"function sete(n) { return ('000000' + n).slice(-7); }",
"function partes(t) { return String(t || '').split(/[\\s,;\\/]+/).filter(Boolean); }",
"// todos os lacres de um passageiro: um número só vale para as malas em sequência",
"function lacresDe(texto, vol) {",
"  var n = partes(texto).filter(function (x) { return /^\\d{1,7}$/.test(x); }).map(Number);",
"  if (n.length !== 1) return n;",
"  var q = Math.min(50, Math.max(1, Number(vol) || 1));",
"  for (var i = 1; i < q; i++) n.push(n[0] + i);",
"  return n;",
"}",
"function destinoAtual() { return String(E && E.novo ? el('fm').elements.dest.value : E && E.p.dest || '').trim().toUpperCase(); }",
"function repetido() {",
"  var f = el('fm').elements, meus = lacresDe(f.lacre.value, f.vol.value), vistos = {}, i;",
"  for (i = 0; i < meus.length; i++) { if (vistos[meus[i]]) return { n: meus[i], nome: 'este mesmo passageiro' }; vistos[meus[i]] = 1; }",
"  var outro = null;",
"  D.pax.forEach(function (p) {",
"    if (outro || (E.p && p.lin === E.p.lin)) return;",
"    lacresDe(p.lacre, p.vol).forEach(function (n) { if (vistos[n]) outro = { n: n, nome: p.nome }; });",
"  });",
"  return outro;",
"}",
"// próximo da sequência: o maior lacre já usado na mesma cor, mais um",
"function proximo(cor) {",
"  var maior = 0;",
"  D.pax.forEach(function (p) {",
"    if (E.p && p.lin === E.p.lin) return;",
"    if (((D.cores || {})[p.dest] || p.dest) !== cor) return;",
"    lacresDe(p.lacre, p.vol).forEach(function (n) { if (n > maior) maior = n; });",
"  });",
"  return maior ? maior + 1 : 0;",
"}",
"function lacres() {",
"  if (!D || !E) return;",
"  el('lac').hidden = el('linfo').hidden = !!D.semLacre;",
"  if (D.semLacre) return;",
"  var f = el('fm').elements, dest = destinoAtual(), cor = (D.cores || {})[dest] || '', fundo = CORES[sem(cor)] || '';",
"  el('cor').textContent = (cor || 'SEM COR') + (dest ? ' · ' + dest : '');",
"  el('cor').style.background = fundo || '#fff';",
"  el('cor').style.color = ESCUROS.indexOf(fundo) >= 0 ? '#fff' : '#0b2a52';",
"  var n = partes(f.lacre.value), vol = Number(f.vol.value) || 1, todos = lacresDe(f.lacre.value, f.vol.value), txt = '', mal = false;",
"  if (n.some(function (x) { return !/^\\d{1,7}$/.test(x); })) { txt = 'Lacre: use só números, até 7 dígitos.'; mal = true; }",
"  else if (n.length === 1) txt = vol > 1 ? sete(todos[0]) + ' a ' + sete(todos[todos.length - 1]) + ' · ' + vol + ' malas' : sete(todos[0]);",
"  else if (n.length > 1) {",
"    txt = todos.map(sete).join(' / ') + ' · ' + n.length + ' lacres';",
"    if (n.length !== vol) { txt += ' para ' + vol + ' mala(s): confira'; mal = true; }",
"  }",
"  var r = !mal && n.length ? repetido() : null;",
"  if (r) { txt = 'LACRE REPETIDO ' + sete(r.n) + ': já está em ' + r.nome; mal = true; }",
"  el('ltxt').textContent = txt;",
"  el('linfo').className = mal ? 'mal' : '';",
"  var p = n.length ? 0 : proximo(cor || dest);",
"  el('prox').hidden = !p;",
"  el('prox').textContent = p ? 'Usar o próximo: ' + sete(p) + ' (tecla +)' : '';",
"  el('prox').onclick = function () { f.lacre.value = sete(p); lacres(); f.lacre.focus(); };",
"}",
"['lacre', 'vol', 'dest'].forEach(function (k) { el('fm').elements[k].oninput = lacres; });",
"el('fm').elements.lacre.onblur = function () {",
"  var t = this.value, n = partes(t);",
"  if (n.length && n.every(function (x) { return /^\\d{1,7}$/.test(x); })) this.value = n.map(sete).join(' ');",
"};",
"el('fm').addEventListener('keydown', function (e) {",
"  if (e.key === '+' && !el('prox').hidden && !el('linfo').hidden) { e.preventDefault(); el('prox').onclick(); }",
"});",
"// vários voos abertos, um por aba (ficam guardados neste computador)",
"var ABAS = [];",
"function curto(n) { return String(n).replace(/^\\s*RELA\\S*\\s+/i, '').replace(/(\\d\\d\\.\\d\\d)\\.\\d\\d/, '$1'); }",
"function guardarAbas() { try { localStorage.setItem('pcan_abas', JSON.stringify(ABAS)); } catch (e) {} }",
"function desenharAbas() {",
"  el('abas').hidden = !NA_WEB || !ABAS.length || !!E;",
"  el('abas').innerHTML = ABAS.map(function (v, i) {",
"    return '<span' + (v.id === ID ? ' class=\"on\"' : '') + '><button type=\"button\" data-a=\"' + i + '\">' + esc(curto(v.nome)) +",
"      '</button><button type=\"button\" data-x=\"' + i + '\" title=\"Fechar esta aba\">×</button></span>';",
"  }).join('');",
"}",
"function abrirVoo(v) {",
"  var aba = ABAS.filter(function (a) { return a.id === v.id; })[0];",
"  if (!aba) ABAS.push(aba = { id: v.id, nome: v.nome });",
"  ID = aba.id;",
"  D = null;",
"  FILTRO = aba.filtro || '';",
"  guardarAbas();",
"  desenharAbas();",
"  el('voos').hidden = true;",
"  el('q').hidden = el('lista').hidden = el('fec').hidden = el('mais').hidden = false;",
"  el('filtros').hidden = true;",
"  el('lista').innerHTML = '';",
"  el('q').value = '';",
"  el('cont').textContent = '';",
"  el('voo').textContent = 'CHECK-IN · ' + curto(aba.nome);",
"  aviso('Carregando a lista…');",
"  carregar(function () { aviso(''); });",
"  el('q').focus();",
"}",
"el('abas').onclick = function (e) {",
"  var b = e.target.closest('button');",
"  if (!b) return;",
"  if (b.hasAttribute('data-a')) return abrirVoo(ABAS[b.getAttribute('data-a')]);",
"  var fora = ABAS.splice(Number(b.getAttribute('data-x')), 1)[0];",
"  guardarAbas();",
"  if (fora.id !== ID) return desenharAbas();",
"  if (ABAS.length) abrirVoo(ABAS[0]); else escolherVoo();",
"};",
"el('q').oninput = listar;",
"el('q').onkeydown = function (e) {",
"  // busca vazia: Enter não abre ninguém (só se escolher com as setas)",
"  if (e.key === 'Enter') { e.preventDefault(); if (el('q').value.trim() || escolheu) abrir(achados[sel]); }",
"  if (e.key === 'ArrowDown') { e.preventDefault(); escolheu = true; sel = Math.max(0, Math.min(achados.length - 1, sel + 1)); pintar(); rolar(); }",
"  if (e.key === 'ArrowUp') { e.preventDefault(); escolheu = true; sel = Math.max(0, sel - 1); pintar(); rolar(); }",
"  if (e.key === 'Escape') fechar();",
"};",
"el('lista').onclick = function (e) { var d = e.target.closest('[data-i]'); if (d) abrir(achados[d.getAttribute('data-i')]); };",
"el('semp').onclick = function () { salvar('PRESENTE', true); };",
"el('fm').onsubmit = function (e) { e.preventDefault(); salvar('PRESENTE'); };",
"el('fm').onkeydown = function (e) {",
"  if (e.key === 'Escape') { sair(); }",
"  if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); salvar('PRESENTE'); }",
"};",
"[].forEach.call(document.querySelectorAll('[data-v]'), function (b) { b.onclick = function () { salvar(b.getAttribute('data-v')); }; });",
"function sair() { if (!E) return; if (!E.novo) chama('PV_soltar', [ID, E.p.lin, EU]); voltar(); }",
"el('volta').onclick = sair;",
"function fechar() {",
"  if (pendentes) { aviso('Aguarde: ainda salvando…'); return setTimeout(fechar, 400); }",
"  if (!NA_WEB) return google.script.host.close();",
"  escolherVoo();",
"}",
"// na página (link): lista os voos de hoje em diante",
"function escolherVoo() {",
"  ID = ''; D = null;",
"  el('voo').textContent = 'CHECK-IN · escolha o voo';",
"  el('cont').textContent = '';",
"  el('q').hidden = el('lista').hidden = el('fec').hidden = el('mais').hidden = el('filtros').hidden = true;",
"  el('voos').hidden = false;",
"  desenharAbas();",
"  aviso('Carregando os voos…');",
"  chama('PV_listar', [], mostrarVoos);",
"}",
"function mostrarVoos(r) {",
"  RELAS = r;",
"  if (ID) return;",
"  aviso(r.length ? '' : 'Nenhuma relação de hoje em diante.');",
"  el('voos').innerHTML = r.map(function (v, i) { return '<button type=\"button\" data-r=\"' + i + '\">' + esc(v.nome) + '</button>'; }).join('');",
"}",
"el('voos').onclick = function (e) {",
"  var b = e.target.closest('[data-r]');",
"  if (b) abrirVoo(RELAS[b.getAttribute('data-r')]);",
"};",
"el('filtros').onclick = function (e) {",
"  var b = e.target.closest('[data-f]');",
"  if (!b) return;",
"  FILTRO = b.getAttribute('data-f');",
"  ABAS.forEach(function (a) { if (a.id === ID) a.filtro = FILTRO; });",
"  el('q').value = '';",
"  filtros();",
"  listar();",
"  el('q').focus();",
"};",
"el('fec').onclick = function () { sair(); fechar(); };",
"function entrar() {",
"  chama('PV_listar', [], function (r) {",
"    el('porta').hidden = true;",
"    try { localStorage.setItem('pcan_senha', SENHA); } catch (e) {}",
"    if (r === null) { el('q').focus(); return carregar(function () { aviso(''); }); }",
"    NA_WEB = true;",
"    el('fec').textContent = '+ Abrir outro voo';",
"    var salvas = [];",
"    try { salvas = JSON.parse(localStorage.getItem('pcan_abas') || '[]'); } catch (e) {}",
"    // só volta a aba de voo que ainda está na lista",
"    RELAS = r;",
"    ABAS = salvas.filter(function (a) { return r.some(function (v) { return v.id === a.id; }); });",
"    if (ABAS.length) abrirVoo(ABAS[0]); else escolherVoo();",
"  }, function (e) {",
"    var t = String(e.message), i = t.indexOf('SENHA:');",
"    if (i < 0) return aviso('Erro: ' + t, true);",
"    el('porta').hidden = false;",
"    el('serro').textContent = SENHA ? t.slice(i + 6) : '';",
"    el('senha').focus();",
"  });",
"}",
"el('ver').onchange = function () { el('senha').type = el('ver').checked ? 'text' : 'password'; el('senha').focus(); };",
"el('fs').onsubmit = function (e) { e.preventDefault(); SENHA = el('senha').value; entrar(); };",
"entrar();",
"setInterval(function () { if (D && !E && !pendentes && !el('q').value) carregar(); }, 20000);",
"</script>",
"</body></html>",
""
].join("\n");
