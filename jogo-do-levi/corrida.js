/* Jogo do Levi · corrida: pista com curvas, carros esportivos, adversários, turbo e som de motor. */
'use strict';

const Corrida = (() => {
  const FAIXA = 3.7, PASSO = 3, N = 100, ATRAS = 15, VAO = 280;
  const CORES_FAIXA = ['#2f7fe6', '#ffc21a', '#e8402f'];
  const LARGADA = 8; // carros na pista, contando o dele

  let raiz, carro, rivais = [], fitas = [], enfeites = [], riscos = [], montanhas, itens = [], chegada = null;
  let s = 0, vel = 0, pista = 0, turbo = 0, apertandoTurbo = false, impulso = 0, giro = 0, tremor = 0;
  let w = null, pos = 0, q = null, acertos = 0, erros = 0, pronto = false, pausa = 0, ultimo = null;
  let ceuAntes = null, neblinaAntes = null, env = null, motor = null;

  /* ---------- traçado ---------- */
  const reta = d => 20 * Math.sin(d / 170) + 9 * Math.sin(d / 73 + 1);
  const rumo = d => 20 / 170 * Math.cos(d / 170) + 9 / 73 * Math.cos(d / 73 + 1);
  // desvio lateral da pista d metros à frente, visto do carro
  const curva = d => reta(s + d) - reta(s) - rumo(s) * d;

  /* ---------- materiais ---------- */
  function repetida(w2, h2, desenha) {
    const t = textura(w2, h2, desenha);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  const grao = (g, x, y, larg, alt, cores, n) => { for (let i = 0; i < n; i++) { g.fillStyle = sorteia(cores); g.fillRect(x + Math.random() * larg, y + Math.random() * alt, 2, 2); } };
  let texturas = null;
  function fazTexturas() {
    if (texturas) return texturas;
    texturas = {
      asfalto: repetida(512, 256, g => {
        g.fillStyle = '#44464d'; g.fillRect(0, 0, 512, 256); grao(g, 0, 0, 512, 256, ['#3a3c42', '#50525a', '#484a51'], 5000);
        g.fillStyle = '#f4f4f4'; g.fillRect(14, 0, 10, 256); g.fillRect(488, 0, 10, 256);
        g.fillRect(170, 0, 8, 120); g.fillRect(334, 0, 8, 120);
      }),
      zebra: repetida(32, 128, g => { g.fillStyle = '#d8261c'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 64, 32, 64); }),
      grama: repetida(128, 256, g => {
        g.fillStyle = '#4e9e33'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#5cb13e'; g.fillRect(0, 128, 128, 128);
        grao(g, 0, 0, 128, 256, ['#468f2e', '#66ba47'], 900);
      }),
      muro: repetida(256, 64, g => { g.fillStyle = '#c7ccd6'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#8c93a3'; g.fillRect(0, 44, 256, 20); g.fillStyle = '#e8402f'; g.fillRect(0, 8, 128, 12); g.fillStyle = '#2f7fe6'; g.fillRect(128, 8, 128, 12); }),
      publico: textura(256, 128, g => {
        g.fillStyle = '#6d7488'; g.fillRect(0, 0, 256, 128);
        for (let y = 8; y < 128; y += 14) for (let x = 4; x < 256; x += 10) { g.fillStyle = sorteia(['#ff6b4a', '#ffd23f', '#3a8fe8', '#ffffff', '#2fae66', '#b58cff']); g.fillRect(x + Math.random() * 3, y, 6, 8); }
      }),
      xadrez: textura(512, 64, g => { for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } }),
      ceu: textura(8, 256, g => { const d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#1f6fd6'); d.addColorStop(.42, '#79bdf5'); d.addColorStop(.6, '#e6f4ff'); d.addColorStop(1, '#cfe8c8'); g.fillStyle = d; g.fillRect(0, 0, 8, 256); })
    };
    return texturas;
  }
  /* reflexo do céu na pintura */
  function fazReflexo() {
    if (env) return env;
    const mundo = new T.Scene();
    const bola = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: textura(8, 256, g => { const d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#3a86e0'); d.addColorStop(.45, '#ffffff'); d.addColorStop(.52, '#9aa6b4'); d.addColorStop(1, '#2d3038'); g.fillStyle = d; g.fillRect(0, 0, 8, 256); }) }));
    mundo.add(bola);
    for (const [x, y, z] of [[-20, 30, 10], [25, 25, -15]]) { const l = new T.Mesh(new T.BoxGeometry(14, 2, 6), new T.MeshBasicMaterial({ color: '#ffffff' })); l.position.set(x, y, z); mundo.add(l); }
    const p = new T.PMREMGenerator(renderer);
    env = p.fromScene(mundo, .02).texture;
    p.dispose();
    return env;
  }

  /* ---------- carro esportivo ---------- */
  let pecas = null;
  function fazPecas() {
    if (pecas) return pecas;
    const perfil = (pontos, largura, chanfro) => {
      const f = new T.Shape();
      pontos.forEach((p, i) => { if (!i) f.moveTo(p[0], p[1]); else if (p.length === 2) f.lineTo(p[0], p[1]); else f.quadraticCurveTo(p[0], p[1], p[2], p[3]); });
      const geo = new T.ExtrudeGeometry(f, { depth: largura - 2 * chanfro, bevelThickness: chanfro, bevelSize: chanfro, bevelSegments: 4, curveSegments: 12 });
      geo.translate(0, 0, -(largura - 2 * chanfro) / 2);
      geo.rotateY(Math.PI / 2); // a frente do perfil (+x) passa a apontar para -z
      return geo;
    };
    const roda = (r, l) => { const g = new T.CylinderGeometry(r, r, l, 22); g.rotateZ(Math.PI / 2); return g; };
    const fisico = o => new T.MeshPhysicalMaterial(Object.assign({ envMap: fazReflexo() }, o));
    pecas = {
      corpo: perfil([[-2.05, .42], [-2.2, .98], [-1.9, 1.12, -1.35, 1.06], [-.2, 1.04], [.9, 1.02, 1.5, .84], [2.15, .74, 2.28, .5], [2.15, .32], [-1.9, .32]], 1.96, .16),
      cabine: perfil([[-1.35, 1.02], [-.85, 1.54, -.3, 1.55], [.15, 1.55], [.55, 1.5, 1.15, 1.0]], 1.44, .12),
      pneu: roda(.47, .42), aro: roda(.3, .44), cubo: roda(.08, .47),
      vidro: fisico({ color: '#0b121c', metalness: .9, roughness: .06 }),
      borracha: new T.MeshStandardMaterial({ color: '#141418', roughness: .85 }),
      metal: fisico({ color: '#e4e8ef', metalness: 1, roughness: .22 }),
      preto: fisico({ color: '#1a1b21', metalness: .4, roughness: .45 }),
      lanterna: new T.MeshBasicMaterial({ color: '#ff2418' }),
      farol: new T.MeshBasicMaterial({ color: '#fff7d6' }),
      fisico
    };
    return pecas;
  }
  function fazSuper(tinta, faixa, rival) {
    const p = fazPecas(), g = new T.Group(), chassi = new T.Group(), rodas = [];
    g.add(chassi);
    // os adversários usam um material mais leve, para o celular aguentar
    const pintura = rival ? new T.MeshStandardMaterial({ color: tinta, metalness: .55, roughness: .3, envMap: fazReflexo() })
      : p.fisico({ color: tinta, metalness: .55, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 });
    const malha = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; chassi.add(o); return o; };
    const bloco = (m, sx, sy, sz, x, y, z) => { const o = malha(CUBO, m, x, y, z); o.scale.set(sx, sy, sz); return o; };
    malha(p.corpo, pintura);
    malha(p.cabine, p.vidro);
    bloco(pintura, 1.02, .07, .62, 0, 1.68, .1);
    bloco(p.fisico({ color: faixa || '#ffffff', metalness: .3, roughness: .3 }), .3, .02, .6, 0, 1.73, .1);
    // traseira (é o que mais aparece): aerofólio, lanternas, difusor e escapamentos
    bloco(pintura, 2.06, .08, .44, 0, 1.44, 2.02);
    for (const x of [-.72, .72]) { bloco(p.preto, .09, .34, .16, x, 1.24, 2.0); bloco(p.lanterna, .52, .13, .06, x * .92, .86, 2.34); bloco(p.farol, .38, .1, .06, x * .9, .62, -2.42); }
    for (const x of [-1.03, 1.03]) { bloco(p.preto, .06, .26, .5, x, 1.42, 2.02); bloco(p.preto, .16, .1, .26, x * .98, 1.14, -.55); }
    bloco(p.lanterna, .62, .045, .05, 0, .87, 2.34);
    bloco(p.preto, 1.7, .22, .2, 0, .45, 2.27);
    for (const x of [-.42, -.22, .22, .42]) { const e = malha(p.cubo, p.metal, x, .47, 2.36); e.rotation.y = Math.PI / 2; e.scale.set(.25, .9, .9); }
    bloco(p.preto, 1.9, .14, 3.9, 0, .32, 0);
    for (const x of [-1.0, 1.0]) for (const z of [-1.45, 1.38]) {
      const r = new T.Group(); r.position.set(x, .47, z); g.add(r);
      const add = (geo, m) => { const o = new T.Mesh(geo, m); o.castShadow = true; r.add(o); return o; };
      add(p.pneu, p.borracha); add(p.aro, p.preto); add(p.cubo, p.metal);
      for (let i = 0; i < 5; i++) { const raio = add(CUBO, p.metal); raio.scale.set(.46, .54, .07); raio.rotation.x = i * Math.PI / 5; }
      rodas.push(r);
    }
    return { g, chassi, rodas };
  }

  /* ---------- cenário ---------- */
  function fita(x0, x1, y0, y1, mapa, tile, extra) {
    const posicoes = new Float32Array((N + 1) * 6), uvs = new Float32Array((N + 1) * 4), indices = [];
    for (let i = 0; i <= N; i++) {
      const v = (i * PASSO - ATRAS) / tile;
      uvs.set([0, v, 1, v], i * 4);
      if (i < N) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(posicoes, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const m = new T.MeshLambertMaterial(Object.assign({ map: mapa, side: T.DoubleSide }, extra));
    const malha = new T.Mesh(geo, m);
    malha.frustumCulled = false; malha.receiveShadow = true;
    const f = { malha, x0, x1, y0, y1, tile };
    ajustaFita(f); geo.computeVertexNormals();
    // o chão e o muro olham para cima/para dentro: força a normal para cima, para a luz ficar igual
    const n = geo.getAttribute('normal');
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    raiz.add(malha); fitas.push(f);
    return f;
  }
  function ajustaFita(f) {
    const a = f.malha.geometry.getAttribute('position');
    for (let i = 0; i <= N; i++) {
      const d = i * PASSO - ATRAS, x = curva(d);
      a.setXYZ(i * 2, x + f.x0, f.y0, -d); a.setXYZ(i * 2 + 1, x + f.x1, f.y1, -d);
    }
    a.needsUpdate = true;
  }
  function enfeite(obj, dist, x, y) { raiz.add(obj); enfeites.push({ obj, s: dist, x, y: y || 0 }); }
  function montaCenario() {
    const t = fazTexturas();
    fitas = []; enfeites = []; riscos = [];
    fita(-6.4, 6.4, 0, 0, t.asfalto, 14);
    fita(-7.4, -6.4, .03, .03, t.zebra, 5); fita(6.4, 7.4, .03, .03, t.zebra, 5);
    fita(-70, -7.4, -.05, -.05, t.grama, 18); fita(7.4, 70, -.05, -.05, t.grama, 18);
    fita(-9.4, -9.4, 0, 1, t.muro, 12); fita(9.4, 9.4, 0, 1, t.muro, 12);

    const tronco = new T.CylinderGeometry(.22, .3, 1.4, 6), copa = new T.ConeGeometry(1.5, 3.6, 8);
    const verdes = ['#1f7a3a', '#2c9148', '#176332'].map(c => new T.MeshLambertMaterial({ color: c }));
    for (let i = 0; i < 44; i++) {
      const g = new T.Group();
      const a = new T.Mesh(tronco, cor('#6b4a26')), b = new T.Mesh(copa, verdes[i % 3]);
      a.position.y = .7; b.position.y = 3; g.add(a, b);
      g.scale.setScalar(.8 + (i * 7 % 10) / 14);
      enfeite(g, i * (VAO / 44), (i % 2 ? 1 : -1) * (13 + (i * 13 % 17)));
    }
    const publico = new T.MeshLambertMaterial({ map: t.publico });
    for (let i = 0; i < 4; i++) {
      const g = new T.Group(), lado = i % 2 ? 1 : -1;
      for (let k = 0; k < 3; k++) caixa(g, publico, 1.6, 1.4, 16, lado * k * 1.6, .7 + k * 1.2, 0, false);
      caixa(g, '#e8402f', 6, .3, 16.4, lado * 2.2, 5.6, 0, false);
      enfeite(g, i * (VAO / 4) + 40, lado * 13);
    }
    const nomes = ['LEVI GP', 'TURBO', 'BIP', 'VAI, LEVI!'];
    for (let i = 0; i < 4; i++) {
      const g = new T.Group(), lado = i % 2 ? -1 : 1;
      caixa(g, '#5b6275', .3, 2.6, .3, 0, 1.3, 0, false);
      caixa(g, matTexto(nomes[i], '#101a3a', '#ffd23f', 384, 160), 5, 2.1, .2, 0, 3.5, 0, false).material = matTexto(nomes[i], '#fffdf2', '#101a3a', 384, 160);
      enfeite(g, i * (VAO / 4) + 10, lado * 12);
    }
    for (let i = 0; i < 2; i++) { // pórticos por cima da pista: dão a sensação de velocidade
      const g = new T.Group();
      for (const x of [-9.8, 9.8]) caixa(g, '#5b6275', .6, 7.6, .6, x, 3.8, 0, false);
      caixa(g, '#101a3a', 20.4, 1.3, .7, 0, 7.6, 0, false);
      for (let x = -8; x <= 8; x += 4) caixa(g, new T.MeshBasicMaterial({ color: '#ffd23f' }), 1.4, .25, .74, x, 7.6, 0, false);
      enfeite(g, i * (VAO / 2) + 90, 0);
    }

    montanhas = new T.Group(); raiz.add(montanhas);
    const serra = new T.MeshBasicMaterial({ color: '#7d9cc4', fog: false }), neve = new T.MeshBasicMaterial({ color: '#f4f8ff', fog: false });
    for (let i = -7; i <= 7; i++) {
      const alt = 38 + (i * i * 7 + 13) % 30, raio = 42 + (i * 11 + 80) % 22, x = i * 55;
      const m = new T.Mesh(new T.ConeGeometry(raio, alt, 7), serra); m.position.set(x, alt / 2 - 6, -420); montanhas.add(m);
      const topo = new T.Mesh(new T.ConeGeometry(raio * .28, alt * .28, 7), neve); topo.position.set(x, alt - 6 - alt * .14 + .3, -420); montanhas.add(topo);
    }
    const traco = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 36; i++) {
      const m = caixa(raiz, traco, .05, .05, 5, 0, 0, 0, false);
      m.position.set((i % 2 ? 1 : -1) * (5.5 + Math.random() * 7), .4 + Math.random() * 5, -Math.random() * 90);
      riscos.push(m);
    }
  }

  /* ---------- som do motor ---------- */
  function ligaMotor() {
    if (!ac || motor) return;
    const a = ac.createOscillator(), b = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(g).connect(ac.destination); a.start(); b.start();
    motor = { a, b, f, g };
  }
  function ronco() {
    if (!motor) return;
    const marcha = Math.min(5, Math.floor(vel / 15)), giros = Math.min(1, (vel - marcha * 15) / 15);
    const hz = 52 + marcha * 6 + giros * 62, t = ac.currentTime;
    motor.a.frequency.setTargetAtTime(hz, t, .04); motor.b.frequency.setTargetAtTime(hz / 2.02, t, .04);
    motor.f.frequency.setTargetAtTime(380 + giros * 500 + (turbo > .5 ? 500 : 0), t, .08);
    motor.g.gain.setTargetAtTime(!P.som ? 0 : falando ? .008 : .028, t, .15);
    $('kmh').textContent = Math.round(vel * 4.6);
    $('marcha').textContent = marcha + 1;
  }
  function silencio() { if (motor) motor.g.gain.setTargetAtTime(0, ac.currentTime, .05); }
  function desligaMotor() { if (!motor) return; silencio(); const m = motor; motor = null; setTimeout(() => { m.a.stop(); m.b.stop(); }, 300); }

  /* ---------- placas e pergunta ---------- */
  function limpaItens() { itens.forEach(i => raiz.remove(i.g)); itens = []; faixasHud([]); }
  function placa(rotulo, faixa) {
    const g = new T.Group(), c = CORES_FAIXA[faixa + 1];
    for (const x of [-1.72, 1.72]) caixa(g, c, .16, 4.6, .16, x, 2.3, 0, false);
    caixa(g, matTexto(rotulo, '#fffdf2', c, 384, 220), 3.4, 1.95, .16, 0, 3.75, 0, false);
    const tapete = caixa(g, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .55 }), 3.3, .05, 5, 0, .06, 0, false);
    tapete.receiveShadow = false;
    return g;
  }
  /* as três opções também aparecem grandes na tela, para dar tempo de ler */
  function faixasHud(lista) {
    const botoes = $('faixas').children;
    $('faixas').hidden = !lista.length;
    for (let i = 0; i < 3; i++) {
      const o = lista.find(x => x.faixa === i - 1);
      botoes[i].textContent = o ? o.rotulo : '';
      botoes[i].classList.toggle('vazia', !o);
    }
    marcaFaixa();
  }
  function marcaFaixa() { [...$('faixas').children].forEach((b, i) => b.classList.toggle('aqui', i === pista + 1)); }
  function onda() {
    limpaItens();
    let lista;
    const j = S.jogo.id;
    if (j === 'corridaLetras') {
      const certa = w.pt[pos], outras = embaralha([...'ABCDEGILOPRSTUV'].filter(l => l !== certa)).slice(0, S.fase === 1 ? 1 : 2);
      lista = embaralha([certa, ...outras]).map(l => ({ rotulo: l, certo: l === certa }));
    } else lista = embaralha(q.opcoes);
    const livres = embaralha([-1, 0, 1]);
    // tempo, em segundos, para ler e escolher; o turbo encurta
    const prazo = j === 'corridaLetras' ? 4.5 : j === 'corridaLeitura' ? 7.5 : j === 'corridaIngles' ? 5.5 : S.fase < 3 ? 6.5 : 8.5;
    const dist = Math.max(120, cruzeiro() * prazo);
    lista.forEach((o, i) => {
      const faixa = lista.length === 3 ? i - 1 : livres[i];
      const g = placa(o.rotulo, faixa);
      raiz.add(g);
      itens.push({ g, faixa, ...o, d: dist, passou: false });
    });
    posiciona();
    faixasHud(itens);
  }
  const cruzeiro = () => (S.jogo.id === 'corridaLetras' ? 40 : 46) + S.fase * 3;

  function muda(d) { vai(pista + d); }
  function vai(n) {
    n = Math.max(-1, Math.min(1, n));
    if (n !== pista) { pista = n; somToque(); marcaFaixa(); }
  }
  function mostraLetras() { cartao(w.icone, 'PEGUE AS LETRAS · ' + w.pt, casas(w.pt, pos, S.fase === 1 || (P.palavras[w.id] || 0) < 2)); }
  function mostraPergunta() {
    const j = S.jogo.id;
    if (j === 'corridaLeitura') cartao(q.item.icone, 'LEIA E ESCOLHA', 'QUE PALAVRA É?');
    else if (j === 'corridaIngles') cartao(erros >= 2 ? q.item.icone : '👂', 'ESCUTE EM INGLÊS', erros >= 2 ? q.item.en.toUpperCase() : 'QUAL DESENHO?');
    else cartaoConta(q.conta, 'QUANTO É?', erros > 0 || S.fase === 1);
  }
  const chamada = () => S.jogo.id === 'corridaLeitura' ? (erros ? ['pt_w_' + q.item.id] : ['pt_queplaca'])
    : S.jogo.id === 'corridaIngles' ? ['pt_onde', q.item.somEn] : falaConta(q.conta);
  function repetir() {
    if (S.jogo.id === 'corridaLetras') diz('pt_w_' + w.id, ...(pos < w.pt.length ? ['pt_l_' + w.pt[pos].toLowerCase()] : []));
    else if (q) diz(...chamada());
  }
  function novaPergunta() {
    const j = S.jogo.id;
    erros = 0;
    if (j === 'corridaNumeros') {
      const c = novaConta(S.fase);
      q = { conta: c, item: itemDaConta(c), opcoes: [c.res, ...distratores(c.res, 2)].map(n => ({ rotulo: String(n), certo: n === c.res })) };
    } else {
      const certa = proximaPalavra();
      const outras = embaralha(PALAVRAS.filter(p => p.fase === S.fase && p.id !== certa.id)).slice(0, 2);
      q = { item: certa, opcoes: [certa, ...outras].map(p => ({ rotulo: j === 'corridaLeitura' ? p.pt : p.icone, certo: p === certa })) };
    }
  }
  async function rodada(primeira) {
    const id = S.id, j = S.jogo.id;
    limpaItens(); pronto = false; erros = 0; pos = 0;
    const intro = primeira ? ['pt_i_' + j] : [];
    if (j === 'corridaLetras') {
      w = proximaPalavra();
      cartao(w.icone, 'VAMOS ESCREVER', casas(w.pt, 0, true, -1));
      if (intro.length) await diz(...intro);
      if (!viva(id)) return;
      await soletra(w);
      if (!viva(id)) return;
      mostraLetras();
    } else {
      novaPergunta(); mostraPergunta();
      diz(...intro, ...chamada());
      if (primeira) await espera(1800);
      if (!viva(id)) return;
    }
    pronto = true; pausa = .2;
  }

  /* ---------- acertos ---------- */
  function posicao() {
    const total = S.jogo.rodadas || 3;
    const feito = S.jogo.id === 'corridaLetras' ? (S.rodada + (w && pos ? pos / w.pt.length : 0)) : acertos;
    return Math.max(1, LARGADA - Math.ceil(Math.min(1, feito / total) * (LARGADA - 1) - 1e-6));
  }
  function mostraPosicao() { $('posicao').textContent = posicao() + 'º'; }
  function legenda(item, conta) {
    $('legendaPt').textContent = conta ? conta.texto + ' = ' + conta.res : item.pt;
    $('legendaEn').textContent = conta ? conta.en : item.en.toUpperCase();
    $('legenda').hidden = false;
  }
  /* corrida não para: ensina o inglês com o carro andando */
  async function acertaSemParar() {
    const id = S.id, item = q.item, conta = q.conta;
    acertos++; impulso = 1.6;
    const chave = S.jogo.id + '-' + S.fase;
    P.estrelas[chave] = (P.estrelas[chave] || 0) + 1;
    P[item.grupo][item.chave] = (P[item.grupo][item.chave] || 0) + 1;
    S.rodada++; pontos(); salva(false); mostraPosicao();
    ultimo = { item, conta };
    legenda(item, conta);
    cartao('⚡', 'ULTRAPASSOU!', 'VOCÊ ESTÁ EM ' + posicao() + 'º');
    await diz(...(conta ? conta.somEn : [...[].concat(item.somEm), item.somEn]));
    await espera(700);
    if (!viva(id)) return;
    $('legenda').hidden = true;
    if (S.rodada >= (S.jogo.rodadas || 3)) return largaChegada();
    novaPergunta(); mostraPergunta(); diz(...chamada());
    pronto = true; pausa = .3;
  }
  function largaChegada() {
    const g = new T.Group(), t = fazTexturas();
    for (const x of [-7.4, 7.4]) caixa(g, '#e8402f', .7, 7, .7, x, 3.5, 0, false);
    caixa(g, new T.MeshBasicMaterial({ map: t.xadrez }), 15.5, 1.8, .4, 0, 6.6, 0, false);
    caixa(g, new T.MeshBasicMaterial({ map: t.xadrez }), 12.8, .06, 2.4, 0, .07, 0, false);
    raiz.add(g);
    chegada = { g, d: 150, cruzou: false };
    cartao('🏁', 'ÚLTIMA RETA', 'CHEGADA!');
  }
  async function cruzou() {
    const id = S.id;
    S.ocupado = true; silencio();
    somFesta(); festeja3d(carro.g.position);
    $('festaPt').textContent = '1º LUGAR!'; $('festaEn').textContent = 'BANDEIRADA'; $('festa').hidden = false;
    await diz('pt_chegada');
    await espera(400);
    if (!viva(id)) return;
    $('festa').hidden = true;
    // no pódio, repete uma das respostas em inglês
    await licao(ultimo.item);
    if (!viva(id)) return;
    faseCompleta();
  }
  function bateu(i) {
    const j = S.jogo.id;
    if (i.certo) {
      somPegou(); estilhaca(new T.Vector3(i.g.position.x, 3.6, -1), [CORES_FAIXA[i.faixa + 1], '#ffffff', '#ffd23f'], 26);
      if (j === 'corridaLetras') {
        pos++; impulso = .8; mostraPosicao(); limpaItens(); mostraLetras(); pausa = .25;
        if (pos === w.pt.length) { pronto = false; acertou(w, carro.g.position, w.pt + ' · ' + w.en.toUpperCase()); }
        else diz('pt_l_' + i.rotulo.toLowerCase());
      } else { pronto = false; limpaItens(); acertaSemParar(); }
      return;
    }
    // errou: o carro perde velocidade e a pergunta volta
    erros++; giro = 1; tremor = 1; vel *= .45; limpaItens(); pausa = 1.4;
    estilhaca(new T.Vector3(carro.g.position.x, .6, 1.6), ['#c9ced8', '#9aa0ad'], 16, .3);
    if (j === 'corridaLetras') errou('pt_l_' + i.rotulo.toLowerCase(), 'pt_quase');
    else { mostraPergunta(); errou('pt_quase', ...chamada()); }
  }

  function posiciona() {
    for (const i of itens) { i.g.position.set(curva(i.d) + i.faixa * FAIXA, 0, -i.d); i.g.visible = i.d < 270; }
    if (chegada) chegada.g.position.set(curva(chegada.d), 0, -chegada.d);
  }

  function segura(sim) { apertandoTurbo = sim; $('turbo').classList.toggle('ligado', sim); }
  $('turbo').addEventListener('pointerdown', e => { e.preventDefault(); $('turbo').setPointerCapture(e.pointerId); segura(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('turbo').addEventListener(ev, () => segura(false));
  [...$('faixas').children].forEach((b, i) => b.addEventListener('pointerdown', e => { e.preventDefault(); vai(i - 1); }));
  addEventListener('keydown', e => {
    if (S.motor !== Corrida) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') { e.preventDefault(); segura(true); }
  });
  addEventListener('keyup', e => { if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') segura(false); });

  return {
    abre() {
      raiz = new T.Group(); cena.add(raiz);
      s = 0; vel = 12; pista = 0; turbo = 0; impulso = 0; giro = 0; tremor = 0; acertos = 0; pos = 0; w = null; q = null; chegada = null; itens = []; segura(false);
      ceuAntes = cena.background; neblinaAntes = cena.fog;
      cena.background = fazTexturas().ceu; cena.fog = new T.Fog('#d4e9fb', 110, 300);
      camera.far = 700;
      montaCenario();
      carro = fazSuper('#e01f26', '#ffffff'); raiz.add(carro.g);
      const tintas = ['#1f5fe0', '#ffb300', '#1fa85a', '#7b3fd1', '#f2f2f2', '#ff6a00', '#20232b'];
      rivais = tintas.map((c, i) => {
        const r = fazSuper(c, '#101a3a', true); raiz.add(r.g);
        r.g.traverse(o => { o.castShadow = false; });
        return { ...r, faixa: [-1, 1, -1, 1, 1, -1, 1][i], d: 16 + i * 17 };
      });
      for (const id of ['volante', 'turbo', 'painelCorrida']) $(id).hidden = false;
      mostraPosicao(); ligaMotor();
      rodada(true);
    },
    fecha() {
      cena.remove(raiz); itens = []; chegada = null; segura(false); desligaMotor();
      cena.background = ceuAntes; cena.fog = neblinaAntes; camera.far = 300;
      for (const id of ['turbo', 'painelCorrida', 'faixas', 'legenda']) $(id).hidden = true;
    },
    rodada: () => rodada(false),
    repetir,
    muda,
    silencio,
    toque(x) { muda(x < innerWidth / 2 ? -1 : 1); },
    atualiza(dt) {
      turbo += ((apertandoTurbo ? 1 : 0) - turbo) * Math.min(1, dt * 5);
      impulso = Math.max(0, impulso - dt);
      const meta = (S.ocupado ? 14 : cruzeiro()) * (1 + turbo * .65 + Math.min(impulso, 1) * .45);
      vel += (meta - vel) * Math.min(1, dt * 1.4);
      const passo = vel * dt;
      s += passo;

      fitas.forEach(f => { ajustaFita(f); });
      // uma textura serve duas fitas: desliza uma vez só
      const vistas = new Set();
      for (const f of fitas) { const m = f.malha.material.map; if (!vistas.has(m)) { vistas.add(m); m.offset.y = (s / f.tile) % 1; } }
      for (const e of enfeites) {
        while (e.s - s < -20) e.s += VAO;
        const d = e.s - s;
        e.obj.position.set(curva(d) + e.x, e.y, -d);
      }
      montanhas.position.x = -rumo(s) * 260;

      const dx = pista * FAIXA - carro.g.position.x;
      carro.g.position.x += dx * Math.min(1, dt * 8);
      const dobra = (curva(30)) / 10; // quanto a pista está virando logo à frente
      giro = Math.max(0, giro - dt * 1.3); tremor = Math.max(0, tremor - dt * 2);
      carro.g.rotation.y = -dx * .07 - dobra * .06 + Math.sin(giro * Math.PI * 4) * .35 * giro;
      carro.chassi.rotation.z = dx * .022 + dobra * .025;
      carro.chassi.rotation.x = turbo * .02;
      carro.chassi.position.y = Math.sin(s * 1.7) * .012;
      carro.rodas.forEach(r => { r.rotation.x -= passo / .47 % 2.9; });

      rivais.forEach((r, k) => {
        // quem ainda está à frente na classificação continua na frente; os outros ficam para trás
        const aFrente = k >= LARGADA - posicao();
        const alvo = aFrente ? 17 + (k - (LARGADA - posicao())) * 19 : -40;
        r.d += Math.max(-26 * dt, Math.min(20 * dt, alvo - r.d));
        if (r.d < 9 && r.d > -6 && r.faixa === pista) r.faixa = pista === 1 ? 0 : pista + 1;
        const x = curva(r.d) + r.faixa * FAIXA;
        r.g.position.x += (x - r.g.position.x) * Math.min(1, dt * 10);
        r.g.position.z = -r.d; r.g.visible = r.d > -20;
        r.g.rotation.y = -(curva(r.d + 8) - curva(r.d)) / 8;
        r.rodas.forEach(o => { o.rotation.x -= passo / .47 % 2.9; });
      });

      const forca = Math.max(0, Math.min(1, (vel - 52) / 30));
      riscos[0].material.opacity = forca * .55;
      for (const m of riscos) { m.position.z += passo * 1.6; if (m.position.z > 8) m.position.z -= 100; }

      ronco();
      if (chegada) {
        chegada.d -= passo; posiciona();
        if (!chegada.cruzou && chegada.d <= 0) { chegada.cruzou = true; cruzou(); }
        return;
      }
      if (!pronto || S.ocupado) return;
      if (!itens.length) { pausa -= dt; if (pausa <= 0) onda(); return; }
      for (const i of itens) i.d -= passo;
      posiciona();
      const aqui = itens.find(i => !i.passou && i.d <= 1.2 && Math.abs(carro.g.position.x - i.faixa * FAIXA) < FAIXA * .55);
      itens.forEach(i => { if (i.d <= 1.2) i.passou = true; });
      if (aqui) bateu(aqui);
      else if (itens.length && itens.every(i => i.d < -8)) { limpaItens(); pausa = .4; }
    },
    camera() {
      const retrato = camera.aspect < 1;
      const rapido = Math.max(0, Math.min(1, (vel - 40) / 45));
      camera.fov = (retrato ? 70 : 58) + rapido * 14;
      const x = carro.g.position.x;
      const treme = (tremor * .25 + turbo * .04) * (POUCO ? 0 : 1);
      camera.position.set(x * .65 + (Math.random() - .5) * treme, (retrato ? 4.9 : 3.5) + (Math.random() - .5) * treme, retrato ? 9.6 : 8);
      camera.lookAt(x * .4 + curva(40) * .35, retrato ? .6 : .3, -14);
    },
    testes: () => ({ itens, pista, q, vel, chegada, ir: f => { vai(f); }, segura })
  };
})();
