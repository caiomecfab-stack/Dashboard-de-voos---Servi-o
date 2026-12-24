/**
 * PCAN-BR · 50_LISTA_ESPERA.gs — caixa EMBARCAR: lista de espera (QR Code) -> relação do voo
 * ---------------------------------------------------------------------------
 * Fica no projeto "PCAN-BR Painel", para usar a MESMA trava das relações que a agenda e o painel usam.
 * INSTALAR: execute LE_instalar (uma vez). Ele acha sozinho a planilha do QR Code no Drive.
 *
 *  - Marcou EMBARCAR: a pessoa é escrita na primeira linha vazia da relação do voo (sem linha vazia, cria uma).
 *  - Só escreve em linha sem nome, sem responsável, sem motivo e sem CPF. Ninguém é apagado nem reordenado.
 *  - Deu certo: STATUS = EMBARCADO e a caixa fica marcada.
 *  - Não deu: a caixa é desmarcada e uma nota na própria célula diz o motivo.
 *  - Respeita a chave geral, a caixinha R1 e a DATA_INICIO.
 */
const LE_PLANILHA = '';                      // pode ficar vazio. Só preencha se LE_instalar pedir (link docs.google.com/spreadsheets/...)
const LE_ABA = 'Respostas';
const LE_COL = 23;                           // W = EMBARCAR
const LE_TITULO = 'EMBARCAR';
// posto como o formulário grava -> como aparece na relação (os que não estão aqui vão iguais)
const LE_SIGLA = { 'MAR AR': 'MAR', 'TEN BRIG': 'TB', 'MAJ BRIG': 'MB', 'BRIG': 'BR', 'CEL': 'CL', 'MAJ': 'MJ', 'CAP': 'CP',
  '1º TEN': '1T', '2º TEN': '2T', '1º SGT': '1S', '2º SGT': '2S', '3º SGT': '3S', 'NÃO SE APLICA': '' };

function LE_id_() {
  const salvo = PropertiesService.getScriptProperties().getProperty('LE_PLANILHA_ID');
  const t = String(LE_PLANILHA || salvo || '').trim();
  const m = t.match(/\/d\/([-\w]+)/);
  return m ? m[1] : t;
}

/** Procura no Drive a planilha da lista de espera: tem as abas "Respostas" e "Voos do dia". */
function LE_descobrir_() {
  const it = DriveApp.searchFiles('fullText contains "COLAR AQUI" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false');
  const achadas = [];
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed() || /^RELA\s/i.test(f.getName())) continue;
    try { const ss = SpreadsheetApp.open(f); if (ss.getSheetByName(LE_ABA) && ss.getSheetByName('Voos do dia')) achadas.push(ss); }
    catch (e) { console.warn('Não abriu ' + f.getName() + ': ' + e.message); }
  }
  if (achadas.length === 1) return achadas[0].getId();
  if (!achadas.length) throw new Error('Não achei a planilha do QR Code. Cole em LE_PLANILHA o endereço dela (docs.google.com/spreadsheets/...) e execute de novo.');
  throw new Error('Achei ' + achadas.length + ' planilhas de lista de espera. Cole em LE_PLANILHA o link da que está em uso: ' +
    achadas.map(s => s.getName() + ' = ' + s.getUrl()).join(' | '));
}

/** Executar UMA vez: cria a coluna EMBARCAR e o gatilho. Pode executar de novo sem duplicar nada. */
function LE_instalar() {
  if (/script\.google\.com/.test(LE_PLANILHA)) throw new Error('LE_PLANILHA tem o link do formulário. Deixe vazio ( \'\' ) e execute de novo.');
  const id = LE_id_() || LE_descobrir_();
  const ss = SpreadsheetApp.openById(id);
  const sh = ss.getSheetByName(LE_ABA);
  if (!sh) throw new Error('A planilha "' + ss.getName() + '" não tem a aba "' + LE_ABA + '". Confira o link.');
  if (sh.getMaxColumns() < LE_COL) sh.insertColumnsAfter(sh.getMaxColumns(), LE_COL - sh.getMaxColumns());
  const titulo = String(sh.getRange(1, LE_COL).getDisplayValue()).trim();
  if (titulo !== LE_TITULO && sh.getRange(1, 1, 1, sh.getMaxColumns()).getDisplayValues()[0].indexOf(LE_TITULO) >= 0)
    throw new Error('A coluna EMBARCAR foi movida. Arraste-a de volta para a coluna W e execute de novo.');
  if (titulo && titulo !== LE_TITULO) {          // coluna sua em W (ex.: OBSERVAÇÕES): ela anda para a direita, com o conteúdo
    sh.insertColumnBefore(LE_COL);
    sh.getRange(2, LE_COL, sh.getMaxRows() - 1, 1).clearDataValidations();   // a coluna nova não herda a lista da vizinha
    console.log('A coluna "' + titulo + '" passou de W para X.');
  }
  sh.getRange(1, LE_COL).setValue(LE_TITULO).setFontWeight('bold').setBackground('#188038').setFontColor('#ffffff');
  const n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 2, n, 1).getValues().forEach((l, i) => { if (l[0]) sh.getRange(i + 2, LE_COL).insertCheckboxes(); });
  PropertiesService.getScriptProperties().setProperty('LE_PLANILHA_ID', id);

  const atuais = ScriptApp.getProjectTriggers();
  if (!atuais.some(t => t.getHandlerFunction() === 'LE_aoEditar' && t.getTriggerSourceId() === id)) {
    atuais.filter(t => t.getHandlerFunction() === 'LE_aoEditar').forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger('LE_aoEditar').forSpreadsheet(id).onEdit().create();
  }
  console.log('Pronto: caixa EMBARCAR ativa na planilha "' + ss.getName() + '" (' + ss.getUrl() + '). Gatilhos do projeto: ' + ScriptApp.getProjectTriggers().length + ' de 20.');
}

/** Gatilho de edição da planilha do QR Code. */
function LE_aoEditar(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== LE_ABA || e.range.getColumn() > LE_COL || e.range.getLastColumn() < LE_COL || e.range.getLastRow() < 2) return;
  LE_processar_(sh.getParent(), sh);
}

/**
 * Envia todas as pessoas marcadas e ainda não enviadas. Olha a lista inteira (e não só a linha clicada) porque
 * uma inscrição nova pode ter entrado acima e empurrado a linha antes de o gatilho rodar.
 */
function LE_processar_(ss, sh) {
  const trava = TRAVA_rela_();
  try { trava.waitLock(30000); }
  catch (e) { ss.toast('Sistema ocupado. Desmarque e marque EMBARCAR de novo em instantes.', 'EMBARCAR', 8); return; }
  try {
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    sh.getRange(2, 1, n, LE_COL).getValues()
      .filter(l => l[LE_COL - 1] === true && l[1] && String(l[19]).trim().toUpperCase() !== 'EMBARCADO')
      .forEach(l => {
        const p = LE_pessoa_(l);
        let r;
        try { r = LE_enviar_(p); }
        catch (err) { console.error('EMBARCAR: ' + (err.stack || err.message)); r = { ok: false, msg: 'Erro: ' + err.message }; }
        const lin = LE_linha_(sh, p.chave);                  // procura de novo: a linha pode ter mudado de lugar
        if (lin) {
          const caixa = sh.getRange(lin, LE_COL);
          if (r.ok) { sh.getRange(lin, 20).setValue('EMBARCADO'); caixa.setNote(r.msg); }
          else { caixa.setValue(false); caixa.setNote('NÃO ENVIADO: ' + r.msg); }
        }
        ss.toast(p.nome + ': ' + r.msg, r.ok ? 'Enviado' : 'NÃO ENVIADO', r.ok ? 6 : 15);
      });
  } finally { trava.releaseLock(); }
}

/** Uma linha da aba Respostas (colunas A..W). */
function LE_pessoa_(l) {
  const tipo = String(l[11]).toUpperCase().trim();
  // O POSTO do dependente é o do militar titular: não vai na frente do nome dele.
  const posto = tipo === 'MILITAR' || tipo === 'FORÇAS AUXILIARES' ? String(l[13]).toUpperCase().trim() : '';
  const sigla = LE_SIGLA[posto] !== undefined ? LE_SIGLA[posto] : posto;
  const nome = String(l[1]).toUpperCase().replace(/\s+/g, ' ').trim();
  return {
    chave: LE_chave_(l), nome: (sigla + ' ' + nome).trim(), cpf: PAINEL_cpfF_(l[2]), dest: String(l[3]).toUpperCase().trim(),
    pri: l[4], peso: l[5], resp: String(l[6]).toUpperCase().trim(), mot: String(l[7]).toUpperCase().trim(),
    aeronave: String(l[9]), dec: l[10], status: String(l[19]).toUpperCase().trim()
  };
}
function LE_chave_(l) { return String(l[2]) + '|' + (l[18] && l[18].getTime ? l[18].getTime() : String(l[18])); }
function LE_linha_(sh, chave) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const v = sh.getRange(2, 1, n, LE_COL).getValues();
  for (let i = 0; i < n; i++) if (LE_chave_(v[i]) === chave) return i + 2;
  return 0;
}

/**
 * A relação do voo desta pessoa: mesma aeronave, mesma data e o destino dela na rota.
 * Com mais de uma, decide o horário. Na dúvida, não escolhe.
 */
function LE_acharRelacao_(p) {
  if (!(p.dec && p.dec.getTime)) return { erro: 'A linha está sem a data e hora da decolagem.' };
  const fuso = CFG_().FUSO, data = Utilities.formatDate(p.dec, fuso, 'dd.MM.yy'), hora = Utilities.formatDate(p.dec, fuso, 'HH:mm');
  const min = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const cand = [];
  const it = DriveApp.searchFiles('title contains "RELA" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false');
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed() || f.getId() === CFG_().MODELO_ID) continue;
    const m = f.getName().toUpperCase().match(/^RELA\s+(\S+)\s+([A-Z]{2,4}(?:\s*-\s*[A-Z]{2,4})+)\s+(\d\d\.\d\d\.\d\d)(?:\s+AS\s+(\d\d)H(\d\d))?/);
    if (!m || m[3] !== data || COMUM_modelo_(m[1]) !== COMUM_modelo_(p.aeronave)) continue;
    const trechos = m[2].split('-').map(c => c.trim().length === 2 ? 'SB' + c.trim() : c.trim());
    if (trechos.slice(1).indexOf(p.dest) < 0) continue;
    cand.push({ f: f, hora: m[4] ? m[4] + ':' + m[5] : '' });
  }
  const voo = p.aeronave + ' para ' + p.dest + ' em ' + data + ' às ' + hora;
  const exatas = cand.filter(c => c.hora === hora);
  if (exatas.length === 1) return { f: exatas[0].f };
  if (exatas.length > 1 || cand.length > 1) return { erro: 'Há mais de uma relação para ' + voo + '. Apague a repetida e marque de novo.' };
  if (!cand.length) return { erro: 'Não achei a relação do voo ' + voo + '. Crie a relação e marque de novo.' };
  if (cand[0].hora && Math.abs(min(cand[0].hora) - min(hora)) > 180) return { erro: 'A relação encontrada é das ' + cand[0].hora + ', e a inscrição é do voo das ' + hora + '.' };
  return { f: cand[0].f };                                     // mesmo voo com o horário ajustado na agenda
}

/** Escreve a pessoa na relação. Precisa da trava das relações. */
function LE_enviar_(p) {
  if (p.status === 'CANCELADO') return { ok: false, msg: 'A inscrição está CANCELADA.' };
  if (AUTOMACAO_desligada_()) return { ok: false, msg: 'A automação das planilhas está desligada.' };
  const achada = LE_acharRelacao_(p);
  if (achada.erro) return { ok: false, msg: achada.erro };
  const ss = SpreadsheetApp.open(achada.f), sh = PAINEL_aba_(ss);
  if (!COMUM_relacaoLiberada_(ss, sh)) return { ok: false, msg: 'A automação está desligada na relação "' + ss.getName() + '" (caixinha R1).' };

  const C = PAINEL_colunas_(sh), ini = CFG_().LINHA_INICIO_PASSAGEIROS;
  let rod = RELA_linhaRodape_(sh);
  if (rod - ini < 2) return { ok: false, msg: 'Não achei a lista de passageiros em "' + ss.getName() + '".' };
  const W = PAINEL_maxCol_(C);
  const ler = () => sh.getRange(ini, 1, rod - ini, W).getDisplayValues();
  const txt = (l, c) => c ? String(l[c - 1]).trim() : '';
  const digitos = s => String(s).replace(/\D/g, '');

  let L = ler();
  const ja = L.findIndex(l => (digitos(p.cpf) && digitos(txt(l, C.cpf)) === digitos(p.cpf)) ||
    (!txt(l, C.cpf) && COMUM_chaveCompleta_(txt(l, C.nome)) === COMUM_chaveCompleta_(p.nome)));
  if (ja >= 0) return { ok: true, msg: 'Já estava na relação "' + ss.getName() + '", linha ' + (ini + ja) + '.' };

  let i = L.findIndex(l => !txt(l, C.nome) && !txt(l, C.resp) && !txt(l, C.mot) && !txt(l, C.cpf));
  let lin = i >= 0 ? ini + i : 0;
  if (!lin) {                                                  // lista cheia: linha nova DENTRO da lista (os totais do rodapé acompanham)
    const ultima = rod - 1;
    sh.insertRowsAfter(ultima - 1, 1);
    rod++;
    const modelo = sh.getRange(ultima - 1, 1, 1, sh.getMaxColumns()), nova = sh.getRange(ultima, 1, 1, sh.getMaxColumns());
    modelo.copyTo(nova, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    modelo.copyTo(nova, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
    lin = ultima;
    try { RELA_coresLinhasNovas_(sh, lin, lin); } catch (e) { console.warn('EMBARCAR/cores: ' + e.message); }
  }
  try { RELA_juntarLinhas_(sh, lin, lin); } catch (e) { console.warn('EMBARCAR/juntar: ' + e.message); }

  // o nome primeiro, e só se a célula continuar vazia (alguém pode estar digitando)
  if (!RELA_gravarSeIgual_(sh.getRange(lin, C.nome), '', p.nome)) return { ok: false, msg: 'Alguém estava digitando na relação. Marque de novo.' };
  const num = x => x === '' || x == null || isNaN(Number(x)) ? x : Number(x);
  [['cpf', p.cpf], ['dest', p.dest], ['pri', num(p.pri)], ['wp', num(p.peso)], ['resp', p.resp], ['mot', p.mot]].forEach(([k, v]) => {
    if (!C[k]) return;
    const cel = sh.getRange(lin, C[k]);
    if (String(cel.getDisplayValue()).trim()) return;
    if (k === 'cpf') cel.setNumberFormat('@');
    cel.setValue(v);
  });
  SpreadsheetApp.flush();
  try { RELA_centralizar_(sh, lin, lin, 1, CFG_().COL_FIM_SOMBRA); } catch (e) { console.warn('EMBARCAR/centralizar: ' + e.message); }
  try { RELA_numeracaoQueFalta_(sh, lin, lin); } catch (e) { console.warn('EMBARCAR/número: ' + e.message); }
  try { PLAN_marcarAlterada_(ss.getId()); } catch (e) {}       // o painel lê esta relação na próxima rodada
  return { ok: true, msg: 'Incluído na relação "' + ss.getName() + '", linha ' + lin + '.' };
}
