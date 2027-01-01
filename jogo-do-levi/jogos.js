/* Jogo do Levi · os jogos (corrida, mina, passeio), os menus e o laço principal. */
'use strict';

const JOGOS = [
  { id: 'corridaLetras', materia: 'portugues', motor: 'corrida', icone: '🏎️', nome: 'CORRIDA DAS LETRAS', resumo: 'Junte as letras com o carro', fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'minaLetras', materia: 'portugues', motor: 'mina', icone: '⛏️', nome: 'MINA DAS LETRAS', resumo: 'Quebre os blocos e monte a palavra', fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'corridaLeitura', materia: 'portugues', motor: 'corrida', icone: '📖', nome: 'CORRIDA DA LEITURA', resumo: 'Leia as placas e escolha', fases: ['Palavras fáceis', 'Mais palavras', 'Palavras grandes'] },
  { id: 'trilha', materia: 'matematica', motor: 'passeio', icone: '👣', nome: 'TRILHA DOS NÚMEROS', resumo: 'Ande até o número', fases: ['De 1 a 5', 'De 1 a 10', 'Qual vem depois?'] },
  { id: 'minaContar', materia: 'matematica', motor: 'mina', icone: '💎', nome: 'MINA DE CONTAR', resumo: 'Junte a quantidade certa', fases: ['Contar até 5', 'Contar até 10', 'Somar'] },
  { id: 'corridaNumeros', materia: 'matematica', motor: 'corrida', icone: '🏁', nome: 'CORRIDA DOS NÚMEROS', resumo: 'Passe no número certo', fases: ['De 1 a 5', 'De 1 a 10', 'Somar'] },
  { id: 'bichos', materia: 'ingles', motor: 'passeio', icone: '🐮', nome: 'FAZENDA DOS BICHOS', resumo: 'Escute e ache o bicho', fases: ['3 bichos', '5 bichos', '8 bichos'] },
  { id: 'corridaIngles', materia: 'ingles', motor: 'corrida', icone: '👂', nome: 'CORRIDA DO INGLÊS', resumo: 'Escute e escolha o desenho', fases: ['Palavras fáceis', 'Mais palavras', 'Mais difíceis'] }
];
const MATERIAS = { portugues: 'PORTUGUÊS', matematica: 'MATEMÁTICA', ingles: 'INGLÊS' };
const RODADAS = 3;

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
  if (S.rodada >= RODADAS) return faseCompleta();
  await espera(500);
  if (!viva(s)) return;
  S.ocupado = false; S.motor.rodada();
}
function errou(...audios) { somOps(); diz(...audios); }

function pontos() {
  const p = $('pontos'); p.textContent = '';
  for (let i = 0; i < RODADAS; i++) { const e = document.createElement('i'); if (i < S.rodada) e.className = 'ok'; p.appendChild(e); }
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

/* ---------- motor 1: corrida ---------- */
const Corrida = (() => {
  const PISTA = 3, SEG = 24, NSEG = 5;
  let raiz, carro, trechos = [], itens = [], pista = 0, w = null, pos = 0, alvo = null, opcoes = [], erros = 0, pronto = false, pausaOnda = 0, veloz = 0, giro = 0;

  function trecho() {
    const g = new T.Group(), b = Blocos(g);
    for (let z = 0; z < SEG; z++) {
      for (let x = -5; x <= 5; x++) b.poe(Math.abs(x) === 5 ? 'pedra' : 'asfalto', x, -.5, -z);
      for (let x = 6; x <= 16; x++) { b.poe('grama', x, -.5 + (x > 12 ? 1 : 0), -z); b.poe('grama', -x, -.5 + (x > 12 ? 1 : 0), -z); }
      if (z % 4 < 2) for (const x of [-1.5, 1.5]) caixa(g, MATS.faixa, .18, .04, 1, x, .02, -z, false);
    }
    arvore(b, -8, -4); arvore(b, 9, -10, 'flor'); arvore(b, -11, -17); arvore(b, 8, -20);
    b.monta();
    return g;
  }
  function limpaItens() { itens.forEach(i => raiz.remove(i.g)); itens = []; }
  function bloco(letra) {
    const g = new T.Group(), m = matTexto(letra, '#fffdf2', '#e8890c');
    caixa(g, m, 2.3, 2.3, 2.3, 0, 1.6, 0);
    return g;
  }
  function portal(rotulo, faixa) {
    // a placa do meio fica mais alta (e um pouco atrás) para as três poderem ser grandes
    const g = new T.Group(), alta = faixa === 0, y = alta ? 5.5 : 3.2, z = alta ? -.3 : 0;
    for (const x of [-1.38, 1.38]) caixa(g, MATS.tronco, .22, y, .22, x, y / 2, z - .2);
    caixa(g, matTexto(rotulo, '#fffdf2', '#8a6031', 512, 272), 3.9, 2.07, .18, 0, y, z);
    return g;
  }
  function onda() {
    limpaItens();
    let lista;
    if (S.jogo.id === 'corridaLetras') {
      const certa = w.pt[pos], outras = embaralha([...'ABCDEGILOPRSTUV'].filter(l => l !== certa)).slice(0, S.fase === 1 ? 1 : 2);
      lista = embaralha([certa, ...outras]).map(l => ({ rotulo: l, certo: l === certa }));
    } else lista = embaralha(opcoes);
    const faixas = embaralha([-1, 0, 1]);
    lista.forEach((o, i) => {
      const faixa = lista.length === 3 ? i - 1 : faixas[i];
      const g = S.jogo.id === 'corridaLetras' ? bloco(o.rotulo) : portal(o.rotulo, faixa);
      g.position.set(faixa * PISTA, 0, -46);
      raiz.add(g);
      itens.push({ g, faixa, ...o, passou: false });
    });
  }
  function muda(d) {
    const n = Math.max(-1, Math.min(1, pista + d));
    if (n !== pista) { pista = n; somToque(); }
  }
  function mostraLetras() { cartao(w.icone, 'PEGUE AS LETRAS · ' + w.pt, casas(w.pt, pos, S.fase === 1 || (P.palavras[w.id] || 0) < 2)); }
  function mostraEscolha() {
    const j = S.jogo.id;
    if (j === 'corridaLeitura') cartao(w.icone, 'LEIA AS PLACAS', 'QUE PALAVRA É?');
    else if (j === 'corridaIngles') cartao(erros >= 2 ? w.icone : '👂', 'ESCUTE EM INGLÊS', erros >= 2 ? w.en.toUpperCase() : 'QUAL DESENHO?');
    else if (alvo.soma) cartao('➕', 'QUANTO É?', alvo.soma[0] + ' + ' + alvo.soma[1]);
    else cartao(String(alvo.item.n), 'PASSE NO NÚMERO', alvo.item.pt);
  }
  function repetir() {
    const j = S.jogo.id;
    if (j === 'corridaLetras') diz('pt_w_' + w.id, ...(pos < w.pt.length ? ['pt_l_' + w.pt[pos].toLowerCase()] : []));
    else if (j === 'corridaLeitura') diz(erros ? 'pt_w_' + w.id : 'pt_queplaca');
    else if (j === 'corridaIngles') diz(w.somEn);
    else if (alvo.soma) diz('pt_quanto', 'pt_n' + alvo.soma[0], 'pt_mais', 'pt_n' + alvo.soma[1]);
    else diz('pt_passe', 'pt_n' + alvo.item.n);
  }
  async function rodada(primeira) {
    const s = S.id, j = S.jogo.id;
    limpaItens(); pronto = false; erros = 0; pos = 0;
    const intro = primeira ? ['pt_i_' + j] : [];
    if (j === 'corridaLetras') {
      w = proximaPalavra();
      cartao(w.icone, 'VAMOS ESCREVER', casas(w.pt, 0, true, -1));
      if (intro.length) await diz(...intro);
      if (!viva(s)) return;
      await soletra(w);
      if (!viva(s)) return;
      mostraLetras();
    } else {
      if (j === 'corridaNumeros') {
        if (S.fase === 3) {
          const total = proximoNumero(8, 2), a = 1 + Math.floor(Math.random() * (total - 1));
          alvo = { soma: [a, total - a], item: NUMEROS[total - 1] };
        } else alvo = { item: NUMEROS[proximoNumero(S.fase === 1 ? 5 : 10) - 1] };
        const max = S.fase === 1 ? 5 : 10, certo = alvo.item.n;
        const outros = embaralha(NUMEROS.map(x => x.n).filter(n => n !== certo && n <= max)).slice(0, 2);
        opcoes = [certo, ...outros].map(n => ({ rotulo: String(n), certo: n === certo }));
      } else {
        w = proximaPalavra();
        const outros = embaralha(PALAVRAS.filter(p => p.fase === S.fase && p.id !== w.id)).slice(0, 2);
        opcoes = [w, ...outros].map(p => ({ rotulo: j === 'corridaLeitura' ? p.pt : p.icone, certo: p === w }));
      }
      mostraEscolha();
      const chamada = j === 'corridaLeitura' ? ['pt_queplaca'] : j === 'corridaIngles' ? ['pt_onde', w.somEn]
        : alvo.soma ? ['pt_quanto', 'pt_n' + alvo.soma[0], 'pt_mais', 'pt_n' + alvo.soma[1]] : ['pt_passe', 'pt_n' + alvo.item.n];
      await diz(...intro, ...chamada);
      if (!viva(s)) return;
    }
    pronto = true; pausaOnda = .3;
  }
  function bateu(i) {
    const j = S.jogo.id;
    if (j === 'corridaLetras') {
      if (i.certo) {
        pos++; somPegou(); estilhaca(new T.Vector3(i.g.position.x, 1.5, 0), ['#ffd23f', '#e8890c', '#ffffff'], 18);
        raiz.remove(i.g); mostraLetras();
        const letra = 'pt_l_' + i.rotulo.toLowerCase();
        if (pos === w.pt.length) { pronto = false; limpaItens(); acertou(w, carro.g.position, w.pt + ' · ' + w.en.toUpperCase()); }
        else diz(letra);
      } else { giro = 1; errou('pt_l_' + i.rotulo.toLowerCase(), 'pt_quase'); }
      return;
    }
    if (i.certo) {
      pronto = false; somPegou(); estilhaca(new T.Vector3(i.g.position.x, 3.4, 0), ['#ffd23f', '#2fae66', '#ffffff'], 30); limpaItens();
      const item = j === 'corridaNumeros' ? alvo.item : w;
      acertou(item, carro.g.position, item.pt + ' · ' + item.en.toUpperCase());
    } else {
      erros++; giro = 1; mostraEscolha();
      if (j === 'corridaLeitura') errou('pt_quase', 'pt_w_' + w.id);
      else if (j === 'corridaIngles') errou('pt_quase', w.somEn);
      else errou('pt_quase', 'pt_n' + alvo.item.n);
    }
  }
  return {
    abre() {
      raiz = new T.Group(); cena.add(raiz);
      trechos = [];
      const modelo = trecho();
      for (let i = 0; i < NSEG; i++) { const t = i ? modelo.clone() : modelo; t.position.z = SEG - i * SEG; raiz.add(t); trechos.push(t); }
      nuvens(raiz, 9, 90);
      carro = fazCarro(); raiz.add(carro.g);
      pista = 0; veloz = 0; giro = 0;
      $('volante').hidden = false;
      rodada(true);
    },
    fecha() { cena.remove(raiz); itens = []; },
    rodada: () => rodada(false),
    repetir,
    muda,
    toque(x) { muda(x < innerWidth / 2 ? -1 : 1); },
    atualiza(dt) {
      const base = [0, 9, 11, 13][S.fase] * (S.jogo.id === 'corridaLetras' ? 1 : .85);
      const perto = S.jogo.id !== 'corridaLetras' && itens.some(i => i.g.position.z > -30 && i.g.position.z < -5);
      const meta = S.ocupado ? 2.5 : perto ? base * .55 : base;
      veloz += (meta - veloz) * Math.min(1, dt * 2);
      trechos.forEach(t => { t.position.z += veloz * dt; if (t.position.z > SEG * 2) t.position.z -= SEG * NSEG; });
      carro.rodas.forEach(r => { r.rotation.x -= veloz * dt * 2; });
      const dx = pista * PISTA - carro.g.position.x;
      carro.g.position.x += dx * Math.min(1, dt * 9);
      giro = Math.max(0, giro - dt * 1.6);
      carro.g.rotation.y = -dx * .09 + Math.sin(giro * Math.PI * 4) * .25 * giro;
      carro.g.position.y = Math.abs(Math.sin(performance.now() / 90)) * .03;
      if (!pronto || S.ocupado) return;
      for (const i of itens.slice()) {
        i.g.position.z += veloz * dt;
        if (!i.passou && i.g.position.z >= -.8) { i.passou = true; if (Math.abs(carro.g.position.x - i.faixa * PISTA) < 1.5) { bateu(i); if (!pronto) return; } }
      }
      if (itens.length && itens.every(i => i.g.position.z > 5)) { limpaItens(); pausaOnda = .5; }
      if (!itens.length) { pausaOnda -= dt; if (pausaOnda <= 0) onda(); }
    },
    camera() {
      const retrato = camera.aspect < 1;
      camera.fov = retrato ? 70 : 52;
      camera.position.set(carro.g.position.x * .25, retrato ? 10 : 6.6, retrato ? 13 : 10);
      camera.lookAt(carro.g.position.x * .2, retrato ? .5 : 1.2, retrato ? -7 : -9);
    },
    testes: () => ({ itens, pista, ir: f => { pista = f; } })
  };
})();

/* ---------- motor 2: mina ---------- */
const Mina = (() => {
  let raiz, blocos = [], w = null, pos = 0, alvo = null, conta = 0, pronto = false, cols = 4, linhas = 3, erros = 0;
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
    cols = camera.aspect < 1 ? 3 : Math.min(6, Math.max(4, Math.ceil(lista.length / 2)));
    linhas = Math.ceil(lista.length / cols);
    lista.forEach((o, i) => {
      const col = i % cols, lin = Math.floor(i / cols), g = new T.Group();
      const mats = o.letra ? [MATS.tabua, MATS.tabua, MATS.tabua, MATS.tabua, matTexto(o.letra, '#fffdf2', '#8a6031'), MATS.tabua] : o.tipo;
      caixa(g, mats, 1.75, 1.75, 1.75, 0, 0, 0);
      const x = (col - (cols - 1) / 2) * 2.15, y = (linhas - 1 - lin) * 2.15 + .6;
      g.position.set(x, y + 9 + lin + Math.random() * 2, 0);
      raiz.add(g);
      blocos.push({ g, x, y, v: 0, treme: 0, vivo: true, ...o });
    });
  }
  function botaoPronto(mostra) { $('pronto').hidden = !mostra; }
  function mostraLetras() { cartao(w.icone, 'MONTE A PALAVRA · ' + w.pt, casas(w.pt, pos, S.fase === 1 || (P.palavras[w.id] || 0) < 2)); }
  function mostraConta() {
    const t = document.createElement('span');
    t.textContent = (alvo.soma ? alvo.soma[0] + ' + ' + alvo.soma[1] : alvo.item.n + ' · ' + alvo.item.pt) + '   ⛏️ ' + conta;
    cartao(alvo.soma ? '➕' : '💎', alvo.soma ? 'SOME E JUNTE OS CRISTAIS' : 'JUNTE OS CRISTAIS', t);
  }
  const chamadaConta = () => alvo.soma ? ['pt_quanto', 'pt_n' + alvo.soma[0], 'pt_mais', 'pt_n' + alvo.soma[1]] : ['pt_junte', 'pt_n' + alvo.item.n];
  async function rodada(primeira) {
    const s = S.id;
    limpa(); pronto = false; pos = 0; conta = 0; erros = 0; botaoPronto(false);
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
      if (S.fase === 3) {
        const total = proximoNumero(9, 3), a = 1 + Math.floor(Math.random() * (total - 1));
        alvo = { soma: [a, total - a], item: NUMEROS[total - 1] };
      } else alvo = { item: NUMEROS[proximoNumero(S.fase === 1 ? 5 : 10) - 1] };
      mostraConta();
      grade(Array.from({ length: 12 }, (_, i) => ({ tipo: alvo.soma && i % 2 ? MATS.rubi : MATS.cristal })));
      botaoPronto(S.fase > 1);
      diz(...intro, ...chamadaConta(), ...(primeira && S.fase > 1 ? ['pt_pronto'] : []));
    }
    pronto = true;
  }
  function quebra(b) {
    b.vivo = false; raiz.remove(b.g); somQuebra();
    estilhaca(b.g.position, b.letra ? ['#c59355', '#8a6031', '#fffdf2'] : b.tipo === MATS.rubi ? ['#ff6b8a', '#ffe0e7'] : ['#43d6e8', '#d9fbff'], 22, .3);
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
    conta++; quebra(b); mostraConta(); if (conta <= 10) diz('pt_n' + conta, 'en_n' + conta);
    if (S.fase === 1 && conta === alvo.item.n) { pronto = false; const s = S.id; setTimeout(() => { if (viva(s)) acertou(alvo.item, new T.Vector3(0, 1, 1), alvo.item.n + ' · ' + alvo.item.en.toUpperCase()); }, 1600); }
  }
  $('pronto').addEventListener('click', () => {
    if (S.motor !== Mina || !pronto || S.ocupado) return;
    if (conta === alvo.item.n) { pronto = false; botaoPronto(false); acertou(alvo.item, new T.Vector3(0, 1, 1), alvo.item.n + ' · ' + alvo.item.en.toUpperCase()); return; }
    errou('pt_quase', ...chamadaConta());
    conta = 0; mostraConta();
    grade(Array.from({ length: 12 }, (_, i) => ({ tipo: alvo.soma && i % 2 ? MATS.rubi : MATS.cristal })));
  });
  return {
    abre() { raiz = new T.Group(); cena.add(raiz); cenario(); blocos = []; rodada(true); },
    fecha() { cena.remove(raiz); blocos = []; botaoPronto(false); },
    rodada: () => rodada(false),
    repetir() {
      if (S.jogo.id === 'minaLetras') diz('pt_w_' + w.id, ...(pos < w.pt.length ? ['pt_l_' + w.pt[pos].toLowerCase()] : []));
      else diz(...chamadaConta());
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
    testes: () => ({ blocos, palavra: w && w.pt, pos, alvo, tocou })
  };
})();

/* ---------- motor 3: passeio ---------- */
const Passeio = (() => {
  let raiz, heroi, bip, marca, pedras = [], bichos = [], alvo = null, erros = 0, pronto = false;
  let espaco = 2.8, sobre = -1, tempo = 0, parado = 0, fase = 0, vy = 0, noAr = false, destino = null;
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
    pedras = NUMEROS.map((n, i) => {
      const g = new T.Group(); g.position.set((i - 4.5) * espaco, 0, 0); raiz.add(g);
      const topo = matTexto(String(n.n), '#fffdf2', '#8f8f92');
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
  function mostra() {
    if (!trilha()) cartao(erros >= 2 ? alvo.icone : '👂', 'ESCUTE EM INGLÊS', erros >= 2 ? alvo.en.toUpperCase() : 'ONDE ESTÁ?');
    else if (S.fase === 3) cartao('❓', 'QUAL VEM DEPOIS DO ' + (alvo.n - 1) + '?', (alvo.n - 1) + ' → ?');
    else cartao(alvo.icone, 'VÁ ATÉ O NÚMERO', alvo.pt);
  }
  const chamada = () => !trilha() ? ['pt_onde', alvo.somEn] : S.fase === 3 ? ['pt_depois', 'pt_n' + (alvo.n - 1)] : ['pt_va', 'pt_n' + alvo.n];
  function rodada(primeira) {
    erros = 0; tempo = 0; sobre = -1; pronto = true;
    if (trilha()) alvo = NUMEROS[proximoNumero(S.fase === 1 ? 5 : 10, S.fase === 3 ? 2 : 1) - 1];
    else {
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
          if (agora >= 0) { pedras[agora].salto = 1; tom(300 + agora * 55, .14); if (!falando && pronto) diz('pt_n' + (agora + 1), 'en_n' + (agora + 1)); }
        }
        pedras.forEach((q, i) => {
          q.salto = Math.max(0, q.salto - dt * 3); q.g.position.y = Math.sin(q.salto * Math.PI) * .35 + (i === agora ? .12 : 0);
          q.topo.color.set(i === agora ? '#ffe27a' : i < agora ? '#c9ecff' : '#ffffff');
        });
        if (agora < 0 || !pronto || S.ocupado) return;
        if (parado > 0) tempo += dt;
        if (tempo < 1.1) return;
        if (agora + 1 === alvo.n) { pronto = false; solta(); acertou(alvo, p, alvo.n + ' · ' + alvo.en.toUpperCase()); }
        else { tempo = -1e9; erros++; errou('pt_n' + (agora + 1), 'pt_quase', ...chamada()); }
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
    testes: () => ({ pedras, bichos, alvo, ir: (x, z) => { heroi.g.position.set(x, 0, z); } })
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
function estrelasDe(jogo) { return [1, 2, 3].reduce((s, f) => s + (P.estrelas[jogo + '-' + f] || 0), 0); }
aoSalvar = () => { $('nEstrelas').textContent = totalEstrelas(); $('nEstrelas2').textContent = totalEstrelas(); };

function paraJogo() {
  S.id++; S.ocupado = false; calaBoca();
  fechaLicao(false);
  if (S.motor) { S.motor.fecha(); S.motor = null; }
  limpaParticulas();
  for (const id of ['tarefa', 'festa', 'volante', 'joy', 'pular', 'pronto', 'hud']) $(id).hidden = true;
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
  $('proximaFase').hidden = S.fase >= 3;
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
function quadro(agora) {
  const dt = Math.min(.05, Math.max(0, (agora - antes) / 1000)), t = agora / 1000;
  antes = agora;
  if (S.motor) {
    if (!telaAberta()) S.motor.atualiza(dt, t);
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { Passeio.solta(); calaBoca(); salvaLocal(); gravaNuvem(); } });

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
