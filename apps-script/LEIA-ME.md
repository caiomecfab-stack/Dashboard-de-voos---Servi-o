# PCAN-BR: agenda + painel em um projeto só

> Visão geral do sistema, nomes oficiais (DASHBOARD, SERVIDOR, BALCÃO…), decisões e pendências: veja o [`MAPA.md`](../MAPA.md) na raiz. Este arquivo é o guia de instalação do **SERVIDOR**.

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
| `50_LISTA_ESPERA.gs` | projeto **PCAN-BR Painel** (lista de espera do QR Code → relação). A planilha do QR Code usa este projeto como biblioteca `PAINEL`, versão em desenvolvimento (HEAD). Não usa gatilho. Escreve só nas linhas **visíveis** da lista (nunca no bloco oculto nem na linha de total); lista cheia → linha nova logo acima do bloco oculto. CPF no padrão da relação (máscara `000"."000"."000"-"00` ou texto `000.000.000-00`) |
| `EXPORTAR_NO_PROJETO_ANTIGO.gs` | projeto **antigo da Agenda** (só para a migração) |
| `testes/` | não vai para o Google. São os testes: `node apps-script/testes/rodar.js` |

## Instalação, passo a passo (uns 30 minutos, fora do horário de check-in)

> **Antes de começar**
> - Use o computador, não o celular.
> - Entre no Google com **a conta dona das relações**: a mesma que criou o script da Agenda e o do Painel. Faça tudo com essa conta.
> - Deixe duas abas abertas no navegador:
>   - **Aba A, o GitHub:** é de onde você copia os textos.
>   - **Aba B, o Google Apps Script** (`script.google.com`): é onde você cola.

### Como copiar um arquivo do GitHub (você vai repetir isto várias vezes)

1. Na **aba A**, abra `github.com/caiomecfab-stack/Dashboard-de-voos---Servi-o`.
2. No canto superior esquerdo, acima da lista de arquivos, há um botão com o nome do branch (normalmente **`main`**). Clique nele e escolha **`claude/tender-mendel-09xuwv`**.
3. Clique na pasta **`apps-script`**.
4. Clique no arquivo que você quer copiar, por exemplo `00_COMUM.gs`.
5. Acima do texto, no canto direito, clique no ícone de **dois quadradinhos sobrepostos** ("Copy raw file"). O texto inteiro fica copiado.

### Como funciona a tela do Apps Script (para se localizar)

- **Barra da esquerda (ícones):**
  - **`< >` Editor:** onde ficam os arquivos.
  - **⏰ Acionadores:** os gatilhos.
  - **☰ Execuções:** o histórico do que rodou.
  - **⚙ Configurações do projeto.**
- **Dentro do Editor, à esquerda:**
  - a seção **Arquivos**, com um **`+`** ao lado (cria arquivo novo);
  - a seção **Serviços**, com outro **`+`** (liga as APIs).
- **Barra de cima do Editor:**
  - **💾 Salvar** (ou Ctrl+S);
  - **▶ Executar**;
  - uma **caixa com o nome de uma função**, onde você escolhe qual função vai rodar;
  - **Registro de execução**, que mostra as mensagens.
- **Para rodar uma função:**
  1. Abra o arquivo onde ela está.
  2. Escolha a função na caixa da barra de cima.
  3. Clique em **▶ Executar**.
  4. Leia as mensagens no **Registro de execução**, que abre embaixo.
- **Na primeira vez que roda algo, o Google pede permissão:**
  1. Clique em **Revisar permissões** e escolha a sua conta.
  2. Se aparecer "O Google não verificou este app", clique em **Avançado** e depois em **Acessar … (não seguro)**. O app é seu, então é seguro.
  3. Clique em **Permitir**.

---

### PASSO 1: no projeto ANTIGO da Agenda, salvar as anotações e desligá-lo

Você **não precisa desligar nada à mão** nem mexer no arquivo do script antigo (ex.: `automação da rela.gs`): é a função `MIGRAR_exportarRela`, rodada abaixo, que salva as anotações **e** desliga o projeto antigo. O arquivo `EXPORTAR` é criado **ao lado** do arquivo antigo, no mesmo projeto.

O projeto antigo da Agenda é onde está o script que começa com `AUTOMAÇÃO: Google Agenda -> Relação de Passageiros`.

1. Na **aba B**, abra `script.google.com`. Aparece a lista **Meus projetos**.
2. Abra o projeto da Agenda.
   - Não sabe qual é? Abra cada um e procure o texto acima no código.
   - Se não estiver na lista: abra a planilha **FAZER CÓPIA MODELO RELA** e vá no menu **Extensões → Apps Script**.
3. Em **Arquivos**, clique no **`+`**, escolha **Script** e digite o nome **`EXPORTAR`** (sem ".gs"). Aperte Enter.
4. O arquivo novo abre com um texto de exemplo (`function myFunction() {…}`). Apague todo esse texto: clique dentro, aperte **Ctrl+A** e depois **Delete**.
5. Na **aba A**, copie o arquivo **`EXPORTAR_NO_PROJETO_ANTIGO.gs`**. Volte à **aba B** e cole com **Ctrl+V**.
6. Clique em **💾 Salvar**.
7. Na caixa de função da barra de cima, escolha **`MIGRAR_exportarRela`** e clique em **▶ Executar**. Se pedir, dê a permissão.
8. No **Registro de execução** devem aparecer:
   - `Arquivo salvo no Drive: PCAN-BR migração RELA.json (… anotação(ões))`;
   - `PRÓXIMO PASSO: no projeto do painel, rode MIGRAR_importarRela`.
9. Confira que desligou: clique no relógio **⏰ Acionadores**, na barra da esquerda. **Não** devem aparecer mais `RELA_aoMudarAgenda`, `RELA_vigiaDrive`, `RELA_aoEditar` nem `RELA_aoMudar`. Se ainda aparecer algum, passe o mouse sobre ele, clique nos **⋮** e em **Excluir acionador**.
10. Pronto, pode fechar esse projeto. **Não apague nada dele.** Ele serve de reserva para desfazer, se precisar.

> O que isso fez: salvou no seu Drive um arquivo com as anotações da agenda (qual evento é de qual relação, etc.) e desligou só os gatilhos da RELA nesse projeto antigo. Se houver outros scripts nesse projeto, como o da impressora, eles continuam funcionando.

---

### PASSO 2: no projeto "PCAN-BR Painel", colocar o código novo

#### 2.1 Abrir o projeto

Em `script.google.com` (**Meus projetos**), abra o projeto **PCAN-BR Painel**. É o projeto que tem o arquivo `PCAN_PAINEL_WEBAPP.gs` e a implantação do Web App que o painel usa hoje.

#### 2.2 Ligar as duas APIs que a Agenda precisa

1. No **Editor**, ao lado de **Serviços**, clique no **`+`**.
2. Na lista, clique em **Google Calendar API** e depois em **Adicionar**.
3. Clique de novo no **`+`** de Serviços, escolha **Drive API**, confira se a versão é **v3** e clique em **Adicionar**.
4. As duas devem aparecer embaixo de **Serviços**, com os nomes **Calendar** e **Drive**.

#### 2.3 Apagar o arquivo antigo do painel

1. Em **Arquivos**, passe o mouse sobre **`PCAN_PAINEL_WEBAPP.gs`**.
2. Clique nos **três pontinhos (⋮)** que aparecem à direita, depois em **Excluir**, e confirme.
3. Se houver outro arquivo com código antigo do painel (por exemplo `Código.gs` com `function doGet`), exclua também.
   - Fica só o que você vai criar agora. O `appsscript.json`, se aparecer, não é mexido.

#### 2.4 Criar os 6 arquivos novos

Repita o procedimento abaixo **6 vezes**, um arquivo por vez, nesta ordem:

| Nome a digitar no Apps Script | Arquivo a copiar no GitHub (pasta `apps-script`) |
|---|---|
| `00_COMUM` | `00_COMUM.gs` |
| `10_BANCO` | `10_BANCO.gs` |
| `20_PAINEL_WEBAPP` | `20_PAINEL_WEBAPP.gs` |
| `30_PAINEL_PLANILHA` | `30_PAINEL_PLANILHA.gs` |
| `40_RELA_AGENDA` | `40_RELA_AGENDA.gs` |
| `90_MIGRACAO` | `90_MIGRACAO.gs` |

Para cada linha da tabela:

1. Em **Arquivos**, clique em **`+`** e depois em **Script**. Digite o nome da 1ª coluna (sem ".gs") e aperte Enter.
2. Apague o texto de exemplo (**Ctrl+A** e **Delete**).
3. Na **aba A**, copie o arquivo da 2ª coluna (ícone dos dois quadradinhos). Volte e cole com **Ctrl+V**.
4. Clique em **💾 Salvar**.
   - Se aparecer erro vermelho ao salvar, o texto provavelmente foi colado pela metade. Apague tudo e copie de novo.

> Não copie `EXPORTAR_NO_PROJETO_ANTIGO.gs` nem a pasta `testes` para este projeto.

#### 2.5 Trazer as anotações da Agenda

1. Abra o arquivo **`90_MIGRACAO`**.
2. Na caixa de função, escolha **`MIGRAR_importarRela`** e clique em **▶ Executar**. Dê a permissão se pedir.
3. No registro deve aparecer:
   - `Importado de "PCAN-BR migração RELA.json" … evento(s)`;
   - `A CHAVE GERAL ficou DESLIGADA`.

   Ela fica desligada de propósito, por segurança. Você religa no passo 5.

#### 2.6 Instalar os gatilhos

1. Abra o arquivo **`00_COMUM`**.
2. Na caixa de função, escolha **`INSTALAR_TUDO`** e clique em **▶ Executar**. Dê a permissão. Desta vez ela pede mais coisas: Agenda, Drive, Planilhas e e-mail. Aceite.
3. No final do registro aparece a lista de gatilhos e a linha `Total: … de 20 permitidos`.
4. Para conferir, clique no ícone **⏰ Acionadores** na barra da esquerda. Devem aparecer, entre outros:
   - `RELA_aoMudarAgenda`;
   - `RELA_vigiaDrive`;
   - `PAINEL_importarAuto`.

#### 2.7 Conferir a agenda uma vez

1. Abra o arquivo **`40_RELA_AGENDA`**.
2. Escolha **`RELA_processar`** e clique em **▶ Executar**.

Isso pega qualquer mudança feita na agenda durante a troca. Com a chave geral desligada, ele termina na hora sem fazer nada. Rode de novo depois do passo 5.

#### 2.8 Publicar a nova versão do Web App (a URL continua a mesma)

1. No canto superior direito, clique no botão azul **Implantar** e depois em **Gerenciar implantações**.
2. À esquerda aparece a implantação que já existe, do tipo "App da Web". Deixe-a selecionada.
3. Clique no **lápis ✏️ (Editar)**, no alto da janela.
4. No campo **Versão**, abra a lista e escolha **Nova versão**.
   - Não mexa em "Executar como" (deve continuar **Eu**) nem em "Quem pode acessar" (deve continuar **Qualquer pessoa**).
5. Clique em **Implantar** e depois em **Concluído**.

> ⚠ **Não** use "Nova implantação": ela cria outra URL, e você teria que trocar a URL em todos os computadores. Use sempre **Gerenciar implantações → ✏️ → Nova versão**.

---

### PASSO 3: atualizar o painel (o site) em cada computador

O painel novo só aparece depois que o `index.html` novo for publicado no site (GitHub Pages). Peça ao Claude para abrir o pull request, ou faça o merge do branch `claude/tender-mendel-09xuwv`.

Depois de publicado, faça isto em **cada computador**:

1. Abra o painel e aperte **F5**.
   - Se aparecer a faixa "🔄 Há uma versão nova do painel", clique em **Atualizar agora**.
2. Confira a versão: na tela de acesso, embaixo, deve aparecer **"Versão do painel: 16/12/2026 12:00"** ou mais nova.

---

### PASSO 4: criar a chave de acesso e colocá-la em cada computador

1. **No Apps Script** (projeto PCAN-BR Painel):
   1. Abra o arquivo **`20_PAINEL_WEBAPP`**.
   2. Escolha **`PAINEL_definirChave`** e clique em **▶ Executar**.
   3. No registro aparece `CHAVE DE ACESSO: xxxxxxxxxxxxxxxxxxxxxxxx` (24 letras e números). Selecione só a chave com o mouse e copie com **Ctrl+C**.
   4. Guarde a chave num lugar seguro: você vai precisar dela em cada computador.
2. **Em cada computador:**
   1. Entre no painel com um usuário **administrador**.
   2. Clique no botão **⚙ Configurar**, no alto da tela.
   3. No campo **Chave de acesso do Web App**, cole a chave.
   4. No campo **Nome deste computador**, escreva algo como `Balcão 1`, `Balcão 2` ou `Sala PCAN`. Esse nome aparece nos avisos e no histórico.
   5. Clique em **Salvar e sincronizar**.
   6. No alto da tela, o indicador deve mostrar **● Sincronizado**. Se mostrar **🔑 Chave de acesso inválida**, a chave foi colada errada: abra ⚙ Configurar e cole de novo, sem espaços.

> Entre o passo 4.1 e o 4.2, os computadores que ainda não têm a chave mostram "🔑 Chave de acesso inválida". O que for feito neles nesse intervalo fica guardado no próprio computador e é enviado assim que a chave for colada. Nada se perde.

---

### PASSO 5: conferir e religar a automação

1. **No Apps Script:**
   1. Abra o arquivo **`90_MIGRACAO`**.
   2. Escolha **`MIGRAR_conferir`** e clique em **▶ Executar**.
   3. No registro devem aparecer:
      - uma linha `ev_: …` com um número (as relações da agenda que vieram do projeto antigo);
      - a frase `Banco: ok | Chave de acesso do painel: definida`.
2. **No painel:** faça **um check-in de teste** num voo de teste e veja se ele aparece em outro computador em poucos segundos.
3. **Religue a automação:**
   1. No painel, entre como administrador e abra a aba **☁ Planilhas**.
   2. No quadro **Automação das planilhas**, clique em **▶ Religar a automação**. O selo deve mudar para **● LIGADA**.
   3. Também dá para religar pelo Apps Script: arquivo `00_COMUM`, função `AUTOMACAO_religar`.
4. **No Apps Script**, rode mais uma vez **`RELA_processar`** (arquivo `40_RELA_AGENDA`).
5. **Teste final na relação do voo de teste:**
   1. Digite um nome numa linha vazia.
   2. Espere uns 30 segundos com o painel aberto. O passageiro aparece no painel e o nome **continua na mesma linha**.

---

### Se der algo errado: como desfazer

1. **Painel (Web App):**
   1. No projeto PCAN-BR Painel, vá em **Implantar → Gerenciar implantações → ✏️ Editar**.
   2. Em **Versão**, escolha a versão anterior (a de número menor) e clique em **Implantar**.
2. **Agenda:**
   1. No projeto antigo da Agenda, abra o arquivo do script da RELA.
   2. Escolha **`RELA_instalar`** e clique em **▶ Executar**. Ele volta a funcionar como antes.
   3. No projeto PCAN-BR Painel, rode `AUTOMACAO_desligar`, para os dois não trabalharem ao mesmo tempo.
3. **Site:** volte o `index.html` do GitHub para a versão anterior. O Claude pode fazer isso.

## Publicação do painel

O `index.html` novo conversa **somente** com o Web App novo, e o contrário também vale:

- Painel novo com Web App antigo: mostra "Web App desatualizado" e guarda as alterações no computador.
- Painel antigo com Web App novo: recebe "Painel desatualizado: recarregue a página (F5)". Nada é gravado errado.

Por isso, atualize os dois no mesmo dia: primeiro o Web App (passo 2), depois o site.

## Uso no dia a dia

- **Desligar tudo na hora:** botão **⏸ Desligar a automação** em ☁ Planilhas (só administradores), ou `AUTOMACAO_desligar`. Desligar **não** apaga gatilhos nem dados.
- **Desligar uma relação só:** desmarque a caixinha **AUTOMAÇÃO** (R1) da relação.
- **Aviso amarelo no canto da tela:** duas pessoas mexeram no mesmo campo, ou o check-in já tinha sido feito por outro operador. Confira o passageiro indicado.
- **Nome repetido na relação:** a célula do nome fica **amarelo-clara**, com uma nota "⚠ Nome repetido com a linha X", nas duas linhas. Conta como repetido o mesmo nome com o mesmo posto, ou com um dos dois sem posto. O sistema não apaga nem move nada.
  - A marca aparece **mesmo que o voo não esteja no painel**: na hora, nas relações com gatilho de edição (com um aviso no canto da planilha); nas outras, em até uns 5 min.
  - Só a primeira linha entra no painel.
  - O voo mostra no painel "⚠ Repetido na planilha: NOME (linhas X e Y)".
  - Quando você corrige ou apaga uma das linhas, a cor e a nota saem sozinhas.
  - Se a célula já tiver uma cor pintada à mão, a cor fica; só a nota é colocada.
- **⚠ REPETIDO no cartão do passageiro (painel):** há outro passageiro com o mesmo nome no mesmo voo. Ao digitar um nome que já existe no voo, aparece um aviso no canto da tela.
- **⚠ no voo (☁ Planilhas):** algo na relação precisa de atenção, como um nome repetido, a lista cheia ou códigos reconferidos.
- **Acabamento da relação (como no sistema antigo):** ao digitar um nome ou inserir uma linha, a relação ganha caixa alta, junção das células no padrão do modelo, Nº, CPF das autoridades, DEST, centralização e a sequência cinza/branco.
  - Nas relações com gatilho de edição, isso acontece na hora.
  - Nas outras, acontece quando o sistema lê a relação (em segundos, ou em até uns 5 min).
  - O acabamento só completa o que falta: não apaga, não move linha e não troca cor pintada à mão.
- **Imprimir na antiguidade (sem mexer na lista):** marque a caixinha **IMPRIMIR NA ANTIGUIDADE** (R2) da relação.
  - Aparece na própria planilha a aba verde **🖨 IMPRESSÃO (antiguidade)**: cópia da relação em ordem de antiguidade (autoridades no topo, depois posto/graduação pela tabela do painel — FAB, EB, MB e Forças Auxiliares —, prioridade e nome; nome sem posto vai para o fim).
  - **Voo que já passou**: marque a R2 normalmente; a aba verde aparece em até uns 5 minutos (a vigia do Drive monta só a impressão, sem mexer em mais nada da relação). Voo antes de 04/12/2026: não gera.
  - Na folha sai **só até a coluna N** (a moldura da relação): na aba de impressão as colunas da O em diante ficam ocultas.
  - Clique no link **"🖨 Ir para a impressão"** (S3) ou na aba verde e dê **Ctrl+P** (impressão normal).
  - Se já houver alguém **PRESENTE**, saem só os presentes; se ninguém foi marcado, saem todos.
  - A aba **some sozinha** depois de uns 15 minutos. Nada é guardado no Drive, e quem tem a planilha compartilhada imprime sem pedir autorização.
  - Não digite na aba de impressão: ela é só para imprimir e é apagada.
  - Relação com gatilho de edição: em segundos. Sem gatilho: em até uns 5 min.
  - Para colocar a caixinha agora em todas as relações de hoje em diante e no modelo: `PLAN_caixaImpressaoNasRelacoes` (arquivo `30_PAINEL_PLANILHA`).
- **Reordenar a lista:** quem reordena é a pessoa. O sistema acompanha, porque o código oculto vai junto com a linha. Evite classificar **só uma coluna**. Se acontecer, ninguém é excluído e o painel avisa.

## Cotas do Google (conta gratuita)

- Os gatilhos rodam no máximo 90 minutos por dia. Por isso:
  - a vigia do Drive roda a cada **5 min** (antes era a cada 1 min);
  - a importação roda a cada **15 min**, mas só traz relações **novas** e lê as que foram **editadas** sem nenhum painel aberto. Relação que ninguém mexeu não é aberta;
  - o trabalho do dia a dia acontece nas consultas dos painéis abertos, que não entram nessa cota.
- **Quais relações são lidas, e quando:**
  - ontem, hoje e amanhã (embarque): conferidas a cada poucos segundos enquanto houver painel aberto, mas a planilha só é aberta se o arquivo mudou;
  - os outros dias (por exemplo, daqui a 3 ou 7 dias): **só quando alguém edita** a relação. O gatilho de edição da relação marca "alterada" e a leitura acontece na próxima consulta de um painel aberto (ou na importação de 15 min, se não houver painel). Não há leitura por tempo;
  - o que o painel muda (check-in, passageiro novo) é escrito na relação na hora, em qualquer dia.
- As **8 relações** com gatilho de edição (veja `RELA_verGatilhos`) avisam na hora quando são editadas. As outras são avisadas pela vigia do Drive, em até **5 min** depois da edição.
- **Voo excluído no painel (lixeira):** a relação fica como está e deixa de ser lida. Ao restaurar o voo, ela é lida de novo. Só **Excluir definitivamente** manda a relação para a lixeira do Drive.
- O limite é de 20 gatilhos por projeto: agenda (1) + vigia (1) + importação (1) + 8 relações × 2 = **19**.
- A TV (📺) só lê, a cada 15 s.
- Se a conta for **Google Workspace**, os limites são maiores. Nada precisa mudar.
