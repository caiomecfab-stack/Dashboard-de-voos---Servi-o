# Jogo do Levi (demonstração)

Jogo 3D de blocos para alfabetização em português, matemática e inglês, com visual e personagens próprios.
Projeto separado do sistema PCAN-BR: não publicar junto com ele (esta pasta não deve ir para o `main`).

- `index.html`: telas e estilo.
- `base.js`: palavras e números, progresso, som e a lição em inglês.
- `mundo.js`: texturas, personagens, carro e bichos (Three.js r160 por CDN).
- `jogos.js`: os jogos (corrida, mina, passeio) e os menus.
- `gerar_audios.py`: gera `audio/` e `audios.json`. A lista de palavras precisa ser a mesma de `base.js`.
- Testar no computador: `python3 -m http.server` dentro desta pasta e abrir `http://localhost:8000`.

## O que já tem
Escolha de matéria, jogo e fase (tudo aberto). 8 jogos com 3 fases: 3 de português, 3 de matemática, 2 de inglês.
Antes de montar a palavra o jogo soletra; depois de cada acerto mostra e fala "em português é X, em inglês é Y",
com repetição pelo microfone ou pelo botão. Progresso salvo, área dos pais (segurar o botão PAIS).

## Falta
Testar com a criança e no aparelho dela, voz humana, mais palavras e frases, instalar como aplicativo.
