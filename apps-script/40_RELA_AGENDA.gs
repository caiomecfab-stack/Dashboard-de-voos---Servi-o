/**
 * PCAN-BR · 40_RELA_AGENDA.gs
 * AUTOMAÇÃO: Google Agenda -> Relação de Passageiros (Google Planilhas)
 *
 * [v2] Projeto único com o painel. Mudanças em relação à versão anterior (marcadas com [v2]):
 *   - usa a TRAVA DAS PLANILHAS (a mesma do painel): agenda e painel nunca escrevem ao mesmo tempo;
 *   - CHAVE GERAL única (AUTOMACAO_desligar / AUTOMACAO_religar / botão do painel); RELA_instalar não religa mais;
 *   - vigia do Drive a cada 5 minutos (economiza a cota diária); agenda que encontrou a trava ocupada é refeita pela vigia;
 *   - cores: grava só as células que estão fora da sequência.
 *
 * COMANDO *CRIAR*: só cria a relação quando a descrição do evento tiver *CRIAR*.
 *   - Depois de criar, o script troca *CRIAR* por "*RELA CRIADA* data - link".
 *   - Se a relação for apagada, ela NÃO volta sozinha. Para refazer, escreva *CRIAR* de novo.
 * COMANDO *EXCLUIR*: escrito na descrição, manda a relação para a lixeira e tira o link
 *   do evento na hora (é o jeito instantâneo de apagar).
 *   - Se o evento mudar (horário, trecho, aeronave), a relação existente é atualizada.
 * A cópia recebe o mesmo compartilhamento da planilha modelo (sem envio de e-mails).
 * PAX OFRAG: na criação, preenche PRIORIDADE 2, PAX OFRAG e SERVIÇO (só células vazias).
 * CPF: ao digitar/colar o nome de uma autoridade, o CPF aparece sozinho (só na coluna CPF).
 * DEST: ao digitar o nome, o DEST recebe o destino da ROTA; ao apagar o nome, o DEST é apagado.
 * Nº: numeração automática (acompanha linhas movidas e filtros).
 * AUTOMAÇÃO na relação: caixinha R1 (marcada = ligada). Só mexe nas linhas editadas; nunca grava por cima
 *   de quem está digitando; não mexe em cor (sombreamento só na criação, cinza/branco de A até N).
 * CAIXA ALTA: NOME DO PASSAGEIRO, RESPONSÁVEL PELA INSCRIÇÃO e MOTIVO.
 * Preenche:
 *   - Nome do arquivo (título)  ->  RELA C-97 BR-GL 15.11.26 AS 12H00
 *   - MODELO                    ->  C-97
 *   - ROTA                      ->  SBBR - SBGL
 *   - DATA DO VOO               ->  15/11/2026
 *   - CHAMADA                   ->  decolagem menos X horas (conforme a aeronave)
 *   - DECOLAGEM                 ->  horário de início do evento
 *
 * Se o evento for alterado depois (horário, trecho, aeronave), a mesma planilha é atualizada.
 * Nenhuma outra célula é alterada.
 */

// [v2] A CONFIGURAÇÃO agora fica em 00_COMUM.gs (função CFG_). RELA_config_() continua funcionando.


/**
 * >>> Rode UMA vez: selecione RELA_instalar no menu e clique em Executar. <<<
 * Todos os nomes deste arquivo começam com RELA_ para não conflitar com
 * outros scripts do projeto (ex.: impressora de etiquetas).
 */
function RELA_instalar() {
  // [v2] NÃO religa a chave geral (antes religava sozinho). Para religar: AUTOMACAO_religar.
  // Remove só os gatilhos desta automação (não mexe nos gatilhos da impressora)
  ScriptApp.getProjectTriggers()
    .filter(t => ['RELA_processar', 'processarAgenda', 'RELA_verificarLixeira', 'RELA_aoMudarAgenda', 'RELA_vigiaDrive']
                 .includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  const cal = RELA_obterAgenda_();
  // 1) Agenda: SÓ quando um evento é criado/alterado (*CRIAR*, *EXCLUIR*, horário, destino, PAX...)
  ScriptApp.newTrigger('RELA_aoMudarAgenda').forUserCalendar(cal.getId()).onEventUpdated().create();
  // 2) Vigia do Drive: relação apagada -> some o link do evento (não abre planilha nenhuma)
  ScriptApp.newTrigger('RELA_vigiaDrive').timeBased().everyMinutes(CFG_().VIGIA_MIN || 5).create();   // [v2] era 1 minuto
  // pontos de partida: a partir de agora, só mudanças novas (não altera nenhuma relação existente)
  if (typeof Calendar !== 'undefined') RELA_iniciarSyncAgenda_();
  else console.warn('ATENÇÃO: ligue a Google Calendar API (Serviços > + > Google Calendar API) e rode RELA_instalar de novo.');
  if (typeof Drive !== 'undefined') PropertiesService.getScriptProperties().setProperty('drive_tok', Drive.Changes.getStartPageToken().startPageToken);
  else console.warn('ATENÇÃO: ligue a Drive API (Serviços > + > Drive API, versão v3) e rode RELA_instalar de novo.');
  RELA_spansModelo_(true);                 // relê o padrão de junção do modelo (Nº, NOME, MOTIVO...)
  try { RELA_gravarDonosConhecidos_(); } catch (e) { console.warn('Donos das relações: ' + e.message); }   // dono gravado em cada relação
  RELA_ligarCpfNasRelacoes();              // gatilhos de edição/linha nova das 8 relações mais próximas
  if (AUTOMACAO_desligada_()) console.warn('ATENÇÃO: a CHAVE GERAL está DESLIGADA. Para religar: AUTOMACAO_religar.');
  RELA_verGatilhos();
}


/**
 * Verificação RÁPIDA (roda a cada 1 minuto): confere, uma por uma, as relações
 * dos voos que ainda vão acontecer. Se a planilha foi apagada (lixeira ou
 * excluída de vez), tira o link "*RELA CRIADA*" do evento.
 */
function RELA_verificarLixeira() {
  if (RELA_desligado_()) return;                                   // [v2]
  const lock = TRAVA_rela_();                                      // [v2] trava das planilhas
  if (!lock.tryLock(5000)) return;            // outra execução em andamento: tenta no próximo minuto
  try {
    const store = PropertiesService.getScriptProperties();
    const props = store.getProperties();
    const limite = Date.now() - 864e5;        // ignora voos que já passaram há mais de 1 dia
    let cal = null;

    Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
      let info;
      try { info = JSON.parse(props[k]); } catch (e) { return; }
      if (!info || !info.planilhaId) return;
      if (info.inicio && info.inicio < limite) return;

      let apagada = false;
      try {
        apagada = DriveApp.getFileById(info.planilhaId).isTrashed();
      } catch (e) {
        apagada = /encontrad|not found|no item|não existe/i.test(e.message);
      }
      if (!apagada) return;

      cal = cal || RELA_obterAgenda_();
      const ev = cal.getEventById(k.substring(3));
      if (ev) {
        RELA_removerMarcaDoEvento_(ev);
        console.log('RELAÇÃO APAGADA - link removido do evento: ' + ev.getTitle());
      }
      store.deleteProperty(k);
    });
  } finally {
    lock.releaseLock();
  }
}


/** Varre a agenda e cria/atualiza as planilhas. */
/**
 * PASSADA MANUAL (não roda sozinha): confere todos os voos de hoje em diante.
 * O dia a dia é feito por RELA_aoMudarAgenda (só o evento que mudou).
 */
function RELA_processar() {
  if (RELA_desligado_()) return;
  const lock = TRAVA_rela_() /* [v2] */;
  if (!lock.tryLock(30000)) return;
  try {
    const cal = RELA_obterAgenda_();
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0);
    const fim = new Date(inicio.getTime() + RELA_config_().DIAS_A_FRENTE * 864e5);
    const eventos = cal.getEvents(inicio, fim);
    console.log('Agenda: ' + cal.getName() + ' | eventos encontrados: ' + eventos.length);
    eventos.forEach(ev => RELA_processarEvento_(ev));
    RELA_sincronizarGatilhosRelas_();
  } finally {
    lock.releaseLock();
  }
}


/** Trata UM evento da agenda: *EXCLUIR*, *CRIAR*, ou mudança de horário/aeronave/destino/PAX. */
function RELA_processarEvento_(ev) {
  const props = PropertiesService.getScriptProperties();
  try {
    if (!RELA_dataPermitida_(ev.getStartTime())) return;   // voo antes da DATA_INICIO: não cria, não altera, não exclui
    const chave = 'ev_' + ev.getId();
    const salvo = JSON.parse(props.getProperty(chave) || 'null');

    if (RELA_temComandoExcluir_(ev)) {          // *EXCLUIR*: apaga na hora
      RELA_excluirRelacao_(ev, salvo);
      props.deleteProperty(chave);
      return;
    }

    const pediuCriar = RELA_temComandoCriar_(ev);

    // A relação deste evento ainda existe? (apagada/lixeira = não existe)
    let arquivo = null;
    if (salvo && salvo.planilhaId) {
      try {
        const f = DriveApp.getFileById(salvo.planilhaId);
        if (!f.isTrashed()) arquivo = f;
      } catch (e) { arquivo = null; }
    }

    // Evento tem link de relação mas o script não conhece? Lê o ID do link.
    let adotado = !arquivo && !salvo ? RELA_arquivoDoLink_(ev) : null;
    if (adotado && !RELA_ehDono_(ev, adotado)) {
      // DUPLICAÇÃO: o Google copiou o link de outro evento. Tira só a linha do link deste evento novo;
      // a relação (do evento original) não é aberta nem alterada.
      RELA_removerMarcaDoEvento_(ev);
      console.log('LINK COPIADO retirado do evento "' + ev.getTitle() + '" (relação de outro evento: ' + adotado.getName() + ')');
      adotado = null;
    }
    if (adotado) arquivo = adotado;
    // Vínculo antigo com relação de OUTRO evento (duplicação feita antes desta correção): não altera a relação
    if (arquivo && salvo && !RELA_ehDono_(ev, arquivo)) {
      console.warn('NÃO ALTERADA (relação de outro evento, possível duplicação antiga): "' + ev.getTitle() + '" -> ' + arquivo.getName() + '. Veja RELA_listarDuplicacoes.');
      return;
    }

    // A relação foi apagada no Drive e não pediram de novo: tira o link do evento.
    if (!arquivo && !pediuCriar) {
      if (RELA_temMarcaCriada_(ev)) {
        RELA_removerMarcaDoEvento_(ev);
        console.log('RELAÇÃO APAGADA - link removido do evento: ' + ev.getTitle());
      }
      if (salvo) props.deleteProperty(chave);
      return;
    }

    // Evento com mais de um link de relação? Deixa só o da relação atual.
    if (arquivo && !pediuCriar) RELA_manterSoMarcaAtual_(ev, arquivo);

    if (!pediuCriar && !arquivo) return;      // sem comando e sem relação: nada a fazer

    const d = RELA_extrairDados_(ev);
    if (!d) return;
    const assinatura = [d.titulo, d.modelo, d.rota, d.data, d.chamada, d.decolagem, 'PAX' + d.pax].join('|');
    const mudou = !salvo || salvo.assinatura !== assinatura;
    const silencioso = false;

    if (adotado && !pediuCriar) {              // só passa a acompanhar, sem e-mail
      RELA_gravarDono_(adotado.getId(), ev.getId());
      props.setProperty(chave, JSON.stringify({ planilhaId: adotado.getId(), assinatura, inicio: ev.getStartTime().getTime() }));
      return;
    }

    if (arquivo && !mudou) {                   // existe e está igual
      if (pediuCriar) {
        RELA_marcarCriada_(ev, arquivo.getUrl());
        console.log('JÁ EXISTE: ' + arquivo.getName());
      }
      return;
    }

    let ss, tipo;
    if (arquivo) {
      ss = SpreadsheetApp.open(arquivo); tipo = 'ALTERADA';
      const shA = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
      if (shA && !RELA_automacaoLigada_(shA)) { console.log('AUTOMAÇÃO DESLIGADA, não alterada: ' + ss.getName()); return; }
    }
    else {
      // NUNCA duas relações para o mesmo voo: se já existe uma com o mesmo nome, usa ela
      const mesma = RELA_relacaoComMesmoNome_(d.titulo);
      if (mesma && !RELA_ehDono_(ev, mesma)) {
        RELA_avisoCriarNaoFeito_(ev, mesma.getName());
        console.log('CRIAR não executado (já existe relação de outro evento com este nome): ' + d.titulo);
        return;
      }
      if (mesma) {
        ss = SpreadsheetApp.open(mesma); tipo = 'ALTERADA'; console.log('Já existia, reaproveitada: ' + d.titulo);
        const shM = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
        if (shM && !RELA_automacaoLigada_(shM)) {
          props.setProperty(chave, JSON.stringify({ planilhaId: ss.getId(), assinatura: '', inicio: ev.getStartTime().getTime() }));
          if (pediuCriar) RELA_marcarCriada_(ev, ss.getUrl());
          console.log('AUTOMAÇÃO DESLIGADA, não alterada: ' + ss.getName());
          return;
        }
      }
      else       { ss = RELA_criarCopia_(d.titulo); tipo = 'CRIADA'; }
      // grava o vínculo evento -> relação NA HORA, antes de preencher: se algum passo abaixo falhar,
      // a próxima rodada encontra esta relação e não cria outra
      props.setProperty(chave, JSON.stringify({ planilhaId: ss.getId(), assinatura: '', inicio: ev.getStartTime().getTime() }));
      RELA_gravarDono_(ss.getId(), ev.getId());
      if (pediuCriar) RELA_marcarCriada_(ev, ss.getUrl());
    }

    // relação que já existia: guarda a ROTA antiga (para trocar o DEST) antes de atualizar o cabeçalho
    const shRel = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0];
    let rotaAntiga = '';
    if (tipo === 'ALTERADA') { try { rotaAntiga = RELA_celulaValor_(shRel, 'ROTA').getDisplayValue(); } catch (e) {} }

    try { RELA_preencher_(ss, d); } catch (e) { console.warn('Cabeçalho: ' + e.message); }
    if (tipo === 'ALTERADA') {
      try { RELA_trocarDestino_(shRel, rotaAntiga, d.rota); } catch (e) { console.warn('Destino: ' + e.message); }
      try { if (RELA_config_().PAX_ATIVO) RELA_ajustarPax_(shRel, d.pax, ev); } catch (e) { console.warn('PAX OFRAG: ' + e.message); }
    }
    if (tipo === 'CRIADA') {
      const shNova = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0];
      try { if (RELA_config_().PAX_ATIVO) RELA_preencherPax_(shNova, d.pax); } catch (e) { console.warn('PAX OFRAG: ' + e.message); }
      try { RELA_numeracaoAutomatica_(shNova); } catch (e) { console.warn('Numeração: ' + e.message); }
      try { RELA_formatoInicial_(shNova); } catch (e) { console.warn('Formato inicial: ' + e.message); }
      try { RELA_garantirInterruptor_(shNova); } catch (e) { console.warn('Caixinha: ' + e.message); }
    }
    props.setProperty(chave, JSON.stringify({ planilhaId: ss.getId(), assinatura, inicio: ev.getStartTime().getTime() }));
    if (pediuCriar && arquivo) RELA_marcarCriada_(ev, ss.getUrl());     // (relação nova já foi marcada logo na criação)
    console.log(tipo + ': ' + d.titulo);

    const cfg = RELA_config_();
    if ((tipo === 'CRIADA' && cfg.NOTIFICAR_CRIACAO) || (tipo === 'ALTERADA' && cfg.NOTIFICAR_ALTERACAO && !silencioso)) {
      RELA_notificar_(ss, d, tipo);
    }
  } catch (e) {
    console.error('Erro no evento "' + ev.getTitle() + '": ' + e.message);
  }
}


/**
 * Limpeza automática das anotações do script (o Google limita o total a 500 KB):
 *  - vínculo evento -> relação de voos que já passaram há mais de 7 dias;
 *  - foto das cores de relações que não estão mais em uso.
 */
function RELA_limparPropriedades_(idsAtivos) {
  const store = PropertiesService.getScriptProperties();
  const props = store.getProperties();
  const limite = Date.now() - 7 * 864e5;
  const ativos = new Set(idsAtivos || []);
  Object.keys(props).forEach(k => {
    try {
      if (k.startsWith('ev_')) {
        const info = JSON.parse(props[k]);
        if (info && info.inicio && info.inicio < limite) store.deleteProperty(k);
      } else if (k.startsWith('cor_') && idsAtivos && !ativos.has(k.substring(4))) {
        store.deleteProperty(k);
      }
    } catch (e) {}
  });
}


/** Lê título/descrição/horário do evento. Ex.: "DEP BR-GL C97 ETA2" */
function RELA_extrairDados_(ev) {
  const titulo = ev.getTitle().toUpperCase();
  const desc = (ev.getDescription() || '').replace(/<[^>]+>/g, '\n').toUpperCase();

  // Aeronave: C97, C-97, KC30, KC-390, U100, VC2... (título; se não achar, campo ANV da descrição)
  const reAnv = /\b([A-Z]{1,2})-?\s?(\d{1,3})\b/;
  const semTrecho = titulo.replace(/^\s*[A-Z]{3}\s+/, '').replace(/\b[A-Z]{2,4}(-[A-Z]{2,4})+\b/g, ' ');
  const anvDesc = (desc.match(/ANV:\s*([^\n]+)/) || [,''])[1].trim();
  let mAnv = semTrecho.match(reAnv) || anvDesc.match(reAnv);
  let modelo;
  if (mAnv && RELA_config_().CHAMADA_HORAS[mAnv[1] + '-' + mAnv[2]] !== undefined) {
    modelo = mAnv[1] + '-' + mAnv[2];                             // aeronave conhecida: "C-97"
  } else if (mAnv) {
    modelo = mAnv[0].replace(/\s+/g, '');                         // não está no script: como digitado ("U100")
  } else {
    modelo = anvDesc.split(/\s+/)[0] || 'ANV';                     // sem padrão: 1ª palavra do campo ANV
    console.warn('Aeronave fora do padrão, usando o que está na agenda: ' + modelo);
  }

  // Trecho: BR-GL, BR-TJSJ, BR-KHSV... (título; se não achar, campo TRECHO da descrição)
  const mTr = titulo.replace(/^\s*[A-Z]{3}\s+/, '').match(/\b([A-Z]{2,4})-([A-Z]{2,4})\b/) ||
              desc.match(/TRECHO[^:]*:\s*([A-Z]{2,4})-([A-Z]{2,4})/);
  if (!mTr) { console.warn('Trecho não encontrado: ' + titulo); return null; }
  const origem = mTr[1], destino = mTr[2];
  // 2 letras = aeroporto nacional (GL -> SBGL); 4 letras = código ICAO completo (TJSJ, KHSV)
  const icao = c => c.length === 2 ? 'SB' + c : c;
  const rota = icao(origem) + ' - ' + icao(destino);              // "SBBR - SBGL" / "SBBR - TJSJ"

  const decolagemDt = ev.getStartTime();
  const horas = RELA_config_().CHAMADA_HORAS[modelo] ?? RELA_config_().CHAMADA_PADRAO;
  const chamadaDt = new Date(decolagemDt.getTime() - horas * 3600e3);

  const fmt = (dt, p) => Utilities.formatDate(dt, RELA_config_().FUSO, p);
  const data = fmt(decolagemDt, 'dd/MM/yyyy');
  const decolagem = fmt(decolagemDt, 'HH:mm');
  const chamada = fmt(chamadaDt, 'HH:mm');

  // Título do arquivo: RELA C-97 BR-GL 15.11.26 AS 12H00
  const tituloArquivo = `RELA ${modelo} ${origem}-${destino} ${fmt(decolagemDt, 'dd.MM.yy')} AS ${fmt(decolagemDt, "HH'H'mm")}`;

  // Quantidade de passageiros: "PAX OFRAG: 48" na descrição (não entra na comparação de mudanças)
  const mPax = desc.match(/PAX\s*OFRAG\s*:\s*(\d+)/);
  const pax = mPax ? parseInt(mPax[1], 10) : 0;

  return { titulo: tituloArquivo, modelo, rota, data, chamada, decolagem, pax };
}


/** Relação (planilha, fora da lixeira) que já tenha exatamente este nome. Evita criar a mesma missão duas vezes. */
function RELA_relacaoComMesmoNome_(nome) {
  const it = DriveApp.getFilesByName(nome);
  let melhor = null;
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed() || f.getMimeType() !== MimeType.GOOGLE_SHEETS) continue;
    if (!melhor || f.getDateCreated() < melhor.getDateCreated()) melhor = f;   // a mais antiga (a primeira criada)
  }
  return melhor;
}


// ======================= DUPLICAÇÃO DE EVENTOS =======================
// Cada relação guarda, na DESCRIÇÃO DO ARQUIVO no Drive (Detalhes), o código do evento dono:
//   "Evento da agenda (não apagar): <código>"
// Evento duplicado traz o link copiado pelo Google, mas não é o dono: o link é retirado só do evento novo.

const RELA_DONO_RE_ = /Evento da agenda \(não apagar\):\s*(\S+)/;

/** Código do evento dono gravado na relação ('' se não tiver). */
function RELA_donoGravado_(file) {
  try { const m = String(file.getDescription() || '').match(RELA_DONO_RE_); return m ? m[1] : ''; } catch (e) { return ''; }
}

/** Grava o dono na descrição do arquivo (só se ainda não tiver dono). Não abre a planilha. */
function RELA_gravarDono_(fileId, evId) {
  try {
    const f = DriveApp.getFileById(fileId);
    if (RELA_donoGravado_(f)) return;
    const d = String(f.getDescription() || '').trim();
    f.setDescription((d ? d + '\n' : '') + 'Evento da agenda (não apagar): ' + evId);
  } catch (e) { console.warn('Dono da relação: ' + e.message); }
}

/**
 * Este evento é o dono desta relação?
 *  1) dono gravado na relação (o mais seguro);
 *  2) anotação do programa (evento -> relação): se OUTRO evento tem esta relação, não é;
 *  3) regra da data: relação criada ANTES de o evento existir só pode ter vindo de uma cópia.
 */
function RELA_ehDono_(ev, file) {
  const id = ev.getId();
  const dono = RELA_donoGravado_(file);
  if (dono) return dono === id;
  const props = PropertiesService.getScriptProperties().getProperties();
  const meu = props['ev_' + id];
  try { if (meu && JSON.parse(meu).planilhaId === file.getId()) return true; } catch (e) {}
  const outro = Object.keys(props).some(k => {
    if (!k.startsWith('ev_') || k === 'ev_' + id) return false;
    try { return JSON.parse(props[k]).planilhaId === file.getId(); } catch (e) { return false; }
  });
  if (outro) return false;
  try { if (file.getDateCreated().getTime() < ev.getDateCreated().getTime() - 60e3) return false; } catch (e) {}
  return true;
}

/** *CRIAR* não executado: troca o *CRIAR* por um aviso (sem asteriscos, para não repetir). */
function RELA_avisoCriarNaoFeito_(ev, nome) {
  try {
    const aviso = '⚠ CRIAR não executado: já existe a relação "' + nome + '" de outro evento. ' +
                  'Ajuste data/horário deste voo e escreva *CRIAR* de novo.';
    let desc = String(ev.getDescription() || '').replace(/⚠ CRIAR não executado[^\n<]*/g, '');
    desc = desc.replace(/\*+\s*CRIAR\s*\*+/ig, '').replace(/\s+$/, '') + '\n\n' + aviso;
    ev.setDescription(RELA_limparEspacos_(desc));
  } catch (e) { console.warn('Aviso no evento: ' + e.message); }
}

/** Mapa relação -> eventos ligados a ela (anotações do programa). */
function RELA_eventosPorRelacao_() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const porRel = {};
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
    try { const id = JSON.parse(props[k]).planilhaId; if (id) (porRel[id] = porRel[id] || []).push(k.slice(3)); } catch (e) {}
  });
  return porRel;
}

/**
 * Na instalação: grava o dono nas relações que o programa já conhece (sem abrir as planilhas).
 * Relação ligada a MAIS DE UM evento (duplicação antiga): o dono é o evento criado primeiro;
 * os outros só são listados (não mexe neles). Veja também RELA_listarDuplicacoes.
 */
function RELA_gravarDonosConhecidos_() {
  const porRel = RELA_eventosPorRelacao_();
  let cal = null; try { cal = RELA_obterAgenda_(); } catch (e) {}
  Object.keys(porRel).forEach(relId => {
    try {
      const f = DriveApp.getFileById(relId);
      if (f.isTrashed() || RELA_donoGravado_(f)) return;
      let evs = porRel[relId];
      if (evs.length > 1) {
        if (!cal) return;                                       // sem a agenda não dá para saber quem é o original
        evs = evs.map(id => ({ id, ev: cal.getEventById(id) })).filter(x => x.ev)
          .sort((a, b) => a.ev.getDateCreated() - b.ev.getDateCreated()).map(x => x.id);
        console.warn('DUPLICAÇÃO ANTIGA: ' + f.getName() + ' está ligada a ' + porRel[relId].length +
                     ' eventos. Dono: o criado primeiro. Rode RELA_listarDuplicacoes para ver.');
      }
      if (evs.length) RELA_gravarDono_(relId, evs[0]);
    } catch (e) {}
  });
}

/** SÓ LISTA (não altera nada): relações ligadas a mais de um evento — duplicações feitas antes desta correção. */
function RELA_listarDuplicacoes() {
  const porRel = RELA_eventosPorRelacao_();
  const cal = RELA_obterAgenda_();
  let n = 0;
  Object.keys(porRel).filter(r => porRel[r].length > 1).forEach(relId => {
    n++;
    let nome = relId, dono = '';
    try { const f = DriveApp.getFileById(relId); nome = f.getName(); dono = RELA_donoGravado_(f); } catch (e) {}
    console.log('RELAÇÃO: ' + nome);
    porRel[relId].forEach(id => {
      const ev = cal.getEventById(id);
      const quando = ev ? Utilities.formatDate(ev.getStartTime(), RELA_config_().FUSO, 'dd/MM/yyyy HH:mm') : '?';
      console.log('   ' + (id === dono ? '[DONO]       ' : '[duplicado]  ') + (ev ? ev.getTitle() : '(evento não encontrado)') + '  — voo ' + quando);
    });
  });
  console.log(n ? n + ' relação(ões) ligada(s) a mais de um evento. Nos [duplicado], a relação não é alterada; ' +
                  'se quiser, apague à mão a linha *RELA CRIADA* desses eventos.'
                : 'Nenhuma duplicação antiga encontrada.');
}


function RELA_criarCopia_(nome) {
  const modelo = DriveApp.getFileById(RELA_config_().MODELO_ID);
  let pasta;
  if (RELA_config_().PASTA_DESTINO_ID) {
    pasta = DriveApp.getFolderById(RELA_config_().PASTA_DESTINO_ID);
  } else {
    const pais = modelo.getParents();
    // Se o modelo está numa pasta que você não acessa (ex.: compartilhado com você), salva em "Meu Drive"
    pasta = pais.hasNext() ? pais.next() : DriveApp.getRootFolder();
  }
  const copia = modelo.makeCopy(nome, pasta);
  RELA_copiarCompartilhamento_(modelo, copia);
  return SpreadsheetApp.open(copia);
}


/** Dá na cópia o mesmo acesso que a planilha modelo tem (editores, leitores e link). */
function RELA_copiarCompartilhamento_(modelo, copia) {
  const dono = (modelo.getOwner() && modelo.getOwner().getEmail()) || '';
  const eu = Session.getEffectiveUser().getEmail();
  const fora = e => e && e !== dono && e !== eu;

  const editores = modelo.getEditors().map(u => u.getEmail()).filter(fora);
  const leitores = modelo.getViewers().map(u => u.getEmail()).filter(fora)
                         .filter(e => !editores.includes(e));
  editores.forEach(e => { try { copia.addEditor(e); } catch (err) { console.warn('Editor ' + e + ': ' + err.message); } });
  leitores.forEach(e => { try { copia.addViewer(e); } catch (err) { console.warn('Leitor ' + e + ': ' + err.message); } });

  try {
    const acesso = modelo.getSharingAccess();
    if (acesso !== DriveApp.Access.PRIVATE) copia.setSharing(acesso, modelo.getSharingPermission());
  } catch (err) { console.warn('Link de compartilhamento: ' + err.message); }
}


/** true se a descrição do evento tiver *CRIAR* (aceita **CRIAR**, * criar *, etc.) */
function RELA_temComandoCriar_(ev) {
  const desc = (ev.getDescription() || '').replace(/<[^>]+>/g, ' ');
  return /\*+\s*CRIAR\s*\*+/i.test(desc);
}


/** true se a descrição do evento tiver *EXCLUIR*. */
function RELA_temComandoExcluir_(ev) {
  const desc = (ev.getDescription() || '').replace(/<[^>]+>/g, ' ');
  return /\*+\s*EXCLUIR\s*\*+/i.test(desc);
}


/** Manda a relação do evento para a lixeira e limpa a descrição (*EXCLUIR*, link, *CRIAR*). */
function RELA_excluirRelacao_(ev, salvo) {
  let arquivo = null;
  if (salvo && salvo.planilhaId) {
    try { const f = DriveApp.getFileById(salvo.planilhaId); if (!f.isTrashed()) arquivo = f; } catch (e) {}
  }
  if (!arquivo) arquivo = RELA_arquivoDoLink_(ev);
  if (arquivo && !RELA_ehDono_(ev, arquivo)) {                 // link copiado de outro evento: a relação não vai para a lixeira
    console.log('*EXCLUIR* em evento que não é o dono da relação (duplicado): só o evento foi limpo. Relação mantida: ' + arquivo.getName());
    arquivo = null;
  }

  const nome = arquivo ? arquivo.getName() : null;
  if (arquivo) {
    arquivo.setTrashed(true);
    console.log('EXCLUÍDA (lixeira): ' + nome);
  } else {
    console.log('*EXCLUIR* em "' + ev.getTitle() + '", mas não havia relação.');
  }

  try {
    const desc = RELA_removerMarcasAntigas_(ev.getDescription() || '')
      .replace(/\*+\s*EXCLUIR\s*\*+/ig, '')
      .replace(/\*+\s*CRIAR\s*\*+/ig, '');
    ev.setDescription(RELA_limparEspacos_(desc));
  } catch (e) {
    console.warn('Não consegui limpar o evento "' + ev.getTitle() + '": ' + e.message);
  }

  if (arquivo && RELA_config_().NOTIFICAR_EXCLUSAO) {
    RELA_enviarEmail_('Relação EXCLUÍDA: ' + nome,
      '<p><b>A relação de passageiros abaixo foi EXCLUÍDA.</b></p><p>' + nome + '</p>' +
      '<p>Voo na agenda: ' + ev.getTitle() + '</p>');
  }
}


/** true se o evento já foi marcado como "*RELA CRIADA*". */
function RELA_temMarcaCriada_(ev) {
  return /\*+\s*RELA CRIADA\s*\*+/i.test(ev.getDescription() || '');
}


/**
 * Troca *CRIAR* por "*RELA CRIADA* dd/MM HH:mm - link" na descrição do evento,
 * apagando antes qualquer marca/link de relação anterior (só fica a mais recente).
 */
function RELA_marcarCriada_(ev, url) {
  try {
    const quando = Utilities.formatDate(new Date(), RELA_config_().FUSO, 'dd/MM HH:mm');
    const marca = '*RELA CRIADA* ' + quando + ' - ' + url;
    let desc = RELA_removerMarcasAntigas_(ev.getDescription() || '').replace(/⚠ CRIAR não executado[^\n<]*/g, '');
    desc = /\*+\s*CRIAR\s*\*+/i.test(desc)
      ? desc.replace(/\*+\s*CRIAR\s*\*+/i, marca).replace(/\*+\s*CRIAR\s*\*+/ig, '')
      : desc.replace(/\s+$/, '') + '\n\n' + marca;
    ev.setDescription(RELA_limparEspacos_(desc));
  } catch (e) {
    console.warn('Não consegui marcar o evento "' + ev.getTitle() + '": ' + e.message);
  }
}


/**
 * Se a descrição tiver várias marcas "*RELA CRIADA*" (ou uma com link antigo),
 * mantém só a da relação atual. Não mexe no evento se já estiver certo.
 */
function RELA_manterSoMarcaAtual_(ev, arquivo) {
  try {
    const desc = ev.getDescription() || '';
    const re = /\*+\s*RELA CRIADA\s*\*+[\s\S]{0,80}?(?:<a\b[^>]*>[\s\S]*?<\/a>|https?:\/\/[^\s<"]+)/gi;
    const marcas = desc.match(re) || [];
    const id = arquivo.getId();
    if (marcas.length === 0) return;
    if (marcas.length === 1 && marcas[0].includes(id)) return;     // já está certo

    const atual = marcas.find(m => m.includes(id));
    let nova = RELA_removerMarcasAntigas_(desc);
    if (atual) {
      nova = nova.replace(/\s+$/, '') + '\n\n' + atual.replace(/<[^>]+>/g, '');
    } else {
      const quando = Utilities.formatDate(new Date(), RELA_config_().FUSO, 'dd/MM HH:mm');
      nova = nova.replace(/\s+$/, '') + '\n\n*RELA CRIADA* ' + quando + ' - ' + arquivo.getUrl();
    }
    ev.setDescription(RELA_limparEspacos_(nova));
    console.log('Links antigos removidos do evento: ' + ev.getTitle());
  } catch (e) {
    console.warn('Não consegui limpar o evento "' + ev.getTitle() + '": ' + e.message);
  }
}


/** Tira a marca "*RELA CRIADA* ... link" do evento (a relação não existe mais). */
function RELA_removerMarcaDoEvento_(ev) {
  try {
    const desc = ev.getDescription() || '';
    const nova = RELA_limparEspacos_(RELA_removerMarcasAntigas_(desc));
    if (nova !== desc) ev.setDescription(nova);
  } catch (e) {
    console.warn('Não consegui limpar o evento "' + ev.getTitle() + '": ' + e.message);
  }
}


/** Procura o link de planilha na marca do evento e devolve o arquivo, se ainda existir. */
function RELA_arquivoDoLink_(ev) {
  const desc = ev.getDescription() || '';
  const ids = [];
  const re = /\*+\s*RELA CRIADA\s*\*+[\s\S]{0,200}?spreadsheets\/d\/([a-zA-Z0-9_-]+)/gi;
  let m;
  while ((m = re.exec(desc))) ids.push(m[1]);
  for (const id of ids.reverse()) {
    try {
      const f = DriveApp.getFileById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* apagado */ }
  }
  return null;
}


/** Remove "*RELA CRIADA* ... link" (texto simples ou HTML com <a>). */
function RELA_removerMarcasAntigas_(desc) {
  return desc
    .replace(/\*+\s*RELA CRIADA\s*\*+[\s\S]{0,80}?(?:<a\b[^>]*>[\s\S]*?<\/a>|https?:\/\/[^\s<"]+)/gi, '')
    .replace(/\*+\s*RELA CRIADA\s*\*+[^\n<]*/gi, '');
}


function RELA_limparEspacos_(desc) {
  return desc
    .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(\s|<br\s*\/?>)+$/i, '');
}


/** E-mail para quem tem acesso à planilha modelo (+ EMAILS_EXTRAS). */
function RELA_notificar_(ss, d, tipo) {
  const assunto = (tipo === 'CRIADA' ? 'Nova relação: ' : 'Relação alterada: ') + d.titulo;
  const corpo =
    '<p><b>' + (tipo === 'CRIADA' ? 'Relação de passageiros criada' : 'Relação de passageiros ALTERADA') + '</b></p>' +
    '<table cellpadding="4" style="border-collapse:collapse">' +
    '<tr><td>Modelo</td><td><b>' + d.modelo + '</b></td></tr>' +
    '<tr><td>Rota</td><td><b>' + d.rota + '</b></td></tr>' +
    '<tr><td>Data do voo</td><td><b>' + d.data + '</b></td></tr>' +
    '<tr><td>Chamada</td><td><b>' + d.chamada + '</b></td></tr>' +
    '<tr><td>Decolagem</td><td><b>' + d.decolagem + '</b></td></tr>' +
    '</table>' +
    '<p><a href="' + ss.getUrl() + '">Abrir a relação</a></p>';

  RELA_enviarEmail_(assunto, corpo);
}


/** Envia para quem tem acesso à planilha modelo (+ EMAILS_EXTRAS), em cópia oculta. */
function RELA_enviarEmail_(assunto, corpo) {
  const cfg = RELA_config_();
  const modelo = DriveApp.getFileById(cfg.MODELO_ID);
  const eu = Session.getEffectiveUser().getEmail();
  const lista = [...new Set(
    modelo.getEditors().concat(modelo.getViewers()).map(u => u.getEmail())
      .concat(cfg.EMAILS_EXTRAS)
      .filter(e => e && e !== eu)
  )];
  if (!lista.length) { console.warn('Ninguém para notificar.'); return; }
  try {
    MailApp.sendEmail({ to: eu, bcc: lista.join(','), subject: assunto, htmlBody: corpo });
    console.log('E-mail enviado para ' + lista.length + ' pessoa(s).');
  } catch (e) {
    console.warn('Falha ao enviar e-mail: ' + e.message);
  }
}


function RELA_preencher_(ss, d) {
  ss.rename(d.titulo);
  const sh = ss.getSheets().find(s => s.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0];

  // Cada campo é gravado separado: se um não for achado, os outros continuam sendo preenchidos.
  const gravar = (nome, fn) => { try { fn(); } catch (e) { console.warn('Cabeçalho (' + nome + '): ' + e.message); } };
  gravar('RÓTULO DATA', () => RELA_restaurarRotuloData_(sh));
  gravar('DECOLAGEM', () => RELA_celulaValor_(sh, 'DECOLAGEM').setValue(d.decolagem));
  gravar('CHAMADA',   () => RELA_celulaValor_(sh, 'CHAMADA').setValue(d.chamada));
  gravar('DATA',      () => {
    const [dd, mm, aa] = d.data.split('/').map(Number);
    RELA_celulaData_(sh).setNumberFormat('dd/MM/yyyy').setValue(new Date(aa, mm - 1, dd));  // data de verdade, não texto
  });
  // na planilha com espaços: C-97 -> "C - 97", KC-390 -> "KC - 390" (o nome do arquivo continua RELA C-97 ...)
  gravar('MODELO',    () => RELA_celulaModelo_(sh).setValue(String(d.modelo).replace(/^([A-Z]{1,2})-(\d+)$/, '$1 - $2')));
  gravar('ROTA',      () => RELA_celulaValor_(sh, 'ROTA').setValue(d.rota));
  RELA_limparLinhaAviso_(sh);
  SpreadsheetApp.flush();
}

/** Acha uma célula de rótulo no cabeçalho (ex.: "CHAMADA:"); null se não existir. */
function RELA_rotulo_(sh, rotulo) {
  return sh.getRange('A1:Z12').createTextFinder('^\\s*' + rotulo + '\\s*:?\\s*$')
    .useRegularExpression(true).matchCase(false).findNext();
}

/** Célula do topo de uma junção (ou a própria célula, se não estiver juntada). */
function RELA_topo_(cel) {
  return cel.isPartOfMerge() ? cel.getMergedRanges()[0].getCell(1, 1) : cel;
}

/**
 * Célula da DATA: à direita do rótulo "DATA DO VOO:" (quadro da direita).
 * Se o rótulo tiver sido apagado, é a célula logo acima do horário da CHAMADA.
 */
function RELA_celulaData_(sh) {
  if (RELA_rotulo_(sh, 'DATA DO VOO')) return RELA_celulaValor_(sh, 'DATA DO VOO');
  const ch = RELA_topo_(RELA_celulaValor_(sh, 'CHAMADA'));
  if (ch.getRow() < 2) throw new Error('posição da data não encontrada');
  return RELA_topo_(sh.getRange(ch.getRow() - 1, ch.getColumn()));
}

/**
 * Célula do MODELO: a célula LOGO À DIREITA do rótulo "MODELO:" (quadro AVIÃO, à esquerda),
 * mesmo que esteja vazia. Nunca procura a próxima célula preenchida (era isso que
 * fazia o modelo ir parar em cima do "DATA DO VOO:").
 */
function RELA_celulaModelo_(sh) {
  const lbl = RELA_rotulo_(sh, 'MODELO');
  if (!lbl) throw new Error('Rótulo não encontrado na planilha: MODELO');
  const t = RELA_topo_(lbl);
  const col = lbl.isPartOfMerge() ? lbl.getMergedRanges()[0].getLastColumn() + 1 : lbl.getColumn() + 1;
  return RELA_topo_(sh.getRange(t.getRow(), col));
}

/**
 * Conserta relações em que o modelo foi gravado em cima do rótulo "DATA DO VOO:"
 * (célula logo acima do rótulo "CHAMADA:"): devolve o rótulo. Só age se ali não houver
 * nenhum rótulo (texto sem ":").
 */
function RELA_restaurarRotuloData_(sh) {
  if (RELA_rotulo_(sh, 'DATA DO VOO')) return;
  const lbl = RELA_rotulo_(sh, 'CHAMADA');
  if (!lbl) return;
  const t = RELA_topo_(lbl);
  if (t.getRow() < 2) return;
  const acima = RELA_topo_(sh.getRange(t.getRow() - 1, t.getColumn()));
  if (String(acima.getDisplayValue()).includes(':')) return;
  acima.setValue('DATA DO VOO:');
}


/**
 * MANUTENÇÃO: refaz SÓ o cabeçalho (modelo, data, rota, chamada, decolagem) das relações
 * CRIADAS de 26/11/2026 até hoje. Usa os dados atuais da agenda; se o evento não for
 * encontrado, usa o nome do arquivo (RELA C-98 BR-CG 03.12.26 AS 06H00).
 * Também devolve o rótulo "DATA DO VOO:" onde o modelo tinha sido gravado por cima.
 * Não mexe em passageiros, cores nem rodapé. Pula relações com a caixinha AUTOMAÇÃO desmarcada.
 */
function RELA_refazerCabecalhos() {
  if (RELA_desligado_()) return;
  const DESDE = new Date(2026, 10, 26);                    // 26/11/2026 00:00
  const ATE = new Date(); ATE.setHours(23, 59, 59, 999);  // hoje
  const cfg = RELA_config_();
  const props = PropertiesService.getScriptProperties().getProperties();
  const eventoDoArquivo = {};
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
    try { eventoDoArquivo[JSON.parse(props[k]).planilhaId] = k.slice(3); } catch (e) {}
  });
  let cal = null; try { cal = RELA_obterAgenda_(); } catch (e) { console.warn(e.message); }

  let feitas = 0;
  const it = DriveApp.searchFiles('title contains "RELA" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false');
  while (it.hasNext()) {
    const f = it.next();
    try {
      if (f.getId() === cfg.MODELO_ID) continue;
      const criada = f.getDateCreated();
      if (criada < DESDE || criada > ATE) continue;
      if (!/^RELA\s/i.test(f.getName())) continue;

      let d = null, origem = 'agenda';
      const evId = eventoDoArquivo[f.getId()];
      if (evId && cal) { const ev = cal.getEventById(evId); if (ev) d = RELA_extrairDados_(ev); }
      if (!d) { d = RELA_dadosDoNome_(f.getName()); origem = 'nome do arquivo'; }
      if (!d) { console.warn('Não deu para ler os dados, pulada: ' + f.getName()); continue; }

      const ss = SpreadsheetApp.open(f);
      const sh = ss.getSheets().find(x => x.getSheetId() === cfg.ABA_GID) || ss.getSheets()[0];
      if (!RELA_automacaoLigada_(sh)) { console.log('AUTOMAÇÃO DESLIGADA, pulada: ' + f.getName()); continue; }
      RELA_preencher_(ss, d);
      feitas++;
      console.log('Cabeçalho refeito (' + origem + '): ' + d.titulo + '  [' + d.modelo + ' | ' + d.data + ' | ' + d.rota + ' | chamada ' + d.chamada + ' | decolagem ' + d.decolagem + ']');
    } catch (e) { console.warn(f.getName() + ': ' + e.message); }
  }
  console.log('Total de relações ajustadas: ' + feitas);
}

/** Lê modelo, trecho, data e hora do nome "RELA C-98 BR-CG 03.12.26 AS 06H00". */
function RELA_dadosDoNome_(nome) {
  const m = String(nome).toUpperCase().match(/^RELA\s+(\S+)\s+([A-Z]{2,4})-([A-Z]{2,4})\s+(\d\d)\.(\d\d)\.(\d\d)\s+AS\s+(\d\d)H(\d\d)/);
  if (!m) return null;
  const [, modelo, o, de, dd, mm, aa, hh, mi] = m;
  const icao = c => c.length === 2 ? 'SB' + c : c;
  const decol = new Date(2000 + Number(aa), Number(mm) - 1, Number(dd), Number(hh), Number(mi));
  const horas = RELA_config_().CHAMADA_HORAS[modelo] ?? RELA_config_().CHAMADA_PADRAO;
  const fmt = (dt, p) => Utilities.formatDate(dt, RELA_config_().FUSO, p);
  return {
    titulo: String(nome).trim(), modelo, rota: icao(o) + ' - ' + icao(de),
    data: fmt(decol, 'dd/MM/yyyy'), decolagem: fmt(decol, 'HH:mm'),
    chamada: fmt(new Date(decol.getTime() - horas * 3600e3), 'HH:mm'),
  };
}


/**
 * Apaga a linha de aviso do modelo ("FAZER UMA CÓPIA NÃO USAR ESTA RELAÇÃO",
 * "PAX OFRAG", "SERVIÇO"). Só mexe na linha onde está o texto "FAZER UMA CÓPIA",
 * então nunca apaga um passageiro de verdade. Mantém formatação e listas.
 */
function RELA_limparLinhaAviso_(sh) {
  const aviso = sh.createTextFinder('FAZER UMA C').matchCase(false).findNext();
  if (!aviso) return;
  const linha = aviso.getRow();
  const ultimaCol = sh.getLastColumn();
  const vals = sh.getRange(linha, 1, 1, ultimaCol).getDisplayValues()[0];
  vals.forEach((v, i) => {
    const t = String(v).trim().toUpperCase();
    if (t.startsWith('FAZER UMA C') || t === 'PAX OFRAG' || t === 'SERVIÇO' || t === 'SERVICO') {
      sh.getRange(linha, i + 1).clearContent();
    }
  });
}


/**
 * Acha o rótulo (ex.: "ROTA:") no cabeçalho e devolve a primeira célula preenchida
 * à direita dele (onde está o valor de exemplo do modelo: "SBBR - SBXX", "16:00"...).
 */
function RELA_celulaValor_(sh, rotulo) {
  const area = sh.getRange('A1:Z12');
  const lbl = area.createTextFinder('^\\s*' + rotulo + '\\s*:?\\s*$')
    .useRegularExpression(true).matchCase(false).findNext();
  if (!lbl) throw new Error('Rótulo não encontrado na planilha: ' + rotulo);

  const linha = lbl.getRow();
  let col = lbl.isPartOfMerge() ? lbl.getMergedRanges()[0].getLastColumn() + 1 : lbl.getColumn() + 1;
  const valores = sh.getRange(linha, col, 1, 10).getDisplayValues()[0];
  const i = valores.findIndex(v => String(v).trim() !== '');
  return sh.getRange(linha, col + (i >= 0 ? i : 0));
}


function RELA_obterAgenda_() {
  const norm = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  const alvo = norm(RELA_config_().AGENDA_NOME);
  const cal = CalendarApp.getAllCalendars().find(c => norm(c.getName()) === alvo);
  if (!cal) {
    const nomes = CalendarApp.getAllCalendars().map(c => '[' + c.getName() + ']').join(', ');
    throw new Error('Agenda "' + RELA_config_().AGENDA_NOME + '" não encontrada. Agendas visíveis: ' + nomes);
  }
  return cal;
}


/** Teste manual: mostra no log o que seria preenchido, sem criar nada. */
function RELA_testarLeitura() {
  const cal = RELA_obterAgenda_();
  const inicio = new Date(); inicio.setHours(0, 0, 0, 0);
  const fim = new Date(inicio.getTime() + RELA_config_().DIAS_A_FRENTE * 864e5);
  cal.getEvents(inicio, fim)
    .filter(ev => RELA_temComandoCriar_(ev))
    .forEach(ev => console.log(ev.getTitle(), '=>', JSON.stringify(RELA_extrairDados_(ev))));
}

/**
 * MANUTENÇÃO 1: aplica o compartilhamento do modelo e apaga a linha de aviso
 * em TODAS as relações já criadas.
 * Rode uma vez (selecione RELA_corrigirCompartilhamento e clique em Executar).
 */
function RELA_corrigirCompartilhamento() {
  const modelo = DriveApp.getFileById(RELA_config_().MODELO_ID);
  const props = PropertiesService.getScriptProperties().getProperties();
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
    try {
      const f = DriveApp.getFileById(JSON.parse(props[k]).planilhaId);
      if (f.isTrashed()) return;
      RELA_copiarCompartilhamento_(modelo, f);
      const ss = SpreadsheetApp.open(f);
      RELA_limparLinhaAviso_(ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0]);
      console.log('Compartilhada e limpa: ' + f.getName());
    } catch (e) { console.warn(k + ': ' + e.message); }
  });
}


/**
 * MANUTENÇÃO 2 (opcional): manda para a LIXEIRA as relações criadas para eventos
 * que NÃO têm *CRIAR* nem *RELA CRIADA* na descrição. A lixeira guarda por 30 dias (dá para restaurar).
 * Rode RELA_listarSemCriar antes para ver quais seriam removidas.
 */
function RELA_listarSemCriar() { RELA_limparSemCriar_(false); }
function RELA_removerSemCriar() { RELA_limparSemCriar_(true); }

function RELA_limparSemCriar_(apagar) {
  const cal = RELA_obterAgenda_();
  const store = PropertiesService.getScriptProperties();
  const props = store.getProperties();
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
    try {
      const ev = cal.getEventById(k.substring(3));
      if (ev && (RELA_temComandoCriar_(ev) || RELA_temMarcaCriada_(ev))) return; // pedida: mantém
      const f = DriveApp.getFileById(JSON.parse(props[k]).planilhaId);
      if (f.isTrashed()) { if (apagar) store.deleteProperty(k); return; }
      if (apagar) {
        f.setTrashed(true);
        store.deleteProperty(k);
        console.log('Enviada para a lixeira: ' + f.getName());
      } else {
        console.log('Seria removida: ' + f.getName());
      }
    } catch (e) { console.warn(k + ': ' + e.message); }
  });
}



// ===================================================================
// CPF AUTOMÁTICO
// Só escreve na coluna CPF, e só nas linhas em que um NOME for digitado/colado.
// Não mexe em nenhuma outra coluna, não insere nem apaga linhas.
// ===================================================================

/** Letra da coluna (1 = A, 27 = AA). */
function RELA_letra_(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}


/** Nome padronizado: maiúsculo, sem acento, sem pontuação, espaços simples. */
function RELA_chaveNome_(t) {
  return String(t || '')
    .replace(/\(.*?\)/g, ' ')                 // tira "(Esposa ...)"
    .replace(/\s+-\s+.*$/, ' ')               // tira " - COES"
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[º°ª]/g, 'O')
    .replace(/\//g, '')                        // R/1 -> R1
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}


/** Postos, graduações, quadros e tratamentos que podem vir ANTES do nome. */
function RELA_postos_() {
  if (!RELA_postos_.s) RELA_postos_.s = new Set(('TB TEN BRIG BRIGADEIRO MB MAJ MAJOR BR CEL CL CORONEL TC CAP CAPITAO ' +
  '1T 2T 1TEN 2TEN ASP SO SUBOFICIAL SGT SARGENTO CB CABO S1 S2 SD SOLDADO CV SR SRA SENHOR SENHORA ' +
  'DR DRA DO DA DE AR INT ENG MED INF R1 RR QOCON QOAV QOINT QOENG QOMED QOAP QOEA QOECOM QCOA QSS QOE ' +
  'SIN SAD TAD AV DENT FARM CAPL ESP GEN ALM CMG CF CC CT MARECHAL 1O 2O 3O 1 2 3 BMB BCT BET BFT BEV BMA BSO ' +
  'MAR MARIDO ESPOSA TENENTE').split(' '));
  return RELA_postos_.s;
}


/** Tira posto/graduação do começo: "TEN BRIG AR ARY SOARES MESQUITA" -> "ARY SOARES MESQUITA". */
function RELA_semPosto_(chave) {
  const p = chave.split(' ');
  let i = 0;
  while (i < p.length - 1 && RELA_postos_().has(p[i])) i++;
  return p.slice(i).join(' ');
}


/**
 * Lê a planilha de autoridades (colunas achadas pelos cabeçalhos NOME e CPF)
 * e devolve [[NOME_PADRONIZADO, CPF, NOME_ORIGINAL], ...].
 */
function RELA_lerAutoridades_() {
  const cfg = RELA_config_();
  if (!cfg.AUTORIDADES_ID) return null;
  try {
    const aut = SpreadsheetApp.openById(cfg.AUTORIDADES_ID);
    const aba = aut.getSheets().find(x => x.getName() === cfg.AUTORIDADES_ABA)
             || aut.getSheets().find(x => x.getSheetId() === 0) || aut.getSheets()[0];
    const dados = aba.getDataRange().getDisplayValues();
    let lin = -1, iNome = 0, iCpf = 1;
    for (let r = 0; r < Math.min(10, dados.length); r++) {
      // Prioridade: coluna "NOME COMPLETO"; depois "NOME"; depois qualquer coluna com NOME
      let n = dados[r].findIndex(v => /NOME\s*COMPLETO/i.test(v));
      if (n < 0) n = dados[r].findIndex(v => /^\s*NOME\s*$/i.test(v));
      if (n < 0) n = dados[r].findIndex(v => /NOME/i.test(v) && !/GUERRA/i.test(v));
      const c = dados[r].findIndex(v => /CPF/i.test(v));
      if (n >= 0 && c >= 0) { lin = r; iNome = n; iCpf = c; break; }
    }
    const num = l => l.toUpperCase().split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
    if (cfg.AUTORIDADES_COL_NOME && cfg.AUTORIDADES_COL_CPF) {         // colunas informadas à mão
      iNome = num(cfg.AUTORIDADES_COL_NOME) - 1;
      iCpf = num(cfg.AUTORIDADES_COL_CPF) - 1;
      lin = (cfg.AUTORIDADES_LINHA_CABECALHO || 1) - 1;
    }
    let iGuerra = cfg.AUTORIDADES_COL_GUERRA ? num(cfg.AUTORIDADES_COL_GUERRA) - 1 : -1;
    if (iGuerra < 0 && lin >= 0) iGuerra = dados[lin].findIndex(v => /GUERRA/i.test(v));
    const ignorar = new Set(['', 'ESPOSA', 'ESPOSO', 'MARIDO']);
    const lista = dados.slice(lin + 1)
      .map(l => {
        const k = RELA_semPosto_(RELA_chaveNome_(l[iNome]));
        const gFull = iGuerra >= 0 ? RELA_chaveNome_(l[iGuerra]) : '';
        const g = ignorar.has(gFull) ? ['', ''] : [RELA_semPosto_(gFull), gFull];
        // [nome sem posto, CPF, nome original, 2 primeiros nomes, guerra sem posto, guerra com posto]
        return [k, String(l[iCpf] || '').trim(), l[iNome], k.split(' ').slice(0, 2).join(' '), g[0], g[1]];
      })
      .filter(l => (l[0] || l[4]) && l[1]);
    console.log('Autoridades lidas: ' + lista.length + ' (coluna NOME = ' + RELA_letra_(iNome + 1) +
                ', CPF = ' + RELA_letra_(iCpf + 1) + ', aba "' + aba.getName() + '")');
    return lista;
  } catch (e) {
    console.warn('Não consegui abrir a planilha de autoridades: ' + e.message);
    return null;
  }
}


/**
 * Procura o CPF de um nome digitado na relação. O posto/graduação é ignorado nos dois lados
 * (relação "TEN BRIG AR ..." x lista "TB AR ..."), assim como acentos e maiúsculas.
 *   1) nome completo igual                    -> CPF
 *   2) relação só com os DOIS PRIMEIROS nomes -> CPF (se só uma pessoa da lista começar assim)
 *   3/4) NOME DE GUERRA (ex.: "TB DAMASCENO"), com ou sem o posto -> CPF (se for de uma pessoa só)
 * Senão devolve ''.
 */
function RELA_cpfDoNome_(nome, lista) {
  const nFull = RELA_chaveNome_(nome);
  const n = RELA_semPosto_(nFull);
  if (!n) return '';
  const unico = arr => { const c = [...new Set(arr.map(l => l[1]))]; return c.length === 1 ? c[0] : ''; };
  // 1) nome completo
  const m1 = lista.filter(l => l[0] && l[0] === n);
  if (m1.length) return unico(m1);
  // 2) só os dois primeiros nomes
  if (n.split(' ').length === 2) {
    const m2 = unico(lista.filter(l => l[3] && l[3] === n));
    if (m2) return m2;
  }
  // 3) nome de guerra igual, com o posto (ex.: "TB DAMASCENO")
  const m3 = unico(lista.filter(l => l[5] && l[5] === nFull));
  if (m3) return m3;
  // 4) nome de guerra igual, ignorando o posto (ex.: "TB R1 FIORENTINI" acha "TB FIORENTINI")
  return unico(lista.filter(l => l[4] && l[4] === n));
}


/** Lista de autoridades com cache de 10 minutos (para o preenchimento ao digitar ser rápido). */
function RELA_listaAutoridadesCache_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('RELA_aut2');
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  const lista = RELA_lerAutoridades_();
  if (lista) { try { cache.put('RELA_aut2', JSON.stringify(lista), 600); } catch (e) {} }
  return lista;
}


/**
 * Número da coluna pelo texto do cabeçalho (linhas 1 a 12); se não achar, usa a letra padrão.
 * Guardado em cache por 6 h (o cabeçalho não muda), para o gatilho rodar rápido.
 */
function RELA_colCabecalho_(sh, regex, padrao) {
  const chave = 'col_' + sh.getParent().getId() + '_' + Utilities.base64EncodeWebSafe(regex.source).slice(0, 80);
  const cache = CacheService.getScriptCache();
  const c = cache.get(chave);
  if (c) return Number(c);
  const f = sh.getRange('A1:Z12').createTextFinder(regex.source).useRegularExpression(true).matchCase(false).findNext();
  const col = f ? f.getColumn() : padrao;
  try { cache.put(chave, String(col), 21600); } catch (e) {}
  return col;
}




/**
 * PAX OFRAG: só na relação recém-criada. Para cada passageiro do PAX OFRAG, preenche
 * PRIORIDADE (2), RESPONSÁVEL PELA INSCRIÇÃO e MOTIVO — apenas em células VAZIAS (nunca sobrescreve).
 * A coluna Nº é numerada por fórmula (RELA_numeracaoAutomatica_).
 * Se a quantidade for maior que a lista, insere linhas DENTRO da lista (antes da última linha),
 * copiando a formatação e as listas suspensas, para os totais do rodapé continuarem contando.
 */
function RELA_preencherPax_(sh, qtd) {
  if (!qtd || qtd < 1) return;
  const cfg = RELA_config_();
  const ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const colResp = RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12);   // L
  const colMot  = RELA_colCabecalho_(sh, /^\s*MOTIVO\s*$/i, 13);        // M
  const colNum  = RELA_colCabecalho_(sh, /^\s*N\s*[°º]?\s*$/i, 2);       // B
  const colPri  = RELA_colCabecalho_(sh, /^\s*PRIORIDADE\s*$/i, 8);      // H

  let rod = RELA_linhaRodape_(sh);
  const ultima = rod - 1;                         // última linha da lista
  if (ultima < ini + 1) { console.warn('PAX OFRAG: rodapé não encontrado, nada foi feito.'); return; }

  const faltam = qtd - (ultima - ini + 1);
  if (faltam > 0) {
    sh.insertRowsAfter(ultima - 1, faltam);       // dentro da lista: as fórmulas do rodapé se expandem
    const modelo = sh.getRange(ultima - 1, 1, 1, sh.getMaxColumns());
    const novas = sh.getRange(ultima, 1, faltam, sh.getMaxColumns());
    modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
    console.log('PAX OFRAG: ' + faltam + ' linha(s) inserida(s) na lista.');
  }

  const preencher = (col, valorDaLinha) => {
    const rg = sh.getRange(ini, col, qtd, 1);
    const atual = rg.getValues();
    rg.setValues(atual.map((v, i) => [String(v[0]).trim() === '' ? valorDaLinha(i) : v[0]]));
    rg.setHorizontalAlignment('center');          // deixa todas as linhas centralizadas
  };
  preencher(colResp, () => cfg.PAX_RESPONSAVEL);
  preencher(colMot,  () => cfg.PAX_MOTIVO);
  preencher(colPri,  () => cfg.PAX_PRIORIDADE);
  console.log('PAX OFRAG: ' + qtd + ' passageiro(s) preenchido(s).');
}




/**
 * Numeração automática na coluna Nº (fórmula em cada linha da lista):
 *  - numera em sequência só as linhas ocupadas (com NOME ou com RESPONSÁVEL preenchido);
 *  - ao mover uma linha para outro lugar, a sequência se refaz sozinha;
 *  - com filtro (ex.: só PRESENTE), numera 1, 2, 3... só as linhas visíveis;
 *    ao tirar o filtro, volta a numerar todas.
 */
function RELA_numeracaoAutomatica_(sh) {
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  const rod = RELA_linhaRodape_(sh);
  if (rod - 1 < ini) return;
  const L = RELA_letra_;
  const cN = L(RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3));
  const cR = L(RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12));
  const colNum = RELA_colNumero_(sh);

  // Coluna auxiliar oculta (no fim da planilha): 1 = linha ocupada, 0 = vazia
  let colAux = 0;
  const cab = sh.getRange(ini - 1, 1, 1, sh.getMaxColumns()).getDisplayValues()[0];
  const achou = cab.indexOf('AUX_NUM');
  if (achou >= 0) colAux = achou + 1;
  else {
    sh.insertColumnAfter(sh.getMaxColumns());
    colAux = sh.getMaxColumns();
    sh.getRange(ini - 1, colAux).setValue('AUX_NUM');
  }
  const cA = L(colAux);

  const aux = [], num = [];
  for (let r = ini; r < rod; r++) {
    aux.push(['=IF(OR(' + cN + r + '<>"",' + cR + r + '<>""),1,0)']);
    // SUBTOTAL(109) soma só as linhas visíveis (ignora filtradas/ocultas); INDIRECT não quebra ao mover linhas
    num.push(['=IF(' + cA + r + '=0,"",SUBTOTAL(109,INDIRECT("' + cA + ini + ':' + cA + '"&ROW())))']);
  }
  RELA_setFormulasSeguro_(sh.getRange(ini, colAux, aux.length, 1), aux);
  RELA_setFormulasSeguro_(sh.getRange(ini, colNum, num.length, 1), num);
  sh.getRange(ini, colNum, num.length, 1).setHorizontalAlignment('center');
  sh.hideColumns(colAux);
}


/**
 * Grava fórmulas e confere se o Planilhas aceitou. Se der erro de fórmula (ex.: planilha que usa ";"
 * como separador), tenta de novo com ";". Se ainda assim der erro, avisa no registro.
 */
function RELA_setFormulasSeguro_(rg, formulas) {
  const temErro = () => { SpreadsheetApp.flush(); return rg.getDisplayValues().some(l => /^#(ERRO|ERROR|NOME|NAME)/i.test(String(l[0]))); };
  rg.setFormulas(formulas);
  if (!temErro()) return true;
  const pontoVirgula = formulas.map(l => [l[0].replace(/("[^"]*")|,/g, (m, aspas) => aspas ? aspas : ';')]);
  rg.setFormulas(pontoVirgula);
  if (!temErro()) return true;
  console.warn('Fórmula não aceita pela planilha: ' + formulas[0][0]);
  return false;
}


/**
 * OPCIONAL: coloca a numeração automática nas relações de hoje em diante que já existem.
 * Só mexe na coluna Nº (troca os números fixos pela fórmula). Rode se quiser.
 */
function RELA_aplicarNumeracaoNasRelacoes() {
  RELA_idsRelacoesAtivas_().forEach(id => {
    try {
      const f = DriveApp.getFileById(id);
      if (f.isTrashed()) return;
      const ss = SpreadsheetApp.open(f);
      const sh = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0];
      RELA_numeracaoAutomatica_(sh);
      console.log('Numeração automática: ' + f.getName());
    } catch (e) { console.warn(id + ': ' + e.message); }
  });
}

/** Corrige a numeração (#ERRO!) só nas relações que já usam fórmula na coluna Nº. Não mexe nas outras. */
function RELA_corrigirNumeracao() {
  RELA_idsRelacoesAtivas_().forEach(id => {
    try {
      const f = DriveApp.getFileById(id);
      if (f.isTrashed()) return;
      const ss = SpreadsheetApp.open(f);
      const sh = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || ss.getSheets()[0];
      const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
      const colNum = RELA_colCabecalho_(sh, /^\s*N\s*[°º]?\s*$/i, 2);
      const temFormula = sh.getRange(ini, colNum, RELA_linhaRodape_(sh) - ini, 1).getFormulas().some(l => l[0]);
      if (!temFormula) return;
      RELA_numeracaoAutomatica_(sh);
      console.log('Numeração corrigida: ' + f.getName());
    } catch (e) { console.warn(id + ': ' + e.message); }
  });
}










/** Recoloca as fórmulas do Nº e da coluna AUX_NUM nas linhas de..ate (se a relação usa numeração automática). */
/** Coluna onde fica o número (1ª célula do grupo do Nº, se ele for juntado, ex.: A:B -> A). */
function RELA_colNumero_(sh) {
  const col = RELA_colCabecalho_(sh, /^\s*N\s*[°º]?\s*$/i, 2);
  const g = RELA_spansModelo_().find(([c, n]) => col >= c && col < c + n);
  return g ? g[0] : col;
}


function RELA_recolocarNumeracao_(sh, de, ate) {
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  const cab = sh.getRange(ini - 1, 1, 1, sh.getMaxColumns()).getDisplayValues()[0];
  const iAux = cab.indexOf('AUX_NUM');
  if (iAux < 0) return;
  const L = RELA_letra_;
  const cA = L(iAux + 1);
  const cN = L(RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3));
  const cR = L(RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12));
  const colNum = RELA_colNumero_(sh);
  const sep = f => f;                                   // o separador certo é escolhido por RELA_setFormulasSeguro_
  const aux = [], num = [];
  for (let r = de; r <= ate; r++) {
    aux.push([sep('=IF(OR(' + cN + r + '<>"",' + cR + r + '<>""),1,0)')]);
    num.push([sep('=IF(' + cA + r + '=0,"",SUBTOTAL(109,INDIRECT("' + cA + ini + ':' + cA + '"&ROW())))')]);
  }
  RELA_setFormulasSeguro_(sh.getRange(de, iAux + 1, aux.length, 1), aux);
  RELA_setFormulasSeguro_(sh.getRange(de, colNum, num.length, 1), num);
  sh.getRange(de, colNum, num.length, 1).setHorizontalAlignment('center');
}

/**
 * Primeira linha do rodapé: DALI PARA BAIXO A AUTOMAÇÃO NÃO MEXE.
 * Vale o primeiro sinal que aparecer: "CHEFE DO PCAN" (mesmo com letra faltando), "SOMA:",
 * "DESPACHANTE:" ou "TOTAL DE PAX". Assim, um texto estragado no rodapé não o transforma em passageiro.
 */
function RELA_linhaRodape_(sh) {
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  const area = sh.getRange(ini, 1, sh.getMaxRows() - ini + 1, Math.min(14, sh.getMaxColumns()));
  let menor = 0;
  ['HEFE\\s+DO\\s+(PCAN|POSTO)', '^\\s*SOMA\\s*:?\\s*$', '^\\s*DESPACHANTE\\s*(:|$)', '^\\s*TOTAL\\s+DE\\s+PAX'].forEach(t => {
    const f = area.createTextFinder(t).useRegularExpression(true).matchCase(false).findNext();
    if (f && (!menor || f.getRow() < menor)) menor = f.getRow();
  });
  return menor || sh.getLastRow() + 1;
}












/**
 * Relações de voos de HOJE em diante, do voo mais próximo para o mais distante (ids):
 * as criadas pela automação + qualquer planilha do Drive com nome "RELA ... dd.mm.aa ..."
 * (ex.: feitas pelo painel ou à mão a partir do modelo).
 */
function RELA_idsRelacoesAtivas_() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const lim = hoje.getTime();
  const porId = {};
  const props = PropertiesService.getScriptProperties().getProperties();
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
    try {
      const info = JSON.parse(props[k]);
      if (!info.inicio || info.inicio >= lim) porId[info.planilhaId] = info.inicio || 0;
    } catch (e) {}
  });
  try {
    const it = DriveApp.searchFiles('title contains "RELA" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false');
    while (it.hasNext()) {
      const f = it.next();
      const m = f.getName().match(/^RELA\s.*?(\d{2})\.(\d{2})\.(\d{2})/i);
      if (!m || f.getId() === RELA_config_().MODELO_ID) continue;
      const dt = new Date(2000 + +m[3], +m[2] - 1, +m[1]).getTime();
      if (dt >= lim && !(f.getId() in porId)) porId[f.getId()] = dt;
    }
  } catch (e) { console.warn('Busca no Drive: ' + e.message); }
  return Object.keys(porId).sort((x, y) => porId[x] - porId[y]);
}





// ===================================================================
// SÓ AGE QUANDO ALGO MUDA (sem varredura de tempo em tempo)
// ===================================================================

/**
 * GATILHO DA AGENDA: o Google avisa que algo mudou. Com a Google Calendar API, o script pergunta
 * QUAIS eventos mudaram desde a última vez e trata só esses.
 * (Se a API não estiver ligada, faz a passada completa, que só altera o que mudou.)
 */
function RELA_aoMudarAgenda() {
  if (RELA_desligado_()) return;
  const lock = TRAVA_rela_() /* [v2] */;
  // [v2] trava ocupada (painel gravando): anota; a vigia do Drive tenta de novo em até 5 minutos
  if (!lock.tryLock(30000)) { PropertiesService.getScriptProperties().setProperty('RELA_agenda_pend', '1'); return; }
  try {
    PropertiesService.getScriptProperties().deleteProperty('RELA_agenda_pend');
    if (typeof Calendar === 'undefined') {
      console.warn('Google Calendar API não está ligada (Serviços > + > Google Calendar API). Usando a passada completa.');
      lock.releaseLock();
      return RELA_processar();
    }
    const cal = RELA_obterAgenda_();
    const store = PropertiesService.getScriptProperties();
    let token = store.getProperty('agenda_sync');
    if (!token) { RELA_iniciarSyncAgenda_(); return; }

    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const fim = hoje.getTime() + RELA_config_().DIAS_A_FRENTE * 864e5;
    const mudados = {};
    let pagina = null, novo = null;
    do {
      let r;
      try {
        const op = { syncToken: token, maxResults: 250, showDeleted: true };
        if (pagina) op.pageToken = pagina;
        r = Calendar.Events.list(cal.getId(), op);
      } catch (e) {
        if (/410|sync token|invalid/i.test(e.message)) {         // token vencido: recomeça a partir de agora
          console.warn('Ponto de sincronia da agenda vencido; reiniciado.');
          RELA_iniciarSyncAgenda_();
          return;
        }
        throw e;
      }
      (r.items || []).forEach(it => { if (it.status !== 'cancelled' && it.iCalUID) mudados[it.iCalUID] = it; });
      pagina = r.nextPageToken;
      novo = r.nextSyncToken || novo;
    } while (pagina);

    Object.keys(mudados).forEach(uid => {
      try {
        const ev = cal.getEventById(uid);
        if (!ev) return;
        const t = ev.getStartTime().getTime();
        if (t < hoje.getTime() || t > fim) return;                  // só voos de hoje em diante
        RELA_processarEvento_(ev);
      } catch (e) { console.warn('Evento ' + uid + ': ' + e.message); }
    });
    if (novo) store.setProperty('agenda_sync', novo);
    if (Object.keys(mudados).length) RELA_sincronizarGatilhosRelas_();
    RELA_limpezaDiaria_();
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}


/** Marca o "ponto de sincronia" da agenda (a partir de agora, só mudanças novas). Não altera nenhuma relação. */
function RELA_iniciarSyncAgenda_() {
  const cal = RELA_obterAgenda_();
  let pagina = null, token = null;
  do {
    const op = { maxResults: 2500, showDeleted: true };
    if (pagina) op.pageToken = pagina;
    const r = Calendar.Events.list(cal.getId(), op);
    pagina = r.nextPageToken;
    token = r.nextSyncToken || token;
  } while (pagina);
  if (token) PropertiesService.getScriptProperties().setProperty('agenda_sync', token);
}


/**
 * VIGIA DO DRIVE (a cada 1 minuto): com a Drive API, pergunta "o que mudou no Drive desde a última vez?".
 * Se nada mudou, termina na hora. Se uma relação foi para a lixeira ou foi excluída, tira o link do evento.
 * NÃO abre e NÃO escreve em nenhuma planilha.
 */
function RELA_vigiaDrive() {
  try { PLAN_limparAbasImpressao_(); } catch (e) { console.warn('Abas de impressão: ' + e.message); }   // [v2] some depois de 15 min
  if (RELA_desligado_()) return;
  if (PropertiesService.getScriptProperties().getProperty('RELA_agenda_pend') === '1') {   // [v2] agenda que ficou pendente
    try { RELA_aoMudarAgenda(); } catch (e) { console.warn('Agenda pendente: ' + e.message); }
  }
  const lock = TRAVA_rela_() /* [v2] */;
  if (!lock.tryLock(1000)) return;
  try {
    if (typeof Drive === 'undefined') { console.warn('Drive API não está ligada (Serviços > + > Drive API).'); return; }
    const store = PropertiesService.getScriptProperties();
    let token = store.getProperty('drive_tok');
    if (!token) { store.setProperty('drive_tok', Drive.Changes.getStartPageToken().startPageToken); return; }

    const sumiram = new Set();
    const editadas = new Set();
    let novo = null;
    while (token) {
      const r = RELA_listarMudancasDrive_(token);
      (r.changes || []).forEach(ch => {
        if (ch.removed || (ch.file && ch.file.trashed)) sumiram.add(ch.fileId);
        else if (ch.file && /^RELA\s/i.test(ch.file.name || '') && ch.fileId !== RELA_config_().MODELO_ID && !RELA_vooPassado_(ch.file.name) &&
                 (!ch.file.mimeType || ch.file.mimeType === 'application/vnd.google-apps.spreadsheet')) editadas.add(ch.fileId);
      });
      if (r.newStartPageToken) novo = r.newStartPageToken;
      token = r.nextPageToken;
    }
    if (sumiram.size) {
      const props = store.getProperties();
      let cal = null;
      Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => {
        let info; try { info = JSON.parse(props[k]); } catch (e) { return; }
        if (!info || !sumiram.has(info.planilhaId)) return;
        cal = cal || RELA_obterAgenda_();
        const ev = cal.getEventById(k.substring(3));
        if (ev) { RELA_removerMarcaDoEvento_(ev); console.log('RELAÇÃO APAGADA - link removido do evento: ' + ev.getTitle()); }
        store.deleteProperty(k);
      });
    }
    // [v2] relação editada (mesmo sem gatilho de edição ainda): o painel lê na próxima rodada
    editadas.forEach(id => { try { PLAN_marcarAlterada_(id, true); } catch (e) {} });
    // [v2] uma vez por dia: os gatilhos de edição passam das relações de voos que já passaram para as próximas
    const hojeG = Utilities.formatDate(new Date(), RELA_config_().FUSO, 'yyyy-MM-dd');
    if (store.getProperty('RELA_gatilhos_dia') !== hojeG) {
      store.setProperty('RELA_gatilhos_dia', hojeG);
      try { RELA_sincronizarGatilhosRelas_(); } catch (e) { console.warn('Gatilhos das relações: ' + e.message); }
    }
    if (editadas.size) { try { RELA_ligarNasEditadas_(editadas); } catch (e) { console.warn('Automação nas relações em uso: ' + e.message); } }
    if (novo) store.setProperty('drive_tok', novo);
  } finally {
    lock.releaseLock();
  }
}


/** Lista de mudanças do Drive (Drive API v3; aceita também a forma antiga v2). */
function RELA_listarMudancasDrive_(token) {
  try {
    return Drive.Changes.list(token, { pageSize: 200, includeRemoved: true,
      fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,file(trashed,name,mimeType))' });
  } catch (e) {
    const r = Drive.Changes.list({ pageToken: token, maxResults: 200, includeDeleted: true });   // v2
    return { nextPageToken: r.nextPageToken, newStartPageToken: r.newStartPageToken,
             changes: (r.items || []).map(it => ({ fileId: it.fileId, removed: it.deleted,
                                                  file: it.file ? { trashed: it.file.labels && it.file.labels.trashed, name: it.file.title, mimeType: it.file.mimeType } : null })) };
  }
}


/** Limpeza das anotações, no máximo uma vez por dia (chamada quando a agenda muda). */
function RELA_limpezaDiaria_() {
  const store = PropertiesService.getScriptProperties();
  const hoje = Utilities.formatDate(new Date(), RELA_config_().FUSO, 'yyyy-MM-dd');
  if (store.getProperty('ultima_limpeza') === hoje) return;
  try { RELA_limparPropriedades_(RELA_idsRelacoesAtivas_()); } catch (e) { console.warn('Limpeza: ' + e.message); }
  store.setProperty('ultima_limpeza', hoje);
}


/** Destino mudou na agenda (ex.: SBCG -> SBGR): troca o DEST só nas linhas que estavam com o destino antigo. */
function RELA_trocarDestino_(sh, rotaAntiga, rotaNova) {
  const ult = t => (String(t || '').split('-').pop() || '').trim();
  const antigo = ult(rotaAntiga), novo = ult(rotaNova);
  if (!antigo || !novo || antigo === novo) return;
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS, rod = RELA_linhaRodape_(sh);
  if (rod - 1 < ini) return;
  const colDest = RELA_colCabecalho_(sh, /^\s*DEST(INO)?\s*:?\s*$/i, 7);
  const rg = sh.getRange(ini, colDest, rod - ini, 1);
  const v = rg.getDisplayValues();
  let n = 0;
  v.forEach((l, i) => { if (String(l[0]).trim() === antigo && RELA_gravarSeIgual_(rg.getCell(i + 1, 1), l[0], novo)) n++; });
  console.log('DEST trocado de ' + antigo + ' para ' + novo + ' em ' + n + ' linha(s).');
}


/**
 * PAX OFRAG mudou na agenda: deixa a relação com a mesma quantidade de linhas "PAX OFRAG".
 *  - Aumentou: preenche as primeiras linhas vazias (PRIORIDADE 2, PAX OFRAG, SERVIÇO); se faltar linha,
 *    insere as que faltam já formatadas (junção, cinza/branco de A até N, numeração).
 *  - Diminuiu: limpa as linhas PAX OFRAG SEM NOME, de baixo para cima. Linha com nome nunca é mexida;
 *    se não der para chegar ao número, deixa um aviso no evento.
 */
function RELA_ajustarPax_(sh, alvo, ev) {
  const cfg = RELA_config_();
  const ini = cfg.LINHA_INICIO_PASSAGEIROS;
  let rod = RELA_linhaRodape_(sh);
  if (rod - 1 < ini) return;
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colResp = RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12);
  const colMot  = RELA_colCabecalho_(sh, /^\s*MOTIVO\s*$/i, 13);
  const colPri  = RELA_colCabecalho_(sh, /^\s*PRIORIDADE\s*$/i, 8);
  const ler = () => {
    const n = rod - ini;
    return {
      nome: sh.getRange(ini, colNome, n, 1).getDisplayValues().map(l => String(l[0]).trim()),
      resp: sh.getRange(ini, colResp, n, 1).getDisplayValues().map(l => String(l[0]).trim().toUpperCase()),
      mot:  sh.getRange(ini, colMot,  n, 1).getDisplayValues().map(l => String(l[0]).trim())
    };
  };
  let L = ler();
  const ehPax = i => L.resp[i] === String(cfg.PAX_RESPONSAVEL).toUpperCase();
  const atual = L.resp.filter((x, i) => ehPax(i)).length;
  let aviso = '';

  if (alvo > atual) {
    let falta = alvo - atual;
    let vazias = [];
    L.nome.forEach((x, i) => { if (!x && !L.resp[i] && !L.mot[i]) vazias.push(ini + i); });
    if (vazias.length < falta) {                                      // não cabe: insere linhas dentro da lista
      const add = falta - vazias.length, ultima = rod - 1;
      sh.insertRowsAfter(ultima - 1, add);
      const modelo = sh.getRange(ultima - 1, 1, 1, sh.getMaxColumns());
      const novas = sh.getRange(ultima, 1, add, sh.getMaxColumns());
      modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      modelo.copyTo(novas, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
      rod += add;
      RELA_juntarLinhas_(sh, ultima, ultima + add - 1);
      RELA_numeracaoQueFalta_(sh, ini, rod - 1);
      RELA_coresLinhasNovas_(sh, ultima, ultima + add - 1);
      L = ler(); vazias = [];
      L.nome.forEach((x, i) => { if (!x && !L.resp[i] && !L.mot[i]) vazias.push(ini + i); });
    }
    vazias.slice(0, falta).forEach(r => {
      const p = sh.getRange(r, colPri), re = sh.getRange(r, colResp), mo = sh.getRange(r, colMot);
      if (RELA_gravarSeIgual_(re, '', cfg.PAX_RESPONSAVEL)) {
        re.setHorizontalAlignment('center');
        RELA_gravarSeIgual_(mo, '', cfg.PAX_MOTIVO); mo.setHorizontalAlignment('center');
        if (!String(p.getDisplayValue()).trim()) { p.setValue(cfg.PAX_PRIORIDADE); p.setHorizontalAlignment('center'); }
        falta--;
      }
    });
    console.log('PAX OFRAG aumentado para ' + alvo + '.');
  } else if (alvo < atual) {
    let sobra = atual - alvo;
    for (let i = L.nome.length - 1; i >= 0 && sobra > 0; i--) {
      if (!ehPax(i) || L.nome[i]) continue;                           // só linha PAX OFRAG SEM nome
      const r = ini + i;
      const re = sh.getRange(r, colResp), mo = sh.getRange(r, colMot), p = sh.getRange(r, colPri);
      if (!RELA_gravarSeIgual_(re, sh.getRange(r, colResp).getDisplayValue(), '')) continue;
      if (String(mo.getDisplayValue()).trim().toUpperCase() === String(cfg.PAX_MOTIVO).toUpperCase()) mo.clearContent();
      if (String(p.getDisplayValue()).trim() === String(cfg.PAX_PRIORIDADE)) p.clearContent();
      sobra--;
    }
    if (sobra > 0) aviso = '⚠ PAX OFRAG: agenda ' + alvo + ', relação ' + (alvo + sobra) + ' (linhas com nome) — ajustar manualmente';
    console.log('PAX OFRAG reduzido para ' + alvo + (sobra ? ' (faltou tirar ' + sobra + ' com nome)' : '') + '.');
  }
  RELA_avisoNoEvento_(ev, aviso);
}


/** Cinza/branco de A até N só nas linhas novas que o script inseriu (da coluna O em diante, sem cor). */
function RELA_coresLinhasNovas_(sh, de, ate) {
  const cfg = RELA_config_(), ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const nA = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns());
  const foto = RELA_lerFoto_(sh);
  const cinza = (foto && foto.cz) || '#d9d9d9';
  const cores = [];
  for (let r = de; r <= ate; r++) cores.push(Array(nA).fill((r - ini) % 2 === 0 ? cinza : '#ffffff'));
  sh.getRange(de, 1, ate - de + 1, nA).setBackgrounds(cores);
  const resto = sh.getMaxColumns() - nA;
  if (resto > 0) sh.getRange(de, nA + 1, ate - de + 1, resto).setBackground(null);
  try { RELA_fotoCores_(sh); } catch (e) {}
}


/** Põe (ou tira) uma linha de aviso "⚠ PAX OFRAG ..." na descrição do evento. Só grava se mudou. */
function RELA_avisoNoEvento_(ev, aviso) {
  try {
    const desc = ev.getDescription() || '';
    let nova = desc.replace(/(\n|<br>)?⚠ PAX OFRAG:[^\n<]*/g, '');
    if (aviso) nova = nova.replace(/\s+$/, '') + '\n' + aviso;
    if (nova !== desc) ev.setDescription(nova);
  } catch (e) { console.warn('Aviso no evento: ' + e.message); }
}


// ===================================================================
// CORES: a colagem não estraga a cor da lista
// O script guarda uma "foto" das cores de A até N. Quando nomes são colados e a colagem troca a cor,
// a cor que estava antes volta (cinza/branco ou a cor pintada à mão). Fora isso, o script não mexe em cor.
// ===================================================================

function RELA_chaveFoto_(sh) { return 'cor_' + sh.getParent().getId(); }

/** Tira a foto das cores da lista (A..N). */
function RELA_fotoCores_(sh, cinza) {
  const cfg = RELA_config_(), ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const rod = RELA_linhaRodape_(sh), qtd = rod - ini;
  if (qtd < 1) return;
  const nA = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns());
  const bg = sh.getRange(ini, 1, qtd, nA).getBackgrounds();
  const pal = [], idx = {};
  const cod = c => (c in idx) ? idx[c] : (idx[c] = pal.push(c) - 1);
  const linhas = bg.map(l => l.map(cod).join('.'));
  const props = PropertiesService.getScriptProperties();
  const velho = RELA_lerFoto_(sh);
  const foto = { ini: ini, p: pal, l: linhas, cz: cinza || (velho && velho.cz) || RELA_cinzaProvavel_(bg) };
  const txt = JSON.stringify(foto);
  if (txt.length < 9000) props.setProperty(RELA_chaveFoto_(sh), txt);
}

function RELA_lerFoto_(sh) {
  const t = PropertiesService.getScriptProperties().getProperty(RELA_chaveFoto_(sh));
  return t ? JSON.parse(t) : null;
}

/** Cinza da alternância: a cor (não branca) que mais aparece na lista. */
function RELA_cinzaProvavel_(bg) {
  const n = {};
  bg.forEach(l => l.forEach(c => { if (c && !/^#?f{6}$/i.test(c.replace('#', ''))) n[c] = (n[c] || 0) + 1; }));
  const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return k || '#d9d9d9';
}

/**
 * Depois de uma colagem nas linhas de..ate: as células de A..N que mudaram de cor voltam à cor da foto.
 * Linha que não estava na foto (nova) recebe cinza/branco pela posição. Depois, atualiza a foto.
 */
function RELA_devolverCores_(sh, de, ate, c1, c2) {
  const cfg = RELA_config_(), ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const nA = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns());
  const cA = Math.max(1, c1), cB = Math.min(nA, c2);
  if (cB < cA || ate < de) return;
  let foto = RELA_lerFoto_(sh);
  const cinza = (foto && foto.cz) || '#d9d9d9';
  // sem foto, ou a lista mudou de tamanho sem o script ver (ex.: linhas inseridas pelo painel): não devolve nada
  if (!foto || foto.l.length !== RELA_linhaRodape_(sh) - ini) { RELA_fotoCores_(sh); return; }
  const rg = sh.getRange(de, cA, ate - de + 1, cB - cA + 1);
  const atual = rg.getBackgrounds();
  let mudou = false;
  const certo = atual.map((l, i) => l.map((cor, j) => {
    const r = de + i, c = cA + j;
    let esperado;
    const lf = foto && foto.l[r - foto.ini];
    if (lf !== undefined && r >= foto.ini) esperado = foto.p[Number(lf.split('.')[c - 1])];
    else esperado = (r - ini) % 2 === 0 ? cinza : '#ffffff';
    if (esperado && esperado !== cor) { mudou = true; return esperado; }
    return cor;
  }));
  if (mudou) rg.setBackgrounds(certo);
  RELA_fotoCores_(sh);
}


// ===================================================================
// AUTOMAÇÃO DENTRO DA RELAÇÃO (leve: só mexe no que foi editado)
// ===================================================================

/** Caixinha na R1: marcada = ligada. Se ainda não existir, cria (marcada) com o texto em S1. */
function RELA_garantirInterruptor_(sh) {
  const cfg = RELA_config_();
  const cel = sh.getRange(cfg.CEL_INTERRUPTOR);
  if (cel.getDataValidation() && cel.getDataValidation().getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX) {
    try { PLAN_garantirCaixaImpressao_(sh); } catch (e) {}
    return;
  }
  cel.insertCheckboxes().setValue(true);
  sh.getRange(cfg.CEL_INTERRUPTOR_TEXTO).setValue('AUTOMAÇÃO').setFontWeight('bold');
  try { PLAN_garantirCaixaImpressao_(sh); } catch (e) {}           // [v2] caixinha IMPRIMIR NA ANTIGUIDADE (R2)
}

/** true se a automação está ligada nesta relação (caixinha R1 marcada, ou ainda sem caixinha). */
/** Voo anterior a ONTEM (data no nome da relação): a automação não altera mais essa relação. */
function RELA_vooPassado_(nome) {
  const k = String(nome || '').match(/(\d{2})\.(\d{2})\.(\d{2})\b/);
  if (!k) return false;
  return '20' + k[3] + '-' + k[2] + '-' + k[1] < Utilities.formatDate(new Date(Date.now() - 864e5), RELA_config_().FUSO, 'yyyy-MM-dd');
}

function RELA_automacaoLigada_(sh) {
  if (RELA_vooPassado_(sh.getParent().getName())) return false;        // voo anterior a ontem: relação congelada
  if (!RELA_dataPermitida_(sh.getParent().getName())) return false;   // voo antes da DATA_INICIO: nunca mexe
  const cel = sh.getRange(RELA_config_().CEL_INTERRUPTOR);
  const v = cel.getValue();
  const dv = cel.getDataValidation();
  const ehCaixa = dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX;
  if (!ehCaixa) return true;          // relação antiga, sem caixinha: segue ligada (o script não cria nem marca a caixinha aqui)
  return v === true;
}


/** CRIAÇÃO: sombreamento cinza/branco alternado de A até N; da coluna O em diante sem cor; nome juntado (C+D+E). */
function RELA_formatoInicial_(sh) {
  const cfg = RELA_config_();
  const ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const rod = RELA_linhaRodape_(sh);
  const qtd = rod - ini;
  if (qtd < 1) return;
  const nA = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns());
  let cinza = sh.getRange(ini, 3).getBackground();                       // cinza do modelo
  if (!cinza || /^#?f{6}$/i.test(cinza.replace('#', ''))) cinza = '#d9d9d9';
  const cores = [];
  for (let i = 0; i < qtd; i++) cores.push(Array(nA).fill(i % 2 === 0 ? cinza : '#ffffff'));
  sh.getRange(ini, 1, qtd, nA).setBackgrounds(cores);
  const resto = sh.getMaxColumns() - nA;
  if (resto > 0) sh.getRange(ini, nA + 1, qtd, resto).setBackground(null);
  try { RELA_fotoCores_(sh, cinza); } catch (e) { console.warn('Foto das cores: ' + e.message); }
  RELA_juntarLinhas_(sh, ini, rod - 1);
}



/**
 * Padrão de junção (mesclagem de células) de uma linha da lista, lido da planilha MODELO
 * (ex.: Nº A:B, NOME C:E, MOTIVO M:N). Guardado nas propriedades do script (rápido).
 * Para reler do modelo: execute RELA_instalar.
 */
function RELA_spansModelo_(forcar) {
  const props = PropertiesService.getScriptProperties();
  const salvo = props.getProperty('RELA_spans');
  if (salvo && !forcar) {
    const sp = JSON.parse(salvo);
    if (sp.length) return sp;
    const cache = CacheService.getScriptCache();                    // [v2] padrão vazio (migração/cópia ruim): relê o modelo
    if (cache.get('RELA_spans_tentou')) return sp;
    try { cache.put('RELA_spans_tentou', '1', 21600); } catch (e) {}
    try { return RELA_spansModelo_(true); } catch (e) { console.warn('Padrão de junção do modelo: ' + e.message); return sp; }
  }
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  const modelo = SpreadsheetApp.openById(RELA_config_().MODELO_ID);
  const aba = modelo.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || modelo.getSheets()[0];
  const spans = aba.getRange(ini + 1, 1, 1, Math.min(26, aba.getMaxColumns())).getMergedRanges()
    .filter(m => m.getNumRows() === 1 && m.getNumColumns() > 1)
    .map(m => [m.getColumn(), m.getNumColumns()])
    .sort((x, y) => x[0] - y[0]);
  props.setProperty('RELA_spans', JSON.stringify(spans));
  console.log('Padrão de junção do modelo: ' + spans.map(([c, n]) => RELA_letra_(c) + ':' + RELA_letra_(c + n - 1)).join(', '));
  return spans;
}


/**
 * Junta as células das linhas de..ate no padrão do modelo (Nº, NOME, MOTIVO...), SÓ onde faltar.
 * Se o conteúdo estiver numa célula que não é a primeira do grupo, ele é levado para a primeira antes
 * de juntar (nada se perde). Não mexe em cor.
 */
function RELA_juntarLinhas_(sh, de, ate) {
  if (ate < de) return;
  const spans = RELA_spansModelo_();
  if (!spans.length) return;
  const ultimaCol = Math.max.apply(null, spans.map(([c, n]) => c + n - 1));
  const certo = new Set(spans.map(([c, n]) => c + ':' + n));
  const porLinha = {};
  sh.getRange(de, 1, ate - de + 1, ultimaCol).getMergedRanges().forEach(m => {
    if (m.getNumRows() !== 1) return;
    (porLinha[m.getRow()] = porLinha[m.getRow()] || []).push(m);
  });
  for (let r = de; r <= ate; r++) {
    const atuais = porLinha[r] || [];
    const tem = new Set(atuais.map(m => m.getColumn() + ':' + m.getNumColumns()));
    if (spans.every(([c, n]) => tem.has(c + ':' + n))) continue;            // linha já certa: não mexe
    // desfaz só as junções ERRADAS desta linha (inteiras, para não dar erro de junção parcial)
    atuais.forEach(m => { if (!certo.has(m.getColumn() + ':' + m.getNumColumns())) { try { m.breakApart(); } catch (e) {} } });
    spans.forEach(([c, n]) => {
      if (tem.has(c + ':' + n)) return;
      try {
        const rg = sh.getRange(r, c, 1, n);
        const fo = rg.getFormulas()[0], va = rg.getValues()[0];
        if (!fo[0] && va[0] === '') {                                 // conteúdo fora da 1ª célula? leva para a 1ª
          let k = fo.findIndex((f, i) => i > 0 && f);
          if (k < 0) k = va.findIndex((v, i) => i > 0 && v !== '');
          if (k > 0) {
            if (fo[k]) rg.getCell(1, 1).setFormula(fo[k]); else rg.getCell(1, 1).setValue(va[k]);
            rg.getCell(1, k + 1).clearContent();
          }
        }
        rg.merge();
      } catch (e) { console.warn('Juntar ' + RELA_letra_(c) + r + ': ' + e.message); }
    });
  }
}


/** Grava só se a célula ainda estiver como foi lida (não grava por cima de quem acabou de digitar). */
function RELA_gravarSeIgual_(cel, lidoAntes, novo) {
  if (String(cel.getDisplayValue()) !== String(lidoAntes)) return false;
  cel.setValue(novo);
  return true;
}


/**
 * GATILHO DE EDIÇÃO (digitar/colar). Só trabalha nas linhas e colunas editadas:
 *  - NOME: caixa alta, junção do nome (se faltar), CPF das autoridades, DEST, Nº (se a fórmula sumiu);
 *  - RESPONSÁVEL e MOTIVO: caixa alta.
 * Nada de cor. Nada de conferir a lista inteira.
 */
function RELA_aoEditar(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getSheetId() !== RELA_config_().ABA_GID) return;
  try { PLAN_marcarAlterada_(sh.getParent().getId()); } catch (err) {}   // [v2] o painel lê esta relação na próxima rodada
  if (RELA_desligado_()) return;
  // [v2] caixinha IMPRIMIR NA ANTIGUIDADE (R2): monta a aba temporária de impressão (a lista não é mexida)
  if (e.range.getRow() <= 2 && e.range.getLastRow() >= 2 && e.range.getColumn() <= 18 && e.range.getLastColumn() >= 18) {
    if (PLAN_pedidoImpressao_(sh)) { try { PLAN_gerarAbaImpressao_(sh.getParent(), sh); } catch (err) { console.warn('Impressão: ' + err.message); } }
    return;
  }
  if (!RELA_automacaoLigada_(sh)) return;

  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  const de0 = Math.max(ini, e.range.getRow());
  const lin = e.range.getLastRow();
  if (lin < ini || e.range.getNumRows() > 300) return;
  const rod = RELA_linhaRodape_(sh);
  const de = de0, ate = Math.min(rod - 1, lin);
  if (ate < de) return;
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  const dentro = c => c >= c1 && c <= c2;
  const passo = (nome, fn) => { try { fn(); } catch (err) { console.warn('Edição/' + nome + ': ' + err.message); } };

  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colResp = RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12);
  const colMot  = RELA_colCabecalho_(sh, /^\s*MOTIVO\s*$/i, 13);

  // caixa alta só nas células editadas das 3 colunas
  [colNome, colResp, colMot].filter(dentro).forEach(c => passo('maiusculas', () => {
    const rg = sh.getRange(de, c, ate - de + 1, 1);
    const v = rg.getDisplayValues(), f = rg.getFormulas();
    v.forEach((l, i) => {
      const t = String(l[0]);
      if (!t || f[i][0] || t === t.toUpperCase()) return;
      RELA_gravarSeIgual_(rg.getCell(i + 1, 1), t, t.toUpperCase());
    });
  }));

  if (dentro(colNome) || dentro(colMot)) passo('juntar', () => RELA_juntarLinhas_(sh, de, ate));
  passo('centralizar', () => RELA_centralizar_(sh, de, ate, c1, c2));
  if (c1 <= RELA_config_().COL_FIM_SOMBRA) passo('cores', () => RELA_realinharCores_(sh));   // cinza/branco na sequência (outras cores ficam)
  if (dentro(colNome)) {
    passo('cpf',     () => RELA_preencherCpf_(sh, null, de, ate));
    passo('destino', () => RELA_ajustarDestino_(sh, de, ate));
    passo('numero',  () => RELA_numeracaoQueFalta_(sh, de, ate));
    passo('repetidos', () => PLAN_avisarRepetidos_(sh, PLAN_repetidosNaRelacao_(sh), de, ate));   // [v2] sem depender do painel
  }
}


/**
 * GATILHO DE MUDANÇA: linha inserida -> cinza/branco na sequência, centraliza, junta e põe o Nº onde faltar.
 * Linha apagada -> cinza/branco na sequência. Cor pintada à mão: não faz nada.
 */
function RELA_aoMudar(e) {
  if (!e) return;
  if (e.changeType !== 'EDIT' && e.changeType !== 'FORMAT') { try { PLAN_marcarAlterada_(e.source.getId()); } catch (err) {} }   // [v2]
  if (RELA_desligado_() || !['INSERT_ROW', 'REMOVE_ROW'].includes(e.changeType)) return;
  const sh = e.source.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
  if (!sh || !RELA_automacaoLigada_(sh)) return;
  if (e.changeType === 'INSERT_ROW') {
    const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
    const rod = RELA_linhaRodape_(sh);
    if (rod - 1 >= ini) {
      try { RELA_realinharCores_(sh); } catch (err) { console.warn('Linha nova/cores: ' + err.message); }
      try { RELA_centralizar_(sh, ini, rod - 1, 1, RELA_config_().COL_FIM_SOMBRA); } catch (err) { console.warn('Linha nova/centralizar: ' + err.message); }
      try { RELA_juntarLinhas_(sh, ini, rod - 1); } catch (err) { console.warn('Linha nova/juntar: ' + err.message); }
      try { RELA_numeracaoQueFalta_(sh, ini, rod - 1); } catch (err) { console.warn('Linha nova/numero: ' + err.message); }
    }
  }
  if (e.changeType === 'REMOVE_ROW') {
    try { RELA_realinharCores_(sh); } catch (err) { console.warn('Linha apagada/cores: ' + err.message); }
  }
  try { PLAN_repetidosNaRelacao_(sh); } catch (err) { console.warn('Nome repetido: ' + err.message); }   // [v2] linha apagada/inserida
}


/**
 * CPF das autoridades nas linhas de..ate. Só escreve se a célula CPF estiver VAZIA ou com um CPF
 * que o próprio script colocou. CPF digitado à mão nunca é mexido. Relê antes de gravar.
 */
function RELA_preencherCpf_(sh, lista, de, ate, soPreencher) {
  lista = lista || RELA_listaAutoridadesCache_();
  if (!lista) return;
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colCpf  = RELA_colCabecalho_(sh, /^\s*CPF\s*:?\s*$/i, 6);
  const qtd = ate - de + 1;
  const nomes = sh.getRange(de, colNome, qtd, 1).getDisplayValues();
  const rg = sh.getRange(de, colCpf, qtd, 1);
  const atuais = rg.getDisplayValues();
  const daLista = new Set(lista.map(l => l[1]));
  for (let i = 0; i < qtd; i++) {
    const nome = String(nomes[i][0]).trim();
    const atual = String(atuais[i][0]).trim();
    if (atual !== '' && !daLista.has(atual)) continue;                // CPF digitado à mão: não mexe
    const cpf = nome ? RELA_cpfDoNome_(nome, lista) : '';
    const cel = rg.getCell(i + 1, 1);
    if (cpf && cpf !== atual) { cel.setNumberFormat('@'); RELA_gravarSeIgual_(cel, atuais[i][0], cpf); }
    else if (!nome && atual && !soPreencher) RELA_gravarSeIgual_(cel, atuais[i][0], '');   // nome apagado: tira o CPF automático
  }
}


/** DEST nas linhas de..ate: nome novo e DEST vazio -> destino da ROTA; nome apagado -> limpa o DEST. Relê antes de gravar. */
function RELA_ajustarDestino_(sh, de, ate, soPreencher) {
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colDest = RELA_colCabecalho_(sh, /^\s*DEST(INO)?\s*:?\s*$/i, 7);
  let destino = '';
  try { destino = (RELA_celulaValor_(sh, 'ROTA').getDisplayValue().split('-').pop() || '').trim(); } catch (e) {}
  const qtd = ate - de + 1;
  const nomes = sh.getRange(de, colNome, qtd, 1).getDisplayValues();
  const rg = sh.getRange(de, colDest, qtd, 1);
  const dest = rg.getDisplayValues();
  for (let i = 0; i < qtd; i++) {
    const temNome = String(nomes[i][0]).trim() !== '';
    const d = String(dest[i][0]).trim();
    const cel = rg.getCell(i + 1, 1);
    if (temNome && !d && destino) { if (RELA_gravarSeIgual_(cel, dest[i][0], destino)) cel.setHorizontalAlignment('center'); }
    else if (!temNome && d && !soPreencher) RELA_gravarSeIgual_(cel, dest[i][0], '');
  }
}


/**
 * Gatilhos de cada relação: RELA_aoEditar (digitar/colar) + RELA_aoMudar (linha inserida).
 * O Google permite no máximo 20 gatilhos por script: ficam ligadas 8 relações — primeiro as de voo de HOJE
 * (embarque, nunca saem), depois as próximas que estão sendo preenchidas agora (editadas nas últimas 72 h),
 * depois as de voo mais próximo e, se sobrar vaga, as de voo que já passou e foram editadas nas últimas 72 h.
 */
function RELA_sincronizarGatilhosRelas_() {
  // [v2] cria os gatilhos mesmo com a chave geral desligada: eles mesmos conferem a chave antes de agir
  const MAX_RELAS = 8;
  const ativos = [];
  const proximas = RELA_idsRelacoesAtivas_();                 // de hoje em diante, voo mais próximo primeiro
  // voos de HOJE (embarque) nunca perdem a automação; depois as que estão sendo preenchidas; depois as mais próximas
  const hojeTxt = Utilities.formatDate(new Date(), RELA_config_().FUSO, 'dd.MM.yy');
  const deHoje = proximas.slice(0, MAX_RELAS).filter(id => { try { return DriveApp.getFileById(id).getName().includes(' ' + hojeTxt + ' '); } catch (e) { return false; } });
  // [v2] relações de voo que já passou só ficam com gatilho se sobrar vaga (o acabamento delas também é feito pela sincronização)
  const futuras = new Set(proximas), emUso = RELA_relacoesEmUso_();
  const ordem = [...new Set(deHoje.concat(emUso.filter(id => futuras.has(id)), proximas, emUso))];
  for (const id of ordem) {
    if (ativos.length >= MAX_RELAS) break;
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed() && RELA_dataPermitida_(f.getName()) && !RELA_vooPassado_(f.getName())) ativos.push(id); } catch (e) {}
  }
  const quer = new Set(ativos);
  ScriptApp.getProjectTriggers()
    .filter(t => ['RELA_aoEditar', 'RELA_aoMudar'].includes(t.getHandlerFunction()) && !quer.has(t.getTriggerSourceId()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  const atuais = ScriptApp.getProjectTriggers();
  const tem = (fn, id) => atuais.some(t => t.getHandlerFunction() === fn && t.getTriggerSourceId() === id);
  ativos.forEach(id => {
    try {
      if (!tem('RELA_aoEditar', id)) ScriptApp.newTrigger('RELA_aoEditar').forSpreadsheet(id).onEdit().create();
      if (!tem('RELA_aoMudar', id))  ScriptApp.newTrigger('RELA_aoMudar').forSpreadsheet(id).onChange().create();
    } catch (e) { console.warn('Gatilho da relação ' + id + ': ' + e.message); }
  });
}


/**
 * true se a relação/voo é de DATA_INICIO em diante. Aceita uma data ou o nome do arquivo
 * ("RELA C-97 BR-GL 04.12.26 AS 10H00"). Nome sem data = não mexe.
 */
function RELA_dataPermitida_(x) {
  const [d, m, a] = String(RELA_config_().DATA_INICIO || '').split('/').map(Number);
  if (!d) return true;
  const limite = new Date(a, m - 1, d).getTime();
  if (x instanceof Date) return x.getTime() >= limite;
  const k = String(x || '').match(/(\d{2})\.(\d{2})\.(\d{2})\b/);
  if (!k) return false;
  return new Date(2000 + Number(k[3]), Number(k[2]) - 1, Number(k[1])).getTime() >= limite;
}

/** [v2] Interruptor geral = CHAVE GERAL da automação (00_COMUM.gs), que vale para a agenda E para o painel. */
function RELA_desligado_() { return AUTOMACAO_desligada_(); }

/**
 * [v2] DESLIGAR TUDO = desliga a CHAVE GERAL: agenda e painel param de alterar as relações na hora.
 * Não apaga mais os gatilhos (eles rodam, veem a chave desligada e saem sem fazer nada).
 * Para religar: AUTOMACAO_religar (ou o botão no painel).
 */
function RELA_desligarTudo() { AUTOMACAO_desligar(); }

/**
 * Cores da lista (A até N): linha 11 cinza, 12 branca, 13 cinza... até a última linha antes do rodapé.
 * Só troca célula que está CINZA ou BRANCA fora da sequência. Célula de outra cor (amarelo, verde,
 * vermelho...) nunca é mexida. Não mexe em nenhum dado. Não usa "foto": nunca volta uma cor antiga.
 */
function RELA_realinharCores_(sh) {
  const cfg = RELA_config_(), ini = cfg.LINHA_INICIO_PASSAGEIROS;
  const rod = RELA_linhaRodape_(sh), qtd = rod - ini;
  if (qtd < 1) return;
  const nA = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns());
  const rg = sh.getRange(ini, 1, qtd, nA);
  const bg = rg.getBackgrounds();
  const rgb = c => { const m = String(c || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); return m ? [1, 2, 3].map(i => parseInt(m[i], 16)) : null; };
  const neutra = c => { const v = rgb(c); return !c || (v && Math.max(...v) - Math.min(...v) <= 8); };   // branco ou cinza
  const branco = c => { const v = rgb(c); return !c || (v && Math.min(...v) >= 250); };
  // o cinza da sequência: o do modelo (guardado na criação) ou o cinza que mais aparece na lista
  const foto = RELA_lerFoto_(sh);
  let cinza = foto && foto.cz && neutra(foto.cz) && !branco(foto.cz) ? String(foto.cz).toLowerCase() : '';
  if (!cinza) {
    const n = {};
    bg.forEach(l => l.forEach(c => { if (neutra(c) && !branco(c)) n[String(c).toLowerCase()] = (n[String(c).toLowerCase()] || 0) + 1; }));
    cinza = Object.keys(n).sort((x, y) => n[y] - n[x])[0] || '#d9d9d9';
  }
  // [v2] grava SÓ as células fora da sequência, em trechos contínuos da mesma linha
  //      (antes regravava a lista inteira e podia desfazer uma cor que alguém acabou de pintar)
  const trechos = [];
  bg.forEach((l, i) => {
    const certo = i % 2 === 0 ? cinza : '#ffffff';
    let j0 = -1;
    for (let j = 0; j <= l.length; j++) {
      const precisa = j < l.length && neutra(l[j]) && String(l[j]).toLowerCase() !== certo;   // cor pintada à mão: fica
      if (precisa && j0 < 0) j0 = j;
      if (!precisa && j0 >= 0) { trechos.push([i, j0, j - j0, certo]); j0 = -1; }
    }
  });
  if (!trechos.length) return;
  if (trechos.length > 60) {                       // muita coisa fora (ex.: várias linhas inseridas): uma gravação só
    rg.setBackgrounds(bg.map((l, i) => l.map(c => neutra(c) ? (i % 2 === 0 ? cinza : '#ffffff') : c)));
    return;
  }
  trechos.forEach(([i, j, n, cor]) => sh.getRange(ini + i, 1 + j, 1, n).setBackground(cor));
}

/**
 * MANUTENÇÃO (rodar uma vez): põe cinza/branco na sequência nas relações de hoje em diante
 * (a partir da DATA_INICIO, com a caixinha AUTOMAÇÃO marcada). Outras cores ficam. Não mexe em dados.
 */
function RELA_refazerCores() {
  if (RELA_desligado_()) return;
  RELA_idsRelacoesAtivas_().forEach(id => {
    try {
      const f = DriveApp.getFileById(id);
      if (f.isTrashed()) return;
      const sh = SpreadsheetApp.open(f).getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
      if (!sh || !RELA_automacaoLigada_(sh)) return;
      RELA_realinharCores_(sh);
      console.log('Cores em sequência: ' + f.getName());
    } catch (e) { console.warn(id + ': ' + e.message); }
  });
}

/**
 * Centraliza Nº, CPF, DEST, PRIORIDADE, PESO PAX E BAGAGEM, Nº BAGAGEM, RESPONSÁVEL e MOTIVO
 * (colunas A até N, menos o NOME DO PASSAGEIRO) nas linhas de..ate, só dentro das colunas c1..c2.
 * Só grava onde ainda não está centralizado. Não mexe em dados.
 */
function RELA_centralizar_(sh, de, ate, c1, c2) {
  const cfg = RELA_config_(), ini = cfg.LINHA_INICIO_PASSAGEIROS;
  de = Math.max(de, ini);
  if (ate < de) return;
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const sp = RELA_spansModelo_().find(([c, n]) => colNome >= c && colNome < c + n) || [colNome, 1];
  const fim = Math.min(cfg.COL_FIM_SOMBRA, sh.getMaxColumns(), c2);
  const trechos = [];
  for (let c = Math.max(1, c1); c <= fim; c++) {
    if (c >= sp[0] && c < sp[0] + sp[1]) continue;                          // NOME: não mexe
    const u = trechos[trechos.length - 1];
    if (u && u[1] === c - 1) u[1] = c; else trechos.push([c, c]);
  }
  trechos.forEach(([a, b]) => {
    const rg = sh.getRange(de, a, ate - de + 1, b - a + 1);
    if (rg.getHorizontalAlignments().some(l => l.some(x => x !== 'center'))) rg.setHorizontalAlignment('center');
  });
}


/**
 * Relações editadas nas últimas 72 h, da mais recente para a mais antiga
 * (anotadas pela vigia do Drive). Inclui relação de voo que já passou.
 */
function RELA_relacoesEmUso_() {
  let mapa = {};
  try { mapa = JSON.parse(PropertiesService.getScriptProperties().getProperty('RELA_em_uso') || '{}'); } catch (e) {}
  const lim = Date.now() - 72 * 3600e3;
  return Object.keys(mapa).filter(id => mapa[id] >= lim).sort((a, b) => mapa[b] - mapa[a]);
}

/**
 * Chamado pela vigia do Drive quando relações foram editadas: anota o horário e,
 * se alguma ainda não tem a automação de edição ligada, liga (no lugar da menos usada)
 * e trata as linhas que já foram digitadas antes de ligar.
 */
function RELA_ligarNasEditadas_(editadas) {
  const store = PropertiesService.getScriptProperties();
  let mapa = {};
  try { mapa = JSON.parse(store.getProperty('RELA_em_uso') || '{}'); } catch (e) {}
  const agora = Date.now(), lim = agora - 72 * 3600e3;
  editadas.forEach(id => { mapa[id] = agora; });
  Object.keys(mapa).forEach(id => { if (mapa[id] < lim) delete mapa[id]; });
  const ordem = Object.keys(mapa).sort((a, b) => mapa[b] - mapa[a]).slice(0, 30);
  const enxuto = {}; ordem.forEach(id => { enxuto[id] = mapa[id]; });
  store.setProperty('RELA_em_uso', JSON.stringify(enxuto));

  const comGatilho = () => new Set(ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'RELA_aoEditar').map(t => t.getTriggerSourceId()));
  const antes = comGatilho();
  if ([...editadas].every(id => antes.has(id))) return;          // todas já estão com a automação ligada
  RELA_sincronizarGatilhosRelas_();
  const depois = comGatilho();
  editadas.forEach(id => {
    if (antes.has(id) || !depois.has(id)) return;
    try { RELA_tratarLinhasJaDigitadas_(id); } catch (e) { console.warn('Linhas já digitadas: ' + e.message); }
  });
}

/**
 * Relação que acabou de ganhar a automação: trata SÓ as linhas com nome que ficaram sem
 * tratamento (nome/responsável/motivo em minúsculas, DEST ou CPF vazio). Mesmos passos de
 * quando se digita o nome: caixa alta, junção, CPF, DEST e número. Não mexe em cores.
 * Relê cada célula antes de gravar (não grava por cima do que alguém digitar).
 */
function RELA_tratarLinhasJaDigitadas_(id) {
  const ss = SpreadsheetApp.openById(id);
  const sh = ss.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
  if (!sh || !RELA_automacaoLigada_(sh)) return;
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS, rod = RELA_linhaRodape_(sh);
  if (rod - 1 < ini) return;
  const qtd = rod - ini;
  const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
  const colResp = RELA_colCabecalho_(sh, /^\s*RESPONS.*INSCRI/i, 12);
  const colMot  = RELA_colCabecalho_(sh, /^\s*MOTIVO\s*$/i, 13);
  const colCpf  = RELA_colCabecalho_(sh, /^\s*CPF\s*:?\s*$/i, 6);
  const colDest = RELA_colCabecalho_(sh, /^\s*DEST(INO)?\s*:?\s*$/i, 7);
  const ler = c => sh.getRange(ini, c, qtd, 1).getDisplayValues().map(l => String(l[0]).trim());
  const nome = ler(colNome), resp = ler(colResp), mot = ler(colMot), cpf = ler(colCpf), dest = ler(colDest);
  const minusc = t => t !== '' && t !== t.toUpperCase();
  const passo = (n, fn) => { try { fn(); } catch (err) { console.warn('Linhas já digitadas/' + n + ': ' + err.message); } };
  let feitas = 0;
  for (let i = 0; i < qtd; i++) {
    if (!nome[i]) continue;
    if (!(minusc(nome[i]) || minusc(resp[i]) || minusc(mot[i]) || !dest[i] || !cpf[i])) continue;
    const r = ini + i;
    [colNome, colResp, colMot].forEach(c => passo('maiusculas', () => {
      const cel = sh.getRange(r, c), t = String(cel.getDisplayValue());
      if (t && !cel.getFormula() && t !== t.toUpperCase()) RELA_gravarSeIgual_(cel, t, t.toUpperCase());
    }));
    passo('juntar',  () => RELA_juntarLinhas_(sh, r, r));
    passo('cpf',     () => RELA_preencherCpf_(sh, null, r, r));
    passo('destino', () => RELA_ajustarDestino_(sh, r, r));
    passo('numero',  () => RELA_numeracaoQueFalta_(sh, r, r));
    feitas++;
  }
  console.log('Automação ligada em ' + ss.getName() + (feitas ? ' — ' + feitas + ' linha(s) já digitada(s) tratada(s)' : ''));
}


/**
 * MANUTENÇÃO (rodar uma vez): nas relações de hoje em diante,
 *  - põe "CHEFE DO PCAN" e "DESPACHANTE" alinhados à ESQUERDA;
 *  - tira do rodapé a fórmula da numeração que tenha ido parar lá por engano;
 *  - cria a caixinha AUTOMAÇÃO (R1) onde ainda não existir.
 */
function RELA_corrigirRodape() {
  if (RELA_desligado_()) return;
  const modelo = SpreadsheetApp.openById(RELA_config_().MODELO_ID);
  const abaM = modelo.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || modelo.getSheets()[0];
  const rodM = RELA_linhaRodape_(abaM);
  RELA_idsRelacoesAtivas_().forEach(id => {
    try {
      const f = DriveApp.getFileById(id);
      if (f.isTrashed()) return;
      const sh = SpreadsheetApp.open(f).getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID);
      if (!sh) return;
      if (!RELA_automacaoLigada_(sh)) { console.log('AUTOMAÇÃO DESLIGADA, pulada: ' + f.getName()); return; }
      const rod = RELA_linhaRodape_(sh);
      for (let k = 0; k < 2; k++) {
        const r = rod + k, n = sh.getMaxColumns();
        const fo = sh.getRange(r, 1, 1, n).getFormulas()[0];
        fo.forEach((fx, i) => {
          if (!fx || !/SUBTOTAL\(109|^=IF\(OR\(/i.test(fx)) return;
          const cel = sh.getRange(r, i + 1);
          if (i + 1 > abaM.getMaxColumns()) cel.clearContent();
          else cel.setValue(abaM.getRange(rodM + k, i + 1).getDisplayValue());
        });
        ['CHEFE DO PCAN', 'DESPACHANTE'].forEach(t => {
          const achado = sh.getRange(r, 1, 1, Math.min(14, n)).createTextFinder(t).matchCase(false).findNext();
          if (achado) achado.setHorizontalAlignment('left');
        });
      }
      RELA_garantirInterruptor_(sh);
      console.log('Rodapé e caixinha conferidos: ' + f.getName());
    } catch (e) { console.warn(id + ': ' + e.message); }
  });
}


/** MANUTENÇÃO: coloca a caixinha AUTOMAÇÃO (R1) também na planilha modelo "FAZER CÓPIA". */
function RELA_interruptorNoModelo() {
  const modelo = SpreadsheetApp.openById(RELA_config_().MODELO_ID);
  const aba = modelo.getSheets().find(x => x.getSheetId() === RELA_config_().ABA_GID) || modelo.getSheets()[0];
  RELA_garantirInterruptor_(aba);
  console.log('Caixinha colocada no modelo.');
}

/**
 * MANUTENÇÃO (só mostra, não apaga nada): lista no registro as relações com nome repetido
 * (ex.: a mesma missão criada várias vezes) e indica qual é a que está ligada ao evento da agenda.
 */
function RELA_listarDuplicadas() {
  const ligadas = new Set();
  const props = PropertiesService.getScriptProperties().getProperties();
  Object.keys(props).filter(k => k.startsWith('ev_')).forEach(k => { try { ligadas.add(JSON.parse(props[k]).planilhaId); } catch (e) {} });
  const porNome = {};
  const it = DriveApp.searchFiles('title contains "RELA" and mimeType = "application/vnd.google-apps.spreadsheet" and trashed = false');
  while (it.hasNext()) { const f = it.next(); (porNome[f.getName()] = porNome[f.getName()] || []).push(f); }
  Object.keys(porNome).filter(n => porNome[n].length > 1).forEach(n => {
    console.log('REPETIDA (' + porNome[n].length + 'x): ' + n);
    porNome[n].sort((a, b) => a.getDateCreated() - b.getDateCreated()).forEach(f =>
      console.log('   ' + (ligadas.has(f.getId()) ? '[LIGADA À AGENDA] ' : '[sobra]           ') +
                  Utilities.formatDate(f.getDateCreated(), RELA_config_().FUSO, 'dd/MM HH:mm') + '  ' + f.getUrl()));
  });
}


/** Compatibilidade com versões anteriores. */
function RELA_garantirGatilhoEdicao_(ssId) { RELA_sincronizarGatilhosRelas_(); }
function RELA_limparGatilhosEdicao_() { RELA_sincronizarGatilhosRelas_(); }
function RELA_ligarCpfNasRelacoes() { RELA_sincronizarGatilhosRelas_(); }






/**
 * Recoloca a fórmula do Nº só nas linhas em que ela sumiu (ex.: colagem por cima).
 * [v2] Relação sem numeração automática (sem a coluna AUX_NUM, ex.: copiada do modelo à mão): se uma linha com
 * nome está sem número, liga a numeração automática na relação (só a coluna Nº e a coluna oculta AUX_NUM).
 */
function RELA_numeracaoQueFalta_(sh, de, ate) {
  const colNum = RELA_colNumero_(sh);
  const rg = sh.getRange(de, colNum, ate - de + 1, 1);
  const fo = rg.getFormulas(), dv = rg.getDisplayValues();
  const ini = RELA_config_().LINHA_INICIO_PASSAGEIROS;
  if (sh.getRange(ini - 1, 1, 1, sh.getMaxColumns()).getDisplayValues()[0].indexOf('AUX_NUM') < 0) {
    const colNome = RELA_colCabecalho_(sh, /^\s*NOME DO PASSAGEIRO\s*$/i, 3);
    const nomes = sh.getRange(de, colNome, ate - de + 1, 1).getDisplayValues();
    if (nomes.some((l, k) => String(l[0]).trim() && !fo[k][0] && !String(dv[k][0]).trim())) {
      RELA_numeracaoAutomatica_(sh);
      console.log('Numeração automática ligada em ' + sh.getParent().getName());
    }
    return;
  }
  const ruim = k => !fo[k][0] || /^#/.test(String(dv[k][0]));      // sem fórmula ou mostrando #ERRO!
  let i = 0;
  while (i < fo.length) {
    if (!ruim(i)) { i++; continue; }
    let j = i; while (j + 1 < fo.length && ruim(j + 1)) j++;
    RELA_recolocarNumeracao_(sh, de + i, de + j);
    i = j + 1;
  }
}




/**
 * ATALHOS com os nomes antigos: se o menu de funções do Apps Script ainda estiver
 * mostrando "instalarRelacao" ou "processarAgenda", eles agora funcionam também.
 */
function instalarRelacao() { RELA_instalar(); }
function processarAgenda() { RELA_processar(); }   // passada manual completa


/** Mostra no registro os gatilhos instalados (para conferir se a automação está ligada). */
function RELA_verGatilhos() {
  const g = ScriptApp.getProjectTriggers();
  if (!g.length) console.log('NENHUM gatilho instalado. Rode INSTALAR_TUDO.');
  g.forEach(t => {
    let alvo = '';
    if (String(t.getTriggerSource()) === 'SPREADSHEETS') { try { alvo = ' | ' + DriveApp.getFileById(t.getTriggerSourceId()).getName(); } catch (e) { alvo = ' | (arquivo sem acesso)'; } }
    console.log(t.getHandlerFunction() + ' | ' + t.getEventType() + ' | ' + t.getTriggerSource() + alvo);
  });
  console.log('Total: ' + g.length + ' de 20 permitidos. Chave geral: ' + (AUTOMACAO_desligada_() ? 'DESLIGADA' : 'LIGADA'));   // [v2]
}