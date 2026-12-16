/**
 * PCAN-BR · 10_BANCO.gs  —  banco do painel ("PCAN-BR · Banco do painel (não editar)")
 * ---------------------------------------------------------------------------
 * COMO FUNCIONA
 *  - Uma aba por tipo de dado (voos, pax, users, postos, pris, acs, logs): id | r | json...
 *  - Aba "_jornal": cada gravação recebe um NÚMERO DE SEQUÊNCIA (1, 2, 3...) e uma linha aqui.
 *    O painel pergunta "o que mudou depois do nº 1234?" e recebe exatamente isso — nada fica para trás.
 *  - Gravação CAMPO A CAMPO: o painel manda só o que mudou (ex.: peso = 80) e o número que ele conhecia.
 *    Duas pessoas mexendo em campos diferentes do mesmo passageiro nunca se apagam.
 *    Mesmo campo alterado ao mesmo tempo: vale o último que chegou, e quem enviou é avisado.
 *  - CHECK-IN: o primeiro vale. O segundo operador recebe "já feito por Fulano às 10:02".
 *  - Hora oficial = hora do servidor (não a do computador de cada um).
 *  - Nada é descartado em silêncio: o servidor só confirma o que gravou.
 *
 * Campos internos (não vão para o painel): _fr (nº de cada campo), _fp (quem alterou), _pl (espelho da planilha).
 */

const BANCO_COLS = ['voos', 'pax', 'users', 'postos', 'pris', 'acs', 'logs'];
const BANCO_INTERNOS = { id: 1, _r: 1, _fr: 1, _fp: 1, _pl: 1, _plc: 1, u: 1, s: 1, d: 1, demo: 1, _h: 1 };
const BANCO_SO_SERVIDOR = { _pl: 1, _plc: 1 };      // nunca saem do servidor
const BANCO_GRUPO_CHECKIN = ['st', 'ck', 'op'];      // gravados juntos
const BANCO_PRIMEIRO_VALE = { ck: 1, desp: 1 };      // no voo: se já preenchido por outro ao mesmo tempo, fica o primeiro

// ---------------------------------------------------------------------------
// ABERTURA
// ---------------------------------------------------------------------------
function BANCO_ss_() {
  if (BANCO_ss_.c) return BANCO_ss_.c;
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const id = props.getProperty('DB_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('PCAN-BR · Banco do painel (não editar)');
    props.setProperty('DB_ID', ss.getId());
    const f = ss.getSheets()[0];
    f.setName('fontes');
    f.getRange(1, 1, 1, 2).setValues([['LINK DA RELAÇÃO NO GOOGLE PLANILHAS (uma por linha)', 'OBSERVAÇÃO']]).setFontWeight('bold');
    f.setColumnWidth(1, 520);
  }
  return (BANCO_ss_.c = ss);
}
function BANCO_aba_(k) { const ss = BANCO_ss_(); return ss.getSheetByName(k) || ss.insertSheet(k); }

function BANCO_jornal_() {
  const ss = BANCO_ss_();
  let sh = ss.getSheetByName('_jornal');
  if (!sh) {
    sh = ss.insertSheet('_jornal');
    sh.getRange(1, 1, 1, 4).setValues([['seq', 'col', 'id', 'json']]).setFontWeight('bold');
    PropertiesService.getScriptProperties().setProperty('J0', '1');
  }
  return sh;
}

/** Último número de sequência JÁ GRAVADO por completo (lido pela consulta leve, sem abrir planilha). */
function BANCO_seq_() {
  const c = CacheService.getScriptCache().get('SEQ');
  if (c !== null) return Number(c);
  const v = Number(PropertiesService.getScriptProperties().getProperty('SEQ') || 0);
  try { CacheService.getScriptCache().put('SEQ', String(v), 21600); } catch (e) {}
  return v;
}
function BANCO_definirSeq_(v) {
  PropertiesService.getScriptProperties().setProperty('SEQ', String(v));
  try { CacheService.getScriptCache().put('SEQ', String(v), 21600); } catch (e) {}
}
function BANCO_j0_() { return Number(PropertiesService.getScriptProperties().getProperty('J0') || 1); }

// ---------------------------------------------------------------------------
// LEITURA
// ---------------------------------------------------------------------------
/** Lê uma linha do banco (id | r | json1 | json2 ...). */
function BANCO_parse_(r) {
  if (!r[0]) return null;
  try { return JSON.parse(r.slice(2).join('')); } catch (e) { console.warn('Registro ilegível: ' + r[0]); return null; }
}

/** Todos os registros de uma aba (mapa id -> registro). Guardado por execução. */
function BANCO_mapa_(k) {
  BANCO_mapa_.c = BANCO_mapa_.c || {};
  if (BANCO_mapa_.c[k]) return BANCO_mapa_.c[k];
  const m = {};
  const sh = BANCO_aba_(k);
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(3, sh.getLastColumn())).getValues().forEach(r => {
      const o = BANCO_parse_(r);
      if (o && o.id) m[o.id] = o;
    });
  }
  return (BANCO_mapa_.c[k] = m);
}
function BANCO_lista_(k) { const m = BANCO_mapa_(k); return Object.keys(m).map(i => m[i]); }
function BANCO_esquecer_() { BANCO_mapa_.c = {}; }

/** Registro para o painel (sem campos internos do servidor). */
function BANCO_publico_(o) {
  const c = {};
  Object.keys(o).forEach(f => { if (!BANCO_SO_SERVIDOR[f] && f !== '_fr' && f !== '_fp') c[f] = o[f]; });
  return c;
}

/**
 * Tudo, para a primeira sincronização (ou para quem ficou muito tempo sem conectar).
 * O nº devolvido é lido ANTES dos dados: qualquer coisa gravada depois vem na próxima consulta.
 */
function BANCO_tudo_() {
  const seq = BANCO_seq_(), out = {};
  const limLogs = Utilities.formatDate(new Date(Date.now() - 60 * 864e5), CFG_().FUSO, 'yyyy-MM-dd');
  BANCO_COLS.forEach(k => {
    let L = BANCO_lista_(k);
    if (k === 'logs') L = L.filter(l => String(l.t || '').slice(0, 10) >= limLogs);
    out[k] = L.map(BANCO_publico_);
  });
  return { ok: true, seq: seq, cheio: true, regs: out };
}

/** Só o que mudou depois do nº "desde". */
function BANCO_desde_(desde) {
  const seq = BANCO_seq_();
  if (desde >= seq) return { ok: true, seq: seq, regs: {} };
  const j0 = BANCO_j0_();
  if (desde < j0 - 1 || seq - desde > 3000) return BANCO_tudo_();       // ficou muito tempo fora: manda tudo
  const sh = BANCO_jornal_();
  const r1 = desde + 1 - j0 + 2, n = seq - desde;
  if (r1 < 2 || r1 + n - 1 > sh.getLastRow()) return BANCO_tudo_();
  const L = sh.getRange(r1, 1, n, Math.max(4, sh.getLastColumn())).getValues();
  const out = {}, ult = {};
  for (let i = 0; i < L.length; i++) {
    if (Number(L[i][0]) !== desde + 1 + i) return BANCO_tudo_();        // jornal foi enxugado no meio da leitura
    const col = String(L[i][1]), id = String(L[i][2]);
    let o; try { o = JSON.parse(L[i].slice(3).join('')); } catch (e) { continue; }
    ult[col + '|' + id] = [col, o];
  }
  Object.keys(ult).forEach(k => { const [col, o] = ult[k]; (out[col] = out[col] || []).push(BANCO_publico_(o)); });
  return { ok: true, seq: seq, regs: out };
}

// ---------------------------------------------------------------------------
// GRAVAÇÃO (sempre com a TRAVA DO BANCO; curta)
// ---------------------------------------------------------------------------
function BANCO_celulas_(o) {
  const j = JSON.stringify(o), partes = [];
  for (let x = 0; x < j.length; x += 45000) partes.push(j.slice(x, x + 45000));   // limite de 50 mil caracteres por célula
  return partes;
}

/** Linha do registro na aba (procura pelo id, sem ler a aba inteira). 0 = não existe. */
function BANCO_linha_(sh, id) {
  if (sh.getLastRow() < 2) return 0;
  const f = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}

function BANCO_vazio_(x) { return x === '' || x === null || x === undefined; }
function BANCO_igual_(a, b) {
  if (BANCO_vazio_(a) && BANCO_vazio_(b)) return true;
  if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
  return String(a) === String(b);
}

/**
 * Grava alterações. Cada alteração: { c: 'pax', id: '...', b: nº que o painel conhecia (0 = não sabe), s: { campo: valor } }
 * opc.por      = quem enviou (aparece no aviso de conflito)
 * opc.servidor = true quando quem grava é o próprio servidor (planilha): em campo alterado ao mesmo tempo
 *                pelo painel, o do painel fica (é mais novo) e o campo volta em "pulados".
 * Devolve { regs: [registros como ficaram], conflitos: [...], pulados: {id: [campos]} }.
 * DEVE ser chamada com a TRAVA DO BANCO.
 */
function BANCO_gravar_(alteracoes, opc) {
  opc = opc || {};
  const por = String(opc.por || '').slice(0, 60);
  const agora = Date.now();
  const jor = BANCO_jornal_(), j0 = BANCO_j0_();
  let prox = j0 + Math.max(0, jor.getLastRow() - 1);         // próximo nº (contado pelas linhas do jornal: nunca repete)
  const saida = [], conflitos = [], pulados = {}, linhasJornal = [];
  const porAba = {};

  alteracoes.forEach(a => {
    if (!a || !a.c || !a.id || BANCO_COLS.indexOf(a.c) < 0) return;
    const sh = BANCO_aba_(a.c);
    const lin = a.c === 'logs' && a.novo ? 0 : BANCO_linha_(sh, a.id);   // histórico nunca muda: não precisa procurar
    let rec = null;
    if (lin) { const w = Math.max(3, sh.getLastColumn()); rec = BANCO_parse_(sh.getRange(lin, 1, 1, w).getValues()[0]); }
    const novo = !rec;
    rec = rec || { id: a.id };
    rec._fr = rec._fr || {};
    rec._fp = rec._fp || {};
    const base = Number(a.b || 0), set = a.s || {};
    const mudou = {};
    let soInterno = true;

    // CHECK-IN: o primeiro vale
    if ('st' in set && set.st === 'ok' && rec.st === 'ok' && !novo && base && Number(rec._fr.st || 0) > base) {
      if (rec._fp.st !== por) conflitos.push({ c: a.c, id: a.id, campo: 'st', tipo: 'checkin', por: rec.op || rec._fp.st || '', ck: rec.ck || '',
                       msg: 'Check-in já tinha sido feito' + (rec.op ? ' por ' + rec.op : '') + (rec.ck ? ' às ' + String(rec.ck).slice(11, 16) : '') + '. Mantido o primeiro.' });
      BANCO_GRUPO_CHECKIN.forEach(f => delete set[f]);
    }

    Object.keys(set).forEach(f => {
      if (f === 'id' || f === '_r' || f === '_fr' || f === '_fp' || f === 'u' || f === 's' || f === 'd' || f === '_h') return;
      const v = set[f];
      if (BANCO_SO_SERVIDOR[f]) { if (!BANCO_igual_(rec[f], v)) { rec[f] = v; mudou[f] = 1; } return; }
      soInterno = false;
      const concorrente = !novo && base > 0 && Number(rec._fr[f] || 0) > base && !BANCO_igual_(rec[f], v);
      if (concorrente && opc.servidor) { (pulados[a.id] = pulados[a.id] || []).push(f); return; }
      // hora do 1º check-in do voo e despachante do turno: o primeiro vale, sem aviso
      if (concorrente && a.c === 'voos' && BANCO_PRIMEIRO_VALE[f] && !BANCO_vazio_(rec[f])) return;
      if (concorrente && rec._fp[f] !== por) conflitos.push({ c: a.c, id: a.id, campo: f, tipo: 'simultaneo', por: rec._fp[f] || '', valor: rec[f],
                                        msg: 'Campo "' + f + '" também foi alterado' + (rec._fp[f] ? ' por ' + rec._fp[f] : '') + '. Ficou o seu (mais recente).' });
      if (!novo && BANCO_igual_(rec[f], v)) return;                      // igual: nada a fazer
      rec[f] = v; mudou[f] = 1;
    });

    if (!Object.keys(mudou).length && !novo) { saida.push(rec); return; }
    let seq = 0;
    if (!soInterno || novo) {
      seq = prox++;
      Object.keys(mudou).forEach(f => { if (!BANCO_SO_SERVIDOR[f]) { rec._fr[f] = seq; rec._fp[f] = por; } });
      if (novo) Object.keys(rec).forEach(f => { if (!BANCO_INTERNOS[f] && !rec._fr[f]) { rec._fr[f] = seq; rec._fp[f] = por; } });
      rec._r = seq;
      rec.u = agora;
      linhasJornal.push([seq, a.c, a.id, JSON.stringify(BANCO_publico_(rec))]);
    }
    (porAba[a.c] = porAba[a.c] || []).push({ lin: lin, rec: rec });
    saida.push(rec);
    if (BANCO_mapa_.c && BANCO_mapa_.c[a.c]) BANCO_mapa_.c[a.c][a.id] = rec;
  });

  // 1) grava os registros nas abas
  Object.keys(porAba).forEach(k => {
    const sh = BANCO_aba_(k), itens = porAba[k], novos = [];
    const larg = Math.max(3, sh.getLastColumn(), ...itens.map(x => BANCO_celulas_(x.rec).length + 2));
    if (sh.getMaxColumns() < larg) sh.insertColumnsAfter(sh.getMaxColumns(), larg - sh.getMaxColumns());
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, larg).setValues([['id', 'r'].concat(Array.from({ length: larg - 2 }, (_, x) => 'json' + (x + 1)))]);
    itens.forEach(x => {
      const d = [x.rec.id, String(x.rec._r || 0)].concat(BANCO_celulas_(x.rec));
      while (d.length < larg) d.push('');
      if (x.lin) sh.getRange(x.lin, 1, 1, larg).setNumberFormat('@').setValues([d]);
      else novos.push(d);
    });
    if (novos.length) sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, novos.length, larg).setNumberFormat('@').setValues(novos);
  });

  // 2) depois o jornal, 3) por último o nº "gravado" (quem lê nunca vê um nº cujo registro ainda não está lá)
  if (linhasJornal.length) {
    const larg = Math.max(4, jor.getLastColumn(), ...linhasJornal.map(l => 3 + Math.ceil(l[3].length / 45000)));
    if (jor.getMaxColumns() < larg) jor.insertColumnsAfter(jor.getMaxColumns(), larg - jor.getMaxColumns());
    const L = linhasJornal.map(l => {
      const partes = []; for (let x = 0; x < l[3].length; x += 45000) partes.push(l[3].slice(x, x + 45000));
      const d = [l[0], l[1], l[2]].concat(partes); while (d.length < larg) d.push(''); return d;
    });
    jor.getRange(jor.getLastRow() + 1, 1, L.length, larg).setNumberFormat('@').setValues(L);
    SpreadsheetApp.flush();
    BANCO_definirSeq_(prox - 1);
  }
  return { regs: saida, conflitos: conflitos, pulados: pulados };
}

/** Atalho com trava (para quem ainda não está com a trava do banco). */
function BANCO_gravarComTrava_(alteracoes, opc) {
  const lock = TRAVA_banco_();
  lock.waitLock(25000);
  try { return BANCO_gravar_(alteracoes, opc); } finally { lock.releaseLock(); }
}

/** Transforma um registro inteiro em alteração (o servidor criando/atualizando pelo que leu na planilha). */
function BANCO_alt_(c, rec, campos) {
  const s = {};
  (campos || Object.keys(rec)).forEach(f => { if (f !== 'id' && f !== '_r' && f !== '_fr' && f !== '_fp' && f !== 'u' && f !== 's' && f !== 'd') s[f] = rec[f]; });
  return { c: c, id: rec.id, b: rec._r || 0, s: s };
}

// ---------------------------------------------------------------------------
// MANUTENÇÃO (no máximo uma vez por dia): enxuga o jornal e arquiva o histórico antigo
// ---------------------------------------------------------------------------
function BANCO_manutencao_() {
  const props = PropertiesService.getScriptProperties();
  const hoje = Utilities.formatDate(new Date(), CFG_().FUSO, 'yyyy-MM-dd');
  if (props.getProperty('BANCO_manut') === hoje) return;
  const lock = TRAVA_banco_();
  if (!lock.tryLock(5000)) return;
  try {
    const cfg = CFG_(), jor = BANCO_jornal_(), linhas = jor.getLastRow() - 1;
    if (linhas > cfg.JORNAL_MAX) {
      const tirar = linhas - Math.floor(cfg.JORNAL_MAX * 0.8);
      jor.deleteRows(2, tirar);
      props.setProperty('J0', String(BANCO_j0_() + tirar));
      console.log('Jornal enxugado: ' + tirar + ' linha(s).');
    }
    // histórico com mais de LOGS_DIAS vai para "logs_arquivo"
    const sh = BANCO_aba_('logs');
    if (sh.getLastRow() > 1) {
      const lim = Utilities.formatDate(new Date(Date.now() - cfg.LOGS_DIAS * 864e5), cfg.FUSO, 'yyyy-MM-dd');
      const w = Math.max(3, sh.getLastColumn());
      const L = sh.getRange(2, 1, sh.getLastRow() - 1, w).getValues();
      const velhas = [], ficam = [];
      L.forEach(r => { const o = BANCO_parse_(r); (o && String(o.t || '').slice(0, 10) < lim ? velhas : ficam).push(r); });
      if (velhas.length) {
        const arq = BANCO_aba_('logs_arquivo');
        if (arq.getMaxColumns() < w) arq.insertColumnsAfter(arq.getMaxColumns(), w - arq.getMaxColumns());
        arq.getRange(arq.getLastRow() + 1, 1, velhas.length, w).setNumberFormat('@').setValues(velhas);
        sh.getRange(2, 1, L.length, w).clearContent();
        if (ficam.length) sh.getRange(2, 1, ficam.length, w).setNumberFormat('@').setValues(ficam);
        console.log('Histórico arquivado: ' + velhas.length + ' registro(s).');
      }
    }
    // anotações de leitura antigas (versão anterior) que não são mais usadas
    Object.keys(props.getProperties()).forEach(k => { if (k.indexOf('lida_') === 0) props.deleteProperty(k); });
    props.setProperty('BANCO_manut', hoje);
  } finally { lock.releaseLock(); }
}
