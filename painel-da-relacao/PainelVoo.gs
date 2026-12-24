/**
 * PAINEL DO VOO — mostra a relação no layout de painel. SOMENTE LEITURA:
 * este arquivo não escreve nada nas planilhas.
 * Uso principal: projeto SEPARADO (script.google.com) publicado como App da Web, junto do Painel.html.
 * Abre em tela cheia e lista as relações de hoje em diante, sem instalar nada em cada uma.
 * Também funciona dentro do script de uma relação (menu, com PV_instalar).
 * Os nomes começam com PV_ para não bater com os códigos que já existem.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Painel').setTitle('Painel do voo')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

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

function PV_ler(id) {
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
    resp: col(/^RESPONS/), mot: col(/^MOTIVO$/), sit: col(/^SITUACAO\b/)
  };
  const aoLado = re => {
    for (const l of topo) for (let c = 0; c < l.length; c++) if (re.test(PV_sa_(l[c])))
      for (let d = c + 1; d <= c + 4 && d < l.length; d++) if (String(l[d]).trim()) return String(l[d]).trim();
    return '';
  };
  let fim = v.findIndex((l, i) => i >= 10 && l.some(c => /CHEFE DO PCAN/.test(PV_sa_(c))));
  if (fim < 0) fim = v.length;
  const txt = (l, c) => c < 0 ? '' : String(l[c]).trim();
  const pax = v.slice(10, fim).filter(l => txt(l, C.nome)).map(l => ({
    nome: txt(l, C.nome), cpf: txt(l, C.cpf), dest: txt(l, C.dest).toUpperCase(), pri: txt(l, C.pri),
    kg: txt(l, C.kg), bag: txt(l, C.bag), vol: txt(l, C.vol), resp: txt(l, C.resp), mot: txt(l, C.mot),
    sit: PV_sa_(txt(l, C.sit)) || '-'
  }));
  return {
    titulo: ss.getName(), modelo: aoLado(/^MODELO ?:/), rota: aoLado(/^ROTA ?:/), data: aoLado(/^DATA DO VOO/),
    chamada: aoLado(/^CHAMADA ?:/), decolagem: aoLado(/^DECOLAGEM ?:/), pax: pax,
    lido: Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'HH:mm:ss')
  };
}
