/**
 * VOOS DO DIA – a aba "Voos do dia" tem 3 colunas:
 *   A = AGENDA (colar aqui a linha copiada da agenda, ex.: "DEP BR-GR C-99 1/2GT, Terça-feira, 8 de dezembro, 18:00 – 18:00")
 *   B = ATIVO (SIM/NÃO)
 *   C = INSCRIÇÕES ATÉ (opcional, HH:mm)
 * Tudo o resto (origem, destino, aeronave, esquadrão, data e hora) é lido automaticamente da linha colada.
 */
const MESES_=['JANEIRO','FEVEREIRO','MARÇO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];

function hm_(txt){const m=String(txt||'').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);return m?[Number(m[1]),Number(m[2])]:null}

// Código abreviado (ex.: GR) -> linha da lista DEST (ex.: SBGR - GUARULHOS - SP). Aceita também o código completo (SBGR).
function acharDestino_(abrev){
  const a=String(abrev||'').toUpperCase();
  return DEST.find(d=>{const c=d.split(' - ')[0];return c===a||c==='SB'+a})||null;
}

// Lê uma linha copiada da agenda: DEP, rota (BR-GR), aeronave/voo (C-99), esquadrão (1/2GT), dia e hora.
function lerAgenda_(txt){
  const t=String(txt||'').toUpperCase().replace(/\s+/g,' ');
  if(!/\bDEP\b/.test(t))return null;
  const rota=t.match(/\b([A-Z]{2})-([A-Z]{2})\b/);
  const aer=t.match(/\b([A-Z]{1,2})-?(\d{2,3})\b/);
  const esq=t.match(/\b(\d\/\d\s?[A-Z]+)\b/);
  const dia=t.match(/(\d{1,2})\s+DE\s+([A-ZÇ]+)/);
  const hora=t.match(/(\d{1,2}):(\d{2})/);
  if(!rota||!aer||!dia||!hora)return null;
  const mes=MESES_.indexOf(dia[2])+1;
  if(!mes)return null;
  const destino=acharDestino_(rota[2]);
  if(!destino)return null;
  return{
    origem:rota[1],destinoAbrev:rota[2],destino:destino,
    aeronave:aer[1]+'-'+aer[2],
    esquadrao:esq?esq[1].replace(/\s/g,''):'',
    dia:Number(dia[1]),mes:mes,
    hora:[Number(hora[1]),Number(hora[2])]
  };
}

// Junta as linhas de uma mesma agenda: a linha que começa com DEP abre o registro,
// e as linhas seguintes (sem DEP) completam dia e hora, mesmo que tenham sido coladas em células separadas.
function agruparAgenda_(val){
  const grupos=[];
  val.forEach(function(l,i){
    const txt=String(l[0]||'').trim();
    if(!txt)return;
    if(/\bDEP\b/i.test(txt))grupos.push({i:i,txt:txt});
    else if(grupos.length)grupos[grupos.length-1].txt+=' '+txt;
  });
  return grupos;
}

// A linha da agenda não traz o ano: data que ficou mais de 6 meses para trás é do ano que vem (ex.: janeiro visto em dezembro).
function anoDoVoo_(mes,dia,agora){
  const a=agora.getFullYear();
  return new Date(a,mes-1,dia).getTime()<agora.getTime()-183*864e5?a+1:a;
}

// Devolve os voos ativos (ATIVO = SIM), de hoje ou de datas futuras, que ainda não decolaram e cujo prazo não encerrou.
// Quem escolhe o que aparece é a equipe, pela coluna ATIVO.
function voosDoDia(){
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_VOOS);
  if(!sh||sh.getLastRow()<2)return[];
  const agora=new Date().getTime();
  const rg=sh.getRange(2,1,sh.getLastRow()-1,3),val=rg.getValues(),vis=rg.getDisplayValues(),res=[];
  agruparAgenda_(val).forEach(function(g){
    const ativo=String(val[g.i][1]).trim().toUpperCase();
    if(ativo!=='SIM')return;
    const a=lerAgenda_(g.txt);
    if(!a)return;
    const ano=anoDoVoo_(a.mes,a.dia,new Date());
    const dia=ano+'-'+('0'+a.mes).slice(-2)+'-'+('0'+a.dia).slice(-2);
    const dec=new Date(ano,a.mes-1,a.dia,a.hora[0],a.hora[1]).getTime();
    if(dec<=agora)return;
    const lim=hm_(vis[g.i][2]);
    if(lim&&agora>=new Date(ano,a.mes-1,a.dia,lim[0],lim[1]).getTime())return;
    res.push({
      k:dia+'|'+a.aeronave+'|'+a.destino.split(' - ')[0],
      voo:a.aeronave,aeronave:a.aeronave,esquadrao:a.esquadrao,
      dec:dec,hora:('0'+a.dia).slice(-2)+'/'+('0'+a.mes).slice(-2)+' '+('0'+a.hora[0]).slice(-2)+':'+('0'+a.hora[1]).slice(-2),   // com a data: pode não ser hoje
      destino:a.destino,origem:ORIG
    });
  });
  res.sort(function(a,b){return a.dec-b.dec});
  return res;
}
function listarVoos(){return voosDoDia()}
