/**
 * PCAN-BR · 20_PAINEL_WEBAPP.gs  —  entradas do Web App (painel ⇄ Google)
 * ---------------------------------------------------------------------------
 * INSTALAÇÃO: siga o passo a passo do LEIA-ME.md (exportar no projeto antigo da agenda -> colar os arquivos
 * 00 a 90 aqui -> MIGRAR_importarRela -> INSTALAR_TUDO -> nova versão da implantação que já existe (a URL /exec
 * continua a mesma) -> PAINEL_definirChave -> colar a chave em cada computador -> AUTOMACAO_religar).
 *
 * O QUE MUDOU EM RELAÇÃO À VERSÃO ANTERIOR
 *  - O check-in grava SÓ no banco e responde na hora. A planilha é atualizada logo depois, à parte.
 *  - O painel manda só os campos alterados; nada é descartado em silêncio (veja 10_BANCO.gs).
 *  - A relação NUNCA é reordenada nem reescrita inteira (veja 30_PAINEL_PLANILHA.gs).
 *  - Chave de acesso: sem ela, ninguém lê nem grava (nem com a URL).
 *  - A TV (📺 Apresentação) só lê: não dispara gravação nenhuma.
 */

// ======================= INSTALAÇÃO =========================
function PAINEL_instalar() {
  const cfg = CFG_();
  BANCO_ss_(); BANCO_jornal_();
  ScriptApp.getProjectTriggers()
    .filter(t => ['PAINEL_importarAuto'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('PAINEL_importarAuto').timeBased().everyMinutes(cfg.INTERVALO_MIN).create();
  console.log('Modelo da relação: ' + DriveApp.getFileById(cfg.MODELO_ID).getName());
  try { console.log('Autoridades: ' + SpreadsheetApp.openById(cfg.AUTORIDADES_ID).getName()); }
  catch (e) { console.warn('Planilha de autoridades sem acesso: ' + e.message); }
  console.log('Banco do painel: ' + BANCO_ss_().getUrl());
  if (!PropertiesService.getScriptProperties().getProperty('PAINEL_CHAVE'))
    console.warn('Ainda sem CHAVE DE ACESSO: execute PAINEL_definirChave.');
}

/** Cria (ou troca) a chave de acesso. Copie a chave do registro e cole em cada painel (⚙ Configurar). */
function PAINEL_definirChave() {
  const ab = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let k = '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now() + Math.random());
  for (let i = 0; i < 24; i++) k += ab[(bytes[i] + 256) % ab.length];
  PropertiesService.getScriptProperties().setProperty('PAINEL_CHAVE', k);
  try { CacheService.getScriptCache().put('PAINEL_CHAVE', k, 600); } catch (e) {}
  console.log('CHAVE DE ACESSO: ' + k + '\nCole esta chave em cada computador: painel > ⚙ Configurar > Chave de acesso.');
}
/** Remove a chave (o Web App volta a aceitar qualquer pedido). Use só em emergência. */
function PAINEL_removerChave() { PropertiesService.getScriptProperties().deleteProperty('PAINEL_CHAVE'); CacheService.getScriptCache().remove('PAINEL_CHAVE'); console.log('Chave removida.'); }

function PAINEL_chaveOk_(k) {
  const cache = CacheService.getScriptCache();
  let c = cache.get('PAINEL_CHAVE');
  if (c === null) { c = PropertiesService.getScriptProperties().getProperty('PAINEL_CHAVE') || ''; try { cache.put('PAINEL_CHAVE', c, 600); } catch (e) {} }
  return !c || String(k || '') === c;
}


// ======================= ENTRADAS DO WEB APP =================
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (!PAINEL_chaveOk_(p.k)) return PAINEL_json_({ ok: false, chave: true, erro: 'Chave de acesso inválida. Em ⚙ Configurar, cole a chave de acesso.' });

    if (p.acao === 'ver') {                                       // consulta leve, a cada poucos segundos
      if (!p.tv) { try { PLAN_rodadaRapida_(); } catch (err) { console.error(err); } }
      return PAINEL_json_({ ok: true, seq: BANCO_seq_(), aut: !AUTOMACAO_desligada_() });
    }
    if (p.acao === 'listar') return PAINEL_json_(PAINEL_comTravaRela_(() => PAINEL_listar_()));
    if (p.acao === 'importar') return PAINEL_json_(PAINEL_comTravaRela_(() => PAINEL_importar_(String(p.src || '').trim(), {
      ids: String(p.ids || '').split(',').filter(Boolean), ignorar: String(p.ignorar || '').split(',').filter(Boolean), modo: p.modo || ''
    })));
    if (p.acao === 'status') return PAINEL_json_({ ok: true, banco: BANCO_ss_().getUrl(), seq: BANCO_seq_(), aut: !AUTOMACAO_desligada_(), hora: new Date().toISOString() });
    if (p.acao === 'automacao') {                                 // botão do painel (aba ☁ Planilhas)
      if (p.liga === '1' || p.liga === '0') AUTOMACAO_definir_(p.liga === '1');
      return PAINEL_json_({ ok: true, aut: !AUTOMACAO_desligada_() });
    }
    if (p.seq !== undefined && p.seq !== '') return PAINEL_json_(BANCO_desde_(Number(p.seq) || 0));
    return PAINEL_json_(BANCO_tudo_());
  } catch (err) {
    console.error(err);
    return PAINEL_json_({ ok: false, erro: err.message });
  }
}

function doPost(e) {
  let body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return PAINEL_json_({ ok: false, erro: 'pedido ilegível' }); }
  if (!PAINEL_chaveOk_(body.k)) return PAINEL_json_({ ok: false, chave: true, erro: 'Chave de acesso inválida. Em ⚙ Configurar, cole a chave de acesso.' });
  if (body.acao === 'email') return PAINEL_json_(PAINEL_emailCartao_(body));
  if (body.v !== 2) return PAINEL_json_({ ok: false, erro: 'Painel desatualizado: recarregue a página (F5) para atualizar.' });
  return PAINEL_json_(PAINEL_receber_(body));
}

/**
 * Grava o que o painel mandou. SÓ o banco (rápido). A relação é atualizada depois, pela rodada das planilhas.
 * body = { v: 2, k, por: 'Fulano · Balcão 2', regs: [ { c: 'pax', id, b, s: {campo: valor}, novo } ] }
 */
function PAINEL_receber_(body) {
  const regs = (body.regs || []).slice(0, 500);
  const lock = TRAVA_banco_();
  try { lock.waitLock(25000); }
  catch (err) { return { ok: false, ocupado: true, erro: 'Servidor ocupado, tentando de novo...' }; }
  try {
    const r = BANCO_gravar_(regs, { por: body.por || '' });
    // voos cujas relações precisam ser atualizadas
    const props = PropertiesService.getScriptProperties();
    const pend = JSON.parse(props.getProperty('PAINEL_pend') || '[]');
    let n = 0;
    r.regs.forEach(rec => {
      const c = (regs.find(x => x.id === rec.id) || {}).c;
      const vid = c === 'voos' ? rec.id : c === 'pax' ? rec.vid : '';
      if (vid && pend.indexOf(vid) < 0) { pend.push(vid); n++; }
    });
    if (n) { props.setProperty('PAINEL_pend', JSON.stringify(pend)); try { CacheService.getScriptCache().put('PAINEL_pend', '1', 21600); } catch (e) {} }
    return { ok: true, regs: r.regs.map(rec => Object.assign({ c: (regs.find(x => x.id === rec.id) || {}).c }, BANCO_publico_(rec))),
             conflitos: r.conflitos, seq: BANCO_seq_() };
  } catch (err) {
    console.error(err);
    return { ok: false, erro: err.message };
  } finally { lock.releaseLock(); }
}

/** Envia o cartão de embarque (com o QR em imagem) para o e-mail do passageiro. */
function PAINEL_emailCartao_(b) {
  try {
    const to = String(b.to || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { ok: false, erro: 'e-mail inválido' };
    if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, erro: 'cota diária de e-mails do Google esgotada' };
    const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const qr = Utilities.newBlob(Utilities.base64Decode(String(b.png || '')), 'image/png', 'qr.png');
    const html = '<div style="font-family:Arial,sans-serif;max-width:520px;border:1px solid #ccd;border-radius:12px;padding:16px">' +
      '<div style="color:#55627a;font-size:12px;font-weight:bold">CARTÃO DE EMBARQUE · PCAN-BR</div>' +
      '<h2 style="margin:6px 0">' + esc(b.nome) + '</h2>' +
      '<p style="margin:4px 0"><b>Voo:</b> ' + esc(b.voo) + '<br><b>Trecho:</b> ' + esc(b.trecho) + '<br><b>Data:</b> ' + esc(b.data) +
      '<br><b>Chamada:</b> ' + esc(b.cha) + ' · <b>Decolagem:</b> ' + esc(b.dec) + '</p>' +
      '<p style="text-align:center"><img src="cid:qr" width="220" height="220" alt="QR"><br><small>Código ' + esc(b.codigo) + '</small></p>' +
      '<p>Apresente este QR na porta da aeronave, junto com o documento com foto.</p>' +
      (b.link ? '<p><a href="' + esc(b.link) + '">Abrir o cartão no celular</a></p>' : '') + '</div>';
    MailApp.sendEmail({ to: to, subject: String(b.assunto || 'PCAN-BR · Cartão de embarque'), htmlBody: html, inlineImages: { qr: qr }, name: 'PCAN-BR' });
    return { ok: true };
  } catch (err) { return { ok: false, erro: err.message }; }
}


// ======================= RODADA DAS PLANILHAS =================
/**
 * Chamada pela consulta leve do painel (a cada poucos segundos, por qualquer computador aberto, menos a TV):
 * atualiza as relações dos voos alterados no painel e confere as relações de ontem/hoje/amanhã.
 * Não segura o check-in de ninguém (usa a TRAVA DAS PLANILHAS, não a do banco).
 */
function PLAN_rodadaRapida_() {
  if (AUTOMACAO_desligada_()) return;
  const cache = CacheService.getScriptCache();
  const temPend = cache.get('PAINEL_pend') === '1';
  if (!temPend && cache.get('PLAN_chk')) return;
  try { cache.put('PLAN_chk', '1', Math.max(3, CFG_().CHECAR_SEG)); cache.put('PLAN_vivo', '1', 300); } catch (e) {}
  const lock = TRAVA_rela_();
  if (!lock.tryLock(100)) return;
  try { PLAN_rodada_(18000); } finally { lock.releaseLock(); }
}

/** Faz o trabalho das planilhas por até "orcamento" ms. Precisa da TRAVA DAS PLANILHAS. */
function PLAN_rodada_(orcamento) {
  const t0 = Date.now(), cfg = CFG_(), cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties();
  BANCO_esquecer_();
  // 1) voos alterados no painel
  let pend = JSON.parse(props.getProperty('PAINEL_pend') || '[]');
  const feitos = [];
  for (const id of pend) {
    if (Date.now() - t0 > orcamento) break;
    feitos.push(id);
    const v = BANCO_mapa_('voos')[id];
    if (!v) continue;
    try { const m = PLAN_sincronizarVoo_(v, { forcar: true }); if (m) console.log(m); }
    catch (err) { console.error('Voo ' + id + ': ' + err.message); }
  }
  if (feitos.length) {
    const lock = TRAVA_banco_();                                  // a lista de pendentes também é escrita pelo check-in
    lock.waitLock(10000);
    try {
      const resta = JSON.parse(props.getProperty('PAINEL_pend') || '[]').filter(id => feitos.indexOf(id) < 0);
      if (resta.length) props.setProperty('PAINEL_pend', JSON.stringify(resta));
      else { props.deleteProperty('PAINEL_pend'); try { cache.put('PAINEL_pend', '0', 21600); } catch (e) {} }
    } finally { lock.releaseLock(); }
  } else if (!pend.length) { try { cache.put('PAINEL_pend', '0', 21600); } catch (e) {} }

  // 2) relações de ontem, hoje e amanhã (as do embarque): alguém digitou na planilha?
  //    (só abre a planilha se o arquivo mudou desde a última leitura)
  const ini = PAINEL_isoDias_(-1), fim = PAINEL_isoDias_(1), lidos = feitos.slice();
  BANCO_lista_('voos').filter(v => v.planilhaId && !v.del && !v.purged && v.date >= ini && v.date <= fim && v.st !== 'finalizado')
    .sort((a, b) => (a.date + (a.dec || '')).localeCompare(b.date + (b.dec || '')))
    .forEach(v => {
      if (Date.now() - t0 > orcamento || feitos.indexOf(v.id) >= 0) return;
      lidos.push(v.id);
      try { PLAN_sincronizarVoo_(v, {}); } catch (err) { console.error('Voo ' + v.id + ': ' + err.message); }
    });

  // 3) relações dos outros dias: SÓ as que foram editadas (marcadas pelo gatilho de edição). Nenhuma leitura por tempo.
  PLAN_lerAlteradas_(t0, orcamento, lidos);
}

/**
 * Gatilho de reserva (a cada 15 min): manutenção do banco, relações NOVAS (as que ainda não estão no painel)
 * e as relações EDITADAS enquanto nenhum painel estava aberto. Relação que ninguém mexeu não é aberta.
 */
function PAINEL_importarAuto() {
  try { BANCO_manutencao_(); } catch (e) { console.warn('Manutenção do banco: ' + e.message); }
  if (AUTOMACAO_desligada_()) return;
  const lock = TRAVA_rela_();
  if (!lock.tryLock(1000)) return;
  try {
    const r = PAINEL_importar_('');
    if (r.lidas || r.erros.length) console.log(r.msg);
    PLAN_lerAlteradas_(Date.now(), 240e3, []);
  } finally { lock.releaseLock(); }
}

/** Teste manual: importa tudo agora e mostra o resultado no registro. */
function PAINEL_testarImportacao() { console.log(JSON.stringify(PAINEL_comTravaRela_(() => PAINEL_importar_('')))); }


// ======================= IMPORTAR DO PLANILHAS ===============
function PAINEL_modo_() { return PropertiesService.getScriptProperties().getProperty('MODO_AUTO') || CFG_().MODO_PADRAO; }
function PAINEL_ignoradas_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('IGNORADAS') || '[]'); } catch (e) { return []; } }
function PAINEL_salvarIgnoradas_(L) { PropertiesService.getScriptProperties().setProperty('IGNORADAS', JSON.stringify(L.slice(-400))); }

/** Arquivos "RELA ..." do Drive (sem abrir nenhum). */
function PAINEL_candidatos_() {
  const cfg = CFG_(), out = [];
  if (!cfg.BUSCAR_RELAS_NO_DRIVE) return out;
  const desde = Utilities.formatDate(new Date(Date.now() - cfg.BUSCA_DIAS * 864e5), 'UTC', "yyyy-MM-dd'T'HH:mm:ss");
  const it = DriveApp.searchFiles("title contains 'RELA' and mimeType = '" + MimeType.GOOGLE_SHEETS +
                                  "' and trashed = false and modifiedDate > '" + desde + "'");
  while (it.hasNext()) { const f = it.next(); if (/^RELA\s/i.test(f.getName()) && f.getId() !== cfg.MODELO_ID) out.push(f); }
  return out;
}

/** Lista para a tela "Escolher relações". */
function PAINEL_listar_() {
  const ign = PAINEL_ignoradas_(), porId = {};
  BANCO_lista_('voos').forEach(v => { if (v.planilhaId) porId[v.planilhaId] = v; });
  const fuso = CFG_().FUSO;
  const itens = PAINEL_candidatos_().map(f => {
    const v = porId[f.getId()], id = f.getId();
    return {
      id: id, nome: f.getName(), url: f.getUrl(),
      alterada: Utilities.formatDate(f.getLastUpdated(), fuso, 'dd/MM HH:mm'),
      situacao: v ? (v.purged ? 'excluida' : v.del ? 'lixeira' : 'painel') : ign.indexOf(id) >= 0 ? 'ignorada' : 'nova',
      doPainel: !!(v && !v.origem)
    };
  });
  itens.sort((a, b) => PAINEL_ordemNome_(b.nome).localeCompare(PAINEL_ordemNome_(a.nome)));
  return { ok: true, modo: PAINEL_modo_(), itens: itens };
}
function PAINEL_ordemNome_(n) {
  const m = String(n).match(/(\d{2})\.(\d{2})\.(\d{2,4})(?:\s+AS\s+(\d{2})H(\d{2}))?/i);
  return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + m[2] + m[1] + ' ' + (m[4] || '00') + (m[5] || '00') : '0';
}

/**
 * src = link de uma relação · opc.ids = marcadas para subir · opc.ignorar = "não subir" · opc.modo = 'marcadas' | 'todas'
 * Sem nada: rodada automática. Precisa da TRAVA DAS PLANILHAS.
 */
function PAINEL_importar_(src, opc) {
  opc = opc || {};
  const cfg = CFG_(), t0 = Date.now(), props = PropertiesService.getScriptProperties();
  BANCO_esquecer_();
  if (opc.modo === 'marcadas' || opc.modo === 'todas') props.setProperty('MODO_AUTO', opc.modo);
  let ign = PAINEL_ignoradas_();
  if (opc.ignorar && opc.ignorar.length) ign = ign.concat(opc.ignorar.filter(i => ign.indexOf(i) < 0));
  if (opc.ids && opc.ids.length) ign = ign.filter(i => opc.ids.indexOf(i) < 0);
  PAINEL_salvarIgnoradas_(ign);

  const ids = [], forcadas = {};
  let add = id => { if (id && ids.indexOf(id) < 0 && id !== cfg.MODELO_ID) ids.push(id); };
  if (src) {
    const id = PAINEL_idDoLink_(src);
    if (!id) throw new Error('link inválido. Cole o link da planilha (docs.google.com/spreadsheets/d/...)');
    add(id); forcadas[id] = 1;
    ign = ign.filter(i => i !== id); PAINEL_salvarIgnoradas_(ign);
  } else if ((opc.ids || []).length) {
    opc.ids.forEach(id => { add(id); forcadas[id] = 1; });
  } else {
    // rodada automática: só relações que ainda NÃO estão no painel (as que já estão são lidas quando alguém edita)
    const jaNoPainel = {};
    BANCO_lista_('voos').forEach(v => { if (v.planilhaId) jaNoPainel[v.planilhaId] = 1; });
    const add0 = add;
    add = id => { if (id && !jaNoPainel[id]) add0(id); };
    const fontes = BANCO_ss_().getSheetByName('fontes');
    if (fontes && fontes.getLastRow() > 1)
      fontes.getRange(2, 1, fontes.getLastRow() - 1, 1).getDisplayValues().forEach(r => add(PAINEL_idDoLink_(r[0])));
    if (PAINEL_modo_() === 'todas') PAINEL_candidatos_().forEach(f => { if (ign.indexOf(f.getId()) < 0) add(f.getId()); });
  }

  const r = { lidas: 0, voosNovos: 0, erros: [] };
  for (const id of ids) {
    if (Date.now() - t0 > 270e3) { r.erros.push('tempo esgotado: o resto entra na próxima rodada'); break; }
    try {
      const x = PAINEL_importarArquivo_(id, !!forcadas[id]);
      if (!x || x.pulou) continue;
      r.lidas++; if (x.novoVoo) r.voosNovos++;
    } catch (err) { r.erros.push(err.message); console.warn(id + ': ' + err.message); }
  }
  r.ok = true;
  r.modo = PAINEL_modo_();
  r.msg = 'Importação concluída: ' + r.lidas + ' relação(ões) lida(s), ' + r.voosNovos + ' voo(s) novo(s).' +
          (r.erros.length ? '\n\nAvisos:\n• ' + r.erros.join('\n• ') : '');
  return r;
}

/** Uma relação do Drive -> voo no painel (cria o voo se ainda não existir) e sincroniza os passageiros. */
function PAINEL_importarArquivo_(id, forcar) {
  const f = DriveApp.getFileById(id);
  if (f.isTrashed()) return null;
  let v = BANCO_lista_('voos').find(x => x.planilhaId === id);
  if (v && (v.del || v.purged)) {
    if (!forcar) return null;                                     // excluído no painel: só volta se você marcar de novo
    v = BANCO_gravarComTrava_([{ c: 'voos', id: v.id, b: v._r || 0, s: { del: '', purged: '' } }], { por: 'IMPORTAÇÃO', servidor: true }).regs[0];
  }
  let novoVoo = false;
  if (!v) {
    const ss = SpreadsheetApp.open(f), sh = PAINEL_aba_(ss), cab = PAINEL_lerCabecalho_(sh, f.getName());
    if (!cab.date || !cab.ac) throw new Error(f.getName() + ': não encontrei DATA DO VOO ou MODELO');
    const s = Object.assign({ planilhaId: id, url: ss.getUrl(), origem: 'planilha', uf: '', pou: '', hemb: '', chefe: '', desp: '',
                              cmt: '', mec: '', ck: '', st: 'aberto', fim: '' }, cab);
    v = BANCO_gravarComTrava_([{ c: 'voos', id: 'pl' + id, b: 0, s: s }], { por: 'IMPORTAÇÃO' }).regs[0];
    novoVoo = true;
  }
  const m = PLAN_sincronizarVoo_(v, { forcar: forcar || novoVoo });
  if (m === null) return { pulou: true };
  if (novoVoo && v.date < PAINEL_isoDias_(0)) {                    // relação antiga com todos presentes: já entra finalizada
    BANCO_esquecer_();
    const ps = BANCO_lista_('pax').filter(p => p.vid === v.id && !p.del);
    if (ps.length && ps.every(p => p.st === 'ok'))
      BANCO_gravarComTrava_([{ c: 'voos', id: v.id, b: 0, s: { st: 'finalizado', ck: v.date + 'T' + (v.cha || '00:00') + ':00', fim: v.date + 'T' + (v.dec || '00:00') + ':00' } }], { por: 'IMPORTAÇÃO' });
  }
  return { novoVoo: novoVoo };
}


// ======================= LEITURA DO CABEÇALHO ================
/** Lê o cabeçalho e o rodapé da relação (e, se faltar algo, o nome do arquivo). */
function PAINEL_lerCabecalho_(sh, nomeArquivo) {
  const cfg = CFG_(), ini = cfg.LINHA_INICIO_PASSAGEIROS, rod = RELA_linhaRodape_(sh);
  const G = sh.getDataRange().getDisplayValues().filter((r, i) => i + 1 < ini || i + 1 >= rod);
  const n = s => COMUM_sa_(s).toUpperCase().trim();
  const ROT = /^(MODELO|MATRICULA|TERMINAL|ROTA|DATA DO VOO|CHAMADA|DECOLAGEM|CHEFE DO PCAN|DESPACHANTE|HR EMBARQUE|CMT ANV|MEC ANV|TOTAL)/;
  const find = lab => {
    for (const r of G) for (let c = 0; c < r.length; c++) {
      if (n(r[c]).indexOf(lab) !== 0) continue;
      const resto = String(r[c]).trim().slice(lab.length).replace(/^[:\s]+/, '').trim();
      if (resto) return resto;
      for (let k = c + 1; k < r.length; k++) {
        const x = String(r[k]).trim();
        if (!x) continue;
        return ROT.test(n(x)) || /:\s*$/.test(x) ? '' : x;
      }
    }
    return '';
  };
  const out = {
    ac: PAINEL_modelo_(find('MODELO')), mat: find('MATRICULA').toUpperCase(), term: find('TERMINAL').toUpperCase(),
    date: PAINEL_dataIso_(find('DATA DO VOO')), cha: PAINEL_hora_(find('CHAMADA')), dec: PAINEL_hora_(find('DECOLAGEM')),
    hemb: PAINEL_hora_(find('HR EMBARQUE')), chefe: find('CHEFE DO PCAN').toUpperCase(), desp: find('DESPACHANTE').toUpperCase(),
    cmt: find('CMT ANV').toUpperCase(), mec: find('MEC ANV').toUpperCase(), ori: '', dest: ''
  };
  const rt = find('ROTA').toUpperCase().split(/\s*[-–>]\s*/).filter(x => /^[A-Z]{4}$/.test(x));
  if (rt.length > 1) { out.ori = rt[0]; out.dest = rt.slice(1).join('-'); }
  const m = String(nomeArquivo || '').toUpperCase().match(/RELA\s+(K?C-?\s?\d{2,3})\s+([A-Z]{2,4}(?:-[A-Z]{2,4})+)\s+(\d{2})\.(\d{2})\.(\d{2,4})(?:\s+AS\s+(\d{2})H(\d{2}))?/);
  if (m) {
    const icao = c => c.length === 2 ? 'SB' + c : c, tr = m[2].split('-').map(icao);
    if (!out.ac) out.ac = PAINEL_modelo_(m[1]);
    if (!out.ori) { out.ori = tr[0]; out.dest = tr.slice(1).join('-'); }
    if (!out.date) out.date = (m[5].length === 2 ? '20' + m[5] : m[5]) + '-' + m[4] + '-' + m[3];
    if (!out.dec && m[6]) out.dec = m[6] + ':' + m[7];
  }
  if (!out.ori) out.ori = 'SBBR';
  if (!out.cha && out.dec) out.cha = COMUM_chamada_(out.ac, out.dec);
  Object.keys(out).forEach(k => { if (out[k] === '') delete out[k]; });
  return out;
}


// ======================= PASSAGEIROS: AUXILIARES =================
const PAINEL_COR_SISTEMA = '#1F4E9A';
function PAINEL_doPainel_(p) { return !/^(pl|up)/.test(String(p.id)); }

/** Autoridade = posto marcado como oficial-general no painel (Cadastros > Postos), ou p.au = '1'. */
function PAINEL_generais_() {
  const g = {};
  BANCO_lista_('postos').filter(x => !x.del && String(x.gen) === '1').forEach(x => { g[(x.forca || 'FAB') + '|' + x.sig] = 1; });
  g['EB|GEN'] = 1;
  return p => p.au === '1' || (p.au !== '0' && !!g[(p.forca || 'FAB') + '|' + (p.posto || '')]);
}

/** Separa posto/graduação do nome ("1º SGT FULANO", "TEN CEL FULANO", "CEL AV FULANO"...). */
function PAINEL_separarPosto_(bruto, postos) {
  const t = COMUM_sa_(bruto).toUpperCase().replace(/[º°ª]/g, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  const tk = t.split(' '), sigs = {};
  postos.forEach(x => { if (!sigs[x.sig] || (x.forca || 'FAB') === 'FAB') sigs[x.sig] = x; });
  const ALIAS = { '1SGT': '1S', '2SGT': '2S', '3SGT': '3S', '1SARGENTO': '1S', '2SARGENTO': '2S', '3SARGENTO': '3S',
    'SUBOFICIAL': 'SO', 'SUBTEN': 'ST', 'SUBTENENTE': 'ST', '1TEN': '1T', '2TEN': '2T', '1TENENTE': '1T', '2TENENTE': '2T',
    'TENCEL': 'TC', 'TENENTECORONEL': 'TC', 'CORONEL': 'CEL', 'MAJOR': 'MAJ', 'CAPITAO': 'CAP', 'ASPIRANTE': 'ASP',
    'BRIGADEIRO': 'BRIG', 'TENBRIG': 'TB', 'MAJBRIG': 'MB', 'GENERAL': 'GEN', 'GENEX': 'GEN EX', 'GENDIV': 'GEN DIV', 'GENBDA': 'GEN BDA',
    'CABO': 'CB', 'SOLDADO': 'SD', 'SOLDADO1': 'S1', 'SOLDADO2': 'S2',
    'CL': 'CEL', 'MJ': 'MAJ', 'CP': 'CAP', 'BR': 'BRIG', 'SRTA': 'SRA' };   // [v2] abreviações usadas nas relações (CL, MJ, CP, BR)
  const QUADRO = { AV: 1, INT: 1, ENG: 1, MED: 1, DENT: 1, FARM: 1, CAPL: 1, INF: 1, ESP: 1, QOAV: 1, QOINT: 1, QOENG: 1, QOMED: 1,
    QOAP: 1, QOEA: 1, QOECOM: 1, QCOA: 1, QSS: 1, QOE: 1, QOCON: 1, R1: 1, RR: 1, AR: 1, BMB: 1, BCT: 1, BET: 1, BFT: 1, BEV: 1, BMA: 1, BSO: 1 };
  const cand = n => { const raw = tk.slice(0, n).join(''); return ALIAS[raw] || (sigs[tk.slice(0, n).join(' ')] ? tk.slice(0, n).join(' ') : sigs[raw] ? raw : ''); };
  for (let n = 3; n >= 1; n--) {
    if (tk.length <= n) continue;
    const sig = cand(n);
    if (!sig || !sigs[sig]) continue;
    let i = n;
    while (i < tk.length - 1 && QUADRO[tk[i]]) i++;
    return { posto: sigs[sig], nome: tk.slice(i).join(' ') };
  }
  if (tk.length > 1 && (tk[0] === 'GEN' || tk[0] === 'GENERAL')) return { posto: { sig: 'GEN', forca: 'EB', gen: '1' }, nome: tk.slice(1).join(' ') };
  return { posto: null, nome: t };
}

/** Opções da lista suspensa da coluna SITUAÇÃO: { presente, falta }. */
function PAINEL_opcoesSituacao_(sh, C, ini, n) {
  const out = { presente: 'PRESENTE', falta: 'AUSENTE' };
  if (!C.sit || n < 1) return out;
  let ops = [];
  try {
    const dv = sh.getRange(ini, C.sit, n, 1).getDataValidations().map(l => l[0]).filter(Boolean)[0];
    if (dv) {
      const tipo = dv.getCriteriaType(), cv = dv.getCriteriaValues();
      if (tipo === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) ops = (cv[0] || []).map(String);
      else if (tipo === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) ops = cv[0].getDisplayValues().reduce((a, l) => a.concat(l), []).map(String);
    }
  } catch (e) { console.warn('Lista da SITUAÇÃO: ' + e.message); }
  ops = ops.map(x => x.trim()).filter(Boolean);
  if (ops.length) {
    const acha = re => ops.find(x => re.test(COMUM_sa_(x).toUpperCase())) || '';
    out.presente = acha(/^PRESENTE/) || acha(/PRESENTE|EMBARC|COMPARE/) || out.presente;
    out.falta = acha(/^AUSENTE/) || acha(/FALT|AUSEN|NAO COMPARE/) || out.falta;
  }
  return out;
}

/** Insere linhas DENTRO da lista (antes da última), copiando formatação e listas, e acerta junção/número/cores. */
function PAINEL_inserirLinhas_(sh, ultima, qtd) {
  sh.insertRowsAfter(ultima - 1, qtd);
  const modelo = sh.getRange(ultima - 1, 1, 1, sh.getMaxColumns());
  const novas = sh.getRange(ultima, 1, qtd, sh.getMaxColumns());
  modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  try { RELA_juntarLinhas_(sh, ultima, ultima + qtd - 1); } catch (e) {}
  try { RELA_numeracaoQueFalta_(sh, CFG_().LINHA_INICIO_PASSAGEIROS, RELA_linhaRodape_(sh) - 1); } catch (e) {}
  try { RELA_coresLinhasNovas_(sh, ultima, ultima + qtd - 1); } catch (e) {}
}

/** Colunas da lista, achadas pelos títulos. */
function PAINEL_colunas_(sh) {
  const ini = CFG_().LINHA_INICIO_PASSAGEIROS;
  const v = sh.getRange(1, 1, ini - 1, Math.min(26, sh.getMaxColumns())).getDisplayValues();
  const acha = (re, padrao) => {
    for (let r = 0; r < v.length; r++) for (let c = 0; c < v[r].length; c++) if (re.test(COMUM_sa_(v[r][c]).trim())) return c + 1;
    return padrao;
  };
  return {
    nome: acha(/^NOME DO PASSAGEIRO/i, 3), cpf: acha(/^CPF\s*:?$/i, 6),
    dest: acha(/^DEST/i, 0), pri: acha(/^PRIORIDADE$/i, 8), wp: acha(/^PAX$/i, 0), wb: acha(/^BAG$/i, 0),
    bg: acha(/^N\s*[°ºO]?\.?\s*(DE\s+)?BAGAGE(M|NS)$/i, 0), resp: acha(/^RESPONS/i, 12), mot: acha(/^MOTIVO$/i, 13),
    ck: acha(/^CHECK.?IN$/i, 0), sit: acha(/^SITUA(CAO|ÇÃO)?\b/i, 0)
  };
}
function PAINEL_maxCol_(C) { return Math.max.apply(null, Object.keys(C).map(k => C[k])); }

function PAINEL_ordem_() {
  const pri = {}, pos = {}, ehAut = PAINEL_generais_();
  BANCO_lista_('pris').filter(x => !x.del).forEach(x => { pri[x.cod] = Number(x.ord); });
  BANCO_lista_('postos').filter(x => !x.del).forEach(x => { pos[(x.forca || 'FAB') + '|' + x.sig] = Number(x.ord); });
  const o = (m, k) => (m[k] == null ? 999 : m[k]);
  return (a, b) => (ehAut(b) - ehAut(a)) || o(pri, a.pri) - o(pri, b.pri) ||
                   o(pos, (a.forca || 'FAB') + '|' + a.posto) - o(pos, (b.forca || 'FAB') + '|' + b.posto) ||
                   String(a.nome).localeCompare(String(b.nome));
}


// ======================= CABEÇALHO E CÓPIA ================
function PAINEL_dadosVoo_(v) {
  const modelo = PAINEL_modelo_(v.ac);
  const legs = [String(v.ori || 'SBBR').toUpperCase()].concat(String(v.dest || '').toUpperCase().split(/[\s,\-–>]+/).filter(Boolean));
  const p = v.date.split('-'), dec = PAINEL_hora_(v.dec);
  return {
    titulo: COMUM_titulo_(modelo, legs, v.date, dec),
    modelo: modelo, rota: legs.join(' - '), data: p[2] + '/' + p[1] + '/' + p[0],
    chamada: PAINEL_hora_(v.cha) || COMUM_chamada_(modelo, dec), decolagem: dec
  };
}

/** Primeira célula preenchida à direita do rótulo (onde está o valor do modelo). */
function PAINEL_celulaValor_(sh, rotulo) { return RELA_celulaValor_(sh, rotulo); }

/** Célula logo à direita do rótulo; não devolve se ali já houver outro rótulo. */
function PAINEL_celulaAoLado_(sh, rotulo) {
  const lbl = sh.getRange('A1:Z12').createTextFinder('^\\s*' + rotulo + '\\s*:?\\s*$').useRegularExpression(true).matchCase(false).findNext();
  if (!lbl) return null;
  const col = lbl.isPartOfMerge() ? lbl.getMergedRanges()[0].getLastColumn() + 1 : lbl.getColumn() + 1;
  const c = sh.getRange(lbl.getRow(), col), t = String(c.getDisplayValue()).trim();
  if (/:\s*$/.test(t) || /^(MODELO|MATR|TERMINAL|ROTA|DATA|CHAMADA|DECOLAGEM)/i.test(COMUM_sa_(t))) return null;
  return c;
}

function PAINEL_criarCopia_(nome) {
  const cfg = CFG_(), modelo = DriveApp.getFileById(cfg.MODELO_ID);
  let pasta;
  if (cfg.PASTA_DESTINO_ID) pasta = DriveApp.getFolderById(cfg.PASTA_DESTINO_ID);
  else { const pais = modelo.getParents(); pasta = pais.hasNext() ? pais.next() : DriveApp.getRootFolder(); }
  const copia = modelo.makeCopy(nome, pasta);
  RELA_copiarCompartilhamento_(modelo, copia);
  return SpreadsheetApp.open(copia);
}

function PAINEL_aba_(ss) { return ss.getSheets().find(x => x.getSheetId() === CFG_().ABA_GID) || ss.getSheets()[0]; }


// ======================= FUNÇÕES AUXILIARES ==================
function PAINEL_json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Executa com a TRAVA DAS PLANILHAS (importar, listar). */
function PAINEL_comTravaRela_(fn) {
  const lock = TRAVA_rela_();
  try {
    lock.waitLock(30000);
    try { return fn(); } finally { lock.releaseLock(); }
  } catch (err) { console.error(err); return { ok: false, erro: err.message }; }
}

function PAINEL_sa_(s) { return COMUM_sa_(s); }
function PAINEL_pad_(h) { const m = String(h).match(/(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '00:00'; }
function PAINEL_hora_(s) { const m = String(s || '').match(/(\d{1,2})[:hH](\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
function PAINEL_modelo_(a) { return COMUM_modelo_(a); }
function PAINEL_nomeCompleto_(p) { return ((p.posto || '') + ' ' + (p.nome || '')).trim(); }
function PAINEL_num_(s) { const t = String(s == null ? '' : s).replace(',', '.').replace(/[^\d.]/g, ''); return t === '' || isNaN(Number(t)) ? '' : t; }
function PAINEL_cpfF_(c) { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : String(c || '').trim(); }
function PAINEL_dataIso_(s) {
  s = String(s || '').trim();
  let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}
function PAINEL_isoDias_(n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), CFG_().FUSO, 'yyyy-MM-dd'); }
function PAINEL_idDoLink_(s) {
  s = String(s || '').trim();
  const m = s.match(/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{20,})/);
  return m ? m[1] : (/^[a-zA-Z0-9_-]{25,}$/.test(s) ? s : '');
}
