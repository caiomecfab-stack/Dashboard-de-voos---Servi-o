/* Jogo do Levi · os jogos (corrida, mina, passeio), os menus e o laço principal. */
'use strict';

const NIVEIS = ['Somar até 10', 'Somar até 20', 'Tirar até 20', 'Até 100', 'Vezes 2, 5 e 10'];
const JOGOS = [
  { id: 'corridaLetras', materia: 'portugues', motor: 'corrida', icone: '🏎️', nome: 'CORRIDA DAS LETRAS', resumo: 'Junte as letras com o carro', fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'minaLetras', materia: 'portugues', motor: 'mina', icone: '⛏️', nome: 'MINA DAS LETRAS', resumo: 'Quebre os blocos e monte a palavra', fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'corridaLeitura', materia: 'portugues', motor: 'corrida', icone: '📖', nome: 'CORRIDA DA LEITURA', resumo: 'Leia e ultrapasse', rodadas: 6, fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'trilha', materia: 'matematica', motor: 'passeio', icone: '👣', nome: 'TRILHA DOS NÚMEROS', resumo: 'Ande até a resposta', fases: ['De 11 a 20', 'De 2 em 2', 'De 10 em 10', 'Somar até 20', 'Tirar'] },
  { id: 'minaContar', materia: 'matematica', motor: 'mina', icone: '💎', nome: 'MINA DAS CONTAS', resumo: 'Faça a conta e quebre o bloco', rodadas: 5, fases: NIVEIS },
  { id: 'corridaNumeros', materia: 'matematica', motor: 'corrida', icone: '🏁', nome: 'GRANDE PRÊMIO DAS CONTAS', resumo: 'Acerte a conta e ultrapasse', rodadas: 8, fases: NIVEIS },
  { id: 'bichos', materia: 'ingles', motor: 'passeio', icone: '🐮', nome: 'FAZENDA DOS BICHOS', resumo: 'Escute e ache o bicho', fases: ['3 bichos', '5 bichos', '8 bichos'] },
  { id: 'corridaIngles', materia: 'ingles', motor: 'corrida', icone: '👂', nome: 'CORRIDA DO INGLÊS', resumo: 'Escute e ultrapasse', rodadas: 6, fases: ['Palavras fáceis', 'Mais palavras', 'Mais difíceis'] }
];
const MATERIAS = { portugues: 'PORTUGUÊS', matematica: 'MATEMÁTICA', ingles: 'INGLÊS' };
const RODADAS = 3;
const rodadas = () => S.jogo.rodadas || RODADAS;

/* ---------- sessão ---------- */
const S = { id: 0, jogo: null, fase: 1, rodada: 0, motor: null, ocupado: false, recentes: [] };
const viva = id => id === S.id;

function proximaPalavra() {
  const grupo = PALAVRAS.filter(p => p.fase === S.fase);
  let livres = grupo.filter(p => !S.recentes.includes(p.id));
  if (!livres.length) livres = grupo;
  const menor = Math.min(...livres.map(p => P.palavras[p.id] || 0));
  const w = sorteia(livres.filter(p => (P.palavras[p.id] || 0) === menor));
  S.recentes.push(w.id); if (S.recentes.length > 3) S.recentes.shift();
  return w;
}
function proximoNumero(max, min) {
  let n; do { n = (min || 1) + Math.floor(Math.random() * (max - (min || 1) + 1)); } while (S.recentes.includes(n));
  S.recentes.push(n); if (S.recentes.length > 2) S.recentes.shift();
  return n;
}
/* acertou: comemora, ensina em inglês, salva e segue */
async function acertou(item, onde, frase) {
  const s = S.id; S.ocupado = true;
  const chave = S.jogo.id + '-' + S.fase;
  P.estrelas[chave] = (P.estrelas[chave] || 0) + 1;
  P[item.grupo][item.chave] = (P[item.grupo][item.chave] || 0) + 1;
  salva(true);
  const elogio = sorteia(ELOGIOS);
  $('festaPt').textContent = elogio[1]; $('festaEn').textContent = frase || item.pt; $('festa').hidden = false;
  somFesta(); if (onde) festeja3d(onde);
  await diz(elogio[0]);
  await espera(500);
  if (!viva(s)) return;
  $('festa').hidden = true;
  await licao(item);
  if (!viva(s)) return;
  S.rodada++; pontos();
  if (S.rodada >= rodadas()) return faseCompleta();
  await espera(500);
  if (!viva(s)) return;
  S.ocupado = false; S.motor.rodada();
}
function errou(...audios) { somOps(); diz(...audios); }

function pontos() {
  const p = $('pontos'); p.textContent = '';
  for (let i = 0; i < rodadas(); i++) { const e = document.createElement('i'); if (i < S.rodada) e.className = 'ok'; p.appendChild(e); }
}
function cartao(icone, titulo, conteudo) {
  $('tIcone').textContent = icone; $('tTitulo').textContent = titulo;
  const t = $('tTexto'); t.textContent = '';
  if (typeof conteudo === 'string') t.textContent = conteudo; else t.appendChild(conteudo);
  $('tarefa').hidden = false;
}
function casas(palavra, pos, dica, vezAtual) {
  const d = document.createElement('div'); d.className = 'casas';
  [...palavra].forEach((l, i) => {
    const c = document.createElement('div');
    c.className = 'casa' + (i < pos ? ' ok' : i === (vezAtual === undefined ? pos : vezAtual) ? ' vez' : '');
    c.textContent = i < pos || dica || i === vezAtual ? l : '';
    d.appendChild(c);
  });
  return d;
}
/* "Vamos escrever CASA": mostra e fala letra por letra */
async function soletra(w) {
  const s = S.id, titulo = 'COMO SE ESCREVE ' + w.pt;
  cartao(w.icone, titulo, casas(w.pt, 0, true, -1));
  await diz('pt_escreve_' + w.id);
  for (let i = 0; i < w.pt.length && viva(s); i++) {
    cartao(w.icone, titulo, casas(w.pt, 0, true, i));
    await diz('pt_l_' + w.pt[i].toLowerCase());
  }
  if (viva(s)) await diz('pt_w_' + w.id);
}

/* ---------- contas ---------- */
const OPERACOES = { '+': ['pt_mais', 'en_plus', 'plus'], '−': ['pt_menos', 'en_minus', 'minus'], '×': ['pt_vezes', 'en_times', 'times'] };
const entre = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function sorteiaConta(nivel) {
  if (nivel === 1) { const r = entre(6, 10), a = entre(2, r - 2); return [a, '+', r - a]; }
  if (nivel === 2) { const r = entre(11, 20), a = entre(Math.max(2, r - 10), Math.min(10, r - 2)); return [a, '+', r - a]; }
  if (nivel === 3) return [entre(11, 20), '−', entre(2, 9)];
  if (nivel === 4) {
    const op = Math.random() < .5 ? '+' : '−';
    if (Math.random() < .45) { const a = entre(2, 7) * 10, b = entre(1, op === '+' ? 10 - a / 10 : a / 10 - 1) * 10; return [a, op, b]; }
    return [entre(21, 49), op, entre(3, 9)];
  }
  return [entre(2, 9), '×', sorteia([2, 5, 10])];
}
function montaConta(a, op, b) {
  const res = op === '+' ? a + b : op === '−' ? a - b : a * b, [pt, en, palavra] = OPERACOES[op];
  return {
    a, b, op, res, texto: a + ' ' + op + ' ' + b,
    en: [NUMEROS[a - 1].en, palavra, NUMEROS[b - 1].en, 'is', NUMEROS[res - 1].en].join(' ').toUpperCase(),
    somPt: ['pt_quanto', 'pt_n' + a, pt, 'pt_n' + b],
    somEn: ['en_n' + a, en, 'en_n' + b, 'en_is', 'en_n' + res]
  };
}
/* não repete as últimas respostas; "serve" limita o resultado quando o jogo precisa */
function novaConta(nivel, serve) {
  let c;
  for (let i = 0; i < 60; i++) {
    c = montaConta(...sorteiaConta(nivel));
    if ((!serve || serve(c.res)) && !S.recentes.includes(c.res)) break;
  }
  S.recentes.push(c.res); if (S.recentes.length > 3) S.recentes.shift();
  return c;
}
const falaConta = c => c.somPt;
const itemDaConta = c => ({ ...NUMEROS[c.res - 1], conta: c });
function distratores(res, n) {
  const perto = embaralha([res - 1, res + 1, res - 2, res + 2, res + 10, res - 10]).filter(x => x >= 1 && x <= 100);
  return perto.slice(0, n);
}
/* a conta em cubinhos: barra = 10, cubo = 1 */
function cubinhos(n, cls, riscados) {
  const d = document.createElement('span'); d.className = 'grupo ' + cls;
  const dezenas = riscados || n < 10 ? 0 : Math.floor(n / 10);
  for (let i = 0; i < dezenas; i++) d.appendChild(document.createElement('b'));
  for (let i = 0; i < n - dezenas * 10; i++) { const u = document.createElement('i'); if (riscados && i >= n - riscados) u.className = 'fora'; d.appendChild(u); }
  return d;
}
function desenhaConta(c) {
  const d = document.createElement('div'); d.className = 'cubinhos';
  const sinal = t => { const e = document.createElement('em'); e.textContent = t; return e; };
  if (c.op === '+') d.append(cubinhos(c.a, 'um'), sinal('+'), cubinhos(c.b, 'dois'));
  else if (c.op === '−' && c.a <= 20) d.append(cubinhos(c.a, 'um', c.b));
  else if (c.op === '−') d.append(cubinhos(c.a, 'um'), sinal('−'), cubinhos(c.b, 'dois'));
  else for (let i = 0; i < c.a; i++) d.append(cubinhos(c.b, i % 2 ? 'dois' : 'um'));
  return d;
}
function cartaoConta(c, titulo, comDesenho) {
  const t = document.createElement('div'); t.className = 'conta';
  const x = document.createElement('div'); x.textContent = c.texto + ' = ?'; t.appendChild(x);
  if (comDesenho) t.appendChild(desenhaConta(c));
  cartao('🧮', titulo, t);
}

/* ---------- motor 2: mina ---------- */
const Mina = (() => {
  let raiz, blocos = [], w = null, pos = 0, q = null, pronto = false, cols = 4, linhas = 3, erros = 0;
  const raio = new T.Raycaster();

  function cenario() {
    const b = Blocos(raiz);
    for (let x = -16; x <= 16; x++) for (let z = -8; z <= 6; z++) b.poe(z < -3 ? 'grama' : 'pedra', x, -1.5, z);
    for (let x = -16; x <= 16; x++) for (let y = 0; y < 4 + ((x * x) % 5 > 2 ? 1 : 0); y++) b.poe(y > 2 ? 'grama' : (x + y * 3) % 7 === 0 ? 'pedra' : 'terra', x, y - .5, -8);
    arvore(b, -8, -5); arvore(b, 9, -5, 'flor');
    b.monta(); nuvens(raiz, 6, 70);
  }
  function limpa() { blocos.forEach(b => raiz.remove(b.g)); blocos = []; }
  function grade(lista) {
    limpa();
    cols = camera.aspect < 1 || lista.length === 6 ? 3 : Math.min(6, Math.max(4, Math.ceil(lista.length / 2)));
    linhas = Math.ceil(lista.length / cols);
    lista.forEach((o, i) => {
      const col = i % cols, lin = Math.floor(i / cols), g = new T.Group();
      const borda = o.letra ? MATS.tabua : MATS.cristal;
      const mats = [borda, borda, borda, borda, matTexto(o.letra || String(o.n), '#fffdf2', o.letra ? '#8a6031' : '#1b7f92'), borda];
      caixa(g, mats, 1.75, 1.75, 1.75, 0, 0, 0);
      const x = (col - (cols - 1) / 2) * 2.15, y = (linhas - 1 - lin) * 2.15 + .6;
      g.position.set(x, y + 9 + lin + Math.random() * 2, 0);
      raiz.add(g);
      blocos.push({ g, x, y, v: 0, treme: 0, vivo: true, ...o });
    });
  }
  function mostraLetras() { cartao(w.icone, 'MONTE A PALAVRA · ' + w.pt, casas(w.pt, pos, S.fase === 1 || (P.palavras[w.id] || 0) < 2)); }
  async function rodada(primeira) {
    const s = S.id;
    limpa(); pronto = false; pos = 0; erros = 0;
    const intro = primeira ? ['pt_i_' + S.jogo.id] : [];
    if (S.jogo.id === 'minaLetras') {
      w = proximaPalavra();
      cartao(w.icone, 'VAMOS ESCREVER', casas(w.pt, 0, true, -1));
      if (intro.length) await diz(...intro);
      if (!viva(s)) return;
      await soletra(w);
      if (!viva(s)) return;
      mostraLetras();
      const extra = [0, 2, 3, 3][S.fase], total = Math.ceil((w.pt.length + extra) / 3) * 3;
      const outras = embaralha([...'ABCDEGILNOPRSTUV'].filter(l => !w.pt.includes(l))).slice(0, total - w.pt.length);
      grade(embaralha([...w.pt, ...outras]).map(letra => ({ letra })));
    } else {
      const c = novaConta(S.fase);
      q = { conta: c, item: itemDaConta(c) };
      cartaoConta(c, 'QUEBRE O BLOCO CERTO', S.fase === 1);
      const opcoes = [c.res, ...distratores(c.res, 5)];
      while (opcoes.length < 6) { const n = entre(1, 20); if (!opcoes.includes(n)) opcoes.push(n); }
      grade(embaralha(opcoes).map(n => ({ n })));
      diz(...intro, ...falaConta(c));
    }
    pronto = true;
  }
  function quebra(b) {
    b.vivo = false; raiz.remove(b.g); somQuebra();
    estilhaca(b.g.position, b.letra ? ['#c59355', '#8a6031', '#fffdf2'] : ['#43d6e8', '#d9fbff'], 22, .3);
  }
  function tocou(b) {
    if (S.jogo.id === 'minaLetras') {
      if (b.letra === w.pt[pos]) {
        pos++; erros = 0; quebra(b); mostraLetras();
        if (pos === w.pt.length) { pronto = false; acertou(w, new T.Vector3(0, 1, 1), w.pt + ' · ' + w.en.toUpperCase()); }
        else diz('pt_l_' + b.letra.toLowerCase());
      } else { erros++; b.treme = .5; errou('pt_l_' + b.letra.toLowerCase(), 'pt_quase'); }
      return;
    }
    if (b.n === q.conta.res) { pronto = false; quebra(b); acertou(q.item, new T.Vector3(0, 1, 1), q.conta.texto + ' = ' + q.conta.res); }
    else { erros++; b.treme = .5; cartaoConta(q.conta, 'CONTE OS CUBINHOS', true); errou('pt_n' + b.n, 'pt_quase', ...falaConta(q.conta)); }
  }
  return {
    abre() { raiz = new T.Group(); cena.add(raiz); cenario(); blocos = []; rodada(true); },
    fecha() { cena.remove(raiz); blocos = []; },
    rodada: () => rodada(false),
    repetir() {
      if (S.jogo.id === 'minaLetras') diz('pt_w_' + w.id, ...(pos < w.pt.length ? ['pt_l_' + w.pt[pos].toLowerCase()] : []));
      else diz(...falaConta(q.conta));
    },
    toque(x, y) {
      if (!pronto || S.ocupado) return;
      raio.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, camera);
      const vivos = blocos.filter(b => b.vivo);
      const h = raio.intersectObjects(vivos.map(b => b.g), true)[0];
      if (h) { const b = vivos.find(v => v.g === h.object.parent); if (b) tocou(b); }
    },
    atualiza(dt, t) {
      blocos.forEach((b, i) => {
        if (b.g.position.y > b.y || b.v > 0) {
          b.v -= 40 * dt; b.g.position.y += b.v * dt;
          if (b.g.position.y <= b.y) { b.g.position.y = b.y; b.v = b.v < -8 ? -b.v * .25 : 0; }
        }
        b.treme = Math.max(0, b.treme - dt);
        b.g.position.x = b.x + Math.sin(t * 50) * .15 * (b.treme > 0 ? 1 : 0);
        const dica = S.jogo.id === 'minaLetras' && erros >= 2 && w && b.letra === w.pt[pos];
        b.g.scale.setScalar(dica ? 1 + Math.abs(Math.sin(t * 5)) * .16 : 1);
        b.g.rotation.y = Math.sin(t * 1.2 + i) * .06;
      });
    },
    camera() {
      camera.fov = 45;
      const meio = (linhas - 1) * 2.15 / 2 + .6, larg = cols * 2.15 + .6, alt = linhas * 2.15 + .6;
      const tg = Math.tan(22.5 * Math.PI / 180);
      // sobra espaço em cima para o cartão da tarefa e embaixo para o botão
      const d = Math.max(larg / 2 / (tg * camera.aspect), alt / 2 / (tg * .6));
      const acima = d * tg * .18;
      camera.position.set(0, meio + acima + d * .16, d + 1);
      camera.lookAt(0, meio + acima, 0);
    },
    testes: () => ({ blocos, palavra: w && w.pt, pos, q, tocou })
  };
})();

/* ---------- motor 3: passeio ---------- */
const Passeio = (() => {
  let raiz, heroi, bip, marca, pedras = [], bichos = [], alvo = null, erros = 0, pronto = false;
  let valores = [], conta = null, espaco = 2.8, sobre = -1, tempo = 0, parado = 0, fase = 0, vy = 0, noAr = false, destino = null;
  const teclas = {}, joy = { x: 0, y: 0 }, foco = new T.Vector3();
  const raio = new T.Raycaster(), chao = new T.Plane(new T.Vector3(0, 1, 0), 0), ponto = new T.Vector3();
  const trilha = () => S.jogo.id === 'trilha';
  const andavel = (x, z) => trilha() ? x >= -15 && x <= 15 && z >= -4 && z <= 6 : Math.hypot(x, z) <= 10.6;

  function solta() { for (const k in teclas) teclas[k] = false; joy.x = joy.y = 0; destino = null; $('joy').firstElementChild.style.transform = ''; }
  function montaTrilha() {
    const b = Blocos(raiz);
    for (let x = -15; x <= 15; x++) for (let z = -5; z <= 6; z++) { b.poe('grama', x, -.5, z); if (x % 2 === 0 && z % 2 === 0) b.poe('terra', x, -1.5, z); }
    for (const x of [-13, -6, 6, 13]) arvore(b, x, -5, x === 6 ? 'flor' : 'folha');
    b.monta();
    // em pé, as pedras ficam mais juntas para o 1 e o 10 aparecerem na tela
    espaco = camera.aspect < 1 ? 1.75 : 2.8;
    const dez = f => Array.from({ length: 10 }, (_, i) => f(i));
    valores = [dez(i => 11 + i), dez(i => 2 + i * 2), dez(i => 10 + i * 10), dez(i => 11 + i), dez(i => 1 + i)][S.fase - 1];
    pedras = valores.map((n, i) => {
      const g = new T.Group(); g.position.set((i - 4.5) * espaco, 0, 0); raiz.add(g);
      const topo = matTexto(String(n), '#fffdf2', '#8f8f92');
      const m = caixa(g, [MATS.pedra, MATS.pedra, topo, MATS.pedra, MATS.pedra, MATS.pedra], espaco * .82, .3, Math.max(1.9, espaco * .82), 0, .05, 0);
      return { g, m, topo, salto: 0 };
    });
  }
  function montaBichos() {
    const b = Blocos(raiz);
    ilha(b, 0, 0, 11);
    for (const [x, z] of [[-9, -5], [9, -5], [0, -10]]) arvore(b, x, z, x === 9 ? 'flor' : 'folha');
    for (let x = 4; x <= 7; x++) for (let z = 4; z <= 6; z++) b.poe('agua', x, -.45, z);
    b.monta();
    const ids = S.fase === 1 ? ['cat', 'dog', 'duck'] : S.fase === 2 ? ['cat', 'dog', 'duck', 'frog', 'fish'] : ['cat', 'dog', 'duck', 'frog', 'fish', 'cow', 'pig', 'horse'];
    const raioAnel = ids.length > 5 ? 7.6 : 6.4;
    bichos = ids.map((en, i) => {
      const a = i / ids.length * Math.PI * 2 + Math.PI / ids.length;
      const g = fazBicho(en); g.position.set(Math.sin(a) * raioAnel, 0, Math.cos(a) * raioAnel); g.scale.setScalar(ids.length > 5 ? .95 : 1.15); raiz.add(g);
      return { en, g, item: palavraEn(en), fora: true, salto: 0, esc: g.scale.x };
    });
  }
  const passoTrilha = () => valores[1] - valores[0];
  const sequencia = () => S.fase === 2 || S.fase === 3;
  function mostra() {
    if (!trilha()) cartao(erros >= 2 ? alvo.icone : '👂', 'ESCUTE EM INGLÊS', erros >= 2 ? alvo.en.toUpperCase() : 'ONDE ESTÁ?');
    else if (conta) cartaoConta(conta, 'ANDE ATÉ A RESPOSTA', erros > 0);
    else if (sequencia()) { const a = alvo.n - passoTrilha(); cartao('❓', 'QUAL VEM DEPOIS?', (a - passoTrilha() > 0 ? (a - passoTrilha()) + ' → ' : '') + a + ' → ?'); }
    else cartao('👣', 'VÁ ATÉ O NÚMERO', alvo.n + ' · ' + alvo.pt);
  }
  const chamada = () => !trilha() ? ['pt_onde', alvo.somEn] : conta ? falaConta(conta) : sequencia() ? ['pt_depois', 'pt_n' + (alvo.n - passoTrilha())] : ['pt_va', 'pt_n' + alvo.n];
  function rodada(primeira) {
    erros = 0; tempo = 0; sobre = -1; pronto = true; conta = null;
    if (trilha()) {
      if (S.fase >= 4) {
        conta = novaConta(S.fase === 4 ? 2 : 3, r => valores.includes(r));
        alvo = itemDaConta(conta);
      } else {
        const i = proximoNumero(10, sequencia() ? 2 : 1) - 1;
        alvo = NUMEROS[valores[i] - 1];
      }
    } else {
      const livres = bichos.filter(b => !S.recentes.includes(b.en));
      const b = sorteia(livres.length ? livres : bichos);
      alvo = b.item; S.recentes.push(b.en); if (S.recentes.length > 2) S.recentes.shift();
      bichos.forEach(x => { x.fora = false; });
    }
    mostra();
    diz(...(primeira ? ['pt_i_' + S.jogo.id] : []), ...chamada());
  }
  function pula() { if (!noAr && S.motor === Passeio && !S.ocupado) { noAr = true; vy = 8.5; tom(300, .1); tom(480, .12, 'square', .06); } }

  addEventListener('keydown', e => {
    if (S.motor !== Passeio) return;
    teclas[e.code] = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Space') pula();
  });
  addEventListener('keyup', e => { teclas[e.code] = false; });
  $('pular').addEventListener('pointerdown', e => { e.preventDefault(); pula(); });
  const joyEl = $('joy'); let joyId = null;
  function moveJoy(e) {
    const r = joyEl.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46;
    const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; }
    joy.x = x; joy.y = y; destino = null;
    joyEl.firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`;
  }
  joyEl.addEventListener('pointerdown', e => { joyId = e.pointerId; joyEl.setPointerCapture(joyId); moveJoy(e); });
  joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joyEl.addEventListener(ev, () => { joyId = null; joy.x = joy.y = 0; joyEl.firstElementChild.style.transform = ''; });

  return {
    abre() {
      raiz = new T.Group(); cena.add(raiz);
      if (trilha()) montaTrilha(); else montaBichos();
      nuvens(raiz, 8, 80);
      heroi = boneco(); raiz.add(heroi.g); heroi.g.position.set(0, 0, trilha() ? 4 : 0); heroi.g.rotation.y = Math.PI;
      bip = fazBip(); raiz.add(bip); bip.position.set(1.2, 2.6, 3);
      marca = caixa(raiz, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .7 }), .8, .08, .8, 0, .25, 0, false); marca.visible = false;
      foco.copy(heroi.g.position); solta(); noAr = false;
      $('joy').hidden = !matchMedia('(pointer: coarse)').matches; $('pular').hidden = false;
      rodada(true);
    },
    fecha() { cena.remove(raiz); solta(); },
    rodada: () => rodada(false),
    repetir: () => diz(...chamada()),
    solta,
    toque(x, y) {
      if (S.ocupado) return;
      raio.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, camera);
      if (raio.ray.intersectPlane(chao, ponto) && andavel(ponto.x, ponto.z)) { destino = { x: ponto.x, z: ponto.z }; marca.position.set(ponto.x, .25, ponto.z); marca.visible = true; }
    },
    atualiza(dt, t) {
      const p = heroi.g.position;
      let dx = (teclas.ArrowRight || teclas.KeyD ? 1 : 0) - (teclas.ArrowLeft || teclas.KeyA ? 1 : 0) + joy.x;
      let dz = (teclas.ArrowDown || teclas.KeyS ? 1 : 0) - (teclas.ArrowUp || teclas.KeyW ? 1 : 0) + joy.y;
      let passo = 7.5 * dt;
      if (Math.hypot(dx, dz) > .15) destino = null;
      else {
        dx = dz = 0;
        if (destino) {
          const d = Math.hypot(destino.x - p.x, destino.z - p.z);
          if (d < .3) destino = null; else { dx = (destino.x - p.x) / d; dz = (destino.z - p.z) / d; passo = Math.min(passo, d); }
        }
      }
      marca.visible = !!destino; marca.rotation.y += dt * 3;
      const m = Math.hypot(dx, dz), correndo = m > 0 && !S.ocupado;
      if (correndo) {
        const f = passo / Math.max(m, 1), nx = p.x + dx * f, nz = p.z + dz * f;
        if (andavel(nx, nz)) { p.x = nx; p.z = nz; } else if (andavel(nx, p.z)) p.x = nx; else if (andavel(p.x, nz)) p.z = nz;
        let dif = Math.atan2(dx, dz) - heroi.g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
        heroi.g.rotation.y += dif * Math.min(1, dt * 12);
        fase += dt * 11;
      }
      parado = correndo || noAr ? 0 : parado + dt;
      const bal = correndo ? Math.sin(fase) * .8 : 0;
      heroi.pernas[0].rotation.x = bal; heroi.pernas[1].rotation.x = -bal;
      heroi.bracos[0].rotation.x = -bal; heroi.bracos[1].rotation.x = bal;
      if (noAr) {
        vy -= 24 * dt; p.y += vy * dt;
        if (p.y <= 0) { p.y = 0; noAr = false; estilhaca(new T.Vector3(p.x, .2, p.z), ['#c59355', '#6cbb3c'], 8, .14); }
      }
      bip.position.lerp(new T.Vector3(p.x + 1.2, p.y * .4 + 2.7 + Math.sin(t * 2.6) * .15, p.z - .3), Math.min(1, dt * 3.5));

      if (trilha()) {
        let agora = -1;
        pedras.forEach((q, i) => { if (Math.abs(p.x - q.g.position.x) < espaco * .45 && Math.abs(p.z - q.g.position.z) < 1.25) agora = i; });
        if (agora !== sobre) {
          sobre = agora; tempo = 0;
          if (agora >= 0) { pedras[agora].salto = 1; tom(300 + agora * 55, .14); if (!falando && pronto) diz('pt_n' + valores[agora], 'en_n' + valores[agora]); }
        }
        pedras.forEach((q, i) => {
          q.salto = Math.max(0, q.salto - dt * 3); q.g.position.y = Math.sin(q.salto * Math.PI) * .35 + (i === agora ? .12 : 0);
          q.topo.color.set(i === agora ? '#ffe27a' : i < agora ? '#c9ecff' : '#ffffff');
        });
        if (agora < 0 || !pronto || S.ocupado) return;
        if (parado > 0) tempo += dt;
        if (tempo < 1.1) return;
        if (valores[agora] === alvo.n) { pronto = false; solta(); acertou(alvo, p, conta ? conta.texto + ' = ' + conta.res : alvo.n + ' · ' + alvo.en.toUpperCase()); }
        else { tempo = -1e9; erros++; mostra(); errou('pt_n' + valores[agora], 'pt_quase', ...chamada()); }
      } else {
        for (const b of bichos) {
          const dist = Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z);
          b.salto = Math.max(0, b.salto - dt * 1.5);
          b.g.position.y = Math.abs(Math.sin(b.salto * Math.PI * 2)) * .9;
          b.g.scale.y = b.esc * (1 + Math.sin(t * 2.4 + b.g.position.x) * .025);
          let dif = (dist < 7 ? Math.atan2(p.x - b.g.position.x, p.z - b.g.position.z) : 0) - b.g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
          b.g.rotation.y += dif * Math.min(1, dt * 4);
          if (dist >= 2.1) { b.fora = true; continue; }
          if (!b.fora || !pronto || S.ocupado) continue;
          b.fora = false;
          if (b.item === alvo) { pronto = false; b.salto = 2; solta(); acertou(alvo, b.g.position, alvo.pt + ' · ' + alvo.en.toUpperCase()); }
          else { erros++; b.salto = 1; mostra(); errou(b.item.somEn, 'pt_quase', ...chamada()); }
        }
      }
    },
    camera(dt) {
      const p = heroi.g.position, retrato = camera.aspect < 1;
      camera.fov = retrato ? 62 : 48;
      const alvoFoco = trilha()
        ? new T.Vector3(p.x * (retrato ? .05 : .4), 0, p.z * .3)
        : new T.Vector3(p.x * (retrato ? .45 : .2), 0, p.z * .25);
      foco.lerp(alvoFoco, Math.min(1, dt * 4));
      const z = retrato ? (trilha() ? 1.7 : 1.55) : 1.05;
      camera.position.set(foco.x, 13 * z, foco.z + 13.5 * z);
      camera.lookAt(foco.x, 0, foco.z - (retrato ? 0 : .6));
    },
    testes: () => ({ pedras, bichos, alvo, valores, ir: (x, z) => { heroi.g.position.set(x, 0, z); } })
  };
})();
const MOTORES = { corrida: Corrida, mina: Mina, passeio: Passeio };

/* ---------- fundo do menu ---------- */
const vitrine = new T.Group();
let vitrineBoneco = null;
function montaVitrine() {
  cena.add(vitrine);
  const b = Blocos(vitrine);
  ilha(b, 0, 0, 8);
  arvore(b, -5, -3); arvore(b, 5, -4, 'flor'); arvore(b, -2, -6);
  b.monta(); nuvens(vitrine, 10, 100);
  vitrineBoneco = boneco(); vitrineBoneco.g.position.set(0, 0, 2); vitrine.add(vitrineBoneco.g);
  const bip = fazBip(); bip.position.set(1.4, 2.4, 2); vitrine.add(bip);
  [['pig', -4, 1], ['cow', 4, -.5], ['duck', 2.5, 4], ['cat', -2.5, 4.5]].forEach(([id, x, z]) => { const g = fazBicho(id); g.position.set(x, 0, z); g.rotation.y = -x * .15; vitrine.add(g); });
  const carro = fazCarro(); carro.g.position.set(-1, 0, -2); carro.g.rotation.y = 1.9; vitrine.add(carro.g);
}

/* ---------- telas ---------- */
const TELAS = ['inicio', 'materias', 'jogosTela', 'fim', 'areaPais'];
function tela(id) { TELAS.forEach(t => { $(t).hidden = t !== id; }); }
const telaAberta = () => TELAS.some(t => !$(t).hidden) || !$('licao').hidden;
function estrelasDe(jogo) { return [1, 2, 3, 4, 5].reduce((s, f) => s + (P.estrelas[jogo + '-' + f] || 0), 0); }
aoSalvar = () => { $('nEstrelas').textContent = totalEstrelas(); $('nEstrelas2').textContent = totalEstrelas(); };

function paraJogo() {
  S.id++; S.ocupado = false; calaBoca();
  fechaLicao(false);
  if (S.motor) { S.motor.fecha(); S.motor = null; }
  limpaParticulas();
  for (const id of ['tarefa', 'festa', 'volante', 'joy', 'pular', 'hud']) $(id).hidden = true;
  vitrine.visible = true;
}
function abreMaterias() { paraJogo(); tela('materias'); diz('pt_ola'); }
function abreMateria(m) {
  paraJogo();
  $('materiaNome').textContent = MATERIAS[m];
  const lista = $('listaJogos'); lista.textContent = '';
  for (const j of JOGOS.filter(x => x.materia === m)) {
    const c = document.createElement('section'); c.className = 'jogo';
    c.innerHTML = `<div class="jIcone">${j.icone}</div><h3>${j.nome}</h3><p>${j.resumo}</p><div class="fases"></div>`;
    j.fases.forEach((nome, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.jogo = j.id; b.dataset.fase = i + 1;
      const n = P.estrelas[j.id + '-' + (i + 1)] || 0;
      b.innerHTML = `<b>FASE ${i + 1}</b><small>${nome}</small><span>${n ? '⭐ ' + n : '▶'}</span>`;
      b.addEventListener('click', () => joga(j.id, i + 1));
      c.querySelector('.fases').appendChild(b);
    });
    lista.appendChild(c);
  }
  tela('jogosTela'); $('jogosTela').scrollTop = 0;
  S.materia = m;
  diz('pt_m_' + m);
}
function joga(id, fase) {
  paraJogo(); somPegou();
  S.jogo = JOGOS.find(j => j.id === id); S.fase = fase; S.rodada = 0; S.recentes = []; S.materia = S.jogo.materia;
  tela(null); vitrine.visible = false;
  $('hud').hidden = false; $('nomeFase').textContent = 'FASE ' + fase; pontos();
  S.motor = MOTORES[S.jogo.motor];
  ajusta();
  S.motor.abre();
}
function faseCompleta() {
  $('fimTexto').textContent = S.jogo.nome + ' · FASE ' + S.fase;
  $('proximaFase').hidden = S.fase >= S.jogo.fases.length;
  $('tarefa').hidden = true;
  tela('fim'); somFesta(); diz('pt_fase', 'en_didit');
}
$('jogar').addEventListener('click', () => { ligaSom(); abreMaterias(); });
document.querySelectorAll('[data-materia]').forEach(b => b.addEventListener('click', () => abreMateria(b.dataset.materia)));
$('voltaMaterias').addEventListener('click', abreMaterias);
$('sair').addEventListener('click', () => abreMateria(S.materia));
$('deNovo').addEventListener('click', () => joga(S.jogo.id, S.fase));
$('proximaFase').addEventListener('click', () => joga(S.jogo.id, S.fase + 1));
$('outroJogo').addEventListener('click', () => abreMateria(S.materia));
$('tOuvir').addEventListener('click', () => S.motor && !S.ocupado && S.motor.repetir());
$('esquerda').addEventListener('pointerdown', e => { e.preventDefault(); Corrida.muda(-1); });
$('direita').addEventListener('pointerdown', e => { e.preventDefault(); Corrida.muda(1); });
// com teclado, o clique chega sem ponteiro
$('esquerda').addEventListener('click', e => { if (e.detail === 0) Corrida.muda(-1); });
$('direita').addEventListener('click', e => { if (e.detail === 0) Corrida.muda(1); });
addEventListener('keydown', e => {
  if (S.motor !== Corrida || telaAberta()) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); Corrida.muda(-1); }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); Corrida.muda(1); }
});
$('mundo').addEventListener('pointerdown', e => { if (S.motor && !telaAberta()) S.motor.toque(e.clientX, e.clientY); });

/* área dos pais: segurar para abrir */
function relatorio() {
  const linhas = [
    ['Palavras', PALAVRAS.filter(p => P.palavras[p.id]).map(p => p.pt + ' ×' + P.palavras[p.id]).join(', ')],
    ['Números', Object.keys(P.numeros).map(n => n + ' ×' + P.numeros[n]).join(', ')],
    ['Falas em inglês', Object.keys(P.falas).map(k => k + ' ×' + P.falas[k]).join(', ')],
    ['Estrelas por jogo', JOGOS.filter(j => estrelasDe(j.id)).map(j => j.nome.toLowerCase() + ': ' + estrelasDe(j.id)).join(', ')],
    ['Tempo jogando', Math.round(P.segundos / 60) + ' min']
  ];
  const t = $('relatorio'); t.textContent = '';
  for (const [a, b] of linhas) { const tr = t.insertRow(); tr.insertCell().textContent = a; tr.insertCell().textContent = b || 'ainda nada'; }
  $('ondeSalva').textContent = docNuvem ? 'O progresso está salvo na sua conta e neste aparelho.' : 'O progresso está salvo neste aparelho.';
  $('som').textContent = P.som ? '🔊 SOM LIGADO' : '🔇 SOM DESLIGADO';
}
let segura = 0;
const abrePais = () => { paraJogo(); relatorio(); tela('areaPais'); };
const solta = () => { clearTimeout(segura); $('pais').classList.remove('segurando'); };
$('pais').addEventListener('pointerdown', () => { $('pais').classList.add('segurando'); segura = setTimeout(() => { solta(); abrePais(); }, 1200); });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('pais').addEventListener(ev, solta);
$('pais').addEventListener('click', e => { if (e.detail === 0) abrePais(); else if ($('areaPais').hidden) aviso('SEGURE PARA ABRIR'); });
$('pais').addEventListener('contextmenu', e => e.preventDefault());
$('voltaPais').addEventListener('click', abreMaterias);
$('som').addEventListener('click', () => { P.som = !P.som; if (!P.som) calaBoca(); salva(false); relatorio(); });

/* ---------- laço principal ---------- */
function ajusta() {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', ajusta);
let antes = performance.now(), tempoSessao = 0, descansou = false, somaSeg = 0;
/* se o aparelho não dá conta, reduz a resolução (e depois as sombras) em vez de engasgar */
let somaQuadros = 0, quadros = 0;
function aliviar(real) {
  somaQuadros += Math.min(real, .2); quadros++;
  if (somaQuadros < 4) return;
  if (somaQuadros / quadros > 1 / 32) {
    if (renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); ajusta(); }
    else if (sol.castShadow) sol.castShadow = false;
  }
  somaQuadros = quadros = 0;
}
function quadro(agora) {
  const real = Math.max(0, (agora - antes) / 1000), t = agora / 1000;
  // na corrida, aparelho lento não pode deixar o carro lento
  const dt = Math.min(S.motor === Corrida ? .1 : .05, real);
  antes = agora;
  if (S.motor && !telaAberta()) aliviar(real);
  if (S.motor) {
    if (!telaAberta()) S.motor.atualiza(dt, t); else if (S.motor.silencio) S.motor.silencio();
    S.motor.camera(dt);
    somaSeg += dt; tempoSessao += dt;
    if (somaSeg >= 30) { P.segundos += Math.round(somaSeg); somaSeg = 0; salva(false); }
    if (!descansou && tempoSessao > 900 && !falando) { descansou = true; aviso('HORA DE DESCANSAR OS OLHOS 💧'); diz('pt_descanso'); }
  } else {
    const retrato = camera.aspect < 1;
    camera.fov = 48;
    const a = Math.sin(t * .15) * .6, d = retrato ? 34 : 21;
    camera.position.set(Math.sin(a) * d, retrato ? 14 : 9, Math.cos(a) * d);
    camera.lookAt(0, retrato ? -1 : .5, 0);
    vitrineBoneco.bracos[1].rotation.z = 2.4 + Math.sin(t * 5) * .3;
  }
  camera.updateProjectionMatrix();
  atualizaParticulas(dt);
  renderer.render(cena, camera);
  requestAnimationFrame(quadro);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { Passeio.solta(); Corrida.silencio(); calaBoca(); salvaLocal(); gravaNuvem(); } });

if (!renderer) {
  $('inicioTexto').textContent = 'Não foi possível abrir o 3D neste aparelho. Verifique a internet e abra no Chrome ou Safari atualizado.';
  $('jogar').hidden = true;
} else {
  // espera a fonte para desenhar as letras dos blocos certinhas
  Promise.race([document.fonts ? document.fonts.load('700 100px Andika') : null, espera(2500)]).catch(() => {}).then(() => {
    montaVitrine(); ajusta(); aoSalvar(); ligaNuvem(); requestAnimationFrame(quadro);
  });
}
/* usado só pelos testes automáticos */
if (/[?&]teste/.test(location.search)) window.__teste = { S, joga, abreMateria, progresso: () => P, Corrida, Mina, Passeio };
