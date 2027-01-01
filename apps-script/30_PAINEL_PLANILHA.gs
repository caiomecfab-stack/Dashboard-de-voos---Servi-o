/**
 * PCAN-BR · 30_PAINEL_PLANILHA.gs  —  painel ⇄ relação de passageiros (Google Planilhas)
 * ---------------------------------------------------------------------------
 * REGRAS (pensadas para check-in com várias pessoas ao mesmo tempo, no painel e na planilha)
 *  1. LINHA FIXA: cada passageiro fica na linha onde está. O sistema NUNCA move, reordena nem reescreve a lista.
 *     Quem muda um passageiro de linha (arrastar, recortar/colar) é a pessoa — e o sistema acompanha.
 *  2. IDENTIDADE: cada linha ganha um código numa coluna OCULTA no fim da planilha ("ID_PCAN").
 *     O código vai junto quando a linha é movida. Renomear na mesma linha NÃO cria outra pessoa.
 *  3. SÓ A CÉLULA QUE MUDOU: antes de gravar, o sistema relê a linha e confere se ela ainda é do mesmo
 *     passageiro e se a célula ainda está como foi lida. Se alguém mexeu, não grava (tenta na próxima rodada).
 *  4. QUEM MUDOU POR ÚLTIMO VALE (comparação em 3 vias): o sistema guarda o que viu na planilha da última vez.
 *       - mudou na planilha  -> o painel recebe a mudança (o que a pessoa digitou vale);
 *       - mudou no painel    -> só aquela célula é escrita na planilha;
 *     O sistema NUNCA "corrige" um nome digitado (ex.: não troca "1º SGT" por "1S").
 *  5. NOME DIGITADO NA PLANILHA só vira passageiro no painel depois de ficar igual por 20 segundos
 *     (assim "BRUNO" sendo digitado não vira um passageiro fantasma).
 *  6. EXCLUSÃO SEGURA: nome apagado (ou linha apagada) só exclui no painel depois de 20 segundos sem voltar.
 *     Se muitos passageiros "somem" de uma vez (ex.: alguém classificou só parte das colunas e os códigos
 *     se desalinharam), NADA é excluído: o sistema reconfere os códigos pelo nome e avisa no painel.
 *  7. Passageiro incluído no painel vai para a primeira linha VAZIA (nome em azul, com uma nota).
 * 10. NOME REPETIDO na lista (mesmo nome; mesmo posto ou um deles sem posto): a célula do nome fica AMARELO-CLARO
 *     com uma nota "⚠ Nome repetido com a linha X" (nas duas linhas) e o painel mostra o aviso. Só a primeira
 *     linha entra no painel. Resolvida a repetição, a cor e a nota saem sozinhas. Cor pintada à mão não é trocada.
 *  8. Cabeçalho: voo da agenda -> quem manda é a agenda (o painel só lê). Voo criado no painel -> 3 vias.
 *  9. Caixinha R1 desmarcada, chave geral desligada ou voo antes de DATA_INICIO: a relação não é tocada.
 */

const PLAN_ID_TITULO = 'ID_PCAN';
const PLAN_CAMPOS = ['nome', 'cpf', 'dest', 'pri', 'wp', 'wb', 'bg', 'resp', 'mot', 'sit'];
const PLAN_AMARELO = '#fff2cc';
const PLAN_MARCA_REP = '⚠ Nome repetido';

// ---------------------------------------------------------------------------
// UM VOO
// ---------------------------------------------------------------------------
/**
 * Sincroniza um voo com a sua relação. Precisa da TRAVA DAS PLANILHAS.
 * Devolve: null = nada mudou desde a última vez (pulou) · '' = nada a fazer · texto = o que foi feito.
 */
function PLAN_sincronizarVoo_(v, opc) {
  opc = opc || {};
  if (!v || /^demo/.test(v.id) || AUTOMACAO_desligada_()) return '';
  const cache = CacheService.getScriptCache();
  let f = null;
  if (v.planilhaId) { try { f = DriveApp.getFileById(v.planilhaId); if (f.isTrashed()) f = null; } catch (e) { f = null; } }

  if (v.purged) {                                                 // "Excluir definitivamente" no painel
    if (!f) return '';
    if (!COMUM_relacaoLiberada_(SpreadsheetApp.open(f))) return '';
    f.setTrashed(true);
    return 'Relação enviada para a lixeira do Drive: ' + f.getName();
  }
  if (v.del || !v.date || !v.ac) return '';

  let ss = null, criada = false;
  if (!f) {
    if (v.origem) return '';                                      // veio de uma planilha que não existe mais
    if (!RELA_dataPermitida_(new Date(v.date + 'T12:00:00'))) return '';
    const d = PAINEL_dadosVoo_(v);
    const mesma = RELA_relacaoComMesmoNome_(d.titulo);           // nunca duas relações para o mesmo voo
    if (mesma) ss = SpreadsheetApp.open(mesma);
    else {
      ss = PAINEL_criarCopia_(d.titulo); criada = true;
      const sh0 = PAINEL_aba_(ss);
      try { RELA_limparLinhaAviso_(sh0); } catch (e) {}
      try { RELA_garantirInterruptor_(sh0); } catch (e) {}
      try { RELA_numeracaoAutomatica_(sh0); } catch (e) { console.warn('Numeração: ' + e.message); }   // igual à relação criada pela agenda
      try { RELA_formatoInicial_(sh0); } catch (e) { console.warn('Formato inicial: ' + e.message); }
      try { RELA_sincronizarGatilhosRelas_(); } catch (e) { console.warn('Gatilhos: ' + e.message); }   // a relação nova ganha o gatilho de edição
    }
    f = DriveApp.getFileById(ss.getId());
    v = BANCO_gravarComTrava_([{ c: 'voos', id: v.id, b: 0, s: { planilhaId: ss.getId(), url: ss.getUrl() } }], { por: 'PLANILHA', servidor: true }).regs[0];
  }

  // nada mudou na planilha desde a última leitura (e nenhum nome esperando confirmação)? pula
  const lidaK = 'lida_' + f.getId(), lida = Number(cache.get(lidaK) || 0);
  if (!opc.forcar && !criada && lida && f.getLastUpdated().getTime() <= lida && Date.now() - lida < 60e3 &&
      !cache.get('est_' + f.getId()) && !cache.get('vaz_' + f.getId())) return null;

  ss = ss || SpreadsheetApp.open(f);
  const sh = PAINEL_aba_(ss);
  const vset = {};
  if (!COMUM_relacaoLiberada_(ss, sh)) {
    const av = 'Automação desligada nesta relação (caixinha R1) ou voo anterior a ' + CFG_().DATA_INICIO + ': a planilha não é alterada.';
    if (v.avisoPl !== av) BANCO_gravarComTrava_([{ c: 'voos', id: v.id, b: v._r || 0, s: { avisoPl: av } }], { por: 'PLANILHA', servidor: true });
    cache.put(lidaK, String(Date.now()), 21600);
    return '';
  }

  const agendaDona = !!v.origem || !!RELA_donoGravado_(f);
  try { PLAN_cabecalho_(v, ss, sh, agendaDona, vset, criada); } catch (e) { console.warn('Cabeçalho: ' + e.message); }
  const res = PLAN_passageiros_(v, ss, sh, false);
  PLAN_acabamentoLista_(sh, f);
  if ((res.aviso || '') !== (v.avisoPl || '')) vset.avisoPl = res.aviso || '';
  const alts = res.alts.slice();
  if (Object.keys(vset).length) alts.push({ c: 'voos', id: v.id, b: v._r || 0, s: vset });
  if (alts.length) BANCO_gravarComTrava_(alts, { por: 'PLANILHA', servidor: true });
  cache.put(lidaK, String(Date.now()), 21600);
  const msg = (criada ? 'Relação criada: ' : '') + (res.msgs.length ? ss.getName() + ' — ' + res.msgs.join('; ') : criada ? ss.getName() : '');
  return msg;
}

// ---------------------------------------------------------------------------
// CABEÇALHO
// ---------------------------------------------------------------------------
function PLAN_cabecalho_(v, ss, sh, agendaDona, vset, criada) {
  const cab = PAINEL_lerCabecalho_(sh, ss.getName());
  const M0 = v._plc || {}, M = Object.assign({}, M0);
  const legsV = [String(v.ori || 'SBBR').toUpperCase()].concat(String(v.dest || '').toUpperCase().split(/[\s,\-–>]+/).filter(Boolean));
  const up = x => String(x || '').toUpperCase().trim();
  const P = { ac: PAINEL_modelo_(v.ac), date: v.date || '', cha: PAINEL_hora_(v.cha), dec: PAINEL_hora_(v.dec), rota: legsV.join('-'),
              mat: up(v.mat), term: up(v.term), hemb: PAINEL_hora_(v.hemb), chefe: up(v.chefe), desp: up(v.desp), cmt: up(v.cmt), mec: up(v.mec) };
  const S = { ac: cab.ac || '', date: cab.date || '', cha: cab.cha || '', dec: cab.dec || '', rota: cab.ori && cab.dest ? cab.ori + '-' + cab.dest : '',
              mat: cab.mat || '', term: cab.term || '', hemb: cab.hemb || '', chefe: cab.chefe || '', desp: cab.desp || '', cmt: cab.cmt || '', mec: cab.mec || '' };
  const GRAVAVEL = { ac: 1, date: 1, cha: 1, dec: 1, rota: 1, mat: 1, term: 1 };   // rodapé (chefe, despachante...) nunca é escrito pelo sistema
  const aplicar = (h, x) => {
    if (h === 'rota') { const t = x.split('-'); vset.ori = t[0]; vset.dest = t.slice(1).join('-'); }
    else vset[h] = x;
  };
  Object.keys(P).forEach(h => {
    const s = S[h], p = P[h], m = M0[h], grava = !agendaDona && GRAVAVEL[h];
    if (m === undefined) {
      if (s && (agendaDona || !p || !grava)) { if (s !== p) aplicar(h, s); M[h] = s; }
      else if (grava && p && s !== p) { if (PLAN_escreverCab_(sh, h, s, p)) M[h] = p; }
      else M[h] = s;
    } else if (s !== m) {                                          // mudou na planilha: vale a planilha
      if (s && s !== p) aplicar(h, s);
      M[h] = s;
    } else if (grava && p && s !== p) {                            // mudou no painel: escreve só aquela célula
      if (PLAN_escreverCab_(sh, h, s, p)) M[h] = p;
    }
  });
  // nome do arquivo (voo do painel): acompanha o voo, a não ser que alguém tenha renomeado à mão
  if (!agendaDona) {
    const d = PAINEL_dadosVoo_(Object.assign({}, v, vset));
    const nome = ss.getName();
    if (nome !== d.titulo && (M0.titulo === undefined || nome === M0.titulo || criada)) { ss.rename(d.titulo); M.titulo = d.titulo; }
    else if (M0.titulo === undefined) M.titulo = nome;
  }
  if (JSON.stringify(M) !== JSON.stringify(M0)) vset._plc = M;
}

/** Escreve um campo do cabeçalho, só se a célula ainda tiver o valor lido. */
function PLAN_escreverCab_(sh, h, lido, novo) {
  try {
    let cel, valor, ler;
    if (h === 'ac') { cel = RELA_celulaModelo_(sh); valor = String(novo).replace(/^([A-Z]{1,2})-(\d+)$/, '$1 - $2'); ler = PAINEL_modelo_; }
    else if (h === 'date') { cel = RELA_celulaData_(sh); const p = novo.split('-').map(Number); valor = new Date(p[0], p[1] - 1, p[2]); ler = PAINEL_dataIso_; }
    else if (h === 'cha') { cel = RELA_celulaValor_(sh, 'CHAMADA'); valor = novo; ler = PAINEL_hora_; }
    else if (h === 'dec') { cel = RELA_celulaValor_(sh, 'DECOLAGEM'); valor = novo; ler = PAINEL_hora_; }
    else if (h === 'rota') { cel = RELA_celulaValor_(sh, 'ROTA'); valor = novo.split('-').join(' - '); ler = x => String(x).toUpperCase().split(/\s*[-–>]\s*/).filter(y => /^[A-Z]{4}$/.test(y)).join('-'); }
    else if (h === 'mat') { cel = PAINEL_celulaAoLado_(sh, 'MATR[IÍ]CULA'); valor = novo; ler = x => String(x).toUpperCase().trim(); }
    else if (h === 'term') { cel = PAINEL_celulaAoLado_(sh, 'TERMINAL'); valor = novo; ler = x => String(x).toUpperCase().trim(); }
    if (!cel) return false;
    if ((ler(cel.getDisplayValue()) || '') !== (lido || '')) return false;   // alguém acabou de mexer: não grava
    if (h === 'date') cel.setNumberFormat('dd/MM/yyyy');
    cel.setValue(valor);
    return true;
  } catch (e) { console.warn('Cabeçalho (' + h + '): ' + e.message); return false; }
}

// ---------------------------------------------------------------------------
// PASSAGEIROS
// ---------------------------------------------------------------------------
function PLAN_postos_() {
  if (PLAN_postos_.c) return PLAN_postos_.c;
  const cache = CacheService.getScriptCache();                     // [v2] o gatilho de edição usa sem abrir o banco a cada edição
  try { const c = cache.get('PLAN_postos'); if (c) return (PLAN_postos_.c = JSON.parse(c)); } catch (e) {}
  PLAN_postos_.c = BANCO_lista_('postos').filter(x => !x.del).map(x => ({ sig: x.sig, forca: x.forca, ord: x.ord, gen: x.gen }));
  try { cache.put('PLAN_postos', JSON.stringify(PLAN_postos_.c), 600); } catch (e) {}
  return PLAN_postos_.c;
}
/** Nome normalizado: "1º SGT João Silva" e "1S JOAO SILVA" -> "1S|JOAO SILVA". */
function PLAN_chaveNome_(s) {
  if (!String(s || '').trim()) return '';
  const sep = PAINEL_separarPosto_(s, PLAN_postos_());
  return (sep.posto ? sep.posto.sig : '') + '|' + COMUM_chaveCompleta_(sep.nome);
}
function PLAN_chaveSemPosto_(s) { const k = PLAN_chaveNome_(s); return k ? k.split('|')[1] : ''; }

function PLAN_colId_(sh, criar) {
  const ini = CFG_().LINHA_INICIO_PASSAGEIROS;
  const cab = sh.getRange(ini - 1, 1, 1, sh.getMaxColumns()).getDisplayValues()[0];
  const i = cab.indexOf(PLAN_ID_TITULO);
  if (i >= 0) return i + 1;
  if (!criar) return 0;
  sh.insertColumnAfter(sh.getMaxColumns());
  const c = sh.getMaxColumns();
  sh.getRange(ini - 1, c).setValue(PLAN_ID_TITULO);
  sh.hideColumns(c);
  return c;
}

function PLAN_valPlan_(f, r, C, SIT) {
  const g = k => C[k] ? String(r[C[k] - 1] == null ? '' : r[C[k] - 1]).trim() : null;
  if (f === 'sit') {
    if (!C.ck && !C.sit) return null;
    const ck = g('ck') || '', st = g('sit') || '';
    if (/\d{1,2}:\d{2}/.test(ck) || (st && st === SIT.presente)) return 'ok';
    if ((st && st === SIT.falta) || COMUM_sa_(ck).toUpperCase() === 'FALTOU') return 'faltou';
    return 'fila';
  }
  return g(f);
}
function PLAN_valPainel_(f, p) {
  if (f === 'nome') return PAINEL_nomeCompleto_(p);
  if (f === 'cpf') return PAINEL_cpfF_(p.cpf);
  if (f === 'dest' || f === 'resp' || f === 'mot') return String(p[f] || '').toUpperCase();
  if (f === 'sit') return p.st === 'ok' ? 'ok' : p.st === 'faltou' ? 'faltou' : 'fila';
  return p[f] == null ? '' : String(p[f]);
}
function PLAN_vazio_(f, x) { return x === null || x === undefined || String(x).trim() === '' || (f === 'sit' && x === 'fila'); }
function PLAN_eq_(f, a, b) {
  a = a == null ? '' : String(a).trim(); b = b == null ? '' : String(b).trim();
  if (a === b) return true;
  if (f === 'sit') return a === b;
  if (f === 'nome') return PLAN_chaveNome_(a) === PLAN_chaveNome_(b);
  if (f === 'cpf') { const x = a.replace(/\D/g, ''), y = b.replace(/\D/g, ''); return (x || y) ? x === y : false; }
  const num = /^\d+([.,]\d+)?$/;
  if (num.test(a) && num.test(b)) return Number(a.replace(',', '.')) === Number(b.replace(',', '.'));
  return COMUM_chaveCompleta_(a) === COMUM_chaveCompleta_(b);
}

/** Planilha -> painel: um campo. */
function PLAN_aplicar_(f, S, p, v, set, r, C) {
  if (f === 'nome') {
    const sep = PAINEL_separarPosto_(S, PLAN_postos_());
    set.nome = sep.nome; set.posto = sep.posto ? sep.posto.sig : '';
    if (sep.posto) set.forca = sep.posto.forca || 'FAB';
  } else if (f === 'cpf') set.cpf = PAINEL_cpfF_(S);
  else if (f === 'dest' || f === 'resp' || f === 'mot') set[f] = String(S).toUpperCase();
  else if (f === 'pri') set.pri = S;
  else if (f === 'wp' || f === 'wb' || f === 'bg') set[f] = PAINEL_num_(S);
  else if (f === 'sit') {
    if (S === 'ok' && p.st !== 'ok') {
      const hora = C.ck ? (String(r[C.ck - 1]).match(/\d{1,2}:\d{2}/) || [''])[0] : '';
      set.st = 'ok'; set.ck = v.date + 'T' + PAINEL_pad_(hora || Utilities.formatDate(new Date(), CFG_().FUSO, 'HH:mm')) + ':00'; set.op = 'PLANILHA';
    } else if (S === 'faltou' && p.st !== 'faltou') { set.st = 'faltou'; set.ck = ''; set.op = ''; }
    else if (S === 'fila' && (p.st === 'ok' || p.st === 'faltou')) { set.st = 'fila'; set.ck = ''; set.op = ''; }
  }
}

/** Painel -> planilha: as células de um campo. */
function PLAN_celulas_(f, p, C, SIT) {
  const numOu = x => (x === '' || x == null || isNaN(Number(x))) ? (x == null ? '' : x) : Number(x);
  if (f === 'nome') return [{ col: C.nome, valor: PAINEL_nomeCompleto_(p).toUpperCase() }];
  if (f === 'cpf') return [{ col: C.cpf, valor: PAINEL_cpfF_(p.cpf), fmt: '@' }];
  if (f === 'dest' || f === 'resp' || f === 'mot') return [{ col: C[f], valor: String(p[f] || '').toUpperCase() }];
  if (f === 'pri' || f === 'wp' || f === 'wb' || f === 'bg') return [{ col: C[f], valor: numOu(p[f]) }];
  if (f === 'sit') return [
    { col: C.ck, valor: p.st === 'ok' && p.ck ? String(p.ck).slice(11, 16) : p.st === 'faltou' ? 'FALTOU' : '' },
    { col: C.sit, valor: p.st === 'ok' ? SIT.presente : p.st === 'faltou' ? SIT.falta : '' }
  ];
  return [];
}

/**
 * Relê a linha e grava as células, mas só se a linha ainda for do passageiro esperado e cada célula
 * ainda tiver o valor lido antes. Devolve as células gravadas.
 */
function PLAN_gravarLinha_(sh, lin, W, idEsperado, celulas) {
  const atual = sh.getRange(lin, 1, 1, W).getDisplayValues()[0];
  if (idEsperado && String(atual[idEsperado.col - 1]).trim() !== idEsperado.valor) return [];
  const mexeu = c => String(atual[c.col - 1]).trim() !== String(c.antes == null ? '' : c.antes).trim();
  if (celulas.some(c => c.col && c.soConfere && mexeu(c))) return [];          // a linha mudou: não grava nada
  const feitas = [];
  celulas.forEach(c => {
    if (!c.col || c.formula || c.soConfere) return;
    if (String(atual[c.col - 1]).trim() !== String(c.antes == null ? '' : c.antes).trim()) return;
    const cel = sh.getRange(lin, c.col);
    if (c.fmt) cel.setNumberFormat(c.fmt);
    cel.setValue(c.valor);
    feitas.push(c);
  });
  return feitas;
}

// ======================= RELAÇÕES ALTERADAS =======================
/**
 * Relação editada na planilha (gatilho de edição/mudança) -> fica marcada como "alterada".
 * As relações que não são de ontem/hoje/amanhã só são lidas quando estão marcadas: nada de leitura por tempo.
 * SUJA_<id> = hora da última edição · VISTA_<id> = hora da edição já lida. Lida = VISTA >= SUJA.
 */
var PLAN_QUIETA_ = {};                                            // { planilhaId: hora da última edição } (só nesta execução)
/** porVigia = marcada pela vigia do Drive (minutos depois da edição): aí não dá para saber se a pessoa ainda está digitando. */
var PLAN_PORVIGIA_ = {};
function PLAN_marcarAlterada_(ssId, porVigia) {
  if (!ssId) return;
  try { PropertiesService.getScriptProperties().setProperty('SUJA_' + ssId, Date.now() + (porVigia ? ' v' : '')); } catch (e) {}
  try { CacheService.getScriptCache().put('PLAN_alt', '1', 21600); } catch (e) {}
}

/** { planilhaId: hora da edição } das relações alteradas e ainda não lidas. Só abre as propriedades se houve edição. */
function PLAN_alteradas_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('PLAN_alt') === '0') return {};
  try { cache.put('PLAN_alt', '0', 21600); } catch (e) {}         // antes de ler: uma edição no meio do caminho volta a marcar '1'
  const props = PropertiesService.getScriptProperties(), p = props.getProperties(), out = {}, velho = Date.now() - 10 * 864e5;
  Object.keys(p).forEach(k => {
    if (k.indexOf('SUJA_') !== 0) return;
    const id = k.slice(5), t = parseInt(p[k], 10) || 0, vista = Number(p['VISTA_' + id] || 0);
    if (vista < t) { out[id] = t; if (/v/.test(p[k])) PLAN_PORVIGIA_[id] = 1; }
    else if (t < velho) { try { props.deleteProperty(k); props.deleteProperty('VISTA_' + id); } catch (e) {} }   // limpeza
  });
  if (Object.keys(out).length) { try { cache.put('PLAN_alt', '1', 21600); } catch (e) {} }
  return out;
}

/** Depois de ler a relação: marca a edição como lida, a não ser que ainda haja nome esperando ficar estável. */
function PLAN_marcarLida_(ssId, t) {
  const cache = CacheService.getScriptCache();
  if (cache.get('est_' + ssId) || cache.get('vaz_' + ssId)) { try { cache.put('PLAN_alt', '1', 21600); } catch (e) {} return; }
  try { PropertiesService.getScriptProperties().setProperty('VISTA_' + ssId, String(t)); } catch (e) {}
}

/** Lê as relações alteradas (qualquer data), até "orcamento" ms desde t0. "pular" = ids de voo já lidos nesta rodada. */
function PLAN_lerAlteradas_(t0, orcamento, pular) {
  const alt = PLAN_alteradas_(), ids = Object.keys(alt);
  if (!ids.length) return;
  const porPl = {}, noBanco = {};
  BANCO_lista_('voos').forEach(v => {
    if (v.planilhaId) noBanco[v.planilhaId] = 1;
    if (v.planilhaId && alt[v.planilhaId] && !v.del && !v.purged) porPl[v.planilhaId] = v;
  });
  ids.forEach(id => {
    if (Date.now() - t0 > orcamento) return;
    const v = porPl[id];
    if (v && v.st !== 'finalizado' && (pular || []).indexOf(v.id) < 0) {
      if (!PLAN_PORVIGIA_[id]) PLAN_QUIETA_[id] = alt[id];   // só o gatilho de edição sabe a hora exata da última edição
      try { const m = PLAN_sincronizarVoo_(v, { forcar: true }); if (m) console.log(m); }
      catch (err) { console.error('Voo ' + v.id + ': ' + err.message); return; }
    }
    if (!noBanco[id]) PLAN_relacaoSemVoo_(id);                                                    // relação ainda fora do painel: acabamento e nome repetido
    PLAN_marcarLida_(id, alt[id]);
  });
}

// ======================= IMPRESSÃO NA ANTIGUIDADE =======================
/**
 * Caixinha "IMPRIMIR NA ANTIGUIDADE" (R2) na relação. Marcou -> o script cria na própria planilha a aba
 * temporária "🖨 IMPRESSÃO (antiguidade)": cópia exata da relação, em ordem de antiguidade (igual à impressão
 * do painel: autoridades no topo, depois posto/graduação, prioridade e nome). Em S3 aparece o link que leva
 * à aba; aí é só dar Ctrl+P (impressão normal do Google Planilhas). A aba some sozinha depois de ~15 min.
 * Nada é guardado no Drive; quem tem a planilha compartilhada imprime; a lista da relação NÃO é mexida.
 * Se já houver alguém PRESENTE, saem só os presentes; senão, todos. Na impressão todas as linhas seguem o
 * cinza/branco (a cor pintada à mão, ex.: reservas, fica só na relação original).
 */
const PLAN_CEL_IMPRIMIR = 'R2', PLAN_CEL_IMPRIMIR_TXT = 'S2', PLAN_CEL_LINK = 'S3', PLAN_ABA_IMPR = '🖨 IMPRESSÃO (antiguidade)', PLAN_IMPR_MIN = 15;

function PLAN_ehCaixa_(cel) { const dv = cel.getDataValidation(); return !!(dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX); }

/** Põe a caixinha em R2 (se R2 e S2 estiverem livres). */
function PLAN_garantirCaixaImpressao_(sh) {
  const cel = sh.getRange(PLAN_CEL_IMPRIMIR);
  if (PLAN_ehCaixa_(cel)) return;
  const txt = sh.getRange(PLAN_CEL_IMPRIMIR_TXT);
  if (String(cel.getDisplayValue()).trim() || String(txt.getDisplayValue()).trim()) return;   // ocupadas: não mexe
  cel.insertCheckboxes().setValue(false);
  txt.setValue('IMPRIMIR NA ANTIGUIDADE').setFontWeight('bold');
}

function PLAN_pedidoImpressao_(sh) { const cel = sh.getRange(PLAN_CEL_IMPRIMIR); return PLAN_ehCaixa_(cel) && cel.getValue() === true; }

function PLAN_pris_() {
  if (PLAN_pris_.c) return PLAN_pris_.c;
  const cache = CacheService.getScriptCache();
  try { const c = cache.get('PLAN_pris'); if (c) return (PLAN_pris_.c = JSON.parse(c)); } catch (e) {}
  const m = {}; BANCO_lista_('pris').filter(x => !x.del).forEach(x => { m[String(x.cod)] = Number(x.ord); });
  try { cache.put('PLAN_pris', JSON.stringify(m), 600); } catch (e) {}
  return (PLAN_pris_.c = m);
}

/** Ordena [{nome, pri}] na antiguidade (mesma regra da impressão do painel). Devolve uma lista nova. */
function PLAN_ordenarAntiguidade_(linhas) {
  const postos = PLAN_postos_(), pris = PLAN_pris_();
  let aut = null; try { aut = RELA_listaAutoridadesCache_(); } catch (e) {}
  const k = l => {
    const sep = PAINEL_separarPosto_(l.nome, postos), po = sep.posto;
    const ehAut = (po && String(po.gen) === '1') || (aut && RELA_cpfDoNome_(l.nome, aut) ? true : false);
    return { aut: ehAut ? 1 : 0, posto: po && po.ord != null && po.ord !== '' ? Number(po.ord) : 999,
             pri: pris[String(l.pri || '').trim()] != null ? pris[String(l.pri).trim()] : 999 };
  };
  return linhas.map(l => Object.assign({}, l, { k: k(l) }))
    .sort((a, b) => (b.k.aut - a.k.aut) || (a.k.posto - b.k.posto) || (a.k.pri - b.k.pri) || String(a.nome).localeCompare(String(b.nome)));
}

function PLAN_gerarAbaImpressao_(ss, sh) {
  const cache = CacheService.getScriptCache(), trava = 'impr_' + ss.getId();
  if (cache.get(trava)) return;                                    // já está sendo montada (gatilho e sincronização ao mesmo tempo)
  try { cache.put(trava, '1', 120); } catch (e) {}
  const hora = Utilities.formatDate(new Date(), CFG_().FUSO, 'HH:mm');
  try {
    const cfg = CFG_(), ini = cfg.LINHA_INICIO_PASSAGEIROS, rod = RELA_linhaRodape_(sh);
    if (rod - ini < 1) throw new Error('lista de passageiros não encontrada');
    const C = PAINEL_colunas_(sh), W = sh.getMaxColumns();
    const tudo = sh.getRange(ini, 1, rod - ini, W).getDisplayValues(), forms = sh.getRange(ini, 1, rod - ini, W).getFormulas();
    // linha(s) de totais logo acima de "CHEFE DO PCAN" (sem nome, com soma em PESO PAX / BAG / Nº BAGAGEM): ficam como estão
    const colsTot = [C.wp, C.wb, C.bg].filter(Boolean);
    const ehTotal = i => !String(tudo[i][C.nome - 1]).trim() && colsTot.some(c => forms[i][c - 1] || String(tudo[i][c - 1]).trim());
    let n = rod - ini; while (n > 0 && ehTotal(n - 1)) n--;           // n = linhas de passageiros (sem os totais)
    if (n < 1) throw new Error('lista de passageiros não encontrada');
    const vals = tudo.slice(0, n);
    const todos = vals.map((r, i) => ({ i: i, nome: String(r[C.nome - 1]).trim(), pri: C.pri ? String(r[C.pri - 1]).trim() : '',
                                        sit: C.sit ? String(r[C.sit - 1]).trim().toUpperCase() : '' })).filter(l => l.nome);
    const soPresentes = todos.some(l => /^PRESENTE/.test(l.sit));
    const sel = PLAN_ordenarAntiguidade_(soPresentes ? todos.filter(l => /^PRESENTE/.test(l.sit)) : todos);

    const velha = ss.getSheetByName(PLAN_ABA_IMPR);                 // pediu de novo: troca pela nova
    if (velha) ss.deleteSheet(velha);
    const tmp = sh.copyTo(ss).setName(PLAN_ABA_IMPR);
    try { tmp.setTabColor('#188038'); } catch (e) {}
    try { if (tmp.getFilter()) tmp.getFilter().remove(); } catch (e) {}   // filtro copiado não pode esconder ninguém
    try { tmp.showRows(1, tmp.getMaxRows()); } catch (e) {}
    // linha oculta no cabeçalho da relação (ex.: a linha 10, entre o cabeçalho e o 1º passageiro) continua oculta na
    // impressão: não sai como linha em branco no topo da lista
    try { for (let r = 1; r < ini; r++) if (sh.isRowHiddenByUser(r)) tmp.hideRows(r); } catch (e) { console.warn('Linhas ocultas do cabeçalho: ' + e.message); }
    try { tmp.getRange('R1:S3').clearContent().clearDataValidations(); } catch (e) {}   // caixinhas não saem na impressão
    tmp.getRange(ini, 1, n, W).clearContent();
    const P = SpreadsheetApp.CopyPasteType;
    sel.forEach((l, j) => {
      const de = sh.getRange(ini + l.i, 1, 1, W), para = tmp.getRange(ini + j, 1, 1, W);
      de.copyTo(para, P.PASTE_FORMAT, false);                       // formato da linha (junção, alinhamento); as cores são padronizadas abaixo
      de.copyTo(para, P.PASTE_VALUES, false);
    });
    const colNum = RELA_colNumero_(sh);
    if (sel.length) tmp.getRange(ini, colNum, sel.length, 1).setValues(sel.map((l, j) => [j + 1]));
    // impressão padronizada: todas as linhas da lista em cinza/branco (cor pintada à mão e amarelo de repetido
    // ficam só na relação original)
    try {
      const nA = Math.min(cfg.COL_FIM_SOMBRA, W), rg = tmp.getRange(ini, 1, n, nA), bgs = rg.getBackgrounds();
      const conta = {};
      bgs.forEach(l => l.forEach(c => { const m = String(c || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        if (!m) return; const v = [1, 2, 3].map(k => parseInt(m[k], 16));
        if (Math.max.apply(null, v) - Math.min.apply(null, v) <= 8 && Math.min.apply(null, v) < 250) conta[String(c).toLowerCase()] = (conta[String(c).toLowerCase()] || 0) + 1; }));
      const cinza = Object.keys(conta).sort((x, y) => conta[y] - conta[x])[0] || '#cccccc';
      rg.setBackgrounds(bgs.map((l, i) => l.map(() => i % 2 === 0 ? cinza : '#ffffff')));
    } catch (e) { console.warn('Cores da impressão: ' + e.message); }
    // tira as linhas que sobraram em branco: fica só 1 linha vazia antes dos totais / "CHEFE DO PCAN"
    // (totais e rodapé não são mexidos; as fórmulas deles se ajustam sozinhas às linhas que restam)
    const sobra = n - sel.length - 1;
    if (sobra > 0) tmp.deleteRows(ini + sel.length + 1, sobra);
    // a folha sai só até a coluna N (moldura da relação): da O em diante fica oculta SÓ nesta aba
    // (SITUAÇÃO, quadro de totais, lacres, tabela de cores...). Oculta e não apaga: as fórmulas do rodapé continuam certas.
    try { const fim = cfg.COL_FIM_SOMBRA, Wt = tmp.getMaxColumns(); if (Wt > fim) tmp.hideColumns(fim + 1, Wt - fim); }
    catch (e) { console.warn('Colunas da impressão: ' + e.message); }
    PropertiesService.getScriptProperties().setProperty('IMPR_' + ss.getId(), String(Date.now()));

    sh.getRange(PLAN_CEL_LINK).setRichTextValue(SpreadsheetApp.newRichTextValue()
      .setText('🖨 Ir para a impressão (' + (soPresentes ? 'presentes' : 'todos') + ', ' + hora + ')')
      .setLinkUrl(ss.getUrl() + '#gid=' + tmp.getSheetId()).build());
    try { ss.toast('Clique em "🖨 Ir para a impressão" (S3) ou na aba verde e dê Ctrl+P. A aba some em ' + PLAN_IMPR_MIN + ' min.', 'Relação na antiguidade pronta', 12); } catch (e) {}
    console.log('Aba de impressão na antiguidade: ' + ss.getName() + ' (' + sel.length + ' passageiro(s))');
  } catch (err) {
    console.warn('Impressão na antiguidade: ' + err.message);
    try { sh.getRange(PLAN_CEL_LINK).setValue('Erro ao montar a impressão (' + hora + '): ' + err.message); } catch (e) {}
  } finally {
    try { sh.getRange(PLAN_CEL_IMPRIMIR).setValue(false); } catch (e) {}
    try { cache.remove(trava); } catch (e) {}
  }
}

/** true se a data do voo no nome da relação ("RELA C-97 BR-GL 17.12.26 AS 12H00") é de antes de hoje. */
function PLAN_vooJaPassou_(nome) {
  const k = String(nome || '').match(/(\d{2})\.(\d{2})\.(\d{2})\b/);
  if (!k) return false;
  return k[3] + k[2] + k[1] < Utilities.formatDate(new Date(), CFG_().FUSO, 'yyMMdd');
}

/**
 * Relação de voo que JÁ PASSOU e foi editada (avisada pela vigia do Drive): o sistema SÓ monta a impressão na
 * antiguidade, e SÓ se a caixinha IMPRIMIR NA ANTIGUIDADE (R2) estiver marcada. Não mexe em mais nada da relação
 * e não liga gatilho de edição nela. Voo antes de DATA_INICIO: nunca.
 */
function PLAN_impressaoVooAntigo_(id) {
  try {
    const f = DriveApp.getFileById(id);
    if (f.isTrashed() || !RELA_dataPermitida_(f.getName())) return false;
    const ss = SpreadsheetApp.open(f), sh = PAINEL_aba_(ss);
    if (!PLAN_pedidoImpressao_(sh)) return false;
    PLAN_gerarAbaImpressao_(ss, sh);
    return true;
  } catch (e) { console.warn('Impressão (voo que já passou) ' + id + ': ' + e.message); return false; }
}

/** Apaga as abas de impressão com mais de PLAN_IMPR_MIN minutos (chamada pela vigia do Drive, a cada 5 min). */
function PLAN_limparAbasImpressao_() {
  const props = PropertiesService.getScriptProperties(), p = props.getProperties(), lim = Date.now() - PLAN_IMPR_MIN * 60e3;
  Object.keys(p).filter(k => k.indexOf('IMPR_') === 0 && Number(p[k]) < lim).forEach(k => {
    const id = k.slice(5);
    try {
      const ss = SpreadsheetApp.openById(id), aba = ss.getSheetByName(PLAN_ABA_IMPR);
      if (aba) ss.deleteSheet(aba);
      const sh = PAINEL_aba_(ss), cel = sh.getRange(PLAN_CEL_LINK);
      if (/Ir para a impressão|Erro ao montar a impressão/.test(cel.getDisplayValue())) cel.clearContent();
    } catch (e) { console.warn('Aba de impressão ' + id + ': ' + e.message); }
    props.deleteProperty(k);
  });
}

/** MANUTENÇÃO (rodar uma vez): manda para a lixeira os PDFs "— ANTIGUIDADE" e as pastas "IMPRESSÕES PCAN-BR" da versão anterior. */
function PLAN_apagarPdfsAntigos() {
  let n = 0;
  const pdfs = DriveApp.searchFiles("title contains '— ANTIGUIDADE' and mimeType = 'application/pdf' and trashed = false");
  while (pdfs.hasNext()) { const f = pdfs.next(); try { f.setTrashed(true); n++; } catch (e) { console.warn(f.getName() + ': ' + e.message); } }
  const pastas = DriveApp.searchFolders("title = 'IMPRESSÕES PCAN-BR' and trashed = false");
  while (pastas.hasNext()) { const d = pastas.next(); try { d.setTrashed(true); n++; } catch (e) { console.warn(d.getName() + ': ' + e.message); } }
  console.log(n + ' item(ns) enviado(s) para a lixeira do Drive (some de vez em 30 dias, ou esvazie a lixeira).');
}

/** MANUTENÇÃO (rodar uma vez): põe a caixinha IMPRIMIR NA ANTIGUIDADE nas relações de hoje em diante e no modelo. */
function PLAN_caixaImpressaoNasRelacoes() {
  const ids = RELA_idsRelacoesAtivas_().concat([CFG_().MODELO_ID]);
  ids.forEach(id => {
    try {
      const ss = SpreadsheetApp.openById(id), sh = PAINEL_aba_(ss);
      PLAN_garantirCaixaImpressao_(sh);
      console.log('Caixinha IMPRIMIR NA ANTIGUIDADE: ' + ss.getName());
    } catch (e) { console.warn(id + ': ' + e.message); }
  });
}

/** Relação "RELA ..." que não está no painel: só o acabamento e a marca de nome repetido (nada vai para o banco). */
function PLAN_relacaoSemVoo_(id) {
  try {
    const f = DriveApp.getFileById(id);
    if (f.isTrashed() || !/^RELA\s/i.test(f.getName()) || id === CFG_().MODELO_ID) return;
    if (PLAN_vooJaPassou_(f.getName())) return;                     // voo que já passou: só a impressão (R2), pela vigia do Drive
    const ss = SpreadsheetApp.open(f), sh = PAINEL_aba_(ss);
    if (!COMUM_relacaoLiberada_(ss, sh)) return;
    PLAN_acabamentoLista_(sh, f);
    PLAN_repetidosNaRelacao_(sh);
  } catch (e) { console.warn('Relação ' + id + ': ' + e.message); }
}

function PLAN_cacheJson_(cache, k) { try { return JSON.parse(cache.get(k) || '{}'); } catch (e) { return {}; } }
function PLAN_cacheSalvar_(cache, k, o) { try { if (!Object.keys(o).length) cache.remove(k); else cache.put(k, JSON.stringify(o), 3600); } catch (e) {} }

/**
 * O coração da sincronização dos passageiros. Devolve { alts: [gravações no banco], aviso, msgs }.
 */
function PLAN_passageiros_(v, ss, sh, jaInseriu) {
  const cfg = CFG_(), ini = cfg.LINHA_INICIO_PASSAGEIROS, cache = CacheService.getScriptCache(), fid = ss.getId();
  const out = { alts: [], aviso: '', msgs: [] };
  const avisar = t => { if (out.aviso.indexOf(t) < 0) out.aviso = out.aviso ? out.aviso + ' · ' + t : t; };
  const C = PAINEL_colunas_(sh);
  let idc = PLAN_colId_(sh, false);
  const rod = RELA_linhaRodape_(sh), n = rod - ini;
  if (n < 1) return out;
  const W = Math.max(PAINEL_maxCol_(C), idc);
  const rg = sh.getRange(ini, 1, n, W), D = rg.getDisplayValues(), FM = rg.getFormulas();
  const g = (r, k) => C[k] ? String(r[C[k] - 1]).trim() : '';
  const SIT = PAINEL_opcoesSituacao_(sh, C, ini, n);
  const todos = BANCO_lista_('pax').filter(p => p.vid === v.id);
  const porId = {}; todos.forEach(p => { porId[p.id] = p; });
  const ehAut = PAINEL_generais_();
  const destinos = String(v.dest || '').split(/[\s,\-–>]+/).filter(Boolean);
  const agora = Date.now(), ESPERA = cfg.NOME_ESTAVEL_SEG * 1000;
  // relação marcada pelo gatilho de edição e sem nenhuma edição há mais de 20 s: o que está escrito já é definitivo
  const quieta = PLAN_QUIETA_[fid] && agora - PLAN_QUIETA_[fid] >= ESPERA;
  const firme = t0 => quieta || agora - t0 >= ESPERA;
  const est = PLAN_cacheJson_(cache, 'est_' + fid), vaz = PLAN_cacheJson_(cache, 'vaz_' + fid);
  const estNovo = {}, vazNovo = {};
  const quando = Utilities.formatDate(new Date(), cfg.FUSO, 'dd/MM HH:mm');

  // ---- leitura das linhas
  const linhas = D.map((r, i) => ({ i: i, lin: ini + i, r: r, fm: FM[i], id: idc ? String(r[idc - 1]).trim() : '', nome: g(r, 'nome'), colNome: C.nome }));
  const vistos = {};
  linhas.forEach(L => {
    if (!L.id) return;
    const p = porId[L.id];
    if (!vistos[L.id]) { vistos[L.id] = L; return; }
    // código repetido (linha copiada): fica com quem tem o nome certo
    const certo = p && p._pl && PLAN_eq_('nome', L.nome, p._pl.nome) && !PLAN_eq_('nome', vistos[L.id].nome, p._pl.nome);
    if (certo) { vistos[L.id].dup = true; vistos[L.id] = L; } else L.dup = true;
  });
  const presentes = {};
  linhas.forEach(L => { if (L.id && !L.dup && porId[L.id]) presentes[L.id] = L; });
  const ligados = todos.filter(p => !p.del && p._pl);

  // ---- códigos desalinhados (classificação de parte das colunas) ou sumiço em massa: só reconfere, não exclui nada
  let trocados = 0;
  Object.keys(presentes).forEach(id => {
    const L = presentes[id], p = porId[id];
    if (!p._pl || !L.nome || PLAN_eq_('nome', L.nome, p._pl.nome)) return;
    if (ligados.some(q => q.id !== p.id && PLAN_eq_('nome', L.nome, q._pl.nome))) trocados++;
  });
  const sumidos = ligados.filter(p => !presentes[p.id]);
  const muitos = sumidos.length > Math.max(2, cfg.LIMITE_SUMICO * ligados.length);
  if (trocados || muitos) {
    const n = PLAN_reparar_(sh, linhas, ligados, idc, W, out, trocados, sumidos.length);
    if (trocados || n) return out;                                 // códigos reconferidos: a próxima rodada segue normal
  }

  // ---- nomes repetidos na lista: marca (amarelo + nota) e avisa o painel. Não apaga nem move nada.
  const rep = PLAN_repetidos_(linhas);
  try { PLAN_marcarRepetidos_(sh, ini, n, C.nome, rep.porLin); } catch (e) { console.warn('Marcar repetidos: ' + e.message); }
  rep.grupos.forEach(gr => avisar('Repetido na planilha: ' + gr.nome + ' (linhas ' + gr.lins.join(' e ') + ')'));
  const porLinha = {}; linhas.forEach(L => { porLinha[L.lin] = L; });
  // linha digitada que repete outra: só entra no painel se for a primeira e a outra ainda não estiver no painel
  const podeEntrar = L => (rep.porLin[L.lin] || []).every(x => x > L.lin && !(porLinha[x] && porLinha[x].id));

  // ---- falta linha vazia para os passageiros novos do painel? insere ANTES de qualquer gravação e relê
  const digitadas = linhas.filter(L => !L.id && L.nome);
  const chavesDig = new Set(), semPostoDig = new Set();
  digitadas.forEach(L => { chavesDig.add(PLAN_chaveNome_(L.nome)); semPostoDig.add(PLAN_chaveSemPosto_(L.nome)); });
  const esperaLinha = p => !p.del && !p._pl && !presentes[p.id] && String(p.nome || '').trim().length >= 3 &&
                           !chavesDig.has(PLAN_chaveNome_(PAINEL_nomeCompleto_(p))) && !semPostoDig.has(PLAN_chaveSemPosto_(PAINEL_nomeCompleto_(p)));
  const vazia = L => !L.id && !L.nome && !g(L.r, 'resp') && !g(L.r, 'cpf') && !g(L.r, 'mot') && !(C.nome && L.fm[C.nome - 1]);
  const semLinha = todos.filter(esperaLinha).sort(PAINEL_ordem_());
  const vazias = linhas.filter(vazia);
  if (semLinha.length > vazias.length && !jaInseriu) {
    PAINEL_inserirLinhas_(sh, rod - 1, semLinha.length - vazias.length);
    SpreadsheetApp.flush();
    return PLAN_passageiros_(v, ss, sh, true);
  }

  const alt = (p, s) => out.alts.push({ c: 'pax', id: p.id, b: p._r || 0, s: s });
  const limparId = L => { if (idc) PLAN_gravarLinha_(sh, L.lin, W, null, [{ col: idc, antes: L.id, valor: '' }]); };
  const usados = {};

  // ---- 1) linhas com código
  linhas.forEach(L => {
    if (!L.id) return;
    if (L.dup || !porId[L.id]) { limparId(L); return; }            // cópia de linha ou código que não é deste voo
    const p = porId[L.id];
    usados[p.id] = 1;
    if (p.del) {                                                   // excluído no painel: limpa o que o sistema escreveu
      if (p._pl) {
        const cel = [];
        PLAN_CAMPOS.forEach(f => {
          const S = PLAN_valPlan_(f, L.r, C, SIT);
          if (S === null || PLAN_vazio_(f, S) || !PLAN_eq_(f, S, p._pl[f])) return;   // a pessoa mudou: fica
          PLAN_celulas_(f, p, C, SIT).forEach(c => { if (c.col) cel.push({ col: c.col, antes: L.r[c.col - 1], valor: '', formula: L.fm[c.col - 1] }); });
        });
        cel.push({ col: idc, antes: L.id, valor: '' });
        PLAN_gravarLinha_(sh, L.lin, W, { col: idc, valor: L.id }, cel);
        try { const nc = sh.getRange(L.lin, C.nome); if (/PCAN-BR/.test(nc.getNote())) nc.setNote('').setFontColor('#000000'); } catch (e) {}
        alt(p, { _pl: null });
        out.msgs.push('excluído no painel, retirado da planilha: ' + PAINEL_nomeCompleto_(p));
      } else limparId(L);
      return;
    }
    if (!L.nome) {                                                 // nome apagado na planilha
      if (!p._pl || PLAN_vazio_('nome', p._pl.nome)) return;
      const t0 = vaz[p.id] || agora;
      if (firme(t0)) {
        limparId(L);
        alt(p, { del: 1, _pl: null });
        out.msgs.push('nome apagado na planilha, excluído do painel: ' + PAINEL_nomeCompleto_(p));
      } else vazNovo[p.id] = t0;
      return;
    }
    PLAN_tresVias_(sh, L, p, v, C, SIT, W, idc, alt);
  });

  // ---- 2) nomes digitados na planilha (sem código), depois de ficarem iguais por 20 s
  digitadas.forEach(L => {
    if (!podeEntrar(L)) return;                                    // nome repetido: fica marcado na planilha
    const k = PLAN_chaveNome_(L.nome), e = est[L.lin];
    const t0 = e && e[0] === k ? e[1] : agora;
    if (!firme(t0)) { estNovo[L.lin] = [k, t0]; return; }
    const livres = todos.filter(p => !p.del && !usados[p.id]);
    let p = livres.find(q => PLAN_chaveNome_(PAINEL_nomeCompleto_(q)) === k);
    if (!p) {                                                      // mesmo nome sem posto, se for de uma pessoa só
      const sp = PLAN_chaveSemPosto_(L.nome), c = livres.filter(q => PLAN_chaveSemPosto_(PAINEL_nomeCompleto_(q)) === sp);
      if (c.length === 1 && digitadas.filter(x => PLAN_chaveSemPosto_(x.nome) === sp).length === 1) p = c[0];
    }
    if (!idc) idc = PLAN_colId_(sh, true);
    const W2 = Math.max(W, idc);
    if (p) {                                                       // já existe no painel: liga a linha a ele
      if (PLAN_gravarLinha_(sh, L.lin, W2, null, [{ col: C.nome, antes: L.nome, valor: L.nome, soConfere: true }, { col: idc, antes: '', valor: p.id }]).length) {
        usados[p.id] = 1;
        out.msgs.push('ligado: ' + L.nome);
      }
      return;
    }
    const outro = todos.find(q => !q.del && usados[q.id] && PLAN_chaveNome_(PAINEL_nomeCompleto_(q)) === k);
    if (outro) { avisar('Repetido na planilha: ' + L.nome); return; }   // nome repetido na lista: não duplica
    // passageiro novo, digitado na planilha
    const sep = PAINEL_separarPosto_(L.nome, PLAN_postos_()), pm = sep.posto, fo = pm ? (pm.forca || 'FAB') : 'FAB';
    const val = {}; PLAN_CAMPOS.forEach(f => { val[f] = PLAN_valPlan_(f, L.r, C, SIT); });
    const hora = C.ck ? (String(L.r[C.ck - 1]).match(/\d{1,2}:\d{2}/) || [''])[0] : '';
    const passado = v.date < PAINEL_isoDias_(0);
    const ok = val.sit === 'ok' || (passado && PAINEL_num_(val.wp || '') !== '');
    const id = 'pl' + COMUM_hash_(v.id + '|' + k + '|' + L.lin + '|' + agora);
    const np = {
      vid: v.id, posto: pm ? pm.sig : '', forca: fo, nome: sep.nome,
      cpf: PAINEL_cpfF_(val.cpf || '') || PAINEL_cpfF_(COMUM_cpfAutoridade_(L.nome)),
      dest: String(val.dest || '').toUpperCase() || destinos[0] || '', wp: PAINEL_num_(val.wp || ''), wb: PAINEL_num_(val.wb || ''), bg: PAINEL_num_(val.bg || ''),
      pri: val.pri || ({ FAB: '6', MB: '8', EB: '8', FA: '9' }[fo] || '13'), mot: String(val.mot || '').toUpperCase(), resp: String(val.resp || '').toUpperCase(),
      st: ok ? 'ok' : val.sit === 'faltou' ? 'faltou' : 'fila', ck: ok ? v.date + 'T' + PAINEL_pad_(hora || v.cha || '00:00') + ':00' : '', op: ok ? 'PLANILHA' : ''
    };
    const M = {}; PLAN_CAMPOS.forEach(f => { if (val[f] !== null) M[f] = val[f]; });
    np._pl = M;
    if (!PLAN_gravarLinha_(sh, L.lin, W2, null, [{ col: C.nome, antes: L.nome, valor: L.nome, soConfere: true }, { col: idc, antes: '', valor: id }]).length) return;
    out.alts.push({ c: 'pax', id: id, b: 0, s: np });
    usados[id] = 1;
    out.msgs.push('novo pela planilha: ' + L.nome);
  });

  // ---- 3) passageiros que sumiram da planilha (linha apagada): exclui depois de 20 s (nunca em sumiço em massa)
  if (!muitos) ligados.filter(p => !usados[p.id]).forEach(p => {
    const t0 = vaz[p.id] || agora;
    if (firme(t0)) { alt(p, { del: 1, _pl: null }); out.msgs.push('linha apagada na planilha, excluído do painel: ' + PAINEL_nomeCompleto_(p)); }
    else vazNovo[p.id] = t0;
  });

  // ---- 4) passageiros novos do painel -> primeira linha vazia
  if (!idc && semLinha.length) idc = PLAN_colId_(sh, true);
  const W3 = Math.max(W, idc);
  let iv = 0;
  semLinha.forEach(p => {
    if (usados[p.id]) return;
    while (iv < vazias.length && !vazia(vazias[iv])) iv++;
    const L = vazias[iv++];
    if (!L) { avisar('Lista cheia: há passageiro(s) do painel sem linha na planilha.'); return; }
    const cel = [];
    PLAN_CAMPOS.forEach(f => PLAN_celulas_(f, p, C, SIT).forEach(c => { if (c.col) cel.push(Object.assign({ antes: L.r[c.col - 1], formula: L.fm[c.col - 1] }, c)); }));
    // confere que a linha continua vazia (nome, responsável e código) antes de escrever
    const conf = sh.getRange(L.lin, 1, 1, W3).getDisplayValues()[0];
    if ([C.nome, C.resp, idc].some(c => c && String(conf[c - 1]).trim() !== '')) return;
    cel.push({ col: idc, antes: '', valor: p.id });
    const feitas = PLAN_gravarLinha_(sh, L.lin, W3, null, cel);
    if (!feitas.length) return;
    try {
      const nc = sh.getRange(L.lin, C.nome), a = ehAut(p);
      nc.setNote((a ? '★ AUTORIDADE (OFICIAL-GENERAL)\n' : '') + 'Incluído pelo sistema PCAN-BR em ' + quando + '\nid:' + p.id)
        .setFontColor(PAINEL_COR_SISTEMA).setFontWeight(a ? 'bold' : 'normal');
    } catch (e) {}
    PLAN_acabamento_(sh, L.lin);
    const M = {}; PLAN_CAMPOS.forEach(f => { const S = PLAN_valPlan_(f, L.r, C, SIT); if (S !== null) M[f] = PLAN_valPainel_(f, p); });
    alt(p, { _pl: M });
    usados[p.id] = 1;
    out.msgs.push('incluído na planilha: ' + PAINEL_nomeCompleto_(p));
  });

  PLAN_cacheSalvar_(cache, 'est_' + fid, estNovo);
  PLAN_cacheSalvar_(cache, 'vaz_' + fid, vazNovo);
  return out;
}

/** Comparação em 3 vias de uma linha já ligada a um passageiro. */
function PLAN_tresVias_(sh, L, p, v, C, SIT, W, idc, alt) {
  const M0 = p._pl || null, M = Object.assign({}, M0 || {}), set = {}, escrever = [];
  PLAN_CAMPOS.forEach(f => {
    const S = PLAN_valPlan_(f, L.r, C, SIT);
    if (S === null) return;
    const P = PLAN_valPainel_(f, p), m = M0 ? M0[f] : undefined;
    if (m === undefined) {                                         // primeira vez que esta linha é comparada
      if (PLAN_eq_(f, S, P)) { M[f] = S; return; }
      const sv = PLAN_vazio_(f, S), pv = PLAN_vazio_(f, P);
      if (sv && !pv) escrever.push(f);
      else if (!sv && (pv || f === 'nome' || !PAINEL_doPainel_(p))) { PLAN_aplicar_(f, S, p, v, set, L.r, C); M[f] = S; }   // o nome digitado nunca é trocado
      else escrever.push(f);
    } else if (!PLAN_eq_(f, S, m)) {                               // a pessoa mudou na planilha: vale a planilha
      if (!PLAN_eq_(f, S, P)) PLAN_aplicar_(f, S, p, v, set, L.r, C);
      M[f] = S;
    } else if (!PLAN_eq_(f, P, S)) escrever.push(f);               // mudou no painel: só esta célula
  });
  if (escrever.length) {
    const cel = [];
    escrever.forEach(f => PLAN_celulas_(f, p, C, SIT).forEach(c => { if (c.col) cel.push(Object.assign({ f: f, antes: L.r[c.col - 1], formula: L.fm[c.col - 1] }, c)); }));
    const feitas = PLAN_gravarLinha_(sh, L.lin, W, idc ? { col: idc, valor: p.id } : null, cel);
    const ok = {}; feitas.forEach(c => { ok[c.f] = 1; });
    escrever.forEach(f => { if (ok[f]) M[f] = PLAN_valPainel_(f, p); });
  }
  if (Object.keys(set).length || JSON.stringify(M) !== JSON.stringify(M0)) alt(p, Object.assign(set, { _pl: M }));
}

/**
 * Códigos desalinhados ou sumiço em massa: reconfere os códigos pelo NOME (só nomes que aparecem uma vez)
 * e não exclui ninguém. O painel mostra o aviso.
 */
function PLAN_reparar_(sh, linhas, ligados, idc, W, out, trocados, nSumidos) {
  const mapa = {}, rep = {};
  ligados.forEach(q => { const k = PLAN_chaveNome_(q._pl.nome); if (!k) return; if (mapa[k]) rep[k] = 1; else mapa[k] = q; });
  if (!idc) idc = PLAN_colId_(sh, true);
  const W2 = Math.max(W, idc), usado = {};
  let n = 0;
  linhas.forEach(L => {
    const k = PLAN_chaveNome_(L.nome);
    const q = k && !rep[k] ? mapa[k] : null;
    if (!q || usado[q.id]) return;                                 // só reatribui quando o nome aponta para UMA pessoa
    usado[q.id] = 1;
    if (q.id === L.id) return;
    if (PLAN_gravarLinha_(sh, L.lin, W2, null, [{ col: L.colNome, antes: L.nome, soConfere: true }, { col: idc, antes: L.id, valor: q.id }]).length) n++;
  });
  out.aviso = (trocados ? 'Os códigos das linhas estavam desalinhados (alguém classificou só parte das colunas?). ' : '') +
              (nSumidos ? nSumidos + ' passageiro(s) não encontrado(s) na planilha. ' : '') +
              (n ? 'Conferido pelo nome em ' + n + ' linha(s). ' : '') + 'Por segurança, ninguém foi excluído.';
  out.msgs.push('reparo: ' + out.aviso);
  console.warn(out.aviso);
  return n;
}


/**
 * Nomes repetidos na lista. Repetido = mesmo nome e (mesmo posto, ou um dos dois sem posto).
 * "1S BRUNO CARVALHO" e "BRUNO CARVALHO" se repetem; "1S BRUNO CARVALHO" e "CAP BRUNO CARVALHO" não.
 * Devolve { porLin: { linha: [outras linhas] }, grupos: [{ nome, lins }] }.
 */
function PLAN_repetidos_(linhas) {
  const grupos = {};
  linhas.forEach(L => {
    const k = L.nome ? PLAN_chaveNome_(L.nome) : '';
    if (!k) return;
    const po = k.split('|')[0], nm = k.split('|')[1];
    if (nm.length < 3) return;
    (grupos[nm] = grupos[nm] || []).push({ L: L, po: po });
  });
  const porLin = {}, lista = [];
  Object.keys(grupos).forEach(nm => {
    const g = grupos[nm];
    if (g.length < 2) return;
    const lins = {};
    g.forEach(a => g.forEach(b => {
      if (a === b || !(a.po === b.po || !a.po || !b.po)) return;
      (porLin[a.L.lin] = porLin[a.L.lin] || []).push(b.L.lin);
      lins[a.L.lin] = a.L.nome;
    }));
    const ls = Object.keys(lins).map(Number).sort((x, y) => x - y);
    if (ls.length) lista.push({ nome: lins[ls[0]], lins: ls });
  });
  return { porLin: porLin, grupos: lista };
}

/**
 * Pinta de amarelo-claro e põe a nota nas células de nome repetidas; tira a cor e a nota quando deixam de ser.
 * Grava só as células que precisam mudar. Cor pintada à mão (que não seja cinza/branco) nunca é trocada.
 * O resto da nota (ex.: "Incluído pelo sistema PCAN-BR") é mantido.
 */
function PLAN_marcarRepetidos_(sh, ini, n, col, porLin) {
  if (!col || n < 1) return;
  const rg = sh.getRange(ini, col, n, 1), notas = rg.getNotes(), cores = rg.getBackgrounds();
  const rgb = c => { const m = String(c || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); return m ? [1, 2, 3].map(i => parseInt(m[i], 16)) : null; };
  const neutra = c => { const v = rgb(c); return !c || (v && Math.max.apply(null, v) - Math.min.apply(null, v) <= 8); };
  const foto = RELA_lerFoto_(sh);
  const cinza = String((foto && foto.cz) || '#d9d9d9').toLowerCase();
  for (let i = 0; i < n; i++) {
    const lin = ini + i, outras = porLin[lin];
    const nota = String(notas[i][0] || ''), cor = String(cores[i][0] || '').toLowerCase();
    const resto = nota.split('\n').filter(l => l.indexOf(PLAN_MARCA_REP) !== 0).join('\n').trim();
    const quer = outras
      ? PLAN_MARCA_REP + ' com a linha ' + outras.filter((x, j) => outras.indexOf(x) === j).sort((a, b) => a - b).join(', ') +
        ' (aviso do sistema PCAN-BR)' + (resto ? '\n' + resto : '')
      : resto;
    if (!outras && nota.indexOf(PLAN_MARCA_REP) < 0 && cor !== PLAN_AMARELO) continue;   // nada a fazer nesta linha
    const cel = sh.getRange(lin, col);
    if (quer !== nota.trim()) cel.setNote(quer);
    if (outras && cor !== PLAN_AMARELO && neutra(cor)) cel.setBackground(PLAN_AMARELO);
    else if (!outras && cor === PLAN_AMARELO) cel.setBackground(i % 2 === 0 ? cinza : '#ffffff');
  }
}


/**
 * Nome repetido marcado direto na relação, sem depender do painel (gatilho de edição e relação sem voo no painel).
 * Mesma regra e mesma marca da sincronização. Devolve { porLin, grupos }.
 */
function PLAN_repetidosNaRelacao_(sh) {
  const ini = CFG_().LINHA_INICIO_PASSAGEIROS, n = RELA_linhaRodape_(sh) - ini;
  if (n < 1 || n > 400) return { porLin: {}, grupos: [] };
  const col = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const linhas = sh.getRange(ini, col, n, 1).getDisplayValues().map((r, i) => ({ lin: ini + i, nome: String(r[0]).trim() }));
  const rep = PLAN_repetidos_(linhas);
  PLAN_marcarRepetidos_(sh, ini, n, col, rep.porLin);
  return rep;
}

/** Aviso no canto da planilha (balão do Google Planilhas) quando as linhas de..ate entram num nome repetido. */
function PLAN_avisarRepetidos_(sh, rep, de, ate) {
  const meus = rep.grupos.filter(g => g.lins.some(l => l >= de && l <= ate));
  if (!meus.length) return;
  try { sh.getParent().toast(meus.map(g => g.nome + ' — linhas ' + g.lins.join(', ')).join(' · '), '⚠ Nome repetido na relação', 15); } catch (e) {}
}

/**
 * Linha escrita pelo sistema (passageiro do painel): o mesmo acabamento de quando a pessoa digita na planilha
 * (o gatilho de edição não roda quando quem escreve é o script): junção das células, Nº e centralização.
 * Só mexe nesta linha. Relação sem a numeração automática ganha a numeração (como a criada pela agenda).
 */
/**
 * O que o gatilho de edição faz quando alguém digita ou insere linha, aplicado à lista inteira — para a relação
 * que está sem gatilho (o Google limita a 8) ou quando o gatilho não rodou. Roda só se a planilha mudou desde o
 * último acabamento. Só completa o que falta (junção, Nº, CPF das autoridades, DEST, caixa alta, centralizar,
 * cinza/branco); nunca apaga, nunca move linha, e confere a célula antes de gravar.
 */
function PLAN_acabamentoLista_(sh, f) {
  const cache = CacheService.getScriptCache(), k = 'acab_' + f.getId();
  let mud = 0; try { mud = f.getLastUpdated().getTime(); } catch (e) {}
  if (mud && String(mud) === cache.get(k)) return;
  try { PLAN_garantirCaixaImpressao_(sh); } catch (e) { console.warn('Caixinha impressão: ' + e.message); }
  if (PLAN_pedidoImpressao_(sh)) PLAN_gerarAbaImpressao_(sh.getParent(), sh);   // caixinha marcada numa relação sem gatilho
  const cfg = CFG_(), ini = cfg.LINHA_INICIO_PASSAGEIROS, ate = RELA_linhaRodape_(sh) - 1;
  if (ate < ini || ate - ini > 400) return;
  const passo = (nome, fn) => { try { fn(); } catch (e) { console.warn('Acabamento/' + nome + ': ' + e.message); } };
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colResp = RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12);
  const colMot  = RELA_colCabecalho_(sh, /^\s*MOTIVO\s*$/i, 13);
  passo('maiusculas', () => [colNome, colResp, colMot].forEach(c => {
    const rg = sh.getRange(ini, c, ate - ini + 1, 1), v = rg.getDisplayValues(), fo = rg.getFormulas();
    v.forEach((l, i) => { const t = String(l[0]); if (t && !fo[i][0] && t !== t.toUpperCase()) RELA_gravarSeIgual_(rg.getCell(i + 1, 1), t, t.toUpperCase()); });
  }));
  passo('juntar', () => RELA_juntarLinhas_(sh, ini, ate));
  passo('numero', () => RELA_numeracaoQueFalta_(sh, ini, ate));
  passo('cpf', () => RELA_preencherCpf_(sh, null, ini, ate, true));
  passo('destino', () => RELA_ajustarDestino_(sh, ini, ate, true));
  passo('centralizar', () => RELA_centralizar_(sh, ini, ate, 1, cfg.COL_FIM_SOMBRA));
  passo('cores', () => RELA_realinharCores_(sh));
  SpreadsheetApp.flush();
  try { cache.put(k, String(f.getLastUpdated().getTime()), 21600); } catch (e) {}   // o próprio acabamento conta como "já visto"
}

function PLAN_acabamento_(sh, lin) {
  const ini = CFG_().LINHA_INICIO_PASSAGEIROS;
  try { RELA_juntarLinhas_(sh, lin, lin); } catch (e) { console.warn('Acabamento/juntar: ' + e.message); }
  try { RELA_numeracaoQueFalta_(sh, lin, lin); } catch (e) { console.warn('Acabamento/numero: ' + e.message); }
  try { RELA_centralizar_(sh, lin, lin, 1, CFG_().COL_FIM_SOMBRA); } catch (e) { console.warn('Acabamento/centralizar: ' + e.message); }
}
