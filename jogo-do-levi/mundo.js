/* Jogo do Levi · mundo de blocos: texturas próprias, personagens, carro, bichos e efeitos. */
'use strict';

const T = window.THREE;
let renderer = null;
try {
  renderer = new T.WebGLRenderer({ canvas: $('mundo'), antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
} catch (e) { renderer = null; }

const cena = new T.Scene();
const camera = new T.PerspectiveCamera(50, 1, .1, 300);
cena.background = new T.Color('#8fc8ff');
cena.fog = new T.Fog('#bfe0ff', 45, 95);
cena.add(new T.HemisphereLight('#ffffff', '#6d7f4a', 2));
const sol = new T.DirectionalLight('#fff0d0', 1.9);
sol.position.set(10, 22, 12);
sol.castShadow = true;
sol.shadow.mapSize.set(1024, 1024);
Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
sol.shadow.bias = -.001;
cena.add(sol, sol.target);

/* ---------- texturas em pixels ---------- */
function textura(w, h, desenha, pixel) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  desenha(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  if (pixel) { t.magFilter = T.NearestFilter; t.minFilter = T.NearestMipmapLinearFilter; } else t.anisotropy = 4;
  return t;
}
let semente = 7;
const acaso = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
function ruidoCor(g, cores, x, y, w, h) {
  for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { g.fillStyle = cores[Math.floor(acaso() * cores.length)]; g.fillRect(i, j, 1, 1); }
}
const matTex = t => new T.MeshLambertMaterial({ map: t });
const pix = (cores, extra) => matTex(textura(16, 16, g => { ruidoCor(g, cores, 0, 0, 16, 16); if (extra) extra(g); }, true));
const GRAMA = ['#6cbb3c', '#5fa834', '#7acb46', '#68b03a'];
const TERRA = ['#8a5a36', '#7b4f2f', '#96653f', '#6f462a'];
const terra = pix(TERRA);
const topoGrama = pix(GRAMA);
const ladoGrama = pix(TERRA, g => { ruidoCor(g, GRAMA, 0, 0, 16, 3); for (let x = 0; x < 16; x += 2) ruidoCor(g, GRAMA, x, 3, 1, 1 + Math.floor(acaso() * 3)); });
const tronco = pix(['#6b4a26', '#5c3f20', '#77542c'], g => { g.fillStyle = '#4a321a'; for (const x of [2, 7, 12]) g.fillRect(x, 0, 1, 16); });
const MATS = {
  grama: [ladoGrama, ladoGrama, topoGrama, terra, ladoGrama, ladoGrama],
  terra,
  pedra: pix(['#8f8f92', '#7e7e82', '#9d9da0', '#88888b']),
  areia: pix(['#e8d79a', '#ddc985', '#f0e2ab']),
  tronco,
  folha: pix(['#2f8f3a', '#257a30', '#3aa546', '#1f6a29']),
  flor: pix(['#f08fbd', '#e574a8', '#f7a8cd', '#3aa546']),
  tabua: pix(['#c59355', '#b98749', '#d0a062'], g => { g.fillStyle = '#8a6031'; for (const y of [3, 7, 11, 15]) g.fillRect(0, y, 16, 1); }),
  asfalto: pix(['#55575e', '#4c4e55', '#5e6067']),
  faixa: pix(['#ffffff', '#f1f1f1']),
  agua: pix(['#3d8fe0', '#3581d0', '#4a9cee', '#5aa8f5']),
  nuvem: new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#9aa8b8' }),
  cristal: pix(['#43d6e8', '#2fc0d4', '#79e9f5', '#d9fbff'], g => { g.fillStyle = '#1b7f92'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16); }),
  rubi: pix(['#ff6b8a', '#e84a6c', '#ff93aa', '#ffe0e7'], g => { g.fillStyle = '#a81f42'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16); })
};
const coresLisas = new Map();
function cor(c) { if (!coresLisas.has(c)) coresLisas.set(c, new T.MeshLambertMaterial({ color: c })); return coresLisas.get(c); }

const CUBO = new T.BoxGeometry(1, 1, 1);
/* caixa de tamanho livre: a unidade do mundo inteiro */
function caixa(pai, m, sx, sy, sz, x, y, z, sombra) {
  const o = new T.Mesh(CUBO, typeof m === 'string' ? cor(m) : m);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z);
  o.castShadow = sombra !== false; o.receiveShadow = true;
  pai.add(o);
  return o;
}
/* muitos blocos iguais desenhados de uma vez */
function Blocos(pai) {
  const mapa = {};
  return {
    poe(tipo, x, y, z) { (mapa[tipo] = mapa[tipo] || []).push([x, y, z]); },
    monta() {
      const m = new T.Matrix4();
      for (const [tipo, lista] of Object.entries(mapa)) {
        const im = new T.InstancedMesh(CUBO, MATS[tipo], lista.length);
        lista.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
        im.receiveShadow = true; im.castShadow = /folha|flor|tronco/.test(tipo);
        pai.add(im);
      }
    }
  };
}
function arvore(b, x, z, tipo) {
  for (let y = 0; y < 3; y++) b.poe('tronco', x, y + .5, z);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { b.poe(tipo || 'folha', x + dx, 3.5, z + dz); if (!dx || !dz) b.poe(tipo || 'folha', x + dx, 4.5, z + dz); }
}
function ilha(b, cx, cz, r, topo) {
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
    const d = Math.hypot(x, z);
    if (d > r + .3) continue;
    b.poe(topo || 'grama', cx + x, -.5, cz + z);
    if (d > r - 2.2) b.poe('terra', cx + x, -1.5, cz + z);
    if (d < r * .65) b.poe('pedra', cx + x, -2.5, cz + z);
    if (d < r * .35) b.poe('pedra', cx + x, -3.5, cz + z);
  }
}
function nuvens(pai, n, largura) {
  const g = new T.Group(); pai.add(g);
  for (let i = 0; i < n; i++) {
    const x = acaso() * largura - largura / 2, y = 9 + acaso() * 6, z = -30 - acaso() * 35;
    caixa(g, MATS.nuvem, 6 + acaso() * 4, 1.2, 3, x, y, z, false);
    caixa(g, MATS.nuvem, 3, 1.2, 2, x + 2, y + 1, z, false);
  }
  return g;
}

/* ---------- letreiros ---------- */
const cacheTexto = new Map();
function texTexto(texto, fundo, borda, w, h) {
  const k = [texto, fundo, borda, w, h].join('|');
  if (!cacheTexto.has(k)) cacheTexto.set(k, textura(w, h, g => {
    g.fillStyle = borda; g.fillRect(0, 0, w, h);
    g.fillStyle = fundo; g.fillRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#1b1b24';
    let tam = h * .66;
    do { g.font = '700 ' + Math.round(tam) + 'px Andika, sans-serif'; tam -= 4; } while (g.measureText(texto).width > w - 44 && tam > 20);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, w / 2, h / 2 + h * .03);
  }));
  return cacheTexto.get(k);
}
const matTexto = (texto, fundo, borda, w, h) => new T.MeshBasicMaterial({ map: texTexto(texto, fundo || '#fffdf2', borda || '#8a6031', w || 256, h || 256) });

/* ---------- personagem, Bip e carro ---------- */
const rosto = matTex(textura(8, 8, g => {
  g.fillStyle = '#d99a6c'; g.fillRect(0, 0, 8, 8);
  g.fillStyle = '#4a2c1a'; g.fillRect(0, 0, 8, 2); g.fillRect(0, 2, 1, 2); g.fillRect(7, 2, 1, 2);
  g.fillStyle = '#ffffff'; g.fillRect(1, 3, 2, 1); g.fillRect(5, 3, 2, 1);
  g.fillStyle = '#2b2b3a'; g.fillRect(2, 3, 1, 1); g.fillRect(5, 3, 1, 1);
  g.fillStyle = '#8a3f2c'; g.fillRect(2, 6, 4, 1); g.fillRect(3, 5, 2, 1);
}, true));
function cabeca(pai, y) {
  const pele = cor('#d99a6c'), cabelo = cor('#4a2c1a');
  caixa(pai, [pele, pele, cabelo, pele, rosto, cabelo], .72, .72, .72, 0, y, 0);
  caixa(pai, '#e8402f', .8, .22, .8, 0, y + .45, 0);
  caixa(pai, '#e8402f', .5, .08, .3, 0, y + .36, .52);
}
function boneco() {
  const g = new T.Group(), corpo = new T.Group(); g.add(corpo);
  const membro = (x, y, sx, sy, c, ponta) => {
    const m = new T.Group(); m.position.set(x, y, 0); corpo.add(m);
    caixa(m, c, sx, sy, sx, 0, -sy / 2, 0);
    if (ponta) caixa(m, ponta, sx * 1.04, .18, sx * 1.15, 0, -sy + .09, .02);
    return m;
  };
  const pernas = [membro(-.18, .72, .32, .72, '#2f6b45', '#3a2a1c'), membro(.18, .72, .32, .72, '#2f6b45', '#3a2a1c')];
  caixa(corpo, '#ff8a1f', .72, .82, .4, 0, 1.13, 0);
  caixa(corpo, '#ffd23f', .5, .55, .22, 0, 1.15, -.31);
  const bracos = [membro(-.49, 1.5, .25, .75, '#d99a6c'), membro(.49, 1.5, .25, .75, '#d99a6c')];
  bracos.forEach(b => caixa(b, '#ff8a1f', .28, .3, .28, 0, -.14, 0));
  cabeca(corpo, 1.9);
  return { g, corpo, pernas, bracos };
}
function fazBip() {
  const g = new T.Group();
  caixa(g, '#eef2ff', .62, .56, .56, 0, 0, 0);
  caixa(g, '#1c2a4a', .48, .3, .04, 0, .02, .29, false);
  for (const x of [-.11, .11]) caixa(g, new T.MeshBasicMaterial({ color: '#6ff4ff' }), .09, .11, .02, x, .03, .32, false);
  caixa(g, '#8a96b8', .06, .22, .06, 0, .39, 0);
  caixa(g, new T.MeshBasicMaterial({ color: '#ffc531' }), .16, .16, .16, 0, .55, 0, false);
  for (const x of [-.37, .37]) caixa(g, '#ff6b4a', .14, .22, .22, x, -.04, 0);
  return g;
}
function fazCarro() {
  const g = new T.Group(), rodas = [];
  caixa(g, '#e8402f', 1.7, .55, 2.9, 0, .72, 0);
  caixa(g, '#ffd23f', .36, .04, 2.92, 0, 1.02, 0);
  caixa(g, '#b92d20', 1.74, .2, 2.94, 0, .46, 0);
  caixa(g, '#9fe0ff', 1.3, .45, .12, 0, 1.22, -.5);
  for (const x of [-.6, .6]) { caixa(g, '#fff6b0', .3, .2, .05, x, .75, -1.47); caixa(g, '#7a0d0d', .3, .2, .05, x, .75, 1.47); }
  for (const x of [-.95, .95]) for (const z of [-.95, .95]) {
    const r = new T.Group(); r.position.set(x, .42, z); g.add(r);
    caixa(r, '#1d1d24', .36, .78, .78, 0, 0, 0); caixa(r, '#c9ced8', .38, .3, .3, 0, 0, 0);
    rodas.push(r);
  }
  const piloto = new T.Group(); piloto.position.set(0, -.25, .35); piloto.rotation.y = Math.PI; g.add(piloto);
  cabeca(piloto, 1.85); caixa(piloto, '#ff8a1f', .72, .45, .4, 0, 1.28, 0);
  return { g, rodas };
}

/* ---------- bichos de blocos (olham para +z) ---------- */
function fazBicho(id) {
  const g = new T.Group();
  const c = (m, sx, sy, sz, x, y, z) => caixa(g, m, sx, sy, sz, x, y, z);
  const olhos = (x, y, z, t) => { for (const s of [-1, 1]) { c('#ffffff', t * 1.7, t * 1.5, .04, s * x, y, z); c('#17171f', t * .9, t, .04, s * x, y - t * .15, z + .03); } };
  const patas = (m, x, z, h, w) => { for (const px of [-x, x]) for (const pz of [-z, z]) c(m, w, h, w, px, h / 2, pz); };
  if (id === 'cat') {
    patas('#d9731a', .3, .4, .45, .24); c('#ff9b3d', .9, .7, 1.25, 0, .8, -.1); c('#ff9b3d', .95, .8, .7, 0, 1.4, .75);
    for (const s of [-1, 1]) c('#d9731a', .24, .32, .2, s * .33, 1.94, .75);
    c('#ffe6c9', .45, .3, .1, 0, 1.18, 1.14); c('#ff6f8f', .14, .1, .05, 0, 1.3, 1.2); olhos(.24, 1.52, 1.11, .14); c('#d9731a', .2, .95, .2, 0, 1.4, -.75);
  } else if (id === 'dog') {
    patas('#6f4524', .33, .45, .55, .28); c('#a9713f', .95, .75, 1.35, 0, .92, -.1); c('#a9713f', .9, .85, .75, 0, 1.6, .75);
    for (const s of [-1, 1]) c('#6f4524', .22, .65, .35, s * .56, 1.6, .7);
    c('#e8c9a0', .52, .36, .4, 0, 1.38, 1.25); c('#17171f', .2, .15, .08, 0, 1.52, 1.47); olhos(.24, 1.8, 1.13, .13); c('#6f4524', .18, .65, .18, 0, 1.45, -.85);
  } else if (id === 'frog') {
    c('#4cc94f', 1.5, .75, 1.2, 0, .55, 0); c('#c9f29b', 1.1, .3, .1, 0, .38, .62);
    for (const s of [-1, 1]) { c('#4cc94f', .46, .42, .46, s * .45, 1.12, .3); c('#ffffff', .32, .3, .04, s * .45, 1.15, .55); c('#17171f', .14, .16, .04, s * .45, 1.13, .58); c('#37a83b', .4, .25, .75, s * .9, .14, .15); }
    c('#1f6b2c', .9, .07, .04, 0, .62, .63);
  } else if (id === 'duck') {
    for (const s of [-1, 1]) { c('#ff8a1f', .14, .4, .14, s * .25, .2, 0); c('#ff8a1f', .34, .08, .45, s * .25, .04, .12); }
    c('#ffd21f', 1, .75, 1.3, 0, .78, -.1); c('#ffd21f', .72, .72, .72, 0, 1.5, .5); c('#ff8a1f', .5, .2, .45, 0, 1.36, 1.05);
    olhos(.2, 1.65, .87, .12); for (const s of [-1, 1]) c('#f2b400', .14, .45, .8, s * .57, .82, -.15); c('#ffd21f', .45, .3, .3, 0, 1.15, -.8);
  } else if (id === 'fish') {
    c('#ff7a59', .6, 1, 1.3, 0, 1, .1); c('#ffd23f', .14, .9, .45, 0, 1, -.78); c('#ffd23f', .12, .3, .6, 0, 1.64, 0); c('#fff1d6', .62, .3, .8, 0, .65, .2);
    for (const s of [-1, 1]) { c('#ffffff', .04, .3, .3, s * .32, 1.17, .47); c('#17171f', .04, .15, .15, s * .35, 1.15, .52); }
    c('#c2412b', .3, .08, .04, 0, .85, .76);
  } else if (id === 'cow') {
    patas('#2b2b33', .4, .55, .6, .3); c('#f4f4f4', 1.15, .95, 1.6, 0, 1.08, -.1);
    c('#2b2b33', 1.18, .5, .5, 0, 1.3, -.35); c('#2b2b33', .5, .98, .45, -.35, 1.08, .25);
    c('#f4f4f4', .85, .8, .7, 0, 1.75, .95); c('#ffb3bd', .7, .35, .2, 0, 1.52, 1.35);
    for (const s of [-1, 1]) { c('#e8d9a8', .14, .3, .14, s * .35, 2.28, .9); c('#2b2b33', .12, .1, .04, s * .17, 1.54, 1.46); } olhos(.24, 1.9, 1.32, .13);
  } else if (id === 'pig') {
    patas('#d9758f', .34, .45, .35, .3); c('#ff9fb4', 1.15, .9, 1.4, 0, .82, -.1); c('#ff9fb4', .9, .85, .65, 0, 1.15, .85);
    c('#e8718e', .45, .32, .2, 0, 1.02, 1.24); for (const s of [-1, 1]) { c('#7a2c42', .09, .12, .03, s * .11, 1.02, 1.35); c('#e8718e', .24, .24, .12, s * .33, 1.66, .85); } olhos(.24, 1.34, 1.19, .12);
  } else if (id === 'horse') {
    patas('#5a351c', .34, .55, .85, .26); c('#9a5b2e', .9, .8, 1.6, 0, 1.25, -.15); c('#9a5b2e', .5, 1.1, .5, 0, 1.9, .65);
    c('#9a5b2e', .6, .55, .95, 0, 2.45, .95); c('#d9b08a', .62, .35, .3, 0, 2.35, 1.45); c('#3a2010', .16, 1.2, .2, 0, 2.05, .34); c('#3a2010', .2, .8, .2, 0, 1.3, -1.02);
    for (const s of [-1, 1]) c('#5a351c', .14, .28, .12, s * .2, 2.85, .7); olhos(.18, 2.56, 1.44, .11);
  }
  return g;
}

/* ---------- efeitos ---------- */
const particulas = [];
const POUCO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function estilhaca(pos, cores, n, tam) {
  for (let i = 0; i < (POUCO ? 8 : n || 40); i++) {
    const s = (tam || .22) * (.6 + Math.random() * .8);
    const m = caixa(cena, sorteia(cores), s, s, s, pos.x, pos.y, pos.z, false);
    particulas.push({ m, v: new T.Vector3(Math.random() * 9 - 4.5, 3 + Math.random() * 7, Math.random() * 9 - 4.5), vida: 1.4 });
  }
}
const festeja3d = pos => estilhaca(new T.Vector3(pos.x, pos.y + 2, pos.z), ['#ff6b4a', '#ffc531', '#2fae66', '#3a8fe8', '#b58cff'], 70, .18);
function atualizaParticulas(dt) {
  for (let i = particulas.length - 1; i >= 0; i--) {
    const q = particulas[i];
    q.vida -= dt; q.v.y -= 16 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 8; q.m.rotation.z += dt * 6;
    if (q.vida <= 0) { cena.remove(q.m); particulas.splice(i, 1); }
  }
}
function limpaParticulas() { particulas.forEach(q => cena.remove(q.m)); particulas.length = 0; }
