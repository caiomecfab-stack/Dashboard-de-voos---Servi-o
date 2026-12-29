/**
 * CONTROLE DE EMBARQUE – PCAN-BR
 * Arquivos do projeto: Code.gs (este), Voos.gs (script) e Index (HTML).
 */
const BLOQUEAR_DUPLICADO=true; // true = recusa o mesmo CPF no mesmo voo
const ABA_RESP='Respostas',ABA_VOOS='Voos do dia';
// Aba Respostas: A = caixa EMBARCAR; B..V = dados (ordem fixa; já gravados por voo, prioridade e antiguidade)
const CAB=['NOME','CPF','DESTINO','PRIORIDADE','PESO (KG)','RESPONSÁVEL PELA INSCRIÇÃO','MOTIVO','ORDEM NA LISTA','AERONAVE','DECOLAGEM','TIPO / SOLICITANTE','FORÇA','POSTO','PARENTESCO','SITUAÇÃO','GRUPO (1=FAB/COMAER)','ANTIGUIDADE (ESCALA ÚNICA)','DATA/HORA DA INSCRIÇÃO','STATUS','COMPROVAÇÃO EXIGIDA','COMPROVAÇÃO CONFERIDA'];
const CAB_COMPLETO=['EMBARCAR'].concat(CAB);
const ABA_EMB='Embarcados';

// ===== REGRAS E LISTAS (iguais no servidor e na página) =====
const ORIG='SBBR - BRASÍLIA - DF';
const DEST="SNCW - ALCÂNTARA|SBAT - ALTA FLORESTA - MT|SBAN - ANÁPOLIS - GO|SBAR - ARACAJU-SE|SBAU - ARAÇATUBA - SP|SBBI - BACACHERI (CURITIBA) - PR|SBBQ - BARBACENA - MG|SBBW - BARRA DO GARÇAS - MT|SBAE - BAURU - SP|SBBE - BELÉM - PA|SBBH - BELO HORIZONTE - MG|SBBV - BOA VISTA - RR|SKBO - BOGOTÁ - COLÔMBIA|SN3Y - BOM JESUS DA LAPA - BA|SBBR - BRASÍLIA - DF|SNVS - BREVES - PA|SWKC - CACERES - MT|SBCC - CACHIMBO - MT|KADW - CAMP SPRINGS - EUA|SBKP - CAMPINAS - SP|SBMT - CAMPO DE MARTE - SP|SBAF - CAMPO DOS AFONSOS - RJ|SBCG - CAMPO GRANDE - MS|SBCO - CANOAS - RS|SBCA - CASCAVEL - PR|SBCF - CONFINS - BH|SBCR - CORUMBÁ|SBCY - CUIABÁ - MT|SBCT - CURITIBA - PR|SBEG - EDUARDO GOMES - AM|SDIY - FEIRA DE SANTANA - BA|SBFN - FERNANDO DE NORONHA - PE|SBFL - FLORIANÓPOLIS - SC|SWFR - FORMOSA - GO|SBFZ - FORTALEZA - CE|SBFI - FOZ DO IGUAÇU - PR|SBGP - GAVIÃO PEIXOTO - SP|SBGO - GOIÂNIA - GO|SNGI - GUANAMBI-BA|SBGW - GUARATINGUETÁ - SP|SBGR - GUARULHOS - SP|SBIZ - IMPERATRIZ-MA|SWJW - JATAÍ - GO|SBJI - JI-PARANÁ - RO|SBJP - JOÃO PESSOA - PB|SBJU - JUAZEIRO DO NORTE - CE|SBJF - JUIZ DE FORA - MG|SBLS - LAGOA SANTA - MG|SBLO - LONDRINA|SWNB - LUIS EDUARDO MAGALHÃES - BA|SBMQ - MACAPÁ - AP|SBMO - MACEIÓ - AL|SBMN - MANAUS - AM|SBMA - MARABÁ - PA|SBMK - MONTES CLAROS - MG|SBNT - NATAL - RN|SBNF - NAVEGANTES - SC|SDNM - NOVA MUTUM - MT|SBPJ - PALMAS - TO|SBCJ - PARAUPEBAS - PA|SNPD - PATOS DE MINAS-MG|SBPK - PELOTAS - RS|SBPL - PETROLINA-PE|SNPX - PIRAPORA - MG|SBYS - PIRASSUNUNGA - SP|SBPA - PORTO ALEGRE - RS|SBPS - PORTO SEGURO - BA|SBPV - PORTO VELHO - RO|SBDN - PRESIDENTE PRUDENTE|SBRF - RECIFE - PE|SBRB - RIO BRANCO - AC|SBGL - RIO DE JANEIRO - RJ (GALEÃO)|SBSV - SALVADOR - BA|SBSC - SANTA CRUZ - RJ|SBSM - SANTA MARIA - RS|SBSN - SANTARÉM|SBST - SANTOS -SP|SBRJ - SANTOS DUMONT - RJ|SDSC - SÃO CARLOS - SP|SWFX - SÃO FELIX DO ARAGUAIA - MT|SNFX - SÃO FELIX DO XINGU - PA|SBUA - SÃO GABRIEL DA CACHOEIRA - AM|SBSR - SÃO JOSÉ DO RIO PRETO - SP|SBSJ - SÃO JOSÉ DOS CAMPOS - SP|SBSL - SÃO LUIZ - MA|SNMX - SÃO MATEUS|SBSP - SÃO PAULO - SP|SBES - SÃO PEDRO DA ALDEIA - RJ|SBSI - SINOP - MT|SDCO - SOROCABA - SP|SBTT - TABATINGA - AM|SBTA - TAUBATÉ - SP|SNTF - TEIXEIRA DE FREITAS - BA|SBTE - TERESINA - PI|SBTG - TRÊS LAGOAS - MS|SNAS - TRÊS MARIAS - MG|SBUR - UBERABA-MG|SBUL - URBELÂNDIA - MG|SBVG - VARGINHA - MG|SBVH - VILHENA - RO|SBVT - VITÓRIA - ES|SBVC - VITORIA DA CONQUISTA - BA".split('|');
const PAR="PRÓPRIO|AFILHADA|AFILHADO|AMIGA|AMIGO|AVÓ|AVÔ|CUNHADA|CUNHADO|ENTEADA|ENTEADO|ESPOSA|FILHA|FILHO|GENRO|IRMÃ|IRMÃO|MADRASTA|MÃE|MARIDO|NETA|NETO|NORA|PADRASTRO|PAI|PRIMA|PRIMO|SOBRINHA|SOBRINHO|SOGRA|SOGRO|TIA|TIO|NENHUM".split('|');
const POSTOS={FAB:['MAR AR','TEN BRIG','MAJ BRIG','BRIG','CEL','TC','MAJ','CAP','1T','2T','ASP','SO','1S','2S','3S','CB','SD'],MB:['AE','VA','CA','CMG','CF','CC','CT','1T','2T','GM','SO','1SG','2SG','3SG','CB','MN'],EB:['GEN EX','GEN DIV','GEN BDA','CEL','TC','MAJ','CAP','1º TEN','2º TEN','ASP','ST','1º SGT','2º SGT','3º SGT','CB','SD'],'FORÇAS AUXILIARES':['CEL','TC','MAJ','CAP','TEN','ASP','ST','SGT','CB','SD','NÃO SE APLICA']};
const TIPOS=['CIVIL','MILITAR','DEPENDENTE DE MILITAR','FORÇAS AUXILIARES'];
const C1='SERVIDOR CIVIL DO COMAER',C2='DEPENDENTE DE SERVIDOR CIVIL DO COMAER',C4='DEMAIS CIDADÃOS',CATS_CIVIL=[C1,C2,C4];
const CORPS=['POLÍCIA MILITAR','CORPO DE BOMBEIROS MILITAR','POLÍCIA CIVIL','POLÍCIA FEDERAL','POLÍCIA RODOVIÁRIA FEDERAL','POLÍCIA FERROVIÁRIA FEDERAL','OUTROS AGENTES SEMELHANTES'];
const ORDEM_FORCA={FAB:1,MB:2,EB:3,'FORÇAS AUXILIARES':4,CIVIL:5}; // não é mais usada para ordenar
function forcasDe(t){return t==='MILITAR'?['FAB','MB','EB']:['FAB','MB','EB','FORÇAS AUXILIARES']}
function forcaDe(S){return S.tipo==='CIVIL'?'CIVIL':S.forca}
// Escala ÚNICA de antiguidade: postos equivalentes têm o mesmo número (menor = mais antigo).
const ESCALA={
 FAB:{'MAR AR':1,'TEN BRIG':2,'MAJ BRIG':3,'BRIG':4,'CEL':5,'TC':6,'MAJ':7,'CAP':8,'1T':9,'2T':10,'ASP':11,'SO':12,'1S':13,'2S':14,'3S':15,'CB':16,'SD':17},
 MB:{'AE':2,'VA':3,'CA':4,'CMG':5,'CF':6,'CC':7,'CT':8,'1T':9,'2T':10,'GM':11,'SO':12,'1SG':13,'2SG':14,'3SG':15,'CB':16,'MN':17},
 EB:{'GEN EX':2,'GEN DIV':3,'GEN BDA':4,'CEL':5,'TC':6,'MAJ':7,'CAP':8,'1º TEN':9,'2º TEN':10,'ASP':11,'ST':12,'1º SGT':13,'2º SGT':14,'3º SGT':15,'CB':16,'SD':17},
 // Forças Auxiliares não informam o grau: TEN conta como 2º tenente e SGT como 3º sargento
 'FORÇAS AUXILIARES':{'CEL':5,'TC':6,'MAJ':7,'CAP':8,'TEN':10,'ASP':11,'ST':12,'SGT':15,'CB':16,'SD':17}
};
function antiguidade(S){return (ESCALA[S.forca]||{})[S.posto]||99}
// Desempate dentro da mesma prioridade: 1 = Força Aérea e COMAER, 2 = demais.
// Civil: só a prioridade 13 é "demais cidadãos"; as outras prioridades de civil são de servidor do COMAER e dependentes.
function grupo_(forca,prio){return forca==='FAB'||(forca==='CIVIL'&&Number(prio)!==13)?1:2}
const O=(l,n,f)=>({l:l,n:n,f:f||''});
// f = documento exigido no check-in: saude | serv | comp | sol  (ICA 4-1/2022, item 3.3)
const H=O('INTERNAÇÃO EM ESTABELECIMENTO HOSPITALAR OU ALTA',1,'saude'),V=O('A SERVIÇO',2,'serv'),M=O('CONSULTA OU TRATAMENTO MÉDICO EM OUTRA LOCALIDADE',3,'saude');
const A1=O('ACOMPANHANTE DE ENFERMO (FAMILIAR, MÉDICO E/OU ENFERMEIRO)',1,'saude'),A3=O('ACOMPANHANTE EM CONSULTA OU TRATAMENTO MÉDICO EM OUTRA LOCALIDADE',3,'saude');
const L5=['LUTO','NÚPCIAS','FÉRIAS','DISPENSA DO SERVIÇO'].map(function(x){return O(x,5,'comp')});
// A prioridade 4 (casos especiais, Comandante do PCAN) é manual: edite a coluna PRIORIDADE na planilha.
function base(S){const t=S.tipo,f=S.forca;
 if(t==='CIVIL'){if(S.cat===C1)return[H,V,M,O('DEMAIS MOTIVOS',7)];if(S.cat===C2)return[H,M,O('ACOMPANHANDO O SERVIDOR',7),O('SEM O SERVIDOR',12)];if(S.cat===C4)return[O('DEMAIS MOTIVOS',13)];return[]}
 if(t==='FORÇAS AUXILIARES')return S.cat?[O('A SERVIÇO DENTRO DA ÁREA DE JURISDIÇÃO (SOLICITAÇÃO DO CMT DA OM)',9,'sol'),O('DEMAIS MOTIVOS',11)]:[];
 if(!f||!t)return[];
 if(t==='MILITAR'){
  if(f==='FAB'){if(S.sit==='ATIVA')return[H,V,M].concat(L5,[O('DEMAIS MOTIVOS',6)]);if(S.sit==='VETERANO')return[H,M,O('DEMAIS MOTIVOS',6)];return[]}
  return[O('A SERVIÇO (SOLICITAÇÃO DO CMT DA OM)',8,'sol'),O('DEMAIS MOTIVOS',10)]}
 if(f==='FAB')return[H,M,O('ACOMPANHANDO O MILITAR',6),O('SEM O MILITAR',7)];
 return[O('ACOMPANHANDO O MILITAR',f==='FORÇAS AUXILIARES'?11:10),O('SEM O MILITAR (SEM PRIORIDADE ESPECÍFICA NA ICA)',13)]}
function opcoes(S){const b=base(S);return b.indexOf(H)>=0?b.concat([A1,A3]):b}
function prioridade(S){const c=opcoes(S).find(function(o){return o.l===S.motivo});return c?c.n:null}
function exigencias(S){const o=opcoes(S).find(function(x){return x.l===S.motivo}),a=[];if(!o)return a;
 if(o.f==='saude')a.push('Documento comprobatório emitido por Órgão de Saúde da Aeronáutica');
 if(o.f==='serv')a.push('Ordem de serviço (documento comprobatório de viagem a serviço)');
 if(o.f==='comp')a.push('Documentação que comprove o motivo escolhido ('+S.motivo.toLowerCase()+')');
 if(o.f==='sol')a.push('Solicitação do Comandante da sua OM');
 if(S.tipo==='DEPENDENTE DE MILITAR')a.push('Comprovação de que a dependência permanece em vigor');
 return a}
function cpfValido(c){c=String(c||'').replace(/\D/g,'');if(c.length!==11||/^(\d)\1+$/.test(c))return false;for(let t=9;t<11;t++){let s=0;for(let k=0;k<t;k++)s+=Number(c[k])*(t+1-k);if((s*10)%11%10!==Number(c[t]))return false}return true}
const NOME_OK=/^[A-ZÀ-Ý'.\- ]{3,80}$/;
// responsável: caracteres aceitos e tamanho (a quantidade de nomes é conferida por nomesResp)
const RESP_OK=/^[A-ZÀ-Ý0-9'.º°\- ]{3,60}$/;
// Responsável: aceita o que a pessoa digitar (posto, quadro, nome de guerra...). Sinais estranhos viram espaço e o tamanho é cortado.
function limparResp(x){return String(x||'').replace(/[^A-Za-zÀ-ÿ0-9'.º°\- ]/g,' ').replace(/\s+/g,' ').trim().slice(0,40).trim()}
function erroCampos(S,n){
 if(n===0){const nm=String(S.nome||'').trim(),rs=String(S.resp||'').trim();
  if(!NOME_OK.test(nm)||nm.split(/\s+/).length<2)return 'Informe o nome completo do passageiro.';
  if(!cpfValido(S.cpf))return 'CPF inválido.';
  const p=Number(String(S.peso||'').replace(',','.'));if(!(p>=1&&p<=300))return 'Informe o peso do passageiro em kg.';
  if(limparResp(rs).length<2)return 'Informe o responsável pela inscrição.'}
 if(n===1){const t=S.tipo;
  if(TIPOS.indexOf(t)<0)return 'Escolha o tipo de passageiro.';
  if(t==='CIVIL'){if(CATS_CIVIL.indexOf(S.cat)<0)return 'Escolha a categoria.';if(S.cat===C2&&PAR.indexOf(S.par)<0)return 'Informe o grau de parentesco.'}
  else{
   if(t==='FORÇAS AUXILIARES'){if(CORPS.indexOf(S.cat)<0)return 'Escolha a corporação.'}
   else if(forcasDe(t).indexOf(S.forca)<0)return 'Escolha a força.';
   if((POSTOS[S.forca]||[]).indexOf(S.posto)<0)return 'Escolha o posto/graduação.';
   if(t==='MILITAR'&&S.forca==='FAB'&&['ATIVA','VETERANO'].indexOf(S.sit)<0)return 'Informe se é ativa ou veterano.';
   if(t==='DEPENDENTE DE MILITAR'&&PAR.indexOf(S.par)<0)return 'Informe o grau de parentesco.'}
  if(prioridade(S)===null)return 'Escolha o motivo da viagem.'}
 return ''}

// ===== SERVIDOR =====
function doGet(e){
  if(e&&e.parameter&&e.parameter.tela==='espera')return telaEspera_(e);   // lista de espera em aba separada (ESPERA.gs)
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('PCAN-BR – Inscrição').addMetaTag('viewport','width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function onOpen(){SpreadsheetApp.getUi().createMenu('Embarque').addItem('Configurar planilha','configurarPlanilha').addItem('Excluir inscrição selecionada','excluirSelecionada').addItem('Reordenar inscrições (voo, prioridade e antiguidade)','reordenarInscricoes').addItem('Ativar o EMBARCAR (executar 1 vez)','instalarGatilhos').addToUi()}

function configurarPlanilha(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  const pega=n=>ss.getSheetByName(n)||ss.insertSheet(n);
  const vo=pega(ABA_VOOS),r=pega(ABA_RESP);
  const cab=(s,arr)=>{s.getRange(1,1,1,arr.length).setValues([arr]).setFontWeight('bold').setBackground('#185FA5').setFontColor('#ffffff');s.setFrozenRows(1)};
  // Voos do dia: A = AGENDA (colar a linha copiada da agenda) | B = ATIVO | C = INSCRIÇÕES ATÉ (opcional)
  cab(vo,['AGENDA (COLAR AQUI)','ATIVO','INSCRIÇÕES ATÉ (opcional)']);
  vo.getRange('B2:B').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['SIM','NÃO'],true).build());
  vo.getRange('C2:C').setNumberFormat('HH:mm');
  // limpa colunas antigas (D em diante) que sobraram de versões anteriores
  if(vo.getMaxColumns()>3)vo.getRange(1,4,vo.getMaxRows(),vo.getMaxColumns()-3).clear();
  if(vo.getMaxColumns()>3)vo.deleteColumns(4,vo.getMaxColumns()-3);
  // Respostas: A = EMBARCAR (caixa) | B..V = dados
  // coluna ORDEM NA LISTA (I) foi criada depois: insere uma coluna se a planilha ainda está no layout antigo
  if(String(r.getRange(1,8).getValue())==='MOTIVO'&&String(r.getRange(1,9).getValue())!=='ORDEM NA LISTA')r.insertColumnBefore(9);
  cab(r,CAB_COMPLETO);
  numerar_(r);
  // caixa EMBARCAR só nas linhas com inscrição: remove das linhas vazias e garante nas preenchidas
  const ult=Math.max(r.getLastRow(),2);
  const nomes=r.getRange(2,2,ult-1,1).getValues();
  nomes.forEach((v,i)=>{const lin=i+2;if(v[0]===''){r.getRange(lin,1).clearDataValidations();r.getRange(lin,1).clearContent()}else r.getRange(lin,1).insertCheckboxes()});
  r.getRange('C:C').setNumberFormat('@');                        // CPF como texto
  r.getRange('K:K').setNumberFormat('dd/MM/yy HH:mm');           // DECOLAGEM
  r.getRange('S:S').setNumberFormat('dd/MM/yy HH:mm:ss');        // DATA/HORA DA INSCRIÇÃO (reduzida)
  r.getRange('T2:T').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['PENDENTE','CONFIRMADO','EMBARCADO','CANCELADO'],true).build());
  r.getRange('V2:V').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['NÃO','SIM','N/A'],true).build());
  ss.getSheets().forEach(s=>{if(s.getLastRow()===0&&s.getLastColumn()===0&&ss.getSheets().length>2)ss.deleteSheet(s)});
  garantirGatilho_();
  return r;
}

function limpar(d){
  d=d||{};
  const g=k=>String(d[k]==null?'':d[k]).trim().toUpperCase();   // tudo em caixa alta
  const S={nome:g('nome').replace(/\s+/g,' '),cpf:g('cpf'),peso:g('peso'),resp:limparResp(g('resp')),vooId:String(d.vooId==null?'':d.vooId).trim(),tipo:g('tipo'),motivo:g('motivo'),ciente:g('ciente')};
  if(S.tipo==='CIVIL'){S.cat=g('cat');if(S.cat===C2)S.par=g('par')}
  else if(S.tipo==='FORÇAS AUXILIARES'){S.cat=g('cat');S.forca='FORÇAS AUXILIARES';S.posto=g('posto')}
  else{S.forca=g('forca');S.posto=g('posto');if(S.tipo==='MILITAR'&&S.forca==='FAB')S.sit=g('sit');if(S.tipo==='DEPENDENTE DE MILITAR')S.par=g('par')}
  return S;
}
const seguro=x=>{x=String(x==null?'':x);return /^[=+\-@]/.test(x)?"'"+x:x};
const chaveDec=x=>x&&typeof x.getTime==='function'?x.getTime():(x?new Date(x).getTime():0);
const segundos=x=>x?Math.floor(new Date(x).getTime()/1000):0;

// Escreve uma inscrição na linha. A coluna I (ORDEM NA LISTA) é preenchida depois, por numerar_.
// CPF sempre no padrão 000.000.000-00, como TEXTO (assim o Sheets não apaga o zero da frente nem tira os pontos)
function cpfF_(c){let d=String(c==null?'':c).replace(/\D/g,'');if(d.length>=9&&d.length<=11)d=('00'+d).slice(-11);return d.length===11?d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):String(c==null?'':c).trim()}
function escreverLinha_(r,linha,nova){
  nova=nova.slice();nova[1]=cpfF_(nova[1]);
  r.getRange(linha,3).setNumberFormat('@');
  r.getRange(linha,2,1,7).setValues([nova.slice(0,7)]);
  r.getRange(linha,10,1,nova.length-8).setValues([nova.slice(8)]);
}
// ===== UMA COR PARA CADA VOO (aba Respostas) =====
// A cor é fixa por aeronave. Um segundo voo da mesma aeronave ganha um tom mais forte. Linha grossa entre os voos.
const CORES_VOO={'KC-30':['#d6e6ff','#a9c8ff'],'C-99':['#d9f2df','#a8e0b6'],'C-97':['#ffedcc','#ffd68a'],'C-98':['#eadcf8','#cfb0f0'],
  'C-95':['#fbdbe6','#f5abc4'],'C-105':['#d2f1f1','#9fdede'],'KC-390':['#f3eac2','#e4d27d']};
const COR_OUTRA=['#e8e8e8','#cfcfcf'];
function pintar_(r){
  const w=Math.max(22,r.getLastColumn()),max=r.getMaxRows()-1;
  if(max<1)return;
  r.getRange(2,1,max,w).setBackground(null).setBorder(false,false,false,false,false,false);
  const n=r.getLastRow()-1;if(n<1)return;
  const v=r.getRange(2,2,n,10).getValues(),cores=[],vezes={},tom={},inicios=[];
  let anterior=null;
  v.forEach((l,i)=>{
    if(!l[0]){cores.push(Array(w).fill(null));return}
    const aer=String(l[8]).toUpperCase().trim(),voo=aer+'|'+chaveDec(l[9]);
    if(tom[voo]===undefined){tom[voo]=(vezes[aer]||0)%2;vezes[aer]=(vezes[aer]||0)+1}
    cores.push(Array(w).fill((CORES_VOO[aer]||COR_OUTRA)[tom[voo]]));
    if(anterior!==null&&anterior!==voo)inicios.push(i+2);
    anterior=voo;
  });
  r.getRange(2,1,n,w).setBackgrounds(cores);
  inicios.forEach(l=>r.getRange(l,1,1,w).setBorder(true,null,null,null,null,null,'#222222',SpreadsheetApp.BorderStyle.SOLID_THICK));
}

// ORDEM NA LISTA: começa em 1 em cada voo (mesma AERONAVE e DECOLAGEM). Grava o número, sem fórmula.
function numerar_(r){
  pintar_(r);                                             // toda mudança na lista passa por aqui
  ordemNaLista_(r);
}
function ordemNaLista_(r){
  const n=r.getLastRow()-1;if(n<1)return;
  const conta={};
  const v=r.getRange(2,2,n,10).getValues().map(l=>{   // colunas B (NOME) a K (DECOLAGEM)
    if(!l[0])return[''];
    const voo=l[8]+'|'+chaveDec(l[9]);
    conta[voo]=(conta[voo]||0)+1;
    return[conta[voo]];
  });
  r.getRange(2,9,n,1).setNumberFormat('0').setValues(v);
}
// Se saiu o primeiro de um voo, a linha grossa passa para quem subiu.
function separarVoo_(r,lin,largura){
  if(lin<3||lin>r.getLastRow())return;
  const v=r.getRange(lin-1,2,2,10).getValues(),voo=l=>String(l[8]).toUpperCase().trim()+'|'+chaveDec(l[9]);
  if(v[1][0]&&voo(v[0])!==voo(v[1]))r.getRange(lin,1,1,largura).setBorder(true,null,null,null,null,null,'#222222',SpreadsheetApp.BorderStyle.SOLID_THICK);
}
// Ordem na aba: voo (decolagem e aeronave), prioridade, FAB/COMAER, antiguidade e horário da inscrição.
// l = linha a partir da coluna B (NOME). Calcula pela força e posto, sem depender do que já está em P e Q.
function chave_(l){
  const prio=Number(l[3])||99,forca=String(l[11]);
  return[chaveDec(l[9]),String(l[8]),prio,grupo_(forca,prio),antiguidade({forca:forca,posto:String(l[12])}),chaveDec(l[17])];
}
function antesDe_(a,b){for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]<b[i]}return false}

function enviarInscricao(d){
  const lock=LockService.getScriptLock();
  try{lock.waitLock(20000)}catch(e){return{ok:false,msg:'Sistema ocupado. Tente novamente em instantes.'}}
  try{
    const S=limpar(d);
    const voo=voosDoDia().find(v=>v.k===S.vooId);
    if(!voo)return{ok:false,msg:'Este voo não está mais disponível. Atualize a página e escolha outro.'};
    const erro=erroCampos(S,0)||erroCampos(S,1);if(erro)return{ok:false,msg:erro};
    if(S.ciente!=='SIM')return{ok:false,msg:'Confirme que está ciente das exigências do check-in.'};
    const cpf=cpfF_(S.cpf);
    const r=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP)||configurarPlanilha();
    const n=r.getLastRow()-1,dec=new Date(voo.dec);
    const ex=exigencias(S),fo=forcaDe(S);
    const nova=[
      seguro(S.nome), cpf, voo.destino.split(' - ')[0], prioridade(S), Number(S.peso.replace(',','.')),
      seguro(S.resp), S.motivo, null, voo.aeronave, dec, S.tipo, fo, S.posto||'', S.par||'', S.sit||'',
      grupo_(fo,prioridade(S)), antiguidade(S), new Date(), 'PENDENTE',
      ex.join('; ')||'APENAS O DOCUMENTO OFICIAL COM FOTO', ex.length?'NÃO':'N/A'
    ];
    const existentes=n>0?r.getRange(2,2,n,21).getValues():[];
    if(BLOQUEAR_DUPLICADO&&existentes.concat(embarcados_()).some(l=>cpfF_(l[1])===cpf&&l[2]===voo.destino.split(' - ')[0]&&chaveDec(l[9])===voo.dec&&l[8]===voo.aeronave&&l[18]!=='CANCELADO'))return{ok:false,msg:'Este CPF já possui uma solicitação para este voo.'};
    // grava na posição certa: dentro do voo, por prioridade e antiguidade (sem aba extra)
    const chaveNova=chave_(nova);
    let pos=-1,ultima=1;
    for(let i=0;i<existentes.length;i++){
      if(!existentes[i][0])continue;                       // linha vazia não entra na comparação
      if(antesDe_(chaveNova,chave_(existentes[i]))){pos=i;break}
      ultima=i+2;
    }
    let linha;
    if(pos<0)linha=ultima+1;
    else{linha=pos+2;r.insertRowBefore(linha)}
    escreverLinha_(r,linha,nova);
    r.getRange(linha,1).insertCheckboxes();
    numerar_(r);
    SpreadsheetApp.flush();
    return{ok:true};
  }finally{lock.releaseLock()}
}

// Verifica, ao digitar o CPF, se ele já tem solicitação neste voo (sem gravar nada)
function cpfJaSolicitado(cpfRaw,vooId){
  const voo=voosDoDia().find(v=>v.k===vooId);
  if(!voo)return false;
  const cpf=cpfF_(cpfRaw);
  const r=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP);
  const v=(r&&r.getLastRow()>=2?r.getRange(2,2,r.getLastRow()-1,21).getValues():[]).concat(embarcados_());
  return v.some(l=>cpfF_(l[1])===cpf&&l[2]===voo.destino.split(' - ')[0]&&chaveDec(l[9])===voo.dec&&l[8]===voo.aeronave&&l[18]!=='CANCELADO');
}

// ===== EXCLUSÃO (menu Embarque > Excluir inscrição selecionada) =====
// Chave = CPF + data/hora da inscrição (sem protocolo).
function excluirPorChave_(chaves){
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const r=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP);if(!r||r.getLastRow()<2)return 0;
    const n=r.getLastRow()-1;
    const v=r.getRange(2,1,n,22).getValues(),set={};
    chaves.forEach(k=>set[k]=1);
    let c=0;
    for(let i=n-1;i>=0;i--){if(set[String(v[i][2])+'|'+segundos(v[i][18])]){r.deleteRow(i+2);c++}}
    if(c)numerar_(r);
    SpreadsheetApp.flush();return c;
  }finally{lock.releaseLock()}
}
// Excluir sem embarcar (desistência, inscrição errada): selecione a linha e use o menu.
function excluirSelecionada(){
  const ui=SpreadsheetApp.getUi();
  const sh=SpreadsheetApp.getActiveSheet(),sel=SpreadsheetApp.getActiveRange();
  if(sh.getName()!==ABA_RESP||!sel){ui.alert('Selecione, na aba Respostas, a linha de quem deve ser excluído.');return}
  const itens=[];
  for(let l=Math.max(2,sel.getRow());l<=Math.min(sh.getLastRow(),sel.getRow()+sel.getNumRows()-1);l++){
    const v=sh.getRange(l,1,1,22).getValues()[0];
    if(v[2])itens.push({nome:v[1],chave:String(v[2])+'|'+segundos(v[18])});
  }
  if(!itens.length){ui.alert('Selecione, na aba Respostas, a linha de quem deve ser excluído.');return}
  const nomes=itens.slice(0,10).map(x=>'• '+x.nome).join('\n')+(itens.length>10?'\n… e mais '+(itens.length-10):'');
  if(ui.alert('Excluir sem embarcar','Excluir '+itens.length+' inscrição(ões)?\n\n'+nomes+'\n\nEsta ação não pode ser desfeita.',ui.ButtonSet.YES_NO)===ui.Button.YES)
    excluirPorChave_(itens.map(x=>x.chave));
}

// ===== EMBARQUE (caixa EMBARCAR na coluna A) =====
// Gatilho instalável: ao marcar, pergunta; com SIM, escreve na relação (biblioteca PAINEL) e tira da lista.
function aoEditar(e){
  const ui=SpreadsheetApp.getUi();
  try{
    const sh=e.range.getSheet();
    if(sh.getName()!==ABA_RESP||e.range.getColumn()!==1||e.range.getLastRow()<2)return;
    if(sh.getLastRow()<2)return;
    // uma inscrição nova pode ter empurrado a linha antes de o gatilho rodar: então procura as marcadas
    const todas=sh.getRange(2,1,sh.getLastRow()-1,22).getValues();
    const clicada=todas[e.range.getRow()-2];
    const marcadas=clicada&&clicada[0]===true&&e.range.getNumRows()===1?[clicada]:todas.filter(l=>l[0]===true&&l[2]);
    if(marcadas.length)SpreadsheetApp.getActive().toast('Preparando o embarque…','Aguarde',30);   // resposta na hora
    marcadas.forEach(l=>embarcar_(sh,l,ui));
  }catch(err){
    ui.alert('Não foi possível embarcar: '+err.message);
  }
}
function chaveLinha_(l){return String(l[2])+'|'+segundos(l[18])}
function linhaDaChave_(sh,chave){
  if(sh.getLastRow()<2)return 0;
  const v=sh.getRange(2,1,sh.getLastRow()-1,22).getValues();
  for(let i=0;i<v.length;i++)if(chaveLinha_(v[i])===chave)return i+2;
  return 0;
}
function desmarcar_(sh,chave){const l=linhaDaChave_(sh,chave);if(l)sh.getRange(l,1).setValue(false)}
function embarcar_(sh,l,ui){
  const chave=chaveLinha_(l);
  if(!l[2])return;
  const dados=l.slice();dados[10]=chaveDec(l[10]);dados[18]=chaveDec(l[18]);   // datas vão como número
  const nome=PAINEL.EMBARQUE_nome(dados);
  const quando=l[10]?Utilities.formatDate(new Date(chaveDec(l[10])),Session.getScriptTimeZone(),"dd/MM 'às' HH:mm"):'(sem data)';
  const resp=ui.alert('VOO '+l[9]+' · '+l[3]+' · '+quando,'Incluir '+nome+' neste voo?',ui.ButtonSet.YES_NO);
  if(resp!==ui.Button.YES){desmarcar_(sh,chave);return}
  if(!linhaDaChave_(sh,chave))return;                      // já saiu da lista enquanto a pergunta estava aberta
  SpreadsheetApp.getActive().toast('Enviando '+nome+' para a relação…','Aguarde',60);
  const t0=Date.now();
  const r=PAINEL.EMBARQUE_enviar(dados);
  const t1=Date.now();
  if(!r.ok){desmarcar_(sh,chave);ui.alert('NÃO ENVIADO',nome+' continua na lista.\n\n'+r.msg,ui.ButtonSet.OK);return}
  SpreadsheetApp.getActive().toast(nome+': '+r.msg+' Atualizando a lista…','Embarcado',30);
  moverParaEmbarcados_(sh,chave,r.msg);
  SpreadsheetApp.getActive().toast(nome+': '+r.msg+' Relação '+Math.round((t1-t0)/1000)+' s, lista '+Math.round((Date.now()-t1)/1000)+' s.','Embarcado',10);
}

// ===== ABA EMBARCADOS (quem já saiu da lista) =====
// Mesmas colunas de Respostas; na coluna A, quando foi enviado; na última, para onde.
function moverParaEmbarcados_(r,chave,destino){
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const lin=linhaDaChave_(r,chave);if(!lin)return;
    const ss=SpreadsheetApp.getActiveSpreadsheet(),largura=Math.max(22,r.getLastColumn());
    let h=ss.getSheetByName(ABA_EMB);
    if(!h){
      h=ss.insertSheet(ABA_EMB);
      h.getRange(1,1,1,largura+1).setValues([['EMBARCADO EM'].concat(r.getRange(1,2,1,largura-1).getValues()[0],['RELAÇÃO'])]).setFontWeight('bold').setBackground('#188038').setFontColor('#ffffff');
      h.setFrozenRows(1);
    }
    const v=r.getRange(lin,1,1,largura).getValues()[0];
    v[0]=new Date();v[2]=cpfF_(v[2]);v[19]='EMBARCADO';v.push(destino);
    const nova=h.getLastRow()+1;
    h.getRange(nova,3).setNumberFormat('@');                  // CPF como texto
    h.getRange(nova,1,1,v.length).setValues([v]);
    h.getRange(nova,1).setNumberFormat('dd/MM/yy HH:mm');
    h.getRange(nova,11).setNumberFormat('dd/MM/yy HH:mm');
    h.getRange(nova,19).setNumberFormat('dd/MM/yy HH:mm:ss');
    r.deleteRow(lin);
    // a linha sai junto com a cor dela: não precisa repintar a aba inteira (era o passo mais demorado)
    ordemNaLista_(r);
    separarVoo_(r,lin,largura);
    SpreadsheetApp.flush();
  }finally{lock.releaseLock()}
}
// Colunas B..V de quem já embarcou (para não aceitar o mesmo CPF de novo no mesmo voo).
function embarcados_(){
  const h=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_EMB);
  return h&&h.getLastRow()>=2?h.getRange(2,2,h.getLastRow()-1,21).getValues():[];
}
// Cria o gatilho de confirmação, se ainda não existir (sem mensagem)
function garantirGatilho_(){
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='aoEditar'))ScriptApp.newTrigger('aoEditar').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
}
// Reordena todas as inscrições: voo, prioridade, FAB/COMAER, antiguidade e horário.
// Antes, recalcula GRUPO e ANTIGUIDADE de cada linha (as inscrições antigas têm o número antigo gravado).
function reordenarInscricoes(){
  const ui=SpreadsheetApp.getUi();
  const lock=LockService.getScriptLock();
  try{lock.waitLock(20000)}catch(e){ui.alert('Sistema ocupado. Tente novamente em instantes.');return}
  try{
    const r=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP);
    if(!r||r.getLastRow()<2){ui.alert('Não há inscrições para reordenar.');return}
    const n=r.getLastRow()-1;
    const v=r.getRange(2,2,n,21).getValues();
    r.getRange(2,17,n,2).setValues(v.map(l=>{
      if(!l[0])return[l[15],l[16]];
      const k=chave_(l);return[k[3],k[4]];
    }));
    // colunas: K=11 DECOLAGEM, J=10 AERONAVE, E=5 PRIORIDADE, Q=17 GRUPO, R=18 ANTIGUIDADE, S=19 DATA/HORA
    r.getRange(2,1,n,Math.max(22,r.getLastColumn())).sort([11,10,5,17,18,19].map(c=>({column:c,ascending:true})));   // a largura toda: colunas extras acompanham a linha
    numerar_(r);
    SpreadsheetApp.flush();
    SpreadsheetApp.getActive().toast('Inscrições reordenadas.','Pronto',4);
  }finally{lock.releaseLock()}
}
function instalarGatilhos(){
  garantirGatilho_();
  PAINEL.EMBARQUE_nome([]);                                  // confere a biblioteca e pede a autorização dela
  SpreadsheetApp.getUi().alert('Pronto: ao marcar EMBARCAR, a planilha vai perguntar antes de enviar.');
}
