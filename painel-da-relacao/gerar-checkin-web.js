// Gera checkin-web.gs: o check-in em UM arquivo, para publicar como App da Web. Rode: node painel-da-relacao/gerar-checkin-web.js
const fs = require('fs'), D = __dirname + '/';
const g = fs.readFileSync(D + 'PainelVoo.gs', 'utf8'), html = fs.readFileSync(D + 'CheckIn.html', 'utf8');
const trecho = (de, ate) => { const i = g.indexOf(de), j = ate ? g.indexOf(ate) : g.length; if (i < 0 || j < i) throw new Error('não achei ' + de); return g.slice(i, j); };
// na página, só doGet e PV_porta podem ser chamados de fora: o resto ganha "_" no fim (privado no Apps Script)
const PUBLICAS = ['PV_listar', 'PV_ler', 'PV_segurar', 'PV_soltar', 'PV_salvar', 'PV_incluir', 'PV_excluir'];
const privado = t => PUBLICAS.reduce((x, n) => x.replace(new RegExp('\\b' + n + '\\(', 'g'), n + '_('), t);
const servidor = privado(trecho('/** Relações "RELA', '/** Rodar UMA vez') + trecho('function PV_sa_', '// ======================= CAIXA') + trecho('// ======================= EDIÇÃO'));
const porta = `
/** Única entrada da página. Quem não é o dono precisa da senha (propriedade do script SENHA_CHECKIN). */
function PV_porta(senha, fn, args) {
  PV_conferir_(senha);
  const f = { ${PUBLICAS.map(n => n + ': ' + n + '_').join(', ')} };
  if (!Object.prototype.hasOwnProperty.call(f, fn)) throw new Error('Pedido desconhecido.');
  return f[fn].apply(null, args || []);
}
function PV_conferir_(senha) {
  const quem = Session.getActiveUser().getEmail();
  if (quem && quem === Session.getEffectiveUser().getEmail()) return;
  const certa = PropertiesService.getScriptProperties().getProperty('SENHA_CHECKIN');
  if (!certa || certa.length < 8) throw new Error('SENHA: o dono precisa criar a SENHA_CHECKIN (8 ou mais caracteres) no projeto.');
  const cache = CacheService.getScriptCache(), erros = Number(cache.get('erros_senha') || 0);
  if (erros >= 10) throw new Error('SENHA: muitas tentativas erradas. Aguarde 10 minutos.');
  if (String(senha) === certa) return;
  if (senha) cache.put('erros_senha', String(erros + 1), 600);
  throw new Error('SENHA: senha incorreta.');
}
`;
const tela = html.replace('var PORTA = false', 'var PORTA = true');
if (tela === html) throw new Error('não achei PORTA');
fs.writeFileSync(D + 'checkin-web.gs', `// CHECK-IN pelo link (gerado por gerar-checkin-web.js).
// Projeto novo em script.google.com, na conta do serviço: colar aqui e Implantar como App da Web
// (Executar como: eu). Para outras pessoas: criar a propriedade SENHA_CHECKIN antes de liberar o acesso.
// o atalho do serviço é o link + ?chave=SENHA: entra sem digitar (a senha continua sendo conferida em cada pedido)
function doGet(e) {
  const chave = JSON.stringify(String((e && e.parameter && e.parameter.chave) || '')).replace(/</g, '\\\\u003c');
  return HtmlService.createHtmlOutput(PV_CHECKIN_.replace("SENHA = '';", () => 'SENHA = ' + chave + ';')).setTitle('Check-in PCAN-BR')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

` + porta + '\n' + servidor +
  '\n// A tela fica aqui dentro, para ser um arquivo só.\nconst PV_CHECKIN_ = [\n' + tela.split('\n').map(l => JSON.stringify(l)).join(',\n') + '\n].join("\\n");\n');
