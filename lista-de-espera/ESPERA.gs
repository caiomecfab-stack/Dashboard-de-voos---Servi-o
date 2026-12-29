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
    voos[id].pax.push({ordem:[Number(l[4])||99,Number(l[16])||9,Number(l[17])||99,chaveDec(l[18])],posto:militar?String(l[13]):'',chave:chaveLinha_(l),nome:((militar?l[13]+' ':'')+l[1]).trim(),dest:String(l[3]),pri:String(l[4]),peso:String(l[5]),mot:String(l[7])});
  });
  // prioridade, FAB/COMAER, antiguidade (posto mais antigo primeiro) e hora da inscrição
  Object.keys(voos).forEach(k=>voos[k].pax.sort((a,b)=>{for(let i=0;i<4;i++)if(a.ordem[i]!==b.ordem[i])return a.ordem[i]-b.ordem[i];return 0}));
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

/** Vários de uma vez, numa execução só (bem mais rápido do que um pedido por nome). */
function esperaEmbarcarVarios(senha,chaves){
  conferirSenha_(senha);
  const t0=Date.now();
  return chaves.slice(0,20).map(chave=>{
    if(Date.now()-t0>270000)return{chave:chave,ok:false,msg:'Demorou demais. Clique de novo.'};
    try{const r=esperaEmbarcar(senha,chave);r.chave=chave;return r}
    catch(e){return{chave:chave,ok:false,msg:e.message}}
  });
}

const PAGINA_ESPERA_=`<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#0b2a52;background:#fff}button,input{font:inherit;color:inherit}button{cursor:pointer}[hidden]{display:none!important}
#top{background:#0b2a52;color:#fff;padding:10px 14px;font-weight:bold;font-size:17px;display:flex;justify-content:space-between;gap:10px}
#voos{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px}#voos button{border:2px solid #c5cede;background:#fff;border-radius:16px;padding:6px 12px;font-weight:bold}#voos button.on{background:#0b2a52;border-color:#0b2a52;color:#fff}
#st{min-height:22px;padding:0 10px;font-weight:bold;color:#137333}#st.mal{color:#b3261e}
#cols{display:flex;gap:10px;padding:8px 10px;overflow-x:auto;align-items:flex-start}
.col{flex:1 0 380px;border:2px solid #c5cede;border-radius:10px;overflow:hidden}
.col h2{margin:0;font-size:16px;background:#e3e8f2;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.col h2 button{font-size:14px;background:#137333;color:#fff;border:0;border-radius:7px;padding:6px 10px}
table{width:100%;border-collapse:collapse}th{font-size:11px;color:#5b6b88;text-align:left;padding:4px 6px}td{border-top:1px solid #e3e8f2;padding:6px;vertical-align:middle}
.pr{display:inline-block;min-width:34px;text-align:center;border-radius:8px;padding:4px 6px;font-weight:bold;font-size:18px;background:#fde68a}
td strong{display:block;font-size:16px}td small{color:#5b6b88;font-size:12px}
td button{background:#137333;color:#fff;border:0;border-radius:8px;font-weight:bold;padding:8px 12px}td input{width:20px;height:20px}
#porta{padding:12px}#porta input[type=password],#porta input[type=text]{width:100%;max-width:420px;font-size:22px;padding:10px;margin:8px 0;border:3px solid #c5cede;border-radius:10px;display:block}
</style></head><body>
<div id="top"><span>LISTA DE ESPERA</span><span id="fila"></span></div>
<form id="porta" hidden>Senha<input id="senha" type="password"><label><input id="ver" type="checkbox"> Mostrar senha</label><br><button>Entrar</button></form>
<div id="voos"></div>
<div id="st">Carregando…</div>
<div id="cols"></div>
<script>
var SENHA='',VOOS=[],ABERTOS=[],FILA=[],MARCADOS={},FORA={},ocupado=false,espera=null;
try{SENHA=SENHA||localStorage.getItem('pcan_espera')||'';ABERTOS=JSON.parse(localStorage.getItem('pcan_voos')||'[]')}catch(e){}
function el(i){return document.getElementById(i)}
function esc(t){return String(t).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function aviso(t,mal){el('st').textContent=t;el('st').className=mal?'mal':''}
function carregar(){
  google.script.run.withSuccessHandler(function(v){
    try{localStorage.setItem('pcan_espera',SENHA)}catch(e){}
    el('porta').hidden=true;VOOS=v;
    ABERTOS=ABERTOS.filter(function(id){return v.some(function(x){return x.id===id})});
    if(!ABERTOS.length&&v.length)ABERTOS=[v[0].id];
    desenhar();if(el('st').textContent==='Carregando…')aviso('');
  }).withFailureHandler(function(e){
    var t=String(e.message),i=t.indexOf('SENHA:');
    if(i<0)return aviso('Erro: '+t,true);
    el('porta').hidden=false;aviso(SENHA?t.slice(i+6):'',true);el('senha').focus();
  }).esperaListar(SENHA);
}
function vivos(v){return v.pax.filter(function(p){return !FORA[p.chave]})}
function desenhar(){
  el('voos').innerHTML=VOOS.map(function(v,i){return '<button type="button" data-v="'+i+'"'+(ABERTOS.indexOf(v.id)>=0?' class="on"':'')+'>'+esc(v.nome)+' ('+vivos(v).length+')</button>'}).join('');
  el('cols').innerHTML=VOOS.filter(function(v){return ABERTOS.indexOf(v.id)>=0}).map(function(v){
    var pax=vivos(v),n=pax.filter(function(p){return MARCADOS[p.chave]}).length;
    return '<div class="col"><h2><span>'+esc(v.nome)+'</span>'+(n?'<button type="button" data-m="'+esc(v.id)+'">Embarcar marcados ('+n+')</button>':'')+'</h2><table><tr><th></th><th>Nº</th><th>PRIOR.</th><th>NOME</th><th></th></tr>'+
      pax.map(function(p,i){return '<tr><td><input type="checkbox" data-c="'+esc(p.chave)+'"'+(MARCADOS[p.chave]?' checked':'')+'></td><td>'+(i+1)+'º</td><td><span class="pr">'+esc(p.pri)+'</span></td><td><strong>'+esc(p.nome)+'</strong><small>'+esc(p.dest)+' · '+esc(p.mot)+(p.peso?' · '+esc(p.peso)+' kg':'')+'</small></td><td><button type="button" data-k="'+esc(p.chave)+'">Embarcar</button></td></tr>'}).join('')+
      '</table>'+(pax.length?'':'<div style="padding:10px">Ninguém na lista.</div>')+'</div>';
  }).join('');
}
function nomeDe(k){var n='';VOOS.forEach(function(v){v.pax.forEach(function(p){if(p.chave===k)n=p.nome})});return n}
// sai da tela na hora; os cliques feitos juntos seguem num pedido só
function embarcar(chaves){
  chaves.forEach(function(k){FORA[k]=1;delete MARCADOS[k];FILA.push({k:k,n:nomeDe(k)})});
  desenhar();situacao();
  clearTimeout(espera);espera=setTimeout(enviar,1200);
}
function situacao(){el('fila').textContent=FILA.length||ocupado?'gravando…':''}
function enviar(){
  if(ocupado||!FILA.length)return;
  ocupado=true;var lote=FILA.splice(0,20),t0=Date.now();
  aviso('Gravando '+lote.map(function(x){return x.n}).join(', ')+'…');situacao();
  var fim=function(res){
    ocupado=false;var bons=[],ruins=[];
    lote.forEach(function(x){var r=res.filter(function(y){return y.chave===x.k})[0]||{ok:false,msg:'sem resposta'};if(r.ok||r.saiu)bons.push(x.n);else{delete FORA[x.k];ruins.push(x.n+': '+r.msg)}});
    var s=Math.round((Date.now()-t0)/1000);
    aviso(ruins.length?'NÃO ENVIADO '+ruins.join(' | ')+(bons.length?' · ✔ '+bons.join(', '):''):'✔ '+bons.join(', ')+' na relação ('+s+' s)',ruins.length>0);
    situacao();if(FILA.length)enviar();else carregar();
  };
  google.script.run.withSuccessHandler(fim).withFailureHandler(function(e){fim(lote.map(function(x){return {chave:x.k,ok:false,msg:e.message}}))}).esperaEmbarcarVarios(SENHA,lote.map(function(x){return x.k}));
}
el('voos').onclick=function(e){
  var b=e.target.closest('[data-v]');if(!b)return;
  var id=VOOS[b.getAttribute('data-v')].id,i=ABERTOS.indexOf(id);
  if(i<0)ABERTOS.push(id);else ABERTOS.splice(i,1);
  try{localStorage.setItem('pcan_voos',JSON.stringify(ABERTOS))}catch(e){}
  desenhar();
};
el('cols').onclick=function(e){
  var k=e.target.getAttribute('data-k'),c=e.target.getAttribute('data-c'),m=e.target.getAttribute('data-m');
  if(k)return embarcar([k]);
  if(c){if(e.target.checked)MARCADOS[c]=1;else delete MARCADOS[c];return desenhar()}
  if(m){var v=VOOS.filter(function(x){return x.id===m})[0];embarcar(vivos(v).filter(function(p){return MARCADOS[p.chave]}).map(function(p){return p.chave}))}
};
el('porta').onsubmit=function(e){e.preventDefault();SENHA=el('senha').value;carregar()};
el('ver').onchange=function(){el('senha').type=el('ver').checked?'text':'password'};
window.onbeforeunload=function(){if(ocupado||FILA.length)return 'Ainda há nomes sendo gravados.'};
carregar();
setInterval(function(){if(el('porta').hidden&&!ocupado&&!FILA.length)carregar()},15000);
</script></body></html>`;
