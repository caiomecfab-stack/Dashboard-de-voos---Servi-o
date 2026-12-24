// Gera checkin-web.gs: o check-in em UM arquivo, para publicar como App da Web. Rode: node painel-da-relacao/gerar-checkin-web.js
const fs = require('fs'), D = __dirname + '/';
const g = fs.readFileSync(D + 'PainelVoo.gs', 'utf8'), html = fs.readFileSync(D + 'CheckIn.html', 'utf8');
const trecho = (de, ate) => { const i = g.indexOf(de), j = ate ? g.indexOf(ate) : g.length; if (i < 0 || j < i) throw new Error('não achei ' + de); return g.slice(i, j); };
fs.writeFileSync(D + 'checkin-web.gs', `// CHECK-IN pelo link (gerado por gerar-checkin-web.js).
// Projeto novo em script.google.com, na conta do serviço: colar aqui e Implantar como App da Web
// (Executar como: eu · Quem pode acessar: somente eu).
function doGet() {
  return HtmlService.createHtmlOutput(PV_CHECKIN_).setTitle('Check-in PCAN-BR')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

` + trecho('/** Relações "RELA', '/** Rodar UMA vez') + trecho('function PV_sa_', '// ======================= CAIXA') + trecho('// ======================= EDIÇÃO') +
  '\n// A tela fica aqui dentro, para ser um arquivo só.\nconst PV_CHECKIN_ = [\n' + html.split('\n').map(l => JSON.stringify(l)).join(',\n') + '\n].join("\\n");\n');
