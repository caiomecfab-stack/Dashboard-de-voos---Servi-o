# Jogo do Levi (demonstração)

Jogo 3D de alfabetização em português, matemática e inglês. Projeto separado do sistema PCAN-BR:
não publicar junto com ele (esta pasta não deve ir para o `main`).

- `index.html` + `game.js`: o jogo (Three.js r160 por CDN).
- `audio/` → `audios.json`: as falas. `python3 gerar_audios.py --empacotar` depois de trocar um mp3.
- Testar no computador: `python3 -m http.server` dentro desta pasta e abrir `http://localhost:8000`.

## O que já tem
Três ilhas sempre abertas (letras, trilha dos números 1–10, animais em inglês), fala em inglês com
microfone ou botão, progresso salvo, mensagens de motivação, área dos pais (segurar o botão PAIS).

## Falta
Sons das letras com voz humana, mais palavras, ilhas de frases/contas/conversa, personagens animados,
instalar como aplicativo.
