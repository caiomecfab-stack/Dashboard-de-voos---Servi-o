/**
 * PCAN-BR · PROJETO ÚNICO  —  00_COMUM.gs
 * ---------------------------------------------------------------------------
 * Este projeto junta, num só lugar, o PAINEL (Web App) e a AUTOMAÇÃO DA AGENDA (RELA).
 * Arquivos (cole todos no MESMO projeto "PCAN-BR Painel", na ordem):
 *   00_COMUM.gs            configuração, travas, chave geral, funções de nome/CPF/chamada
 *   10_BANCO.gs            banco do painel: número de sequência, gravação campo a campo
 *   20_PAINEL_WEBAPP.gs    entradas do Web App (doGet/doPost), importação de relações
 *   30_PAINEL_PLANILHA.gs  painel ⇄ relação: linha fixa, só a célula que mudou
 *   40_RELA_AGENDA.gs      Google Agenda -> relação (*CRIAR*, *EXCLUIR*, CPF, DEST, Nº...)
 *   90_MIGRACAO.gs         traz as anotações do projeto antigo (uma vez só)
 *
 * REGRAS QUE VALEM PARA TODO O PROJETO
 *  1. O sistema NUNCA move nem reordena linhas da relação.
 *  2. O sistema só grava uma célula se ela ainda estiver como foi lida (não grava por cima de quem digita).
 *  3. O que a pessoa digita na planilha vale: o sistema não reescreve nome, posto, peso...
 *  4. Uma só chave geral: AUTOMACAO_desligar() / AUTOMACAO_religar() (ou o botão no painel, aba ☁ Planilhas).
 *     Desligada: NENHUMA relação é alterada (nem pela agenda, nem pelo painel). O check-in no painel continua.
 *     Caixinha R1 desmarcada numa relação: aquela relação não é alterada por nada.
 *  5. Duas travas:
 *       TRAVA DO BANCO  (curta: gravar check-in)  ............ LockService.getScriptLock()
 *       TRAVA DAS PLANILHAS (longa: escrever nas relações) .... LockService.getUserLock()
 *     Ordem obrigatória quando as duas são usadas: primeiro a das planilhas, depois a do banco.
 *     Por isso o check-in NUNCA espera a planilha.
 *  IMPORTANTE: instale tudo (PAINEL_instalar e RELA_instalar) e implante o Web App com a MESMA conta.
 */

// ======================= CONFIGURAÇÃO ÚNICA =======================
function CFG_() {
  if (CFG_.c) return CFG_.c;
  CFG_.c = {
    // Relação de passageiros
    MODELO_ID: '1ShSC2Ze4AZnbsXNII5U27w2am3Num0FtxZjoKc0J-z0', // planilha "FAZER CÓPIA MODELO RELA"
    ABA_GID: 1990625847,                // aba da relação de passageiros
    PASTA_DESTINO_ID: '',               // vazio = mesma pasta do modelo (ou Meu Drive)
    FUSO: 'America/Sao_Paulo',
    LINHA_INICIO_PASSAGEIROS: 11,       // 1ª linha de passageiro
    DATA_INICIO: '04/12/2026',          // relação com voo ANTES desta data nunca é mexida (por nada)

    // Agenda
    AGENDA_NOME: 'INSCRIÇÃO CAN-BR',
    DIAS_A_FRENTE: 60,

    // CHAMADA: horas antes da DECOLAGEM, por aeronave
    CHAMADA_HORAS: { 'C-95': 1, 'C-97': 1.5, 'C-98': 1, 'C-99': 2, 'C-105': 2, 'KC-30': 3, 'KC-390': 3 },
    CHAMADA_PADRAO: 2,

    // CPF automático das autoridades
    AUTORIDADES_ID: '1mKyo4YQHdAWWX_KXOvGhRveaftvn4I7wLR58kU1-MdY',
    AUTORIDADES_ABA: 'Página1',
    AUTORIDADES_COL_NOME: 'A',
    AUTORIDADES_COL_CPF: 'H',
    AUTORIDADES_COL_GUERRA: 'F',
    AUTORIDADES_LINHA_CABECALHO: 6,

    // Aparência da relação (agenda)
    COL_FIM_SOMBRA: 14,                 // cinza/branco de A até N
    COL_FIM_LISTAS: 16,
    CEL_INTERRUPTOR: 'R1',              // caixinha: marcada = automação ligada nesta relação
    CEL_INTERRUPTOR_TEXTO: 'S1',

    // PAX OFRAG (agenda)
    PAX_ATIVO: true,
    PAX_RESPONSAVEL: 'PAX OFRAG',
    PAX_MOTIVO: 'SERVIÇO',
    PAX_PRIORIDADE: 2,

    // E-mails da agenda
    NOTIFICAR_CRIACAO: false,
    NOTIFICAR_ALTERACAO: false,
    NOTIFICAR_EXCLUSAO: false,
    EMAILS_EXTRAS: [],

    // Painel: importação de relações feitas direto no Planilhas
    BUSCAR_RELAS_NO_DRIVE: true,
    BUSCA_DIAS: 45,
    MODO_PADRAO: 'marcadas',            // 'marcadas' ou 'todas'
    ATUALIZAR_DIAS_ATRAS: 2,
    INTERVALO_MIN: 15,                  // gatilho de reserva (quando nenhum painel está aberto)
    VIGIA_MIN: 5,                 // vigia do Drive (agenda) a cada X minutos (1, 5, 10, 15 ou 30)

    // Painel ⇄ planilha
    CHECAR_SEG: 6,                      // de quantos em quantos segundos as relações de ontem/hoje/amanhã são conferidas
    DIAS_A_CONFERIR: 7,                 // relações dos próximos X dias também são conferidas (a cada LONGE_SEG segundos)
    LONGE_SEG: 30,
    NOME_ESTAVEL_SEG: 20,               // nome digitado na planilha só vira passageiro depois de ficar igual por X segundos
    LIMITE_SUMICO: 0.3,                 // se mais de 30% dos passageiros "sumirem" de uma vez, nada é excluído (proteção)
    JORNAL_MAX: 20000,                  // linhas guardadas no jornal de mudanças do banco
    LOGS_DIAS: 90                       // histórico mantido no banco (o resto vai para a aba logs_arquivo)
  };
  return CFG_.c;
}
// Nomes antigos (os arquivos da RELA e do painel continuam chamando estes)
function RELA_config_() { return CFG_(); }
function PAINEL_config_() { return CFG_(); }


// ======================= TRAVAS =======================
/** Trava curta do banco (check-in). Ninguém escreve em planilha de relação segurando esta trava. */
function TRAVA_banco_() { return LockService.getScriptLock(); }
/** Trava longa das relações (agenda e painel escrevendo nas planilhas). */
function TRAVA_rela_() { return LockService.getUserLock(); }


// ======================= CHAVE GERAL DA AUTOMAÇÃO =======================
function AUTOMACAO_desligada_() {
  const c = CacheService.getScriptCache().get('AUT_OFF');
  if (c !== null) return c === '1';
  const p = PropertiesService.getScriptProperties();
  const off = p.getProperty('AUTOMACAO_DESLIGADA') === '1' || p.getProperty('RELA_DESLIGADO') === '1';
  try { CacheService.getScriptCache().put('AUT_OFF', off ? '1' : '0', 20); } catch (e) {}
  return off;
}
function AUTOMACAO_definir_(ligada) {
  const p = PropertiesService.getScriptProperties();
  if (ligada) {
    p.deleteProperty('AUTOMACAO_DESLIGADA'); p.deleteProperty('RELA_DESLIGADO');
    try { RELA_sincronizarGatilhosRelas_(); } catch (e) { console.warn('Gatilhos das relações: ' + e.message); }   // numeração, CPF, DEST... nas relações
  }
  else p.setProperty('AUTOMACAO_DESLIGADA', '1');
  try { CacheService.getScriptCache().put('AUT_OFF', ligada ? '0' : '1', 20); } catch (e) {}
  console.log(ligada ? 'AUTOMAÇÃO LIGADA.' : 'AUTOMAÇÃO DESLIGADA: nenhuma relação será alterada (agenda e painel). O check-in no painel continua.');
  return !ligada;
}
/** Execute para DESLIGAR toda a automação das planilhas (agenda e painel). */
function AUTOMACAO_desligar() { AUTOMACAO_definir_(false); }
/** Execute para RELIGAR. */
function AUTOMACAO_religar() { AUTOMACAO_definir_(true); }
function AUTOMACAO_status() { console.log(AUTOMACAO_desligada_() ? 'DESLIGADA' : 'LIGADA'); }


// ======================= FUNÇÕES COMPARTILHADAS =======================
/** Antecedência da chamada: "12:00" com C-97 -> "10:30". */
function COMUM_chamada_(modelo, dec) {
  const cfg = CFG_(), m = String(dec || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  const h = cfg.CHAMADA_HORAS[COMUM_modelo_(modelo)] ?? cfg.CHAMADA_PADRAO;
  const t = (((Number(m[1]) * 60 + Number(m[2]) - Math.round(h * 60)) % 1440) + 1440) % 1440;
  return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2);
}
function COMUM_modelo_(a) { return String(a || '').toUpperCase().replace(/\s+/g, '').replace(/^(K?C)-?(\d{2,3})$/, '$1-$2'); }

/** Nome do arquivo: "RELA C-97 BR-GL 15.11.26 AS 12H00" (trechos de 2 letras = SBxx). */
function COMUM_titulo_(modelo, trechos, dataIso, dec) {
  const curto = c => /^SB[A-Z]{2}$/.test(c) ? c.slice(2) : c;
  const p = String(dataIso).split('-');
  return 'RELA ' + COMUM_modelo_(modelo) + ' ' + trechos.map(curto).join('-') + ' ' + p[2] + '.' + p[1] + '.' + p[0].slice(2) +
         (dec ? ' AS ' + String(dec).replace(':', 'H') : '');
}

/** Hash curto (para códigos e comparações). */
function COMUM_hash_(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/** Sem acento. */
function COMUM_sa_(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

/** Nome completo padronizado (COM posto): para reconhecer a mesma pessoa sem misturar homônimos de postos diferentes. */
function COMUM_chaveCompleta_(t) {
  return COMUM_sa_(t).toUpperCase().replace(/[º°ª]/g, 'O').replace(/\./g, ' ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** CPF das autoridades: usa a busca da AUTOMAÇÃO DA RELA (nome completo, 2 primeiros nomes, nome de guerra). */
function COMUM_cpfAutoridade_(nome) {
  try {
    const lista = RELA_listaAutoridadesCache_();
    return lista ? RELA_cpfDoNome_(nome, lista) : '';
  } catch (e) { console.warn('CPF autoridade: ' + e.message); return ''; }
}

/** Esta relação pode ser alterada? (chave geral, DATA_INICIO e caixinha R1) */
function COMUM_relacaoLiberada_(ss, sh) {
  if (AUTOMACAO_desligada_()) return false;
  try { return RELA_automacaoLigada_(sh || ss.getSheets().find(x => x.getSheetId() === CFG_().ABA_GID) || ss.getSheets()[0]); }
  catch (e) { return false; }
}

/** Instala tudo de uma vez (painel + agenda). */
function INSTALAR_TUDO() {
  PAINEL_instalar();
  RELA_instalar();
  RELA_verGatilhos();
}
