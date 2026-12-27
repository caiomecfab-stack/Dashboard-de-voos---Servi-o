/**
 * Pergunta antes de tirar o PRESENTE na coluna SITUAÇÃO.
 * Colar no Apps Script da RELAÇÃO (e do MODELO), num arquivo novo. Gatilho simples: não pede autorização.
 */
function onEdit(e) {
  const r = e && e.range;
  if (!r || r.getRow() < 11 || r.getNumRows() !== 1 || r.getNumColumns() !== 1) return;
  if (String(e.oldValue || '').trim().toUpperCase() !== 'PRESENTE') return;
  const novo = r.getValue();
  if (String(novo).trim().toUpperCase() === 'PRESENTE') return;
  const sh = r.getSheet();
  const topo = sh.getRange(1, 1, 10, sh.getMaxColumns()).getDisplayValues();
  const texto = t => String(t).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!topo.some(l => /^SITUACAO\b/.test(texto(l[r.getColumn() - 1])))) return;

  // volta para PRESENTE antes de perguntar: se a janela for fechada ou expirar, nada se perde
  r.setValue(e.oldValue);
  SpreadsheetApp.flush();
  let nome = '';
  topo.forEach(l => l.forEach((t, c) => { if (texto(t) === 'NOME DO PASSAGEIRO') nome = sh.getRange(r.getRow(), c + 1).getDisplayValue(); }));
  const ui = SpreadsheetApp.getUi();
  const resposta = ui.alert('Tirar o PRESENTE?',
    'Deseja realmente tirar o PRESENTE ' + (nome ? 'de ' + nome : 'deste passageiro') + '?', ui.ButtonSet.YES_NO);
  if (resposta === ui.Button.YES) r.setValue(novo);
}
