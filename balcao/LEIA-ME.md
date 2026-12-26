# BALCÃO (antes chamado "Painel do voo")

Tela feita em outra conversa: mostra a RELAÇÃO no formato de painel e permite editar e excluir passageiro.
Roda num projeto **separado** do Apps Script (App da Web). Não faz parte do SERVIDOR.

**Esta pasta é só cópia de guarda.** O código que vale é o do projeto do BALCÃO no Apps Script.
Ao mudar lá, mande o código novo para atualizar aqui. Veja também o `MAPA.md` na raiz.

| Arquivo | O que é | Situação |
|---|---|---|
| `Codigo.gs` | Funções `PV_` (listar relações, ler, segurar/soltar passageiro, salvar, excluir) | Guardado em 26/12/2026 |
| `EditarPax.html` | Caixa "Editar passageiro" (situação: Presente, Aguardando, Faltou, Voltar à fila, Cancelar) | Guardado em 26/12/2026 |
| `Painel.html` | Tela principal do BALCÃO | **Falta mandar** |

## Como o BALCÃO convive com o resto
- Lê e grava **direto na RELAÇÃO** (não passa pelo SERVIDOR). O SERVIDOR percebe as mudanças depois, como se alguém tivesse digitado.
- Gravação feita por script **não dispara** o gatilho de edição da RELAÇÃO: uma confirmação feita dentro da planilha não pega mudanças feitas pelo BALCÃO.
- "Excluir passageiro" põe "-" na SITUAÇÃO e esvazia a linha (já pede confirmação, mas não avisa se a pessoa está PRESENTE).
- "Salvar" trocando PRESENTE por outra situação **não pede confirmação** (pendência 2 do MAPA).
- Procura a aba que tem "NOME DO PASSAGEIRO": precisa ser protegido para nunca usar a aba temporária 🖨 IMPRESSÃO (pendência 5 do MAPA).
