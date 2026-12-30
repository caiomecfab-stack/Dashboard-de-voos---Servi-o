# MAPA do sistema PCAN-BR

> **Comece por aqui.** Toda conversa nova sobre o sistema deve começar com:
> *"Leia o MAPA.md do repositório Dashboard-de-voos---Servi-o antes de começar. Assunto de hoje: ___."*
> Quando um assunto terminar, peça para **atualizar este MAPA** (decisões e pendências).

Última atualização: 26/12/2026.

---

## 1. Nomes oficiais (use sempre estes)

| Nome | O que é | Onde fica | Código neste repositório |
|---|---|---|---|
| **DASHBOARD** | O site de check-in usado no serviço: voos, passageiros, check-in, impressão, TV (📺) | GitHub Pages (publicado do `main`) | `index.html` |
| **SERVIDOR** | O "motor" no Google Apps Script: liga o DASHBOARD ao Google (link `/exec`), cria a RELAÇÃO pela AGENDA, faz o acabamento da RELAÇÃO (Nº, mescla, CPF, DEST, caixa alta, cinza/branco), marca nome repetido e monta a impressão na antiguidade | Google Apps Script, projeto **"PCAN-BR Painel"** (sugestão: renomear para "PCAN-BR SERVIDOR"; o link `/exec` não muda) | `apps-script/` (guia de instalação: `apps-script/LEIA-ME.md`) |
| **BANCO** | Planilha onde o SERVIDOR guarda voos, passageiros, cadastros e histórico | Google Drive: "PCAN-BR · Banco do painel (não editar)" | — (criada pelo SERVIDOR) |
| **RELAÇÃO** | A planilha de cada voo: "RELA C-99 BR-GL 26.12.26 AS 14H00" | Google Drive | — |
| **MODELO** | "FAZER CÓPIA MODELO RELA": toda RELAÇÃO nova é cópia dele | Google Drive | — |
| **AGENDA** | Google Agenda "INSCRIÇÃO CAN-BR". `*CRIAR*` / `*EXCLUIR*` na descrição do evento cria ou apaga a RELAÇÃO | Google Agenda | (a automação está no SERVIDOR, `apps-script/40_RELA_AGENDA.gs`) |
| **BALCÃO** | Tela feita em outra conversa (antes chamada "Painel do voo"): mostra a RELAÇÃO e permite editar/excluir passageiro | Outro projeto do Apps Script (App da Web) | `balcao/` (cópia de guarda) |
| **LISTA DE ESPERA** | Lista de espera do QR Code (planilha "CONTROLE DE EMBARQUE", caixa EMBARCAR) | Apps Script da planilha (`Code.gs`, `Voos.gs`, `Index`) + `apps-script/50_LISTA_ESPERA.gs` no SERVIDOR | pasta `lista-de-espera/` (juntada a este branch em 26/12) |
| **AUTORIDADES** | "Nomes e CPF's de autoridades": CPF automático e quem é autoridade na antiguidade | Google Drive | — |

**Não usar mais a palavra "painel" sozinha.** Diga DASHBOARD (o site), SERVIDOR (o Apps Script) ou BALCÃO (a tela da outra conversa).

---

## 2. De onde vem cada informação

```
AGENDA ──(*CRIAR*)──► SERVIDOR ──(cópia do MODELO)──► RELAÇÃO
                          ▲  │
            DASHBOARD ◄───┘  └──► BANCO   (o SERVIDOR guarda e lê aqui)
       (check-in, voos)

RELAÇÃO ◄──► SERVIDOR : o que se digita na RELAÇÃO vai para o DASHBOARD;
                        o check-in do DASHBOARD vai para a RELAÇÃO (coluna SITUAÇÃO).

BALCÃO  ──► RELAÇÃO   : lê e grava DIRETO na RELAÇÃO, sem passar pelo SERVIDOR.
                        O SERVIDOR percebe essas mudanças depois, como se alguém tivesse digitado.

AUTORIDADES ──► SERVIDOR : CPF automático e autoridade no topo da impressão.
```

---

## 3. Como atualizar cada peça

| Peça | Como atualizar |
|---|---|
| **DASHBOARD** | Mudança no `index.html` → pull request → merge no `main`. O GitHub Pages publica sozinho; os computadores recarregam sozinhos (versão em `PCAN_VER`). |
| **SERVIDOR** | Copiar do `main` os arquivos alterados de `apps-script/` para o projeto do Apps Script (Ctrl+A, Delete, Ctrl+V, 💾 Salvar) → **Implantar → Gerenciar implantações → ✏️ → Nova versão → Implantar**. Detalhes: `apps-script/LEIA-ME.md`. |
| **BALCÃO** | O código que vale é o do projeto dele no Apps Script. A pasta `balcao/` é só cópia de guarda: ao mudar lá, mande o código novo para atualizar aqui. |
| **LISTA DE ESPERA** | Planilha do QR Code: colar `lista-de-espera/Code.gs` no Apps Script dela. SERVIDOR: colar `apps-script/50_LISTA_ESPERA.gs`. A página `Index` não muda. |

Testes do SERVIDOR (simulador, sem Google): `node apps-script/testes/rodar.js`.

---

## 4. Decisões já tomadas (não rediscutir sem motivo)

**Segurança da RELAÇÃO**
- O sistema **nunca move nem reordena** linhas da RELAÇÃO. Quem reordena é a pessoa (o código oculto ID_PCAN vai junto com a linha).
- Toda gravação confere a célula antes de gravar; nunca grava por cima de quem está digitando.
- Cor pintada à mão (salmão, verde…) **nunca é trocada** na RELAÇÃO.
- Chave geral: `AUTOMACAO_desligar` / `AUTOMACAO_religar` (ou botão no DASHBOARD). Por relação: caixinha **AUTOMAÇÃO (R1)**.
- Mais de 30% dos passageiros "sumindo" de uma vez: nada é excluído (proteção).

**Leitura e cotas do Google**
- Ontem, hoje e amanhã: conferidas a cada poucos segundos **só enquanto um DASHBOARD está aberto**, e só se o arquivo mudou.
- Outros dias: lidas **só quando editadas** (gatilho de edição ou vigia do Drive a cada 5 min). Sem leitura por tempo.
- Gatilhos de edição: no máximo **8 relações** (limite do Google): hoje e próximas primeiro; renovados 1×/dia pela vigia.

**Acabamento automático da RELAÇÃO** (como no sistema antigo)
- Caixa alta (NOME, RESPONSÁVEL, MOTIVO), mescla no padrão do MODELO, Nº por fórmula (coluna oculta AUX_NUM; respeita filtro), CPF das AUTORIDADES, DEST da ROTA, centralizar, cinza/branco. Só completa o que falta.
- Relação copiada do MODELO à mão ganha a numeração automática no primeiro nome sem número.

**Nome repetido**
- Mesmo nome com o mesmo posto, ou um dos dois sem posto: células **amarelo-claras + nota** "⚠ Nome repetido com a linha X" + aviso no canto (quando o Google permite).
- Funciona **sem depender do DASHBOARD**. Só a primeira linha entra no DASHBOARD. Corrigiu → a marca sai sozinha.

**Impressão na antiguidade**
- Caixinha **IMPRIMIR NA ANTIGUIDADE (R2)** → aba temporária verde **🖨 IMPRESSÃO (antiguidade)** + link em S3 → **Ctrl+P**. A aba some em ~15 min. Nada é guardado no Drive.
- Ordem: autoridades → posto/graduação (tabela de postos do DASHBOARD) → prioridade → nome. Sem posto (SR, SRA…) no fim.
- Saem só os **PRESENTES** (se ninguém marcado, todos); todas as linhas em cinza/branco; **1 linha em branco**; linha de totais e rodapé (CHEFE DO PCAN…) **iguais aos da RELAÇÃO**.
- Siglas reconhecidas além da tabela: **CL**=CEL, **MJ**=MAJ, **CP**=CAP, **BR**=BRIG, **SRTA**=SRA.

- **Lacres das bagagens (27/12/2026), só com fórmulas, sem código:** na RELAÇÃO, Q = `LACRE` (digita o 1º lacre sem zeros, ou vários separados por espaço quando fora de sequência), R = `LACRES` (ARRAYFORMULA: faixa pela coluna K, ou a lista com zeros), S = `COR` (PROCV do DEST na tabela DESTINO/COR em U:V), P7 = `MALAS COM LACRE` (tem que bater com QTY BAGAGENS). Formatação: amarelo = lacre repetido entre faixas; laranja = lista com quantidade diferente do K; Q:S pintadas pela cor. O SERVIDOR não reconhece esses cabeçalhos e não mexe nessas colunas — **não usar** cabeçalhos que comecem com DEST, PAX, BAG, CPF, PRIORIDADE, RESPONS, MOTIVO, SITUA ou CHECK nelas. Aplicar também no MODELO.

---

## 5. Pendências em aberto

| # | Pendência | Situação |
|---|---|---|
| 1 | Siglas **SGT** (sem número), **TEN** (sem número) e **AL**: em que posição entram na antiguidade? | Aguardando decisão |
| 2 | **Confirmação ao tirar o PRESENTE**: (a) na RELAÇÃO, por um script dentro do MODELO, que só roda quando alguém edita; (b) no BALCÃO, antes de "Salvar" trocando PRESENTE ou "Excluir" alguém PRESENTE; (c) opcional no DASHBOARD ao desfazer check-in | (a) **Feito em 27/12**: `painel-da-relacao/confirmar-presente.gs` (branch `claude/focused-shannon-l63856`, conversa LISTA DE ESPERA) colado pelo usuário no projeto **ETIQUETAS** do MODELO e testado: deu certo. Relações criadas antes precisam receber o arquivo uma a uma (Extensões → Apps Script). Só pergunta ao tirar o PRESENTE; apagar o NOME não pergunta (ampliar se o usuário pedir). Check-in web também confirma (commit d534830). (b) BALCÃO e (c) DASHBOARD: em análise. |
| 3 | "**CANCELAR**" (BALCÃO) hoje aparece no DASHBOARD como "na fila". Deveria tirar a pessoa? | Aguardando decisão |
| 4 | RELAÇÃO de 26/12 criada às 12h57 com nomes de um voo antigo | Diagnóstico pendente: conferir se o nome tem a nota "Incluído pelo sistema PCAN-BR" (veio do DASHBOARD) ou se o MODELO está com nomes |
| 5 | BALCÃO: proteger para nunca ler/gravar na aba temporária 🖨 IMPRESSÃO | A fazer junto com a pendência 2 |
| 6 | Pasta `treinamento/` está no `main` (pode ser aberta por quem tem o link do site; conteúdo fictício). Manter ou tirar? | Aguardando decisão |
| 7 | Conta Google: Gmail comum ou Workspace? (limites de cota) | Não informado |

---

## 6. Conversas

Todas começam com **"PCAN · ..."** (renomeadas em 26/12/2026).

| Conversa (nome no app do Claude) | Assunto | Branch neste repositório | Período |
|---|---|---|---|
| **PCAN · SERVIDOR — automação das relações, agenda (\*CRIAR\*) e impressão na antiguidade** | Junção dos scripts no SERVIDOR, sincronização DASHBOARD ⇄ RELAÇÃO, acabamento, nome repetido, impressão na antiguidade, vídeo de treinamento, organização | `claude/tender-mendel-09xuwv` (tudo já no `main`) | desde 16/12/2026 |
| **PCAN · LISTA DE ESPERA — lista de espera e check-in web** | Lista de espera / check-in web. Desde 26/12, também a correção do EMBARCAR (linhas ocultas e CPF), passada para lá | partir de `claude/tender-mendel-09xuwv` (já tem o código dela juntado e a correção) | desde 24/12/2026 |
| **PCAN · GMAIL — automação dos e-mails do PCAN-BR** | Automação do Gmail do PCAN-BR | — | 15–16/12/2026 |
| (conversa no claude.ai, anterior a 16/12) | Primeira versão da automação da AGENDA (`*CRIAR*` / `*EXCLUIR*`) | — | antes de 16/12/2026 |

Regra: **um assunto por conversa**. Código novo feito em outra conversa → guardar neste repositório (pasta da peça) e anotar aqui.

---

## 7. Histórico resumido (pull requests no `main`)

| PR | O que entrou |
|---|---|
| #1 | Junção dos scripts no SERVIDOR, protocolo novo do DASHBOARD, linhas nunca movidas |
| #2 | Nome repetido (amarelo + nota; aviso no DASHBOARD) |
| #3 | Relações dos outros dias só quando editadas; gatilhos de edição; Nº nas linhas do DASHBOARD |
| #4 | Vigia do Drive marca relação editada |
| #5 | Acabamento também pela sincronização |
| #6–#7 | Gatilhos renovados 1×/dia; próximos voos primeiro |
| #8 | Nº em relação copiada à mão |
| #9 | Nome repetido sem depender do DASHBOARD |
| #10–#11 | Impressão na antiguidade (PDF → aba temporária) |
| #12 | Siglas CL/MJ/CP/BR/SRTA; cinza/branco na impressão |
| #13 | Impressão sem linhas em branco; totais e rodapé mantidos |

---

## Registro 27/12/2026 (conversa da LISTA DE ESPERA)

- Check-in (`painel-da-relacao/`): não lista nem grava em linha oculta nem na de total; sem linha visível livre, cria a linha sozinho; CPF em 000.000.000-00.
- EMBARCAR (`apps-script/50_LISTA_ESPERA.gs`): a SITUAÇÃO da linha recebe a mesma lista suspensa das outras.
- Código mais recente no branch `claude/focused-shannon-l63856` (já contém o `claude/tender-mendel-09xuwv`).
- Pendente: o usuário colar os dois arquivos e testar; apagar a duplicata na linha oculta da relação de 26/12.
- Rodapé (27/12): `RELA_linhaRodape_` e o check-in reconhecem o rodapé também por SOMA, DESPACHANTE, TOTAL DE PAX e "HEFE DO PCAN". Dali para baixo não se mexe. Causa do primeiro estrago (inserção manual) ainda não reproduzida.
- Motivo (27/12): o SERVIDOR escreve o motivo curto na relação e "SEM O MILITAR" vira PARTICULAR. Falta trocar o texto no formulário (arquivo `Index` da LISTA DE ESPERA, fora do repositório).
- Check-in (27/12): lista mostra todos, com cor por situação, e totais (na relação e presentes). Para a conta de serviço: implantar como "usuário que acessa" + "qualquer pessoa com Conta do Google" e compartilhar as relações com ela.
- Check-in (27/12): filtros por situação (todos, presentes, aguardando, faltou, volta à fila, cancelados); a busca digitada procura em todos.
- Check-in (27/12): pede confirmação para tirar o PRESENTE. Página aberta por outra conta, sem autorização: "Executar como: eu" + "Qualquer pessoa" e senha na propriedade do script SENHA_CHECKIN (8+ caracteres, nunca no repositório). Sem a senha criada, ninguém de fora entra.
- Relação (27/12): `painel-da-relacao/confirmar-presente.gs` pergunta antes de tirar o PRESENTE na própria planilha; colar no MODELO e em cada relação já criada (pendente o usuário colar).
- Check-in (27/12): atalho do serviço = link + `?chave=SENHA` (entra sem digitar). O link completo não vai para o repositório.
- Check-in (27/12): a tabela de totais foi retirada a pedido do usuário; ficam os filtros com quantidade e "PRESENTES x de y".
- Check-in (27/12): campo LACRE (grava só a coluna Q; R e S seguem pelas fórmulas), cor do destino pela tabela DESTINO/COR, "usar o próximo" (tecla +) e aviso de lacre repetido ou quantidade diferente. Pendente: gerenciar vários voos ao mesmo tempo (pedido repassado pela conversa SERVIDOR; aguarda o usuário).
- Check-in (27/12): vários voos em abas no alto (ficam guardadas no computador). Em aberto: usuário relatou que o link com `?chave=` não abriu; aguarda foto da tela.
- EMBARCAR mais rápido (29/12): consulta de linha oculta só na linha escolhida, relação do voo guardada por 10 min, espera até 90 s pela vez e o aviso mostra o tempo gasto. Pendente: o usuário colar e informar os segundos e eventual mensagem de erro.
- EMBARCAR (29/12, 2ª rodada): a LISTA DE ESPERA não repinta mais a aba inteira a cada embarque; o SERVIDOR faz uma leitura só e mostra o nome antes do acabamento; o aviso final separa os segundos (relação / lista). Se ainda lento: próximo passo é a lista de espera dentro do check-in web.
- LISTA DE ESPERA em aba separada (29/12): `lista-de-espera/ESPERA.gs` + `doGet(e)` no `Code.gs`; endereço = link do formulário + `?tela=espera&chave=SENHA_ESPERA` (nunca no repositório). Precisa de nova versão da implantação do QR Code.
- Em aberto: (1) nomes que sumiram depois do check-in nos 3 últimos embarques — não achado no código; aguarda exemplo/histórico de versões. (2) comprovante de inscrição no celular do passageiro (proposta: imagem na tela de confirmação do formulário; precisa do arquivo `Index`).
- Lista de espera (29/12): coluna de prioridade, vários voos lado a lado, marcar vários e gravar num pedido só; a tela mostra os segundos. Lentidão da gravação continua em aberto: se os segundos forem altos, o próximo passo é gravar em lote no SERVIDOR (abrir a relação uma vez por lote).
- 29/12: usuário relata que um script está alterando TODAS as relações (causa não identificada; aguarda foto/histórico de versões). Por precaução, `40_RELA_AGENDA.gs` voltou à versão anterior a 27/12 (reconhecimento do rodapé); orientado a rodar AUTOMACAO_desligar.
- 29/12: a pedido do usuário (relações alteradas, causa não identificada), retirado o que foi feito em 29/12: ESPERA.gs removido, `Code.gs` e `50_LISTA_ESPERA.gs` voltaram à versão anterior. Falta o usuário colar e informar se parou.
- 29/12: queixa de leitura contínua das relações. Achado no código: `PLAN_sincronizarVoo_` reabria a cada 60 s as relações de ontem/hoje/amanhã mesmo sem mudança (com DASHBOARD aberto); passou para 30 min (arquivo mudado ou edição continuam sendo lidos na hora). Falta o usuário colar o `30_` e publicar nova versão.
- 30/12: CAUSA das relações antigas alteradas: vigia do Drive tratava qualquer relação "mudada" como em uso (sem olhar a data) e a arrumava/sincronizava. Correção aprovada pelo usuário: voo anterior a ontem fica congelado (`RELA_vooPassado_`, em `40_` e vigia/gatilhos; `30_` ajustado). Rodapé protegido voltou. Falta instalar `30_` e `40_`, nova versão e `AUTOMACAO_religar`.
- 30/12: motivos novos no QR Code: dependente FAB com FÉRIAS (7); veterano FAB com A SERVIÇO (2) e FÉRIAS (5). `Code.gs` alterado; o usuário precisa trocar a mesma função `base(S)` no `Index` e publicar nova versão.
- 30/12: QR Code, aprovado pelo usuário: aviso de "não é garantia" (borda piscando) na 1ª tela; CPF repetido avisado na própria tela (excluir da aba Respostas libera; quem está na aba Embarcados continua bloqueado naquele voo); dependente de militar responde à parte "acompanhando o militar?" (6 FAB, 10 MB/EB, 11 Aux; sem: 7/13) e tem o motivo PARTICULAR; na coluna MOTIVO, PARTICULAR + sim vira ACOMPANHANDO O MILITAR e os outros ganham "- ACOMP. MILITAR"; comprovante de solicitação em imagem no final; sem botão Voltar no final. `Code.gs` testado; `Index.html` (fora do repositório) entregue pronto ao usuário. Pendente: instalar, publicar Nova versão e testar no celular (salvar o comprovante).
