# PCAN-BR: agenda + painel em um projeto só

## O que mudou e por quê

O problema de antes: dois scripts diferentes (o da Agenda e o do Painel) escreviam nas mesmas relações, cada um com a sua própria trava. A cada check-in, o script do painel **reescrevia e reordenava a lista inteira**. Por isso nomes que estavam sendo digitados eram apagados, renomeados ou mudavam de linha.

Agora:

| Regra | Como funciona |
|---|---|
| **Um projeto só** | Agenda e painel ficam no projeto "PCAN-BR Painel" e usam **a mesma trava**. Nunca escrevem na planilha ao mesmo tempo. |
| **Linha fixa** | O sistema **nunca** move, reordena ou reescreve a lista. Cada linha ganha um código numa coluna oculta (`ID_PCAN`), que vai junto quando alguém arrasta a linha. |
| **Só a célula que mudou** | Antes de gravar, o sistema relê a linha. Se alguém mexeu na linha nesse meio tempo, ele não grava por cima. |
| **Nome pela metade** | Um nome digitado só vira passageiro depois de ficar **20 s sem mudar**. Um nome apagado só exclui do painel depois de 20 s. |
| **Sumiço em massa** | Se muitos nomes "somem" de uma vez (por exemplo, alguém classificou só uma coluna), **ninguém é excluído**. O sistema reconfere pelo nome e avisa no painel. |
| **Check-in** | Grava só no banco e responde na hora. A planilha é atualizada logo depois, separadamente. |
| **10+ check-ins ao mesmo tempo** | O painel envia só os campos alterados. Duas pessoas em campos diferentes nunca se apagam. No mesmo campo, fica o mais recente e a outra pessoa recebe um aviso. Se duas pessoas fizerem check-in do mesmo passageiro, **vale o primeiro**. |
| **Chave geral** | Um botão em ☁ Planilhas, ou `AUTOMACAO_desligar` / `AUTOMACAO_religar`. Desligada, **nem a agenda nem o painel** alteram as relações. O check-in continua funcionando no painel. |
| **Chave de acesso** | Sem ela, ninguém lê nem grava pelo Web App, mesmo tendo a URL. Antes, os CPFs ficavam expostos para quem tivesse a URL. |
| **Senhas** | Passam a ser guardadas com PBKDF2 (com sal). As senhas antigas continuam valendo e são trocadas sozinhas no primeiro acesso. |

## Arquivos

| Arquivo | Onde vai |
|---|---|
| `00_COMUM.gs` | projeto **PCAN-BR Painel** (configuração, chave geral, travas) |
| `10_BANCO.gs` | projeto **PCAN-BR Painel** (banco do painel com nº de sequência e gravação campo a campo) |
| `20_PAINEL_WEBAPP.gs` | projeto **PCAN-BR Painel** (entradas do Web App: `doGet` e `doPost`) |
| `30_PAINEL_PLANILHA.gs` | projeto **PCAN-BR Painel** (painel ⇄ relação, com linha fixa) |
| `40_RELA_AGENDA.gs` | projeto **PCAN-BR Painel** (automação da Agenda, com *CRIAR* e *EXCLUIR*) |
| `90_MIGRACAO.gs` | projeto **PCAN-BR Painel** (traz as anotações do projeto antigo) |
| `EXPORTAR_NO_PROJETO_ANTIGO.gs` | projeto **antigo da Agenda** (só para a migração) |
| `testes/` | não vai para o Google. São os testes: `node apps-script/testes/rodar.js` |

## Instalação (fora do horário de check-in, uns 20 minutos)

> Faça tudo **com a mesma conta Google**, a dona das relações e dos dois projetos.

1. **Projeto antigo da Agenda.** Crie um arquivo novo, cole `EXPORTAR_NO_PROJETO_ANTIGO.gs` e execute **`MIGRAR_exportarRela`**.
   Ele salva as anotações no Drive e desliga só os gatilhos da RELA desse projeto. Os gatilhos de outros scripts, como o da impressora, continuam.
2. **Projeto "PCAN-BR Painel"** (o do Web App que já existe):
   1. Em **Serviços (+)**, adicione **Google Calendar API** e **Drive API** (versão v3). A automação da Agenda precisa das duas.
   2. Apague o arquivo antigo `PCAN_PAINEL_WEBAPP.gs`.
   3. Crie os arquivos `00_COMUM`, `10_BANCO`, `20_PAINEL_WEBAPP`, `30_PAINEL_PLANILHA`, `40_RELA_AGENDA` e `90_MIGRACAO`, cole o conteúdo de cada um e salve.
   4. Execute **`MIGRAR_importarRela`**. Por segurança, a chave geral fica **desligada** depois disso.
   5. Execute **`INSTALAR_TUDO`** e autorize. Isso cria os gatilhos da agenda, da vigia do Drive e da importação, e mostra a lista de gatilhos no registro.
   6. Execute **`RELA_processar`** uma vez. Ele pega o que mudou na agenda durante a troca.
   7. **Implantar → Gerenciar implantações → ✎ na implantação que já existe → Versão: Nova versão → Implantar.**
      A URL `/exec` continua a mesma.
3. **Painel (site).** O painel novo precisa estar publicado no GitHub Pages (veja "Publicação do painel" abaixo). Abra o painel em cada computador e aperte **F5** (ou clique em "Atualizar agora").
4. **Chave de acesso.** No projeto, execute **`PAINEL_definirChave`** e copie a chave que aparece no registro.
   Em cada computador, entre como administrador e vá em **⚙ Configurar**: cole a **Chave de acesso** e dê um **Nome deste computador** (ex.: "Balcão 2"). Esse nome aparece nos avisos e no histórico.
   Enquanto a chave não for colada, o painel mostra "🔑 Chave de acesso inválida" e guarda tudo no próprio computador. Nada se perde: o envio acontece assim que a chave for colada.
5. **Conferir e religar.** Execute `MIGRAR_conferir` e veja se aparecem `ev_`, a chave definida e o banco ok. Faça um check-in de teste. Depois religue a automação pelo botão em **☁ Planilhas** ou com **`AUTOMACAO_religar`**.

### Para desfazer

- No projeto antigo da Agenda, execute `RELA_instalar`. Ele volta a funcionar como antes.
- No projeto do painel, vá em **Gerenciar implantações → ✎ → Versão** e escolha a versão anterior.
- No GitHub, volte o `index.html` para a versão anterior.

## Publicação do painel

O `index.html` novo conversa **somente** com o Web App novo, e o contrário também vale:

- Painel novo com Web App antigo: mostra "Web App desatualizado" e guarda as alterações no computador.
- Painel antigo com Web App novo: recebe "Painel desatualizado: recarregue a página (F5)". Nada é gravado errado.

Por isso, atualize os dois no mesmo dia: primeiro o Web App (passo 2), depois o site.

## Uso no dia a dia

- **Desligar tudo na hora:** botão **⏸ Desligar a automação** em ☁ Planilhas (só administradores), ou `AUTOMACAO_desligar`. Desligar **não** apaga gatilhos nem dados.
- **Desligar uma relação só:** desmarque a caixinha **AUTOMAÇÃO** (R1) da relação.
- **Aviso amarelo no canto da tela:** duas pessoas mexeram no mesmo campo, ou o check-in já tinha sido feito por outro operador. Confira o passageiro indicado.
- **⚠ no voo (☁ Planilhas):** algo na relação precisa de atenção, como um nome repetido, a lista cheia ou códigos reconferidos.
- **Reordenar a lista:** quem reordena é a pessoa. O sistema acompanha, porque o código oculto vai junto com a linha. Evite classificar **só uma coluna**. Se acontecer, ninguém é excluído e o painel avisa.

## Cotas do Google (conta gratuita)

- Os gatilhos rodam no máximo 90 minutos por dia. Por isso:
  - a vigia do Drive roda a cada **5 min** (antes era a cada 1 min);
  - a importação roda a cada **15 min**;
  - o trabalho do dia a dia acontece nas consultas dos painéis abertos, que não entram nessa cota.
- O limite é de 20 gatilhos por projeto: agenda (1) + vigia (1) + importação (1) + 8 relações × 2 = **19**.
- A TV (📺) só lê, a cada 15 s.
- Se a conta for **Google Workspace**, os limites são maiores. Nada precisa mudar.
