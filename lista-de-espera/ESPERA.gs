/**
 * LISTA DE ESPERA em aba separada do navegador (arquivo ESPERA.gs do projeto do QR Code).
 * Endereço: o link do formulário + ?tela=espera&chave=SENHA
 * A senha fica em Configurações do projeto > Propriedades do script > SENHA_ESPERA (8 ou mais letras e números).
 * O link do formulário é público: sem a senha certa nada é mostrado nem gravado.
 */
function telaEspera_(e){
  const chave=JSON.stringify(String((e.parameter&&e.parameter.chave)||'')).replace(/</g,'\\u003c');
  return HtmlService.createHtmlOutput(PAGINA_ESPERA_.replace("SENHA=''",()=>'SENHA='+chave))
    .setTitle('Lista de espera – PCAN-BR').addMetaTag('viewport','width=device-width, initial-scale=1');
}
function conferirSenha_(senha){
  const certa=PropertiesService.getScriptProperties().getProperty('SENHA_ESPERA');
  if(!certa||certa.length<8)throw new Error('SENHA: crie a SENHA_ESPERA (8 ou mais caracteres) no projeto.');
  const c=CacheService.getScriptCache(),erros=Number(c.get('erros_espera')||0);
  if(erros>=10)throw new Error('SENHA: muitas tentativas erradas. Aguarde 10 minutos.');
  if(String(senha)===certa)return;
  if(senha)c.put('erros_espera',String(erros+1),600);
  throw new Error('SENHA: senha incorreta.');
}
/** Quem está na lista, agrupado por voo (sem cancelados e sem voos de mais de 12 h atrás). */
function esperaListar(senha){
  conferirSenha_(senha);
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP);
  if(!sh||sh.getLastRow()<2)return[];
  const voos={},fuso=Session.getScriptTimeZone(),limite=Date.now()-12*3600e3;
  sh.getRange(2,1,sh.getLastRow()-1,22).getValues().forEach(l=>{
    if(!l[1]||String(l[19]).toUpperCase().trim()==='CANCELADO')return;
    const dec=chaveDec(l[10]);
    if(dec&&dec<limite)return;
    const id=String(l[9])+'|'+dec;
    if(!voos[id])voos[id]={id:id,dec:dec,nome:l[9]+' · '+(dec?Utilities.formatDate(new Date(dec),fuso,'dd/MM HH:mm'):'sem data'),pax:[]};
    const militar=['MILITAR','FORÇAS AUXILIARES'].indexOf(String(l[11]).toUpperCase().trim())>=0;
    voos[id].pax.push({chave:chaveLinha_(l),nome:((militar?l[13]+' ':'')+l[1]).trim(),dest:String(l[3]),pri:String(l[4]),peso:String(l[5]),mot:String(l[7])});
  });
  return Object.keys(voos).map(k=>voos[k]).sort((a,b)=>a.dec-b.dec);
}
/** Embarca uma pessoa: o mesmo caminho da caixa EMBARCAR, sem a pergunta. */
function esperaEmbarcar(senha,chave){
  conferirSenha_(senha);
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_RESP);
  const lin=linhaDaChave_(sh,chave);
  if(!lin)return{ok:false,saiu:true,msg:'Essa pessoa já saiu da lista.'};
  const dados=sh.getRange(lin,1,1,22).getValues()[0];
  dados[10]=chaveDec(dados[10]);dados[18]=chaveDec(dados[18]);
  const r=PAINEL.EMBARQUE_enviar(dados);
  if(r.ok)moverParaEmbarcados_(sh,chave,r.msg);
  return{ok:r.ok,msg:r.msg};
}

const PAGINA_ESPERA_=`<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#0b2a52}button,input,select{font:inherit}button{cursor:pointer}[hidden]{display:none!important}
#top{background:#0b2a52;color:#fff;padding:12px 16px;font-weight:bold;font-size:18px}
main{padding:10px 14px}select{width:100%;font-size:19px;font-weight:bold;padding:10px;border:3px solid #c5cede;border-radius:10px;color:#0b2a52}
#st{min-height:22px;margin:8px 0;font-weight:bold;color:#137333}#st.mal{color:#b3261e}
.le{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #e3e8f2}.le .q{flex:1;min-width:0}.le strong{display:block;font-size:19px}.le span{font-size:14px;color:#5b6b88}
.le button{background:#137333;color:#fff;border:0;border-radius:9px;font-weight:bold;font-size:17px;padding:11px 18px}
#porta input{width:100%;font-size:22px;padding:10px;margin:8px 0;border:3px solid #c5cede;border-radius:10px}#porta button{font-size:19px;padding:10px 22px}
</style></head><body>
<div id="top">LISTA DE ESPERA</div>
<main>
<form id="porta" hidden>Senha<input id="senha" type="password"><label><input id="ver" type="checkbox" style="width:auto"> Mostrar senha</label><br><button>Entrar</button></form>
<select id="voo" hidden></select>
<div id="st">Carregando…</div>
<div id="lista"></div>
</main>
<script>
var SENHA='',VOOS=[],FILA=[],ocupado=false,FORA={};
try{SENHA=SENHA||localStorage.getItem('pcan_espera')||''}catch(e){}
function el(i){return document.getElementById(i)}
function esc(t){return String(t).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function aviso(t,mal){el('st').textContent=t;el('st').className=mal?'mal':''}
function carregar(){
  google.script.run.withSuccessHandler(function(v){
    try{localStorage.setItem('pcan_espera',SENHA)}catch(e){}
    el('porta').hidden=true;VOOS=v;desenhar();if(el('st').textContent==='Carregando…')aviso('');
  }).withFailureHandler(function(e){
    var t=String(e.message),i=t.indexOf('SENHA:');
    if(i<0)return aviso('Erro: '+t,true);
    el('porta').hidden=false;aviso(SENHA?t.slice(i+6):'',true);el('senha').focus();
  }).esperaListar(SENHA);
}
function desenhar(){
  var s=el('voo'),antes=s.value;
  try{antes=antes||localStorage.getItem('pcan_voo')||''}catch(e){}
  s.hidden=!VOOS.length;
  s.innerHTML=VOOS.map(function(v){return '<option value="'+esc(v.id)+'">'+esc(v.nome)+' ('+v.pax.filter(function(p){return !FORA[p.chave]}).length+')</option>'}).join('');
  if(VOOS.some(function(v){return v.id===antes}))s.value=antes;
  var v=VOOS.filter(function(x){return x.id===s.value})[0];
  var pax=v?v.pax.filter(function(p){return !FORA[p.chave]}):[];
  el('lista').innerHTML=pax.map(function(p,i){return '<div class="le"><b>'+(i+1)+'º</b><div class="q"><strong>'+esc(p.nome)+'</strong><span>'+esc(p.dest)+' · prioridade '+esc(p.pri)+' · '+esc(p.mot)+(p.peso?' · '+esc(p.peso)+' kg':'')+'</span></div><button type="button" data-k="'+esc(p.chave)+'" data-n="'+esc(p.nome)+'">Embarcar</button></div>'}).join('')||'<div>Ninguém na lista de espera.</div>';
}
// o nome sai da tela na hora; a gravação segue uma de cada vez
function proximo(){
  if(ocupado||!FILA.length)return;
  ocupado=true;var p=FILA.shift();
  var fim=function(ok,msg){ocupado=false;if(ok){aviso('✔ '+p.nome+' na relação'+(FILA.length?' · faltam '+FILA.length:''))}else{delete FORA[p.chave];aviso('NÃO ENVIADO '+p.nome+': '+msg,true)}carregar();proximo()};
  google.script.run.withSuccessHandler(function(r){fim(r.ok||r.saiu,r.msg)}).withFailureHandler(function(e){fim(false,e.message)}).esperaEmbarcar(SENHA,p.chave);
}
el('lista').onclick=function(e){
  var b=e.target.closest('[data-k]');if(!b)return;
  var k=b.getAttribute('data-k'),n=b.getAttribute('data-n');
  FORA[k]=1;FILA.push({chave:k,nome:n});aviso('Gravando '+n+' na relação…');desenhar();proximo();
};
el('voo').onchange=function(){try{localStorage.setItem('pcan_voo',el('voo').value)}catch(e){}desenhar()};
el('porta').onsubmit=function(e){e.preventDefault();SENHA=el('senha').value;carregar()};
el('ver').onchange=function(){el('senha').type=el('ver').checked?'text':'password'};
window.onbeforeunload=function(){if(ocupado||FILA.length)return 'Ainda há nomes sendo gravados.'};
carregar();
setInterval(function(){if(el('porta').hidden&&!ocupado)carregar()},15000);
</script></body></html>`;
