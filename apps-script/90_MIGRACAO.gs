/**
 * PCAN-BR · 90_MIGRACAO.gs  —  traz para este projeto as anotações do projeto antigo da agenda.
 * ---------------------------------------------------------------------------
 * Ordem (detalhes no LEIA-ME.md):
 *   1) no projeto ANTIGO da agenda: MIGRAR_exportarRela  (arquivo EXPORTAR_NO_PROJETO_ANTIGO.gs)
 *   2) aqui: MIGRAR_importarRela
 *   3) aqui: INSTALAR_TUDO
 * Por segurança, a importação deixa a CHAVE GERAL DESLIGADA. Confira tudo e religue com AUTOMACAO_religar
 * (ou pelo botão do painel). Com ela desligada o check-in no painel funciona normalmente.
 * Pode rodar de novo sem problema (só regrava as mesmas anotações).
 */
function MIGRAR_importarRela() {
  const nome = 'PCAN-BR migração RELA.json';
  const it = DriveApp.getFilesByName(nome);
  let f = null;
  while (it.hasNext()) { const x = it.next(); if (!x.isTrashed() && (!f || x.getDateCreated() > f.getDateCreated())) f = x; }
  if (!f) throw new Error('Arquivo "' + nome + '" não encontrado no Drive. Rode antes MIGRAR_exportarRela no projeto antigo da agenda (com a mesma conta).');
  const pacote = JSON.parse(f.getBlob().getDataAsString());
  const dados = pacote.dados || {};
  const store = PropertiesService.getScriptProperties();
  const gravar = {};
  let ev = 0, cor = 0;
  Object.keys(dados).forEach(k => {
    if (k === 'RELA_DESLIGADO') return;                     // vira a chave geral (abaixo)
    if (k.indexOf('ev_') === 0) ev++;
    if (k.indexOf('cor_') === 0) cor++;
    gravar[k] = String(dados[k]);
  });
  store.setProperties(gravar, false);                        // false = não apaga as outras anotações do projeto
  // anotação da versão anterior do painel que não é mais usada
  ['PAINEL_ver'].forEach(k => store.deleteProperty(k));
  AUTOMACAO_definir_(false);                                 // começa DESLIGADA, por segurança
  console.log('Importado de "' + nome + '" (' + pacote.criado + '): ' + ev + ' evento(s), ' + cor + ' foto(s) de cores.');
  console.log('A CHAVE GERAL ficou DESLIGADA. Próximos passos: INSTALAR_TUDO, depois confira e rode AUTOMACAO_religar.');
}

/** Só mostra (não altera nada): quantas anotações de cada tipo este projeto tem. */
function MIGRAR_conferir() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const cont = {};
  Object.keys(props).forEach(k => { const t = (k.match(/^([a-zA-Z]+_)/) || [, k])[1]; cont[t] = (cont[t] || 0) + 1; });
  Object.keys(cont).sort().forEach(t => console.log(t + ': ' + cont[t]));
  console.log('Chave geral: ' + (AUTOMACAO_desligada_() ? 'DESLIGADA' : 'LIGADA') + ' | Banco: ' + (props.DB_ID ? 'ok' : 'ainda não criado') +
              ' | Chave de acesso do painel: ' + (props.PAINEL_CHAVE ? 'definida' : 'NÃO definida (rode PAINEL_definirChave)'));
}
