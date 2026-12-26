/**
 * BOTÃO "Painel do voo" no menu que a relação já tem (projeto ETIQUETAS, arquivo Código.gs).
 * 1) Cole PAINEL_URL e abrirPainelVoo no FIM do Código.gs.
 * 2) No onOpen que já existe, acrescente as duas linhas antes de .addToUi():
 *      .addSeparator()
 *      .addItem('🖥️ Painel do voo (tela cheia)', 'abrirPainelVoo')
 */
var PAINEL_URL = 'COLE_AQUI_O_LINK_QUE_TERMINA_EM_/exec';

function abrirPainelVoo() {
  var ui = SpreadsheetApp.getUi();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(PAINEL_URL)) {
    ui.alert('Falta colar o link do painel em PAINEL_URL (ele termina em /exec).');
    return;
  }
  var url = PAINEL_URL + '?id=' + SpreadsheetApp.getActiveSpreadsheet().getId();
  var h = '<div style="text-align:center;font-family:Arial"><a href="' + url + '" target="_blank" ' +
    'onclick="setTimeout(google.script.host.close,500)" style="display:inline-block;background:#1d416f;color:#fff;' +
    'padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Abrir em tela cheia</a></div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(h).setWidth(340).setHeight(90), 'Painel do voo');
}
