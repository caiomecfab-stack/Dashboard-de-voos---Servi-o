/* Jogo do Levi · demonstração
   Mundo 3D (Three.js) com três ilhas abertas: letras, números e animais.
   Falas em audio/, empacotadas em audios.json (ver gerar_audios.py). Progresso no aparelho e, quando disponível, na nuvem. */
(function () {
'use strict';

const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
const sorteia = a => a[Math.floor(Math.random() * a.length)];

/* ---------- conteúdo ---------- */
const PALAVRAS = [
  { id: 'bola', pt: 'BOLA', en: 'ball', icone: '⚽' },
  { id: 'gato', pt: 'GATO', en: 'cat', icone: '🐱' },
  { id: 'sapo', pt: 'SAPO', en: 'frog', icone: '🐸' },
  { id: 'pato', pt: 'PATO', en: 'duck', icone: '🦆' },
  { id: 'casa', pt: 'CASA', en: 'house', icone: '🏠' }
];
const BICHOS = [
  { id: 'cat', pt: 'GATO', icone: '🐱', somPt: 'pt_w_gato' },
  { id: 'dog', pt: 'CACHORRO', icone: '🐶', somPt: 'pt_a_cachorro' },
  { id: 'frog', pt: 'SAPO', icone: '🐸', somPt: 'pt_w_sapo' },
  { id: 'duck', pt: 'PATO', icone: '🦆', somPt: 'pt_w_pato' },
  { id: 'fish', pt: 'PEIXE', icone: '🐟', somPt: 'pt_a_peixe' }
];
const NUM_PT = ['UM', 'DOIS', 'TRÊS', 'QUATRO', 'CINCO', 'SEIS', 'SETE', 'OITO', 'NOVE', 'DEZ'];
const NUM_EN = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const ELOGIOS = [
  ['pt_elogio1', 'VOCÊ CONSEGUIU!', 'en_didit', 'YOU DID IT!'],
  ['pt_elogio2', 'VOCÊ SE ESFORÇOU!', 'en_great', 'GREAT JOB!'],
  ['pt_elogio3', 'VOCÊ NÃO DESISTIU!', 'en_awesome', 'AWESOME!'],
  ['pt_elogio4', 'MANDOU BEM!', 'en_great', 'GREAT JOB!']
];

/* ---------- progresso ---------- */
const CHAVE = 'jogodolevi.v1';
const vazio = () => ({ v: 1, estrelas: { letras: 0, numeros: 0, animais: 0 }, palavras: {}, numeros: {}, bichos: {}, falas: {}, segundos: 0, som: true });
function junta(a, b) {
  const r = vazio();
  for (const g of ['estrelas', 'palavras', 'numeros', 'bichos', 'falas']) {
    const x = (a && a[g]) || {}, y = (b && b[g]) || {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) r[g][k] = Math.max(+x[k] || 0, +y[k] || 0);
  }
  r.segundos = Math.max(+(a && a.segundos) || 0, +(b && b.segundos) || 0);
  r.som = a && typeof a.som === 'boolean' ? a.som : true;
  return r;
}
let P = vazio();
try { P = junta(JSON.parse(localStorage.getItem(CHAVE)), null); } catch (e) { /* sem armazenamento: começa do zero */ }

let docNuvem = null, gravando = false, pendente = false, timerNuvem = 0;
function salvaLocal() { try { localStorage.setItem(CHAVE, JSON.stringify(P)); } catch (e) { /* ignora */ } }
function salva(mostrar) {
  salvaLocal();
  agendaNuvem();
  atualizaEstrelas();
  if (mostrar) aviso('✔ PROGRESSO SALVO');
}
function agendaNuvem() {
  if (!docNuvem) return;
  pendente = true;
  clearTimeout(timerNuvem);
  timerNuvem = setTimeout(gravaNuvem, 1500);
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
  } catch (e) { /* sem nuvem: segue no aparelho */ }
}
function atualizaEstrelas() {
  const e = P.estrelas;
  $('nEstrelas').textContent = e.letras + e.numeros + e.animais;
  $('eLetras').textContent = e.letras; $('eNumeros').textContent = e.numeros; $('eAnimais').textContent = e.animais;
}
let timerAviso = 0;
function aviso(texto) {
  $('aviso').textContent = texto; $('aviso').hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => { $('aviso').hidden = true; }, 1800);
}

/* ---------- som ---------- */
let ac = null, fonte = null, vez = 0, falando = false;
const buffers = new Map();
let pacote = null;
function ligaSom() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
  } catch (e) { ac = null; }
}
function carrega(nome) {
  if (!buffers.has(nome)) {
    pacote = pacote || fetch('audios.json')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('sem áudio'))))
      .catch(e => { pacote = null; throw e; });
    buffers.set(nome, pacote
      .then(p => Uint8Array.from(atob(p[nome]), c => c.charCodeAt(0)).buffer)
      .then(a => new Promise((ok, erro) => ac.decodeAudioData(a, ok, erro)))
      .catch(() => { buffers.delete(nome); return null; }));
  }
  return buffers.get(nome);
}
function calaBoca() { vez++; falando = false; if (fonte) { try { fonte.stop(); } catch (e) { /* já parou */ } fonte = null; } }
/* Fala em sequência. Devolve false se outra fala interrompeu. */
async function diz(...nomes) {
  calaBoca();
  const minha = vez;
  if (!ac || !P.som) { await espera(500); return minha === vez; }
  falando = true;
  for (const nome of nomes) {
    const b = await carrega(nome);
    if (minha !== vez) return false;
    if (!b) continue;
    await new Promise(fim => {
      const s = ac.createBufferSource();
      s.buffer = b; s.connect(ac.destination); s.onended = fim; fonte = s; s.start();
      setTimeout(fim, b.duration * 1000 + 400);
    });
    if (minha !== vez) return false;
    await espera(90);
  }
  falando = false;
  return minha === vez;
}
const dizSeLivre = (...n) => { if (!falando) diz(...n); };
function tom(freq, dur, tipo, atraso, vol) {
  if (!ac || !P.som) return;
  const t = ac.currentTime + (atraso || 0), o = ac.createOscillator(), g = ac.createGain();
  o.type = tipo || 'sine'; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
const somPegou = () => { tom(660, .12, 'triangle'); tom(990, .18, 'triangle', .09); };
const somOps = () => { tom(240, .18, 'sine'); tom(200, .2, 'sine', .1); };
const somFesta = () => [523, 659, 784, 1047].forEach((f, i) => tom(f, .3, 'triangle', i * .09));
const somPulo = () => { tom(300, .1, 'square', 0, .04); tom(520, .12, 'square', .06, .04); };

/* ---------- cena 3D ---------- */
const canvas = $('mundo');
let renderer;
try {
  if (!window.THREE) throw new Error('sem biblioteca');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  $('inicioTexto').textContent = 'Não foi possível abrir o 3D neste aparelho. Verifique a internet e abra no Chrome ou Safari atualizado.';
  $('jogar').hidden = true;
  return;
}
const T = window.THREE;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;

const cena = new T.Scene();
function textura(w, h, desenha) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  desenha(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
cena.background = textura(8, 256, (g, w, h) => {
  const d = g.createLinearGradient(0, 0, 0, h);
  d.addColorStop(0, '#3f8ef0'); d.addColorStop(.6, '#9adcff'); d.addColorStop(1, '#ffe9c4');
  g.fillStyle = d; g.fillRect(0, 0, w, h);
});
cena.fog = new T.Fog('#bfe6ff', 55, 130);
const camera = new T.PerspectiveCamera(48, 1, .1, 300);
cena.add(new T.HemisphereLight('#dff3ff', '#7b9a4e', 1.7));
const sol = new T.DirectionalLight('#fff2d6', 2.1);
sol.castShadow = true;
sol.shadow.mapSize.set(window.innerWidth < 800 ? 1024 : 2048, window.innerWidth < 800 ? 1024 : 2048);
Object.assign(sol.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
sol.shadow.bias = -.0006;
cena.add(sol, sol.target);

const materiais = new Map();
function mat(cor, extra) {
  const k = cor + JSON.stringify(extra || {});
  if (!materiais.has(k)) materiais.set(k, new T.MeshStandardMaterial(Object.assign({ color: cor, roughness: .8, flatShading: false }, extra)));
  return materiais.get(k);
}
function peca(geo, cor, x, y, z, pai, sombra) {
  const m = new T.Mesh(geo, typeof cor === 'string' ? mat(cor) : cor);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = sombra !== false; m.receiveShadow = true;
  (pai || cena).add(m);
  return m;
}
const esfera = (r, n) => new T.SphereGeometry(r, n || 20, n ? Math.max(8, n - 6) : 14);
const caixa = (x, y, z) => new T.BoxGeometry(x, y, z);
const cil = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 20);
const cone = (r, h, n) => new T.ConeGeometry(r, h, n || 16);

/* mar e nuvens */
const marGeo = new T.PlaneGeometry(320, 320, 48, 48); marGeo.rotateX(-Math.PI / 2);
const mar = peca(marGeo, mat('#2f9fd8', { roughness: .35, metalness: .15, flatShading: true }), 0, -7, -20, cena, false);
const nuvens = [];
for (let i = 0; i < 12; i++) {
  const n = new T.Group();
  for (let j = 0; j < 4; j++) peca(esfera(1.4 + Math.random(), 10), mat('#ffffff', { emissive: '#8899aa', emissiveIntensity: .25 }), j * 1.8 - 2.6, Math.random(), Math.random(), n, false);
  n.position.set(Math.random() * 120 - 60, 4 + Math.random() * 10, -45 - Math.random() * 30);
  cena.add(n); nuvens.push(n);
}

/* ilhas, pontes e área onde dá para andar */
const AREAS = [
  { c: true, x: 0, z: 0, r: 9 },
  { c: true, x: -26, z: 0, r: 11 },
  { c: true, x: 26, z: 0, r: 11 },
  { x0: -16, x1: 16, z0: -31, z1: -20 },
  { x0: -16, x1: -8, z0: -2, z1: 2 },
  { x0: 8, x1: 16, z0: -2, z1: 2 },
  { x0: -2, x1: 2, z0: -21, z1: -8 }
];
const andavel = (x, z) => AREAS.some(a => a.c
  ? Math.hypot(x - a.x, z - a.z) <= a.r - .5
  : x >= a.x0 + .3 && x <= a.x1 - .3 && z >= a.z0 - .2 && z <= a.z1 + .2);

function ilhaRedonda(x, z, r, grama) {
  peca(cil(r, r * .96, 1, 40), grama, x, -.5, z);
  peca(cil(r * .96, r * .92, .6, 40), '#b98252', x, -1.3, z);
  peca(cil(r * .92, r * .25, 5, 14), mat('#8d6a55', { flatShading: true }), x, -4.1, z);
}
ilhaRedonda(0, 0, 9, '#8ed36b');
ilhaRedonda(-26, 0, 11, '#ffd36e');
ilhaRedonda(26, 0, 11, '#6fcf8a');
peca(caixa(32, 1, 11), '#8fc7f2', 0, -.5, -25.5);
peca(caixa(31, .6, 10), '#b98252', 0, -1.3, -25.5);
const base = peca(cil(20, 4, 4.5, 8), mat('#8d6a55', { flatShading: true }), 0, -3.8, -25.5); base.scale.z = .26;
function ponte(x0, x1, z0, z1) {
  const emX = x1 - x0 > z1 - z0, total = emX ? x1 - x0 : z1 - z0, n = Math.round(total / .9);
  for (let i = 0; i < n; i++) {
    const p = (i + .5) * total / n;
    peca(caixa(emX ? total / n - .12 : x1 - x0, .25, emX ? z1 - z0 : total / n - .12), i % 2 ? '#c98e55' : '#b97f49',
      emX ? x0 + p : (x0 + x1) / 2, -.12, emX ? (z0 + z1) / 2 : z0 + p);
  }
  for (let i = 0; i <= 3; i++) for (const lado of [0, 1]) {
    peca(cil(.14, .14, 1.1, 8), '#8a5a34', emX ? x0 + total * i / 3 : (lado ? x1 : x0), .45, emX ? (lado ? z1 : z0) : z0 + total * i / 3);
  }
}
ponte(-16, -8, -2, 2); ponte(8, 16, -2, 2); ponte(-2, 2, -21, -8);

function arvore(x, z, s, cor) {
  const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s || 1); cena.add(g);
  peca(cil(.22, .34, 1.6, 8), '#8a5a34', 0, .8, 0, g);
  const copa = mat(cor || '#2fae66', { flatShading: true });
  peca(new T.IcosahedronGeometry(1.15, 0), copa, 0, 2.2, 0, g);
  peca(new T.IcosahedronGeometry(.75, 0), copa, .5, 3, .2, g);
}
[[-7, -4], [7, -4.5], [-33, -6], [-34, 3], [-27, -9.5], [-19, -8], [33, -6.5], [35, 2], [21, -9], [-15, -29.6], [15, -29.6]]
  .forEach((p, i) => arvore(p[0], p[1], .8 + (i % 3) * .18, i % 4 === 1 ? '#ef7fae' : i % 4 === 3 ? '#1f9a8a' : '#2fae66'));
for (let i = 0; i < 90; i++) {
  const a = sorteia([AREAS[0], AREAS[1], AREAS[2]]), ang = Math.random() * 6.28, d = (.55 + Math.random() * .4) * a.r;
  peca(esfera(.14, 8), sorteia(['#ffffff', '#ff8fb0', '#ffe14d', '#b58cff']), a.x + Math.cos(ang) * d, .08, a.z + Math.sin(ang) * d, cena, false);
}

function placa(texto, x, y, z, cor) {
  const t = textura(512, 144, (g, w, h) => {
    g.fillStyle = cor; g.beginPath(); g.roundRect ? g.roundRect(8, 8, w - 16, h - 16, 60) : g.rect(8, 8, w - 16, h - 16); g.fill();
    g.fillStyle = '#fff'; g.font = '800 70px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, w / 2, h / 2 + 6);
  });
  const s = new T.Sprite(new T.SpriteMaterial({ map: t }));
  s.scale.set(6.4, 1.8, 1); s.position.set(x, y, z); cena.add(s);
}

/* ---------- personagem e Bip ---------- */
const heroi = new T.Group(); cena.add(heroi);
const corpo = new T.Group(); heroi.add(corpo);
peca(new T.CapsuleGeometry(.42, .45, 6, 14), '#3a8fe8', 0, 1.02, 0, corpo);
peca(esfera(.46), '#e8b08a', 0, 1.92, 0, corpo);
peca(new T.SphereGeometry(.49, 20, 10, 0, Math.PI * 2, 0, Math.PI * .48), '#ff6b4a', 0, 2, 0, corpo);
peca(caixa(.52, .08, .36), '#ff6b4a', 0, 2.08, .5, corpo);
for (const x of [-.16, .16]) peca(esfera(.065, 10), '#1c2a4a', x, 1.92, .43, corpo);
peca(caixa(.56, .62, .26), '#ffc531', 0, 1.1, -.46, corpo);
function membro(x, y, cor, comp, r) {
  const g = new T.Group(); g.position.set(x, y, 0); corpo.add(g);
  peca(new T.CapsuleGeometry(r, comp, 4, 10), cor, 0, -comp / 2 - r * .5, 0, g);
  return g;
}
const pernaE = membro(-.2, .66, '#28385e', .36, .15), pernaD = membro(.2, .66, '#28385e', .36, .15);
const bracoE = membro(-.54, 1.36, '#e8b08a', .42, .11), bracoD = membro(.54, 1.36, '#e8b08a', .42, .11);
heroi.position.set(0, 0, 3);

const bip = new T.Group(); cena.add(bip);
peca(esfera(.42), mat('#f4f7ff', { roughness: .3, metalness: .25 }), 0, 0, 0, bip);
peca(esfera(.31), '#1c2a4a', 0, .03, .16, bip, false);
for (const x of [-.12, .12]) peca(esfera(.07, 10), mat('#6ff4ff', { emissive: '#3fd8ee', emissiveIntensity: 1 }), x, .07, .46, bip, false);
peca(cil(.03, .03, .3, 6), '#8a96b8', 0, .52, 0, bip);
peca(esfera(.1, 10), mat('#ffc531', { emissive: '#ffb000', emissiveIntensity: .8 }), 0, .72, 0, bip);
for (const x of [-.48, .48]) peca(esfera(.14, 10), '#ff6b4a', x, -.05, 0, bip);
bip.position.set(1.2, 2.4, 3);

/* ---------- partículas ---------- */
const particulas = [];
const confeteGeo = caixa(.18, .18, .05);
function festeja3d(pos, n) {
  const qtd = matchMedia('(prefers-reduced-motion: reduce)').matches ? 12 : n || 70;
  for (let i = 0; i < qtd; i++) {
    const m = peca(confeteGeo, sorteia(['#ff6b4a', '#ffc531', '#2fae66', '#3a8fe8', '#b58cff']), pos.x, pos.y + 1.5, pos.z, cena, false);
    particulas.push({ m, v: new T.Vector3(Math.random() * 8 - 4, 4 + Math.random() * 6, Math.random() * 8 - 4), vida: 1.8 });
  }
}
function poeira(pos) {
  for (let i = 0; i < 8; i++) {
    const m = peca(esfera(.12, 8), '#fff3d6', pos.x, .15, pos.z, cena, false);
    particulas.push({ m, v: new T.Vector3(Math.cos(i * .8) * 2, 1, Math.sin(i * .8) * 2), vida: .4 });
  }
}

/* ---------- controle ---------- */
const teclas = {};
let destino = [], joy = { x: 0, y: 0 }, vy = 0, noAr = false, fase = 0, parado = 0, jogando = false, travado = 0;
const modalAberto = () => !$('falar').hidden || !$('mapa').hidden || !$('areaPais').hidden || !$('inicio').hidden;
addEventListener('keydown', e => {
  if (modalAberto()) return;
  teclas[e.code] = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'Space') pula();
});
addEventListener('keyup', e => { teclas[e.code] = false; });
function soltaTudo() { for (const k in teclas) teclas[k] = false; joy.x = joy.y = 0; destino = []; $('joy').firstChild.style.transform = ''; }
addEventListener('blur', soltaTudo);
function pula() {
  if (noAr || modalAberto()) return;
  noAr = true; vy = 8.5; somPulo();
}
$('pular').addEventListener('pointerdown', e => { e.preventDefault(); pula(); });
$('pular').addEventListener('click', e => { if (e.detail === 0) pula(); });

const joyEl = $('joy');
let joyId = null;
function moveJoy(e) {
  const r = joyEl.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46;
  const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; }
  joy.x = x; joy.y = y; destino = [];
  joyEl.firstChild.style.transform = `translate(${x * 40}px,${y * 40}px)`;
}
joyEl.addEventListener('pointerdown', e => { joyId = e.pointerId; joyEl.setPointerCapture(joyId); moveJoy(e); });
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joyEl.addEventListener(ev, () => { joyId = null; joy.x = joy.y = 0; joyEl.firstChild.style.transform = ''; });

/* tocar no chão: o personagem vai até lá, passando pelas pontes */
const PORTOES = {
  letras: [{ x: -7, z: 0 }, { x: -17.5, z: 0 }],
  animais: [{ x: 7, z: 0 }, { x: 17.5, z: 0 }],
  numeros: [{ x: 0, z: -7 }, { x: 0, z: -22 }]
};
const regiao = (x, z) => x < -8.6 ? 'letras' : x > 8.6 ? 'animais' : z < -8.6 ? 'numeros' : 'praca';
function rota(alvo) {
  const p = heroi.position, de = regiao(p.x, p.z), para = regiao(alvo.x, alvo.z), caminho = [];
  if (de !== para) {
    if (de !== 'praca') caminho.push(PORTOES[de][1], PORTOES[de][0]);
    if (para !== 'praca') caminho.push(PORTOES[para][0], PORTOES[para][1]);
  }
  caminho.push(alvo);
  return caminho;
}
const raio = new T.Raycaster(), chao = new T.Plane(new T.Vector3(0, 1, 0), 0), ponto = new T.Vector3();
const marca = peca(new T.TorusGeometry(.55, .09, 8, 28), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: .6 }), 0, .1, 0, cena, false);
marca.rotation.x = Math.PI / 2; marca.visible = false;
let dedo = null;
function tocaChao(e) {
  raio.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, camera);
  if (raio.ray.intersectPlane(chao, ponto) && andavel(ponto.x, ponto.z)) {
    destino = rota({ x: ponto.x, z: ponto.z });
    marca.position.set(ponto.x, .12, ponto.z); marca.visible = true;
  }
}
canvas.addEventListener('pointerdown', e => { if (!jogando || modalAberto()) return; dedo = e.pointerId; tocaChao(e); });
canvas.addEventListener('pointermove', e => { if (e.pointerId === dedo) tocaChao(e); });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { dedo = null; });

function anda(dt) {
  const p = heroi.position;
  let dx = (teclas.ArrowRight || teclas.KeyD ? 1 : 0) - (teclas.ArrowLeft || teclas.KeyA ? 1 : 0) + joy.x;
  let dz = (teclas.ArrowDown || teclas.KeyS ? 1 : 0) - (teclas.ArrowUp || teclas.KeyW ? 1 : 0) + joy.y;
  let limite = 7.5 * dt;
  if (Math.hypot(dx, dz) > .15) destino = [];
  else {
    dx = dz = 0;
    while (destino.length) {
      const a = destino[0], d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d < .35) { destino.shift(); continue; }
      dx = (a.x - p.x) / d; dz = (a.z - p.z) / d; limite = Math.min(limite, d);
      break;
    }
    if (!destino.length) marca.visible = false;
  }
  const m = Math.hypot(dx, dz);
  let andou = 0;
  if (m > 0) {
    const f = limite / Math.max(m, 1);
    const ax = p.x, az = p.z, nx = ax + dx * f, nz = az + dz * f;
    if (andavel(nx, nz)) { p.x = nx; p.z = nz; }
    else if (andavel(nx, az)) p.x = nx;
    else if (andavel(ax, nz)) p.z = nz;
    andou = Math.hypot(p.x - ax, p.z - az);
    const alvoAng = Math.atan2(dx, dz);
    let dif = alvoAng - heroi.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
    heroi.rotation.y += dif * Math.min(1, dt * 12);
  }
  travado = destino.length && andou < .01 ? travado + dt : 0;
  if (travado > .6) { destino = []; marca.visible = false; }
  const correndo = andou > .005;
  parado = correndo || noAr ? 0 : parado + dt;
  fase += correndo ? dt * 11 : 0;
  const balanco = correndo ? Math.sin(fase) * .75 : 0;
  pernaE.rotation.x = balanco; pernaD.rotation.x = -balanco;
  bracoE.rotation.x = -balanco * .8; bracoD.rotation.x = balanco * .8;
  if (noAr) {
    vy -= 24 * dt; p.y += vy * dt;
    if (p.y <= 0) { p.y = 0; noAr = false; corpo.scale.set(1.2, .8, 1.2); poeira(p); }
  }
  corpo.scale.lerp(um, Math.min(1, dt * 10));
  corpo.position.y = correndo ? Math.abs(Math.sin(fase)) * .09 : 0;
}
const um = new T.Vector3(1, 1, 1);

/* ---------- cartão da tarefa ---------- */
let repetir = () => {};
$('tOuvir').addEventListener('click', () => repetir());
function cartao(icone, titulo, conteudo) {
  $('tIcone').textContent = icone; $('tTitulo').textContent = titulo;
  const t = $('tTexto'); t.textContent = '';
  if (typeof conteudo === 'string') t.textContent = conteudo; else t.appendChild(conteudo);
  $('tarefa').hidden = false;
}
let timerFesta = 0;
function comemora() {
  const e = sorteia(ELOGIOS);
  $('festaPt').textContent = e[1]; $('festaEn').textContent = e[3]; $('festa').hidden = false;
  clearTimeout(timerFesta);
  timerFesta = setTimeout(() => { $('festa').hidden = true; }, 2600);
  somFesta(); festeja3d(heroi.position);
  return [e[0], e[2]];
}

/* ---------- falar em inglês ---------- */
let ditado = null;
if (window.claude && window.claude.use) window.claude.use('dictation').then(d => { ditado = d; }).catch(() => {});
const Reconhece = window.claude ? null : (window.SpeechRecognition || window.webkitSpeechRecognition);
let fala = null, micRuim = false;
const PARECIDAS = { ball: ['ball', 'bol'], cat: ['cat', 'kat', 'cut'], frog: ['frog', 'frock'], duck: ['duck', 'dock', 'duc'], house: ['house', 'how'], dog: ['dog', 'doc'], fish: ['fish', 'fis'],
  one: ['one', '1', 'won'], two: ['two', '2', 'to', 'too'], three: ['three', '3', 'tree', 'free'], four: ['four', '4', 'for'], five: ['five', '5'], six: ['six', '6'], seven: ['seven', '7'], eight: ['eight', '8', 'ate'], nine: ['nine', '9'], ten: ['ten', '10'] };

function pedeFala(item) {
  return new Promise(pronto => {
    soltaTudo();
    fala = { ...item, pronto, tentativas: 0, ouvindo: false };
    $('falaIcone').textContent = item.icone;
    $('falaPalavra').textContent = item.en.toUpperCase();
    $('falaPt').textContent = 'Em português: ' + item.pt;
    $('falaStatus').textContent = '';
    $('falaMic').hidden = micRuim || !(ditado || Reconhece);
    $('falar').hidden = false;
    $('falaOk').focus();
    diz('pt_fale', item.som);
  });
}
function fechaFala(disse, perfeito) {
  const f = fala; if (!f) return;
  fala = null;
  if (f.parar) f.parar();
  $('falar').hidden = true;
  if (disse) {
    P.falas[f.en] = (P.falas[f.en] || 0) + 1; salva(true);
    somFesta(); festeja3d(heroi.position, 30);
    diz(perfeito ? 'en_awesome' : 'en_great');
  } else calaBoca();
  f.pronto();
}
$('falaOuvir').addEventListener('click', () => fala && diz(fala.som));
$('falaOk').addEventListener('click', () => fechaFala(true));
$('falaPular').addEventListener('click', () => fechaFala(false));
$('falaMic').addEventListener('click', () => {
  const f = fala; if (!f || f.ouvindo) return;
  f.ouvindo = true; calaBoca();
  $('falaStatus').textContent = 'Estou ouvindo… fale: ' + f.en.toUpperCase();
  const ouvido = [];
  const avalia = () => {
    if (fala !== f || !f.ouvindo) return;
    f.ouvindo = false; if (f.parar) f.parar(); f.parar = null;
    const palavras = ouvido.join(' ').toLowerCase().match(/[a-z0-9]+/g) || [];
    if ((PARECIDAS[f.en] || [f.en]).some(w => palavras.includes(w))) return fechaFala(true, true);
    f.tentativas++;
    if (f.tentativas >= 2) return fechaFala(true);
    $('falaStatus').textContent = 'Boa tentativa! Escute e fale de novo.';
    diz('pt_ouviu', f.som);
  };
  const semMic = () => {
    micRuim = true; f.ouvindo = false; $('falaMic').hidden = true;
    $('falaStatus').textContent = 'O microfone não está disponível aqui. Fale em voz alta e toque em FALEI!';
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
    ditado.start({ language: 'en' }).catch(() => { f.parar(); f.parar = null; semMic(); });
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

/* ---------- atividade 1: letras ---------- */
placa('LETRAS', -26, 6.2, -10, '#e8890c');
const letras = (() => {
  const C = { x: -26, z: 0 };
  let palavra = null, pos = 0, blocos = [], erros = 0, ultima = '', serie = 0, viuIntro = false;
  const texturas = new Map();
  function bloco(letra, cor) {
    const k = letra + cor;
    if (!texturas.has(k)) texturas.set(k, new T.MeshStandardMaterial({ roughness: .6, map: textura(256, 256, g => {
      g.fillStyle = cor; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#fff'; g.fillRect(22, 22, 212, 212);
      g.fillStyle = '#1c2a4a'; g.font = '700 170px Andika, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(letra, 128, 136);
    }) }));
    return peca(caixa(1.35, 1.35, 1.35), texturas.get(k));
  }
  function limpa() { blocos.forEach(b => cena.remove(b.m)); blocos = []; }
  function lugares(n) {
    const r = [];
    for (let t = 0; r.length < n && t < 500; t++) {
      const ang = Math.random() * 6.28, d = 2 + Math.random() * 6.3;
      // em tela em pé, espalha menos para os lados para as letras caberem
      const q = { x: C.x + Math.cos(ang) * d * (camera.aspect < 1 ? .7 : 1), z: C.z + Math.sin(ang) * d * .8 };
      if (r.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 2.6) && Math.hypot(heroi.position.x - q.x, heroi.position.z - q.z) > 3.5) r.push(q);
    }
    return r;
  }
  function desenha() {
    const casas = document.createElement('div'); casas.className = 'casas';
    const dica = (P.palavras[palavra.id] || 0) < 3;
    [...palavra.pt].forEach((l, i) => {
      const c = document.createElement('div'); c.className = 'casa' + (i < pos ? ' ok' : i === pos ? ' vez' : '');
      c.textContent = i < pos || dica ? l : ''; casas.appendChild(c);
    });
    cartao(palavra.icone, 'PEGUE AS LETRAS · ' + palavra.en.toUpperCase(), casas);
  }
  function nova() {
    limpa();
    const menor = Math.min(...PALAVRAS.map(p => P.palavras[p.id] || 0));
    let opcoes = PALAVRAS.filter(p => (P.palavras[p.id] || 0) === menor && p.id !== ultima);
    if (!opcoes.length) opcoes = PALAVRAS.filter(p => p.id !== ultima);
    palavra = sorteia(opcoes); ultima = palavra.id; pos = 0; erros = 0;
    const lista = [...palavra.pt];
    if (P.estrelas.letras >= 3) { const extra = [...'BCGLPST'].filter(l => !lista.includes(l)); lista.push(sorteia(extra)); }
    const cores = ['#ff6b4a', '#3a8fe8', '#2fae66', '#b58cff', '#e8890c'];
    lugares(lista.length).forEach((q, i) => {
      const m = bloco(lista[i], cores[i % cores.length]);
      m.position.set(q.x, 1.1, q.z);
      blocos.push({ m, letra: lista[i], fora: true, fim: 0 });
    });
    desenha();
    const audios = ['pt_w_' + palavra.id, 'en_' + palavra.en];
    if (!viuIntro) { viuIntro = true; audios.unshift('pt_letras'); }
    diz(...audios);
  }
  async function termina() {
    const feita = palavra, s = serie;
    palavra = null;
    P.palavras[feita.id] = (P.palavras[feita.id] || 0) + 1; P.estrelas.letras++; salva(true);
    const elogio = comemora();
    await diz('pt_w_' + feita.id, 'en_' + feita.en, ...elogio);
    await espera(400);
    if (s !== serie) return;
    await pedeFala({ en: feita.en, pt: feita.pt, icone: feita.icone, som: 'en_say_' + feita.en });
    await espera(1200);
    if (s === serie) nova();
  }
  return {
    entra() { serie++; nova(); repetir = () => palavra && diz('pt_w_' + palavra.id, 'en_' + palavra.en); },
    sai() { serie++; palavra = null; limpa(); },
    atualiza(dt, t) {
      const p = heroi.position;
      blocos.forEach((b, i) => {
        if (b.fim > 0) { b.fim -= dt; b.m.position.y += dt * 9; b.m.scale.multiplyScalar(1 - dt * 2.5); b.m.rotation.y += dt * 12; if (b.fim <= 0) b.m.visible = false; return; }
        if (!b.m.visible || !palavra) return;
        const brilha = erros >= 2 && b.letra === palavra.pt[pos];
        b.m.position.y = 1.1 + Math.sin(t * 2.2 + i) * .18 + (brilha ? Math.abs(Math.sin(t * 5)) * .8 : 0);
        b.m.rotation.y = Math.sin(t * 1.3 + i) * .28;
        const perto = Math.hypot(p.x - b.m.position.x, p.z - b.m.position.z) < 1.35;
        if (!perto) { b.fora = true; return; }
        if (!b.fora) return;
        b.fora = false;
        if (b.letra === palavra.pt[pos]) {
          pos++; erros = 0; b.fim = .5; somPegou(); festeja3d(b.m.position, 14); desenha();
          if (pos === palavra.pt.length) termina(); else diz('pt_l_' + b.letra.toLowerCase());
        } else {
          erros++; somOps(); diz('pt_l_' + b.letra.toLowerCase(), 'pt_quase');
        }
      });
    }
  };
})();

/* ---------- atividade 2: trilha de números ---------- */
placa('NÚMEROS', 0, 5.4, -31, '#2478d8');
const numeros = (() => {
  const pedras = NUM_EN.map((_, i) => {
    const g = new T.Group(); g.position.set(-12.6 + i * 2.8, 0, -26); cena.add(g);
    const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .7 });
    peca(cil(1.22, 1.35, .3, 28), m, 0, .02, 0, g);
    const face = peca(new T.CircleGeometry(1.02, 28), new T.MeshStandardMaterial({ transparent: true, map: textura(256, 256, c => {
      c.fillStyle = '#1c2a4a'; c.font = '800 170px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(i + 1), 128, 142);
    }) }), 0, .18, 0, g, false);
    face.rotation.x = -Math.PI / 2;
    return { g, m, salto: 0 };
  });
  let alvo = 0, sobre = -1, tempo = 0, julgada = false, serie = 0, viuIntro = false, macas = [];
  function limpaMacas() { macas.forEach(a => cena.remove(a.m)); macas = []; }
  function frutas(n) {
    limpaMacas();
    for (let i = 0; i < n; i++) {
      const m = new T.Group(); cena.add(m);
      peca(esfera(.38, 14), '#e8353b', 0, 0, 0, m);
      peca(cil(.04, .04, .25, 6), '#5a3a1e', 0, .45, 0, m);
      m.position.set((i - (n - 1) / 2) * 1.05, 7 + i * .9, -23.2);
      macas.push({ m, v: 0 });
    }
  }
  function nova() {
    limpaMacas();
    const max = P.estrelas.numeros < 3 ? 5 : 10;
    let n; do { n = 1 + Math.floor(Math.random() * max); } while (n === alvo);
    alvo = n; julgada = false; tempo = 0; sobre = -1;
    cartao(String(n), 'PULE ATÉ · JUMP TO', NUM_PT[n - 1] + ' · ' + NUM_EN[n - 1].toUpperCase());
    const audios = ['en_jump' + n, 'pt_n' + n];
    if (!viuIntro) { viuIntro = true; audios.unshift('pt_numeros'); }
    diz(...audios);
  }
  async function acerta() {
    const n = alvo, s = serie;
    julgada = true;
    P.numeros[n] = (P.numeros[n] || 0) + 1; P.estrelas.numeros++; salva(true);
    frutas(n);
    const elogio = comemora();
    await diz('en_n' + n, 'pt_n' + n, ...elogio);
    await espera(900);
    if (s !== serie) return;
    await pedeFala({ en: NUM_EN[n - 1], pt: NUM_PT[n - 1], icone: String(n), som: 'en_say_n' + n });
    await espera(1200);
    if (s === serie) nova();
  }
  return {
    entra() { serie++; nova(); repetir = () => diz('en_jump' + alvo, 'pt_n' + alvo); },
    sai() { serie++; limpaMacas(); pedras.forEach(p => p.m.color.set('#ffffff')); },
    atualiza(dt) {
      const p = heroi.position;
      let agora = -1;
      pedras.forEach((q, i) => { if (Math.hypot(p.x - q.g.position.x, p.z - q.g.position.z) < 1.25) agora = i; });
      if (agora !== sobre) {
        sobre = agora; tempo = 0;
        pedras.forEach((q, i) => q.m.color.set(i === agora ? '#ffd75e' : i < agora ? '#c9ecff' : '#ffffff'));
        if (agora >= 0) { pedras[agora].salto = 1; tom(300 + agora * 55, .15, 'triangle'); dizSeLivre('en_n' + (agora + 1)); }
      }
      pedras.forEach(q => { q.salto = Math.max(0, q.salto - dt * 3); q.g.position.y = Math.sin(q.salto * Math.PI) * .35; });
      macas.forEach(a => {
        if (a.m.position.y > .45 || a.v > 0) { a.v -= 18 * dt; a.m.position.y += a.v * dt; if (a.m.position.y < .42) { a.m.position.y = .42; a.v = Math.abs(a.v) > 3 ? -a.v * .4 : 0; } }
      });
      if (agora < 0 || julgada || !alvo) return;
      tempo += parado > 0 ? dt : 0;
      if (tempo < 1.1) return;
      if (agora + 1 === alvo) acerta();
      else if (tempo > 0) { tempo = -1e9; somOps(); diz('en_n' + (agora + 1), 'pt_quase', 'en_jump' + alvo); }
    }
  };
})();

/* ---------- atividade 3: animais ---------- */
placa('ANIMAIS', 26, 6.2, -10, '#1f9a56');
function fazBicho(id) {
  const g = new T.Group();
  const olho = (x, y, z, r) => { peca(esfera(r * 1.7, 10), '#ffffff', x, y, z - r, g); peca(esfera(r, 10), '#1c2a4a', x, y, z + r * .55, g); };
  if (id === 'cat' || id === 'dog') {
    const cor = id === 'cat' ? '#ff9b3d' : '#a9713f', escuro = id === 'cat' ? '#e8761c' : '#6f4524';
    const tronco = peca(new T.CapsuleGeometry(.55, .7, 6, 14), cor, 0, .75, -.25, g); tronco.rotation.x = Math.PI / 2;
    peca(esfera(.62), cor, 0, 1.45, .55, g);
    peca(esfera(.28), '#ffe8cf', 0, 1.28, 1.05, g);
    peca(esfera(.09, 10), id === 'cat' ? '#ff6f8f' : '#1c2a4a', 0, 1.38, 1.32, g);
    for (const x of [-.24, .24]) {
      olho(x, 1.62, 1.1, .075);
      if (id === 'cat') peca(cone(.22, .48, 4), escuro, x * 1.55, 2.08, .5, g);
      else { const o = peca(new T.CapsuleGeometry(.17, .42, 4, 10), escuro, x * 2.6, 1.42, .45, g); o.rotation.z = x > 0 ? .25 : -.25; }
    }
    for (const x of [-.34, .34]) for (const z of [-.6, .15]) peca(cil(.15, .17, .6, 10), escuro, x, .3, z, g);
    const rabo = peca(new T.CapsuleGeometry(.11, .7, 4, 10), escuro, 0, 1.25, -1.15, g); rabo.rotation.x = -.6;
  } else if (id === 'frog') {
    const c = peca(esfera(.85), '#4cc94f', 0, .65, 0, g); c.scale.set(1.15, .8, 1);
    peca(esfera(.6), '#c9f29b', 0, .52, .36, g).scale.set(1.15, .7, 1);
    for (const x of [-.45, .45]) { peca(esfera(.33), '#4cc94f', x, 1.35, .3, g); olho(x, 1.38, .66, .1); peca(esfera(.3, 12), '#3aa83f', x * 2, .22, .2, g).scale.set(1, .6, 1.4); }
    peca(new T.TorusGeometry(.35, .05, 8, 20, Math.PI), '#2b6b2d', 0, .82, .84, g).rotation.z = Math.PI;
  } else if (id === 'duck') {
    peca(esfera(.75), '#ffd21f', 0, .85, -.15, g).scale.set(1, .85, 1.2);
    peca(esfera(.46), '#ffd21f', 0, 1.65, .45, g);
    peca(caixa(.42, .14, .45), '#ff8a1f', 0, 1.52, 1, g);
    for (const x of [-.22, .22]) { olho(x, 1.8, .84, .065); peca(cil(.07, .07, .35, 8), '#ff8a1f', x, .17, 0, g); peca(esfera(.32, 12), '#f5b800', x * 3.2, .9, -.2, g).scale.set(.45, .8, 1.3); }
    peca(cone(.25, .55, 10), '#ffd21f', 0, 1.15, -1.1, g).rotation.x = -1;
  } else {
    const c = peca(esfera(.65), '#ff7a59', 0, .95, .1, g); c.scale.set(.75, 1, 1.25);
    const rabo = peca(cone(.55, .75, 4), '#ffc531', 0, .95, -1, g); rabo.rotation.x = Math.PI / 2; rabo.scale.x = .25;
    const barb = peca(cone(.3, .5, 4), '#ffc531', 0, 1.65, 0, g); barb.scale.x = .25;
    for (const x of [-.4, .4]) olho(x, 1.1, .65, .08);
  }
  return g;
}
const animais = (() => {
  const C = { x: 26, z: 0 };
  const LUGAR = [[-5.5, -3.5], [0, -6.5], [5.8, -3.5], [-4, 4.5], [4.5, 4.2]];
  peca(cil(2.3, 2.3, .1, 36), mat('#3fb6ff', { roughness: .15 }), C.x + 4.5, .04, C.z + 4.2, cena, false);
  const lista = BICHOS.map((b, i) => {
    const g = fazBicho(b.id); g.position.set(C.x + LUGAR[i][0], 0, C.z + LUGAR[i][1]); g.scale.setScalar(1.05); cena.add(g);
    return { ...b, g, fora: true, salto: 0 };
  });
  let alvo = null, erros = 0, ultimo = '', serie = 0, viuIntro = false;
  function desenha() { cartao(erros >= 2 ? alvo.icone : '👂', 'ESCUTE · LISTEN', erros >= 2 ? 'FIND THE ' + alvo.id.toUpperCase() : 'QUEM É? ACHE!'); }
  function nova() {
    const menor = Math.min(...lista.map(b => P.bichos[b.id] || 0));
    let opcoes = lista.filter(b => (P.bichos[b.id] || 0) === menor && b.id !== ultimo);
    if (!opcoes.length) opcoes = lista.filter(b => b.id !== ultimo);
    alvo = sorteia(opcoes); ultimo = alvo.id; erros = 0;
    desenha();
    const audios = ['en_find_' + alvo.id];
    if (!viuIntro) { viuIntro = true; audios.unshift('pt_animais'); }
    diz(...audios);
  }
  async function acerta(b) {
    const s = serie;
    alvo = null; b.salto = 2;
    P.bichos[b.id] = (P.bichos[b.id] || 0) + 1; P.estrelas.animais++; salva(true);
    cartao(b.icone, 'ISSO! · YES!', b.id.toUpperCase() + ' · ' + b.pt);
    const elogio = comemora(); festeja3d(b.g.position, 30);
    await diz('en_' + b.id, b.somPt, ...elogio);
    await espera(400);
    if (s !== serie) return;
    await pedeFala({ en: b.id, pt: b.pt, icone: b.icone, som: 'en_say_' + b.id });
    await espera(1200);
    if (s === serie) nova();
  }
  return {
    entra() { serie++; nova(); repetir = () => alvo && diz('en_find_' + alvo.id); },
    sai() { serie++; alvo = null; },
    atualiza(dt) {
      const p = heroi.position;
      for (const b of lista) {
        const perto = Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z) < 2.1;
        if (!perto) { b.fora = true; continue; }
        if (!b.fora || !alvo) continue;
        b.fora = false;
        if (b === alvo) acerta(b);
        else { erros++; b.salto = 1; somOps(); desenha(); diz('en_' + b.id, b.somPt, 'en_find_' + alvo.id); }
      }
    },
    anima(dt, t) {
      lista.forEach((b, i) => {
        b.salto = Math.max(0, b.salto - dt * 1.6);
        b.g.position.y = Math.abs(Math.sin(b.salto * Math.PI * 2)) * .9 + Math.sin(t * 2 + i) * .03;
        b.g.scale.y = 1.05 + Math.sin(t * 2.4 + i) * .025;
        const d = Math.hypot(heroi.position.x - b.g.position.x, heroi.position.z - b.g.position.z);
        const ang = d < 7 ? Math.atan2(heroi.position.x - b.g.position.x, heroi.position.z - b.g.position.z) : 0;
        let dif = ang - b.g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
        b.g.rotation.y += dif * Math.min(1, dt * 4);
      });
    }
  };
})();
/* ---------- trocar de ilha ---------- */
const ATIVIDADES = { letras, numeros, animais };
let atual = null;
function ondeEstou() {
  const p = heroi.position;
  if (Math.hypot(p.x + 26, p.z) < 10.5) return 'letras';
  if (Math.hypot(p.x - 26, p.z) < 10.5) return 'animais';
  if (p.z < -20.5) return 'numeros';
  if (Math.hypot(p.x, p.z) < 9) return null;
  return atual;
}
function troca(nome) {
  if (nome === atual) return;
  calaBoca();
  if (atual) ATIVIDADES[atual].sai();
  atual = nome;
  $('tarefa').hidden = true; $('festa').hidden = true;
  if (nome) ATIVIDADES[nome].entra();
}

/* ---------- telas ---------- */
const DESTINOS = { praca: [0, 3], letras: [-18, 0], numeros: [0, -22], animais: [18, 0] };
function fechaTelas() { $('mapa').hidden = true; $('areaPais').hidden = true; }
$('abrirMapa').addEventListener('click', () => { soltaTudo(); calaBoca(); $('mapa').hidden = false; });
document.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', fechaTelas));
document.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => {
  fechaTelas();
  const [x, z] = DESTINOS[b.dataset.ir];
  fechaFala(false);
  troca(null);
  soltaTudo(); marca.visible = false;
  heroi.position.set(x, 0, z); noAr = false;
  foco.copy(heroi.position);
  if (b.dataset.ir !== 'praca') troca(b.dataset.ir);
}));
addEventListener('keydown', e => { if (e.key === 'Escape') fechaTelas(); });

function relatorio() {
  const linhas = [
    ['Palavras', PALAVRAS.filter(p => P.palavras[p.id]).map(p => p.pt + ' ×' + P.palavras[p.id]).join(', ')],
    ['Números', Object.keys(P.numeros).map(n => n + ' ×' + P.numeros[n]).join(', ')],
    ['Animais ouvidos', BICHOS.filter(b => P.bichos[b.id]).map(b => b.id + ' ×' + P.bichos[b.id]).join(', ')],
    ['Falas em inglês', Object.keys(P.falas).map(k => k + ' ×' + P.falas[k]).join(', ')],
    ['Tempo jogando', Math.round(P.segundos / 60) + ' min']
  ];
  const t = $('relatorio'); t.textContent = '';
  for (const [a, b] of linhas) {
    const tr = t.insertRow(); tr.insertCell().textContent = a; tr.insertCell().textContent = b || 'ainda nada';
  }
  $('ondeSalva').textContent = docNuvem ? 'O progresso está salvo na sua conta e neste aparelho.' : 'O progresso está salvo neste aparelho.';
  $('som').textContent = P.som ? '🔊 SOM LIGADO' : '🔇 SOM DESLIGADO';
}
let segura = 0;
const abrePais = () => { soltaTudo(); calaBoca(); relatorio(); $('areaPais').hidden = false; };
const solta = () => { clearTimeout(segura); $('pais').classList.remove('segurando'); };
$('pais').addEventListener('pointerdown', () => { $('pais').classList.add('segurando'); segura = setTimeout(() => { solta(); abrePais(); }, 1200); });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('pais').addEventListener(ev, solta);
$('pais').addEventListener('click', e => { if (e.detail === 0) abrePais(); else if ($('areaPais').hidden) aviso('SEGURE PARA ABRIR'); });
$('pais').addEventListener('contextmenu', e => e.preventDefault());
$('som').addEventListener('click', () => { P.som = !P.som; if (!P.som) calaBoca(); salva(false); relatorio(); });

$('jogar').addEventListener('click', () => {
  ligaSom();
  $('inicio').hidden = true; $('topo').hidden = false; $('pular').hidden = false;
  joyEl.hidden = !matchMedia('(pointer: coarse)').matches;
  jogando = true;
  diz('pt_ola');
});

/* ---------- laço principal ---------- */
const foco = new T.Vector3().copy(heroi.position), olhar = new T.Vector3(), enquadre = new T.Vector3();
let zoom = 1;
function ajusta() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 60 : 48;
  camera.updateProjectionMatrix();
}
addEventListener('resize', ajusta);
ajusta();

let antes = performance.now(), tempoSessao = 0, descansou = false, somaSeg = 0;
function quadro(agora) {
  const dt = Math.min(.05, (agora - antes) / 1000), t = agora / 1000;
  antes = agora;
  if (jogando && !modalAberto()) {
    anda(dt);
    const onde = ondeEstou();
    if (onde !== atual) troca(onde);
    if (atual) ATIVIDADES[atual].atualiza(dt, t);
  }
  if (jogando && !document.hidden) {
    somaSeg += dt; tempoSessao += dt;
    if (somaSeg >= 30) { P.segundos += Math.round(somaSeg); somaSeg = 0; salva(false); }
    if (!descansou && tempoSessao > 900 && !modalAberto()) { descansou = true; aviso('HORA DE DESCANSAR OS OLHOS 💧'); diz('pt_descanso'); }
  }
  animais.anima(dt, t);

  const p = heroi.position;
  const ombro = new T.Vector3(p.x + 1.3, p.y * .4 + 2.5 + Math.sin(t * 2.6) * .16, p.z + .2);
  bip.position.lerp(ombro, Math.min(1, dt * 3.5));
  bip.rotation.y = Math.sin(t * .8) * .35;

  for (let i = particulas.length - 1; i >= 0; i--) {
    const q = particulas[i];
    q.vida -= dt; q.v.y -= 12 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 7; q.m.rotation.z += dt * 5;
    if (q.vida <= 0) { cena.remove(q.m); particulas.splice(i, 1); }
  }
  const v = marGeo.attributes.position;
  for (let i = 0; i < v.count; i++) v.setY(i, Math.sin(v.getX(i) * .21 + t * 1.1) * .35 + Math.cos(v.getZ(i) * .17 + t * .9) * .35);
  v.needsUpdate = true;
  nuvens.forEach((n, i) => { n.position.x += dt * (.35 + (i % 3) * .15); if (n.position.x > 70) n.position.x = -70; });
  marca.rotation.z += dt * 2; marca.scale.setScalar(1 + Math.sin(t * 7) * .12);

  const retrato = camera.aspect < 1;
  const alvoZoom = retrato
    ? (atual === 'numeros' ? 1.7 : atual ? 1.6 : 1.1)
    : (atual ? 1.12 : 1);
  zoom += (alvoZoom - zoom) * Math.min(1, dt * 2);
  if (!jogando) {
    camera.position.set(Math.sin(t * .12) * 16, 15, 28 + (retrato ? 14 : 0));
    camera.lookAt(0, 0, -8);
  } else {
    // dentro de uma ilha a câmera enquadra a ilha, não só o personagem
    enquadre.copy(p);
    if (atual === 'letras' || atual === 'animais') {
      const k = retrato ? .7 : .4, cx = atual === 'letras' ? -26 : 26;
      enquadre.x += (cx - p.x) * k; enquadre.z -= p.z * k;
    } else if (atual === 'numeros') {
      enquadre.x -= p.x * (retrato ? .25 : .5); enquadre.z += (-24 - p.z) * .6;
    }
    foco.lerp(enquadre, Math.min(1, dt * 4));
    camera.position.set(foco.x, 11.5 * zoom, foco.z + 13 * zoom);
    olhar.set(foco.x, .5, foco.z - (retrato ? 1.2 : 2.4));
    camera.lookAt(olhar);
  }
  sol.position.set(p.x + 12, 24, p.z + 10); sol.target.position.set(p.x, 0, p.z);
  renderer.render(cena, camera);
  requestAnimationFrame(quadro);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) { soltaTudo(); calaBoca(); salvaLocal(); gravaNuvem(); } });
atualizaEstrelas();
ligaNuvem();
requestAnimationFrame(quadro);

/* usado só pelos testes automáticos */
if (/[?&]teste/.test(location.search)) window.__teste = { heroi, ondeEstou, progresso: () => P, ir: (x, z) => { heroi.position.set(x, 0, z); foco.copy(heroi.position); } };
})();
