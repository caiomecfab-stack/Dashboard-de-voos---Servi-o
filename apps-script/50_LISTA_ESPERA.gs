/**
 * PCAN-BR · 50_LISTA_ESPERA.gs — EMBARCAR: lista de espera (QR Code) -> relação do voo
 * ---------------------------------------------------------------------------
 * A planilha do QR Code pergunta "Incluir no voo?" e chama este projeto como BIBLIOTECA (nome PAINEL).
 * Assim só este projeto escreve nas relações, com a mesma trava da agenda e do painel.
 *  - Escreve só em linha sem nome, sem responsável, sem motivo e sem CPF. Sem linha vazia, cria uma.
 *  - Ninguém é apagado nem reordenado na relação.
 *  - Respeita a chave geral, a caixinha R1 e a DATA_INICIO.
 *  Não precisa de gatilho. Se LE_instalar (versão anterior) foi executado, execute LE_desinstalar uma vez.
 */
// posto como o formulário grava -> como aparece na relação (os que não estão aqui vão iguais)
const LE_SIGLA = { 'MAR AR': 'MAR', 'TEN BRIG': 'TB', 'MAJ BRIG': 'MB', 'BRIG': 'BR', 'CEL': 'CL', 'MAJ': 'MJ', 'CAP': 'CP',
  '1º TEN': '1T', '2º TEN': '2T', '1º SGT': '1S', '2º SGT': '2S', '3º SGT': '3S', 'NÃO SE APLICA': '' };

// os mesmos sinais de rodapé de RELA_linhaRodape_
const LE_RODAPE = /HEFE\s+DO\s+(PCAN|POSTO)|^\s*SOMA\s*:?\s*$|^\s*DESPACHANTE\s*(:|$)|^\s*TOTAL\s+DE\s+PAX/i;
// motivo do formulário (começo do texto) -> como aparece na relação; os que não estão aqui vão iguais
const LE_MOTIVO = [['SEM O MILITAR', 'PARTICULAR'], ['ACOMPANHANDO O MILITAR', 'ACOMP. MILITAR'],
  ['INTERNAÇÃO EM ESTABELECIMENTO', 'INTERNAÇÃO/ALTA'], ['CONSULTA OU TRATAMENTO', 'TRATAMENTO MÉDICO'],
  ['ACOMPANHANTE DE ENFERMO', 'ACOMP. ENFERMO'], ['ACOMPANHANTE EM CONSULTA', 'ACOMP. CONSULTA'], ['A SERVIÇO', 'A SERVIÇO']];
function LE_motivo_(m) {
  const t = String(m).toUpperCase().trim(), r = LE_MOTIVO.find(x => t.indexOf(x[0]) === 0);
  return r ? r[1] : t;
}

/** Chamada pela planilha do QR Code. linha = valores das colunas A..V, com a DECOLAGEM em milissegundos. */
function EMBARQUE_nome(linha) { return LE_pessoa_(linha).nome; }

/** Chamada pela planilha do QR Code. Devolve { ok, msg }. */
function EMBARQUE_enviar(linha) {
  // só escreve se estiver enxergando os dados do projeto do painel (e, com eles, a mesma trava)
  if (!PropertiesService.getScriptProperties().getProperty('DB_ID'))
    return { ok: false, msg: 'A ligação com o projeto do painel não está certa (biblioteca PAINEL). Nada foi escrito.' };
  const trava = TRAVA_rela_();
  const t0 = Date.now();
  try { trava.waitLock(90000); }
  catch (e) { return { ok: false, msg: 'Sistema ocupado. Marque de novo em instantes.' }; }
  try {
    const espera = Date.now() - t0, r = LE_enviar_(LE_pessoa_(linha)), total = Date.now() - t0;
    console.log('EMBARCAR: ' + total + ' ms (esperando a vez: ' + espera + ' ms)');
    if (r.ok) r.msg += ' (' + Math.round(total / 1000) + ' s)';
    return r;
  }
  catch (e) { console.error('EMBARCAR: ' + (e.stack || e.message)); return { ok: false, msg: 'Erro: ' + e.message }; }
  finally { trava.releaseLock(); }
}

/** Execute UMA vez, só se LE_instalar já foi executado: tira o gatilho antigo e a coluna EMBARCAR criada em W. */
function LE_desinstalar() {
  const antigos = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'LE_aoEditar');
  antigos.forEach(t => ScriptApp.deleteTrigger(t));
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('LE_PLANILHA_ID');
  if (id) {
    const sh = SpreadsheetApp.openById(id).getSheetByName('Respostas');
    if (sh && sh.getMaxColumns() >= 23 && String(sh.getRange(1, 23).getDisplayValue()).trim() === 'EMBARCAR') sh.deleteColumn(23);
    props.deleteProperty('LE_PLANILHA_ID');
  }
  console.log('Pronto. Gatilhos antigos removidos: ' + antigos.length + '.');
}

/** Uma linha da aba Respostas (colunas A..V). */
function LE_pessoa_(l) {
  const tipo = String(l[11]).toUpperCase().trim();
  // O POSTO do dependente é o do militar titular: não vai na frente do nome dele.
  const posto = tipo === 'MILITAR' || tipo === 'FORÇAS AUXILIARES' ? String(l[13]).toUpperCase().trim() : '';
  const sigla = LE_SIGLA[posto] !== undefined ? LE_SIGLA[posto] : posto;
  const nome = String(l[1]).toUpperCase().replace(/\s+/g, ' ').trim();
  return {
    nome: (sigla + ' ' + nome).trim(), cpf: LE_cpfF_(l[2]), dest: String(l[3]).toUpperCase().trim(),
    pri: l[4], peso: l[5], resp: String(l[6]).toUpperCase().trim(), mot: LE_motivo_(l[7]),
    aeronave: String(l[9]), dec: l[10] === '' || l[10] == null ? null : new Date(Number(l[10])), status: String(l[19]).toUpperCase().trim()
  };
}
/**
 * A relação do voo desta pessoa: mesma aeronave, mesma data e o destino dela na rota.
 * Com mais de uma, decide o horário. Na dúvida, não escolhe.
 */
function LE_acharRelacao_(p) {
  if (!(p.dec && p.dec.getTime)) return { erro: 'A linha está sem a data e hora da decolagem.' };
  const fuso = CFG_().FUSO, data = Utilities.formatDate(p.dec, fuso, 'dd.MM.yy'), hora = Utilities.formatDate(p.dec, fuso, 'HH:mm');
  const min = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const chave = 'LE_rel_' + [COMUM_modelo_(p.aeronave), data, hora, p.dest].join('|');
  const guardada = LE_relGuardada_(chave);
  if (guardada) return { f: guardada };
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
  if (exatas.length === 1) { LE_guardarRel_(chave, exatas[0].f); return { f: exatas[0].f }; }
  if (exatas.length > 1 || cand.length > 1) return { erro: 'Há mais de uma relação para ' + voo + '. Apague a repetida e marque de novo.' };
  if (!cand.length) return { erro: 'Não achei a relação do voo ' + voo + '. Crie a relação e marque de novo.' };
  if (cand[0].hora && Math.abs(min(cand[0].hora) - min(hora)) > 180) return { erro: 'A relação encontrada é das ' + cand[0].hora + ', e a inscrição é do voo das ' + hora + '.' };
  LE_guardarRel_(chave, cand[0].f);
  return { f: cand[0].f };                                     // mesmo voo com o horário ajustado na agenda
}
function LE_guardarRel_(chave, f) {
  try { CacheService.getScriptCache().put(chave, JSON.stringify([f.getId(), f.getName()]), 600); } catch (e) {}
}
/** Só vale se o arquivo continua existindo, com o mesmo nome e fora da lixeira. */
function LE_relGuardada_(chave) {
  try {
    const g = JSON.parse(CacheService.getScriptCache().get(chave) || 'null');
    if (!g) return null;
    const f = DriveApp.getFileById(g[0]);
    return !f.isTrashed() && f.getName() === g[1] ? f : null;
  } catch (e) { return null; }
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
  // uma leitura só: a lista e o rodapé (antes eram várias buscas na planilha)
  const W = PAINEL_maxCol_(C);
  const tudo = sh.getRange(ini, 1, sh.getMaxRows() - ini + 1, Math.max(W, Math.min(14, sh.getMaxColumns()))).getDisplayValues();
  const iRod = tudo.findIndex(l => l.some(c => LE_RODAPE.test(COMUM_sa_(c))));
  const rod = iRod >= 0 ? ini + iRod : sh.getLastRow() + 1;
  if (rod - ini < 2) return { ok: false, msg: 'Não achei a lista de passageiros em "' + ss.getName() + '".' };
  const L = tudo.slice(0, rod - ini);
  const txt = (l, c) => c ? String(l[c - 1]).trim() : '';
  const cpfD = LE_cpfDigitos_(p.cpf);

  const ja = L.findIndex(l => (cpfD && LE_cpfDigitos_(txt(l, C.cpf)) === cpfD) ||
    (!txt(l, C.cpf) && COMUM_chaveCompleta_(txt(l, C.nome)) === COMUM_chaveCompleta_(p.nome)));
  if (ja >= 0) return { ok: true, msg: 'Já estava na relação "' + ss.getName() + '", linha ' + (ini + ja) + '.' };

  // linha vazia: só entre as VISÍVEIS (nunca oculta, nunca a de total). Perguntar à planilha se uma linha
  // está oculta é lento, então pergunta só das linhas vazias, até achar a primeira visível.
  const vazia = l => !txt(l, C.nome) && !txt(l, C.resp) && !txt(l, C.mot) && !txt(l, C.cpf);
  const fim = LE_fimDaLista_(sh, C, ini, rod, L);
  let lin = 0;
  for (let i = 0; i < fim && !lin; i++) if (vazia(L[i]) && !LE_oculta_(sh, ini + i)) lin = ini + i;
  let A = { visiveis: [] };
  if (!lin) {                                                    // lista cheia: aí sim olha todas as linhas
    A = LE_areaDaLista_(sh, C, ini, rod, L);
    if (!A.visiveis.length) return { ok: false, msg: 'Não achei linha visível na lista de passageiros de "' + ss.getName() + '".' };
  } else for (let r = ini; r < ini + fim; r++) A.visiveis.push(r);   // só para copiar máscara e lista das outras linhas
  if (!lin) {
    // lista cheia: linha nova logo ACIMA do bloco oculto (ou, sem bloco, acima da última linha, como antes).
    // Fica dentro do intervalo das fórmulas de total, que vão até o fim do bloco oculto.
    const ultimaVisivel = A.visiveis[A.visiveis.length - 1];
    const depoisDe = A.blocoOculto ? ultimaVisivel : (A.visiveis.length > 1 ? A.visiveis[A.visiveis.length - 2] : ultimaVisivel);
    sh.insertRowsAfter(depoisDe, 1);
    lin = depoisDe + 1;
    try { sh.showRows(lin, 1); } catch (e) {}
    const modelo = sh.getRange(ultimaVisivel > depoisDe ? ultimaVisivel + 1 : ultimaVisivel, 1, 1, sh.getMaxColumns()), nova = sh.getRange(lin, 1, 1, sh.getMaxColumns());
    modelo.copyTo(nova, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    modelo.copyTo(nova, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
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
    if (k === 'cpf') return LE_gravarCpf_(sh, cel, C.cpf, ini, A.visiveis, v);
    cel.setValue(v);
  });
  SpreadsheetApp.flush();                                       // o nome aparece já; o acabamento vem depois
  if (C.sit) LE_listaSituacao_(sh, C.sit, lin, A.visiveis);
  try { RELA_centralizar_(sh, lin, lin, 1, CFG_().COL_FIM_SOMBRA); } catch (e) { console.warn('EMBARCAR/centralizar: ' + e.message); }
  try { RELA_numeracaoQueFalta_(sh, lin, lin); } catch (e) { console.warn('EMBARCAR/número: ' + e.message); }
  try { PLAN_marcarAlterada_(ss.getId()); } catch (e) {}       // o painel lê esta relação na próxima rodada
  return { ok: true, msg: 'Incluído na relação "' + ss.getName() + '", linha ' + lin + '.' };
}

/** SITUAÇÃO com a mesma lista suspensa das outras linhas (formato e lista; o valor não muda). */
function LE_listaSituacao_(sh, col, lin, visiveis) {
  try {
    const de0 = visiveis[0], dv = sh.getRange(de0, col, visiveis[visiveis.length - 1] - de0 + 1, 1).getDataValidations();
    const r = visiveis.find(x => x !== lin && dv[x - de0][0]);
    if (!r) return;
    const de = sh.getRange(r, col), para = sh.getRange(lin, col);
    de.copyTo(para, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    de.copyTo(para, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  } catch (e) { console.warn('EMBARCAR/lista da situação: ' + e.message); }   // o passageiro já foi escrito
}

/** Só os dígitos do CPF, com os zeros da frente que o Sheets apaga quando o CPF vira número (9 ou 10 dígitos -> 11). */
function LE_cpfDigitos_(c) {
  const d = String(c == null ? '' : c).replace(/\D/g, '');
  return d.length >= 9 && d.length <= 11 ? ('00' + d).slice(-11) : d;
}
/** CPF no padrão da relação: 000.000.000-00. Se não for CPF (outra quantidade de dígitos), vai como veio. */
function LE_cpfF_(c) {
  const d = LE_cpfDigitos_(c);
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : String(c == null ? '' : c).trim();
}
/** Máscara numérica de CPF (ex.: 000"."000"."000"-"00): conta os zeros fora das aspas. */
function LE_ehMascaraCpf_(f) {
  f = String(f || '');
  return f !== '@' && (f.replace(/"[^"]*"|\\./g, '').match(/0/g) || []).length >= 11;
}
/**
 * Grava o CPF igual aos outros da relação:
 *  - célula (ou as outras linhas da lista) com a máscara do CPF -> número, e a máscara mostra 000.000.000-00;
 *  - senão -> texto já formatado 000.000.000-00.
 */
function LE_gravarCpf_(sh, cel, col, ini, visiveis, cpf) {
  const d = LE_cpfDigitos_(cpf);
  if (d.length !== 11) { cel.setNumberFormat('@'); cel.setValue(String(cpf == null ? '' : cpf).trim()); return; }
  let fmt = cel.getNumberFormat();
  if (!LE_ehMascaraCpf_(fmt) && fmt !== '@') {               // célula sem formato próprio: copia o das outras linhas
    const fs = sh.getRange(ini, col, visiveis[visiveis.length - 1] - ini + 1, 1).getNumberFormats().map(l => l[0]);
    fmt = fs.find(LE_ehMascaraCpf_) || '@';
  }
  if (LE_ehMascaraCpf_(fmt)) { cel.setNumberFormat(fmt); cel.setValue(Number(d)); }
  else { cel.setNumberFormat('@'); cel.setValue(LE_cpfF_(d)); }
}
/**
 * As linhas de passageiros que a equipe enxerga.
 *  - tira as linhas de total do fim (sem nome, com soma/valor em PESO PAX, BAG ou Nº BAGAGEM);
 *  - tira o bloco oculto logo antes delas (área das fórmulas, que a equipe não edita);
 *  - tira também qualquer outra linha oculta no meio da lista.
 * Devolve { visiveis: [números das linhas], blocoOculto: true/false }.
 */
function LE_oculta_(sh, r) { try { return sh.isRowHiddenByUser(r) || sh.isRowHiddenByFilter(r); } catch (e) { return false; } }
/** Quantas linhas há até as de total (índice da primeira linha depois da lista). */
function LE_fimDaLista_(sh, C, ini, rod, L) {
  const forms = sh.getRange(ini, 1, rod - ini, PAINEL_maxCol_(C)).getFormulas();
  const colsTot = [C.wp, C.wb, C.bg].filter(Boolean);
  const ehTotal = i => !String(L[i][C.nome - 1]).trim() && colsTot.some(c => forms[i][c - 1] || String(L[i][c - 1]).trim());
  let fim = rod - ini;                                          // índice (0..) da primeira linha depois da lista
  while (fim > 0 && ehTotal(fim - 1)) fim--;
  return fim;
}
function LE_areaDaLista_(sh, C, ini, rod, L) {
  const fim = LE_fimDaLista_(sh, C, ini, rod, L);
  const oc = []; for (let i = 0; i < fim; i++) oc.push(LE_oculta_(sh, ini + i));
  let f = fim, blocoOculto = false;
  while (f > 0 && oc[f - 1]) { f--; blocoOculto = true; }        // bloco oculto encostado nos totais / no rodapé
  const visiveis = []; for (let i = 0; i < f; i++) if (!oc[i]) visiveis.push(ini + i);
  return { visiveis: visiveis, blocoOculto: blocoOculto };
}
