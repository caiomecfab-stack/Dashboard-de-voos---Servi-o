/* Jogo do Levi · base: conteúdo, progresso, som e a lição em inglês. */
'use strict';

const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
const sorteia = a => a[Math.floor(Math.random() * a.length)];
const embaralha = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

/* ---------- conteúdo ---------- */
// fase, português, inglês, como se fala (escrito do jeito brasileiro), desenho
const PALAVRAS = [
  [1, 'BOLA', 'ball', 'BÓL', '⚽'], [1, 'GATO', 'cat', 'KÉT', '🐱'], [1, 'SAPO', 'frog', 'FRÓG', '🐸'], [1, 'PATO', 'duck', 'DÂK', '🦆'], [1, 'CASA', 'house', 'RÁUS', '🏠'],
  [2, 'BOLO', 'cake', 'KÊIK', '🎂'], [2, 'LOBO', 'wolf', 'UÔLF', '🐺'], [2, 'DADO', 'dice', 'DÁIS', '🎲'], [2, 'LUA', 'moon', 'MÚN', '🌙'], [2, 'OVO', 'egg', 'ÉG', '🥚'], [2, 'UVA', 'grape', 'GRÊIP', '🍇'], [2, 'SOL', 'sun', 'SÂN', '☀️'],
  [3, 'VACA', 'cow', 'CÁU', '🐮'], [3, 'CARRO', 'car', 'CÁR', '🚗'], [3, 'PORCO', 'pig', 'PÍG', '🐷'], [3, 'CAVALO', 'horse', 'RÓRS', '🐴'], [3, 'BANANA', 'banana', 'BANÉNA', '🍌'], [3, 'LIVRO', 'book', 'BÚK', '📘'], [3, 'PEIXE', 'fish', 'FÍCH', '🐟'],
  [0, 'CACHORRO', 'dog', 'DÓG', '🐶']
].map(([fase, pt, en, fala, icone]) => {
  const id = pt.toLowerCase();
  return { id, fase, pt, en, fala, icone, somEm: 'pt_em_' + id, somEn: 'en_' + en, somLento: 'en_s_' + en, grupo: 'palavras', chave: id };
});
const palavraEn = en => PALAVRAS.find(p => p.en === en);
/* números de 1 a 100, em português, em inglês e "como se fala" */
const PT_UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const PT_DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const EN_UN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_DEZ = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const FALA_UN = ['', 'UÁN', 'TÚ', 'THRÍ', 'FÓR', 'FÁIV', 'SÍKS', 'SÉVEN', 'ÊIT', 'NÁIN', 'TÉN', 'ILÉVEN', 'TUÉLV', 'THÂRTIIN', 'FÓRTIIN', 'FÍFTIIN', 'SÍKSTIIN', 'SÉVENTIIN', 'ÊITIIN', 'NÁINTIIN'];
const FALA_DEZ = ['', '', 'TUÊNTI', 'THÂRTI', 'FÓRTI', 'FÍFTI', 'SÍKSTI', 'SÉVENTI', 'ÊITI', 'NÁINTI'];
const extenso = (n, un, dez, liga, cem) => n === 100 ? cem : n < 20 ? un[n] : dez[Math.floor(n / 10)] + (n % 10 ? liga + un[n % 10] : '');
const NUMEROS = Array.from({ length: 100 }, (_, i) => {
  const n = i + 1;
  return {
    n, pt: extenso(n, PT_UN, PT_DEZ, ' e ', 'cem').toUpperCase(), en: extenso(n, EN_UN, EN_DEZ, '-', 'one hundred'),
    fala: extenso(n, FALA_UN, FALA_DEZ, '-', 'UÁN RÂNDRED'), icone: String(n),
    somEm: ['pt_onumero', 'pt_n' + n, 'pt_emingles'], somEn: 'en_n' + n, somLento: 'en_s_n' + n, grupo: 'numeros', chave: String(n)
  };
});
const ELOGIOS = [['pt_elogio1', 'VOCÊ CONSEGUIU!'], ['pt_elogio2', 'VOCÊ SE ESFORÇOU!'], ['pt_elogio3', 'VOCÊ NÃO DESISTIU!'], ['pt_elogio4', 'MANDOU BEM!']];

/* ---------- progresso ---------- */
const CHAVE = 'jogodolevi.v1';
const GRUPOS = ['estrelas', 'palavras', 'numeros', 'falas'];
function junta(a, b) {
  const r = { v: 2, estrelas: {}, palavras: {}, numeros: {}, falas: {}, segundos: 0, som: true };
  for (const g of GRUPOS) {
    const x = (a && a[g]) || {}, y = (b && b[g]) || {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) r[g][k] = Math.max(+x[k] || 0, +y[k] || 0);
  }
  r.segundos = Math.max(+(a && a.segundos) || 0, +(b && b.segundos) || 0);
  r.som = a && typeof a.som === 'boolean' ? a.som : true;
  return r;
}
let P = junta(null, null);
try { P = junta(JSON.parse(localStorage.getItem(CHAVE)), null); } catch (e) { /* sem armazenamento */ }

let docNuvem = null, gravando = false, pendente = false, timerNuvem = 0, aoSalvar = () => {};
function salvaLocal() { try { localStorage.setItem(CHAVE, JSON.stringify(P)); } catch (e) { /* ignora */ } }
function salva(mostrar) {
  salvaLocal(); agendaNuvem(); aoSalvar();
  if (mostrar) aviso('✔ PROGRESSO SALVO');
}
function agendaNuvem() {
  if (!docNuvem) return;
  pendente = true; clearTimeout(timerNuvem); timerNuvem = setTimeout(gravaNuvem, 1500);
}
async function gravaNuvem() {
  if (!docNuvem || gravando || !pendente) return;
  gravando = true; pendente = false;
  try { await docNuvem.set(JSON.parse(JSON.stringify(P))); } catch (e) { /* fica no aparelho */ }
  gravando = false;
  if (pendente) agendaNuvem();
}
async function ligaNuvem() {
  if (!window.claude || !window.claude.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user ? await user.id() : null;
    if (!id) return;
    const doc = db.collection('data/users/' + id).doc('progresso');
    const snap = await doc.get();
    if (!snap.exists && snap.metadata && snap.metadata.fromCache) return;
    if (snap.exists) P = junta(P, snap.data());
    docNuvem = doc;
    salva(false);
  } catch (e) { /* sem nuvem */ }
}
const totalEstrelas = () => Object.values(P.estrelas).reduce((s, n) => s + n, 0);
let timerAviso = 0;
function aviso(texto) {
  $('aviso').textContent = texto; $('aviso').hidden = false;
  clearTimeout(timerAviso); timerAviso = setTimeout(() => { $('aviso').hidden = true; }, 1800);
}

/* ---------- som ---------- */
let ac = null, vez = 0, falando = false, pacote = null;
const buffers = new Map();
function ligaSom() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { ac = null; }
}
function carrega(nome) {
  if (!buffers.has(nome)) {
    pacote = pacote || fetch('audios.json').then(r => (r.ok ? r.json() : Promise.reject(new Error('sem áudio')))).catch(e => { pacote = null; throw e; });
    buffers.set(nome, pacote
      .then(p => Uint8Array.from(atob(p[nome]), c => c.charCodeAt(0)).buffer)
      .then(a => new Promise((ok, erro) => ac.decodeAudioData(a, ok, erro)))
      .catch(() => { buffers.delete(nome); return null; }));
  }
  return buffers.get(nome);
}
/* uma voz só: nenhuma fala começa sem a anterior ter sido parada ou ter terminado */
const tocando = new Set();
function paraVozes() {
  for (const s of tocando) { s.onended = null; try { s.stop(); } catch (e) { /* já parou */ } s.disconnect(); }
  tocando.clear();
}
function calaBoca() { vez++; falando = false; paraVozes(); }
/* Fala em sequência, com uma pausa quando troca de língua. Devolve false se outra fala interrompeu. */
async function diz(...nomes) {
  calaBoca();
  const minha = vez;
  if (!ac || !P.som) { await espera(400); return minha === vez; }
  falando = true;
  let lingua = '';
  for (const nome of nomes) {
    const b = await carrega(nome);
    if (minha !== vez) return false;
    if (!b) continue;
    const nova = nome.slice(0, 2);
    if (lingua) { await espera(nova === lingua ? 90 : 500); if (minha !== vez) return false; }
    lingua = nova;
    // com o áudio suspenso (tela apagada, ligação), não enfileira: senão tudo toca junto depois
    if (ac.state !== 'running') { ac.resume().catch(() => {}); await espera(250); if (minha !== vez) return false; if (ac.state !== 'running') break; }
    paraVozes();
    await new Promise(fim => {
      const s = ac.createBufferSource();
      s.buffer = b; s.connect(ac.destination); tocando.add(s);
      const acabou = () => { clearTimeout(relogio); tocando.delete(s); fim(); };
      // só segue sem o aviso de "terminou" depois de folga grande, e parando a fala antes
      const relogio = setTimeout(() => { if (tocando.has(s)) { s.onended = null; try { s.stop(); } catch (e) { /* já parou */ } } acabou(); }, b.duration * 1000 + 2500);
      s.onended = acabou;
      s.start();
    });
    if (minha !== vez) return false;
  }
  falando = false;
  return minha === vez;
}
function tom(freq, dur, tipo, atraso, vol) {
  if (!ac || !P.som) return;
  const t = ac.currentTime + (atraso || 0), o = ac.createOscillator(), g = ac.createGain();
  o.type = tipo || 'square'; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
function ruido(dur, vol, corte) {
  if (!ac || !P.som) return;
  const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = 'lowpass'; f.frequency.value = corte || 1200; g.gain.value = vol || .25;
  s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
}
const somPegou = () => { tom(660, .1); tom(990, .16, 'square', .08); };
const somOps = () => { tom(220, .16, 'triangle', 0, .12); tom(180, .2, 'triangle', .1, .12); };
const somFesta = () => [523, 659, 784, 1047, 1319].forEach((f, i) => tom(f, .22, 'square', i * .08));
const somQuebra = () => { ruido(.22, .45, 900); tom(140, .1, 'triangle', 0, .14); };
const somToque = () => tom(520, .06, 'square', 0, .04);

/* ---------- lição em inglês, com fala da criança ---------- */
let ditado = null;
if (window.claude && window.claude.use) window.claude.use('dictation').then(d => { ditado = d; }).catch(() => {});
const Reconhece = window.claude ? null : (window.SpeechRecognition || window.webkitSpeechRecognition);
let fala = null, micRuim = false;
const PARECIDAS = { ball: ['ball', 'bol', 'bowl'], cat: ['cat', 'kat', 'cut'], frog: ['frog', 'frock'], duck: ['duck', 'dock', 'duc'], house: ['house', 'how'], dog: ['dog', 'doc'], fish: ['fish', 'fis'],
  one: ['one', '1', 'won'], two: ['two', '2', 'to', 'too'], three: ['three', '3', 'tree', 'free'], four: ['four', '4', 'for'], five: ['five', '5'], six: ['six', '6'], seven: ['seven', '7'], eight: ['eight', '8', 'ate'], nine: ['nine', '9'], ten: ['ten', '10'],
  sun: ['sun', 'son'], dice: ['dice', 'die'], car: ['car', 'ka'], cow: ['cow', 'cal'], egg: ['egg', 'eg'], moon: ['moon', 'mun'] };

/* Mostra "em português é X, em inglês é Y", ensina a pronúncia e espera a criança repetir. */
function licao(item) {
  return new Promise(pronto => {
    fala = { item, pronto, tentativas: 0, ouvindo: false };
    $('liIcone').textContent = item.icone;
    $('liPt').textContent = item.pt;
    $('liEn').textContent = item.en.toUpperCase();
    $('liFala').textContent = item.fala;
    $('liConta').hidden = !item.conta;
    $('liConta').textContent = item.conta ? item.conta.texto + ' = ' + item.conta.res + ' · ' + item.conta.en : '';
    $('liStatus').textContent = '';
    $('liMic').hidden = micRuim || !(ditado || Reconhece);
    $('licao').hidden = false;
    $('liOk').focus({ preventScroll: true });
    diz(...[].concat(item.somEm), item.somEn, ...(item.conta ? item.conta.somEn : []), 'pt_diga', item.somEn);
  });
}
function fechaLicao(disse, perfeito) {
  const f = fala; if (!f) return;
  fala = null;
  if (f.parar) f.parar();
  $('licao').hidden = true;
  if (!disse) { calaBoca(); f.pronto(); return; }
  P.falas[f.item.en] = (P.falas[f.item.en] || 0) + 1; salva(true); somFesta();
  // o jogo só continua depois do elogio em inglês, para o português não entrar por cima
  diz(perfeito ? 'en_awesome' : 'en_great').then(() => f.pronto());
}
$('liOuvir').addEventListener('click', () => fala && diz(...[].concat(fala.item.somEm), fala.item.somEn, ...(fala.item.conta ? fala.item.conta.somEn : [])));
$('liDevagar').addEventListener('click', () => fala && diz(fala.item.somLento));
$('liOk').addEventListener('click', () => fechaLicao(true));
$('liPular').addEventListener('click', () => fechaLicao(false));
$('liMic').addEventListener('click', () => {
  const f = fala; if (!f || f.ouvindo) return;
  const en = f.item.en;
  f.ouvindo = true; calaBoca();
  $('liStatus').textContent = 'Estou ouvindo… diga: ' + en.toUpperCase();
  const ouvido = [];
  const avalia = () => {
    if (fala !== f || !f.ouvindo) return;
    f.ouvindo = false; if (f.parar) f.parar(); f.parar = null;
    const dito = ' ' + (ouvido.join(' ').toLowerCase().match(/[a-z0-9]+/g) || []).join(' ') + ' ';
    const aceitas = (PARECIDAS[en] || [en]).concat(f.item.n ? [String(f.item.n)] : []);
    if (aceitas.some(a => dito.includes(' ' + a.replace('-', ' ') + ' '))) return fechaLicao(true, true);
    f.tentativas++;
    if (f.tentativas >= 2) return fechaLicao(true);
    $('liStatus').textContent = 'Boa tentativa! Escute e diga de novo.';
    diz('pt_outra', f.item.somLento);
  };
  const semMic = () => {
    micRuim = true; f.ouvindo = false; $('liMic').hidden = true;
    $('liStatus').textContent = 'O microfone não funciona aqui. Diga em voz alta e toque em FALEI!';
  };
  if (ditado) {
    let parcial = '';
    const off1 = ditado.onFinal(e => ouvido.push(e.text));
    const off2 = ditado.onPartial(e => { if (e.text) parcial = e.text; });
    const relogio = setTimeout(async () => {
      try { await ditado.stop(); } catch (e) { /* já parou */ }
      ouvido.push(parcial); avalia();
    }, 4500);
    f.parar = () => { clearTimeout(relogio); off1(); off2(); ditado.stop().catch(() => {}); };
    ditado.start({ language: 'en' }).catch(() => { if (f.parar) f.parar(); f.parar = null; semMic(); });
  } else {
    const r = new Reconhece();
    r.lang = 'en-US'; r.maxAlternatives = 4;
    r.onresult = e => { for (const alt of e.results[0]) ouvido.push(alt.transcript); };
    r.onerror = e => { if (/not-allowed|audio-capture|service/.test(e.error)) semMic(); };
    r.onend = avalia;
    f.parar = () => { r.onend = null; try { r.abort(); } catch (e) { /* já parou */ } };
    try { r.start(); } catch (e) { semMic(); }
  }
});
