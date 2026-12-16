/**
 * PCAN-BR · EXPORTAR_NO_PROJETO_ANTIGO.gs
 * ---------------------------------------------------------------------------
 * ESTE ARQUIVO VAI NO PROJETO ANTIGO DA AGENDA (o projeto onde está o script "RELA" hoje),
 * NÃO no projeto do painel.
 *
 * O que ele faz (rode UMA vez: selecione MIGRAR_exportarRela e clique em Executar):
 *   1) salva no Google Drive um arquivo "PCAN-BR migração RELA.json" com as anotações da agenda
 *      (qual evento é dono de qual relação, cores, padrão de junção...);
 *   2) apaga SÓ os gatilhos da RELA deste projeto (agenda, vigia, relações). Gatilhos de outros scripts
 *      (ex.: impressora de etiquetas) NÃO são mexidos;
 *   3) trava a RELA deste projeto (RELA_DESLIGADO = 1), para ninguém rodar a versão antiga por engano.
 * Nada é apagado das planilhas nem da agenda.
 *
 * Depois disso, no projeto do painel, rode MIGRAR_importarRela (arquivo 90_MIGRACAO.gs).
 * Para desfazer (voltar a usar o projeto antigo): rode RELA_instalar neste projeto.
 */
function MIGRAR_exportarRela() {
  const store = PropertiesService.getScriptProperties();
  const props = store.getProperties();
  const fixas = ['RELA_spans', 'RELA_em_uso', 'ultima_limpeza', 'RELA_DESLIGADO'];
  const dados = {};
  Object.keys(props).forEach(k => {
    if (k.indexOf('ev_') === 0 || k.indexOf('cor_') === 0 || fixas.indexOf(k) >= 0) dados[k] = props[k];
  });
  const pacote = { versao: 1, criado: new Date().toISOString(), dados: dados };
  const nome = 'PCAN-BR migração RELA.json';
  const velhos = DriveApp.getFilesByName(nome);
  while (velhos.hasNext()) velhos.next().setTrashed(true);
  const f = DriveApp.createFile(nome, JSON.stringify(pacote), 'application/json');
  console.log('Arquivo salvo no Drive: ' + nome + ' (' + Object.keys(dados).length + ' anotação(ões)). ID: ' + f.getId());

  const nomes = ['RELA_processar', 'processarAgenda', 'RELA_verificarLixeira', 'RELA_aoMudarAgenda', 'RELA_vigiaDrive', 'RELA_aoEditar', 'RELA_aoMudar'];
  let n = 0;
  ScriptApp.getProjectTriggers().filter(t => nomes.indexOf(t.getHandlerFunction()) >= 0).forEach(t => { ScriptApp.deleteTrigger(t); n++; });
  store.setProperty('RELA_DESLIGADO', '1');
  console.log(n + ' gatilho(s) da RELA apagado(s) neste projeto. Os outros gatilhos ficaram:');
  ScriptApp.getProjectTriggers().forEach(t => console.log('   ' + t.getHandlerFunction()));
  console.log('PRÓXIMO PASSO: no projeto do painel, rode MIGRAR_importarRela.');
}
