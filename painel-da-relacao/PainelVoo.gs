/**
 * PAINEL DO VOO — mostra a relação no layout de painel e permite editar e excluir passageiro.
 * Só escreve nas células daquele passageiro; não apaga nem cria linhas.
 * Uso principal: projeto SEPARADO (script.google.com) publicado como App da Web, junto do Painel.html.
 * Abre em tela cheia e lista as relações de hoje em diante, sem instalar nada em cada uma.
 * Também funciona dentro do script de uma relação (menu, com PV_instalar).
 * Os nomes começam com PV_ para não bater com os códigos que já existem.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Painel').setTitle('Painel do voo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Endereço do painel, para abrir um voo em outra aba. */
function PV_url() { return ScriptApp.getService().getUrl(); }

/** Voos que o balcão escolheu atender (guardados na conta de quem usa o painel). */
function PV_escolhidos() { return JSON.parse(PropertiesService.getUserProperties().getProperty('PV_VOOS') || '[]'); }
function PV_escolher(ids) { PropertiesService.getUserProperties().setProperty('PV_VOOS', JSON.stringify((ids || []).slice(0, 30).map(String))); }

/** Relações "RELA ... dd.mm.aa" de hoje em diante. Dentro de uma planilha devolve null (usa a aberta). */
function PV_listar() {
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

/** Rodar UMA vez nesta planilha: cria o menu "Painel do voo" ao lado dos que já existem. */
function PV_instalar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'PV_menu'))
    ScriptApp.newTrigger('PV_menu').forSpreadsheet(ss).onOpen().create();
  PV_menu();
}

function PV_menu() {
  SpreadsheetApp.getUi().createMenu('Painel do voo').addItem('Abrir painel', 'PV_abrir').addToUi();
}

function PV_abrir() {
  const html = HtmlService.createHtmlOutputFromFile('Painel').setWidth(1600).setHeight(900);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Painel do voo (somente consulta)');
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

function PV_ler(id, eu) {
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

// ======================= CAIXA "EDITAR PASSAGEIRO" (dentro da relação) =======================
/** Menu ou botão da planilha: abre a caixa só com o passageiro da linha selecionada. */
function PV_editar() {
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile('EditarPax').setWidth(1000).setHeight(600), 'Editar passageiro');
}

/** Tela de check-in: abre no embarque (menu ou botão da folha) e é fechada quando termina. */
function PV_checkin() {
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile('CheckIn').setWidth(1000).setHeight(660), 'Check-in');
}

/**
 * EDIÇÃO COM UM CLIQUE: uma barra lateral fica olhando qual célula está selecionada.
 * Clicou em um nome preenchido, ela abre a caixa. (O Google não deixa um clique abrir a caixa sozinho.)
 */
function PV_ligarClique() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(PV_BARRA_).setTitle('Edição com um clique'));
}

const PV_BARRA_ = `<div style="font-family:Arial;font-size:13px;color:#14264a">
<p id="s" style="font-weight:bold;font-size:15px">Ligando…</p>
<p>Clique <b>uma vez</b> no nome do passageiro.</p>
<button id="a" style="display:block;width:100%;padding:12px;font-weight:bold;background:#0b2a52;color:#fff;border:0;border-radius:6px">Abrir o passageiro selecionado</button>
<button id="b" style="margin-top:8px;padding:8px 14px">Pausar</button>
<p id="v" style="color:#5b6b88"></p>
<p id="er" style="color:#b3261e;font-weight:bold"></p></div>
<script>
var ultima = null, ligado = true;
function el(i) { return document.getElementById(i); }
function erro(e) { el('er').textContent = 'Erro: ' + e.message; }
function abrir() { el('er').textContent = ''; google.script.run.withFailureHandler(erro).PV_editar(); }
el('a').onclick = abrir;
el('b').onclick = function () { ligado = !ligado; ultima = null; el('b').textContent = ligado ? 'Pausar' : 'Ligar'; el('s').textContent = ligado ? 'LIGADA' : 'PAUSADA'; };
function olhar() {
  if (!ligado) return setTimeout(olhar, 600);
  google.script.run.withSuccessHandler(function (r) {
    el('s').textContent = ligado ? 'LIGADA' : 'PAUSADA';
    el('v').textContent = r.ve;
    var novo = ligado && r.lin && r.lin !== ultima;
    ultima = r.lin;
    if (novo) abrir();
    setTimeout(olhar, 600);
  }).withFailureHandler(function (e) { erro(e); setTimeout(olhar, 3000); }).PV_vigiar();
}
olhar();
</script>`;

/** O que está selecionado: lin > 0 só quando é um nome preenchido da lista; "ve" explica na barra. */
function PV_vigiar() {
  const sh = SpreadsheetApp.getActiveSheet(), sel = sh.getActiveRange(), lin = sel.getRow();
  const nao = porque => ({ lin: 0, ve: 'Selecionado ' + sel.getA1Notation() + ': ' + porque });
  const larg = Math.min(26, sh.getMaxColumns());
  let col = 0;
  sh.getRange(1, 1, 10, larg).getDisplayValues().forEach(l => l.forEach((c, i) => { if (!col && PV_sa_(c) === 'NOME DO PASSAGEIRO') col = i + 1; }));
  if (!col) return nao('não achei o título NOME DO PASSAGEIRO nesta aba.');
  if (lin < 11 || sel.getNumRows() !== 1) return nao('não é uma linha de passageiro.');
  if (sel.getColumn() > col || sel.getColumn() + sel.getNumColumns() <= col) return nao('não é a coluna do nome.');
  const linhas = sh.getRange(11, 1, lin - 10, larg).getDisplayValues();
  if (linhas.some(l => l.some(c => /CHEFE DO PCAN/.test(PV_sa_(c))))) return nao('é o rodapé.');
  const nome = String(linhas[linhas.length - 1][col - 1]).trim();
  return nome ? { lin: lin, ve: 'Selecionado: ' + nome } : nao('o nome está vazio.');
}

/** Dados da linha selecionada. Linha vazia da lista vem em branco, para incluir alguém. */
function PV_selecionado() {
  const R = PV_abrirRelacao_(''), sel = R.ss.getActiveSheet();
  const lin = sel.getActiveRange().getRow();
  if (sel.getName() !== R.sh.getName() || lin < 11 || lin > R.fim)
    throw new Error('Clique primeiro no nome do passageiro (ou em uma linha vazia da lista).');
  const opcoes = {};
  ['dest', 'pri', 'resp', 'mot'].forEach(k => {
    if (R.C[k] < 0) return;
    let lista = R.v.slice(10, R.fim).map(l => String(l[R.C[k]]).trim());
    const regra = R.sh.getRange(lin, R.C[k] + 1).getDataValidation();
    if (regra) {
      const tipo = String(regra.getCriteriaType()), v = regra.getCriteriaValues();
      if (tipo === 'VALUE_IN_LIST') lista = v[0].concat(lista);
      if (tipo === 'VALUE_IN_RANGE') lista = [].concat.apply([], v[0].getDisplayValues()).concat(lista);
    }
    opcoes[k] = lista.filter((x, i, a) => x && a.indexOf(x) === i);
  });
  // sai da célula do nome: assim um novo clique nele abre de novo, seja como for que a caixa feche
  R.sh.getRange(lin, 2).activate();
  return { lin: lin, antes: PV_pax_(R.v[lin - 1], R.C), opcoes: opcoes, semSit: R.C.sit < 0 };
}

// ======================= EDIÇÃO =======================
function PV_chave_(ss, lin) { return 'PVUSO_' + ss.getId() + '_' + lin; }

/**
 * Marca o passageiro como EM USO por 90 s (a tela renova). false = outra tela está com ele.
 * assumir = true: fica com ele mesmo assim (quem abre por último salva), para uma tela fechada nunca travar ninguém.
 */
function PV_segurar(id, lin, eu, assumir) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const ss = PV_abrirRelacao_(id).ss, c = CacheService.getScriptCache(), k = PV_chave_(ss, lin), dono = c.get(k);
    const outro = !!dono && dono !== eu;
    if (!outro || assumir) c.put(k, eu, 90);
    return !outro;
  } finally { trava.releaseLock(); }
}

function PV_soltar(id, lin, eu) {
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

function PV_salvar(id, lin, eu, antes, depois) {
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
function PV_incluir(id, d) {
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
function PV_excluir(id, lin, eu, antes) {
  return PV_gravar_(id, lin, eu, antes, (R, agora) => {
    const novos = {};
    PV_CAMPOS.forEach(k => { if (R.C[k] >= 0 && agora[k] !== '') novos[k] = k === 'sit' ? '-' : ''; });
    PV_escrever_(R, lin, novos, agora);
  });
}
