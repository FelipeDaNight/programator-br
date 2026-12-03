# Plantão de TI: decisões de design

Documento vivo. Registra as decisões aprovadas; mudanças passam por revisão antes de virar código.

## Visão

Jogo 3D no navegador em que o jogador é um profissional de TI recém-contratado. Ele anda pelo
escritório em primeira pessoa, recebe chamados e os resolve executando a tarefa de verdade
(Python real, terminal simulado, rede simulada, SQL). Ganha XP e sobe de cargo:
Estagiário → Júnior → Pleno → Sênior → Especialista.

## Stack

| Área            | Escolha                                                                 |
| --------------- | ----------------------------------------------------------------------- |
| Build           | Vite 8 + React 19 + TypeScript 6 (strict)                               |
| 3D              | React Three Fiber 9 + drei; Rapier (`@react-three/rapier`) para colisão |
| Estado          | Zustand                                                                 |
| Validação       | Zod (schemas de conteúdo)                                               |
| Editor          | Monaco, carregado sob demanda e servido localmente                      |
| Python          | Pyodide em Web Worker, servido de `public/pyodide`                      |
| Terminal / rede | Simuladores próprios em TypeScript puro                                 |
| Testes          | Vitest (unidade), Playwright (E2E)                                      |
| Alvo            | Desktop (teclado + mouse). Celular fora do escopo.                      |

> TypeScript fica em 6.0.x enquanto o typescript-eslint não suporta o TS 7 (port nativo).

## Camadas

```
src/sim    terminal, rede, Python: lógica pura, sem React, snapshot/restore em tudo
src/core   regras do jogo: schemas, validadores, estágios, progressão, save
src/state  stores Zustand (finas, delegam ao core) + máquina de estados de foco
src/game   cena R3F, jogador, câmera, interação
src/ui     HUD, tickets, telas focadas, mentor, manual
content/   dados: missões, conceitos/manual, erros traduzidos, NPCs, balanceamento
```

Dependências permitidas (garantidas pelo ESLint, `import-x/no-restricted-paths`):

- `sim` → nada do projeto
- `core` → `sim`, `content`
- `state` → `core`, `sim`
- `game` → `state`, `core`, `sim` (nunca `ui`)
- `ui` → `state`, `core`, `sim` (nunca `game`)
- `App.tsx` é o único ponto que compõe `game` + `ui`.

`sim` e `core` também não podem importar React, three.js ou Zustand.

Aliases: `@sim/*`, `@core/*`, `@state/*`, `@game/*`, `@ui/*`, `@content/*`.

## Idioma

- Interface e conteúdo: português do Brasil.
- Código do motor: identificadores em inglês.
- Código que o jogador escreve/lê nas missões: português, snake_case, sem acento
  (ex.: `calcular_media(notas)`).

## Câmera e controles: primeira pessoa

- WASD + mouse com pointer lock; crosshair no centro.
- Interação por raycast do centro da câmera, alcance ~2 m: prompt "[E] Usar computador" e
  destaque do objeto (outline/emissive).
- Colisão: Rapier, cápsula com controlador cinemático; móveis e paredes com colisores de caixa.
- Configurações: sensibilidade do mouse, FOV (padrão 75), atalho de saída. Sem head-bob.
- ESC durante a exploração solta o pointer lock (comportamento do navegador) → estado `paused`
  com menu "Clique para continuar" e configurações. O Chrome rejeita `requestPointerLock` por ~1 s
  após uma liberação; o retomar precisa tolerar essa falha.

### Implementação (Etapa 6)

- `src/game/World.tsx`: Canvas + `<Physics>` (Rapier) + escritório + jogador.
- `src/game/player/`: `movement.ts` e `look.ts` são matemática pura testada; `Player.tsx` usa o
  `KinematicCharacterController` do Rapier (cápsula de 1,6 m, olhos a 1,6 m, anda 3,2 m/s e
  corre 5,5 m/s com Shift). O controlador é criado e liberado no mesmo `useEffect` por causa do
  StrictMode.
- `src/game/interaction/`: `<Interactable id label station message?>` marca um grupo pelo
  `userData` e cuida do destaque (emissive). `InteractionSystem` lança um raio do centro da
  câmera, com alcance de 2 m e bloqueado por paredes e móveis.
- `src/core/gameMachine.ts`: `paused` ⇄ `exploring`; `src/state/gameStore.ts` guarda modo, alvo
  na mira, avisos e a função de pedir pointer lock (registrada pela cena, chamada pela UI).
- O escritório é feito de primitivas (`Block`, `BoxCollider`). Estações: `workstation` (sua mesa)
  e `rack`. Objetos decorativos usam `station: null` + `message`.

## Modo focado

Máquina de estados explícita no store:

```
exploring ⇄ paused
exploring → entering_focus → focused(station) → exiting_focus → exploring
```

- Ao interagir: movimento pausa, pointer lock é liberado, a câmera interpola (~0,4 s) até a
  `focusAnchor` do objeto, e então a interface da tarefa ocupa a tela inteira.
- Sair: botão "Sair" sempre visível + **Alt+Q** (configurável). Detectado por
  `event.code === 'KeyQ' && event.altKey`, com `preventDefault()`. Não usar Ctrl+Q (fecha o
  Firefox no Windows/Linux sem poder ser interceptado) nem ESC (usado pelo Monaco/autocompletar).
- Ao sair a câmera volta à posição anterior; o jogador clica para retomar o pointer lock.
- O estado da tarefa (código, histórico do terminal, VFS, rede) persiste ao sair e voltar.
- Telas focadas são registradas num `focusViewRegistry` (`taskType → componente`). A câmera só
  conhece âncoras; adicionar SQL ou hardware não mexe no sistema de câmera.
- O chamado aberto em cada estação fica no `missionStore` (`src/state/missionStore.ts`), não no
  estado do foco: dá para abrir um chamado com a tela já em uso. Sem chamado aberto, a estação
  fica no **modo livre** (sandbox).

### Implementação (Etapas 7 e 8)

- `src/core/gameMachine.ts`: estados `entering_focus | focused | exiting_focus` com `focus`
  (`targetId`, `station`). Eventos `FOCUS`, `EXIT_FOCUS` e `CAMERA_ARRIVED`
  (com `pointerLocked`). No foco, perder ou ganhar o pointer lock não muda o estado.
- Sair (`gameStore.exitFocus`) pede o pointer lock **na hora**: o clique em "Sair" ou o
  Alt+Q é o gesto que o navegador exige, e o jogador volta a andar sem clicar de novo. Se o
  navegador recusar, a volta da câmera termina na pausa ("Clique para jogar").
- `src/game/focus/FocusCamera.tsx`: interpola posição (lerp) e rotação (slerp) com
  easing cúbico em `FOCUS_SECONDS` (0,4 s; instantâneo com `prefers-reduced-motion`). A âncora
  (`FOCUS_ANCHORS` em `office/layout.ts`) é centro + normal + altura a enquadrar; a
  distância sai do FOV, então a tela enche a vista com qualquer FOV configurado. No foco o
  `Player` não escreve na câmera.
- `src/game/PointerLock.tsx` solta o mouse ao entrar no foco.
- `src/ui/focus/views.ts`: registro `Record<Station, componente>`: o TypeScript obriga a
  ter uma tela para cada estação do schema. `FocusLayer` mostra a tela só com a câmera
  parada (`focused`), escuta o atalho na fase de captura (antes do Monaco e do terminal) e
  mantém montadas, escondidas, as telas já abertas: o terminal, o código e a rede ficam como
  o jogador deixou **enquanto o jogo estiver aberto** (salvar entre sessões fica para depois).
- Estações: `workstation` → área de trabalho (`src/ui/desktop/`) com Chamados (lista só de
  leitura: status, solicitante e motivo do bloqueio), Terminal livre e Python livre;
  `rack` → console do rack (`src/ui/rack/`) com o terminal na rede do escritório e a lista
  de equipamentos.
- Estado inicial do modo livre em `content/sandbox.json` (validado pelo mesmo schema dos
  `initialState` das missões).
- Atalho de saída configurável no menu de pausa (`src/core/shortcuts.ts`): recusa tecla
  sozinha (seria digitada), Esc (é do editor), Ctrl/Cmd+W/T/N/Q (o navegador não deixa
  interceptar), Ctrl+C/V/X/A/Z/L... (terminal e editor) e F3/F5/F11/F12.

## Terminal

- Componente React próprio: histórico (↑/↓), autocompletar (Tab), comando `ajuda`.
- A UI consome uma interface `TerminalSession` (`execute`, `complete`, `history`) do `/sim`,
  permitindo trocar a renderização por xterm.js no futuro.
- Comandos de rede (`ip addr add|show`, `ip route add default via`, `ping`) rodam no mesmo
  terminal, no host em que a sessão está. Estilo Cisco IOS fica para o roteador (cargo Sênior).
- Mensagens de erro no formato original (em inglês, como no bash) + explicação em português
  logo abaixo.

### Implementação (Etapa 3)

- `src/sim/terminal/`: VFS imutável com compartilhamento estrutural (cada comando guarda o
  estado depois dele no histórico, de graça), lexer (aspas, `\`, `;`, `&&`), curingas
  (`*`, `?`, `[...]`), `~`, `cd -`. Comandos: `ajuda` (`help`), `pwd`, `ls [-a -l]`, `cd`,
  `mkdir [-p]`, `mv`, `cp [-r]`, `rm [-r -f]`, `cat`, `touch`, `echo`, `clear`.
- Fora do escopo (avisa em vez de falhar calado): `|`, `>`, `<`, `$()`, crases, `&`.
- Cada erro tem um **código** (`not_found`, `command_not_found`...) e parâmetros. A explicação
  em português vem de `content/errors/terminal.json` (chave `código` ou `código.comando`, mais
  dicas `_hint.*`: maiúsculas, comando parecido, comando do Windows, curinga sem resultado).
  O validador de conteúdo exige um texto para cada código.
- Comandos do Windows (`dir`, `cls`, `copy`, `ipconfig`...) são reconhecidos e o jogo diz o
  equivalente no Linux.
- Tab completa comandos e caminhos (só pastas para `cd`/`mkdir`); diferente do bash, já lista
  as opções no primeiro Tab. Ctrl+C cancela a linha (com texto selecionado, copia); Ctrl+L limpa.
- `src/ui/terminal/TerminalView.tsx` só desenha e lê o teclado; a lógica é da `TerminalSession`.
- Em desenvolvimento, o painel de debug (com o jogo pausado) tem um **Terminal de teste**: terminal
  livre ou o estado inicial de qualquer missão de terminal, com os validadores ao vivo e o gabarito.

### Rede (Etapa 4)

- `src/sim/network/`: IPv4 como inteiros, hosts com interfaces em **segmentos** (um segmento é
  um switch). A rota segue o Linux: rede conectada mais específica, senão o gateway padrão (que
  precisa estar numa rede conectada). O pacote anda salto a salto (ARP no segmento, roteador
  repassa, PC/servidor não), e o `ping` exige **ida e volta**.
- Comandos (só nas missões de rede): `ip addr show|add|del`, `ip route show|add|replace|del`
  (só a rota `default`), `ping [-c N]`. Abreviações do iproute2 valem (`ip a`, `ip r`).
- Mensagens reais: `connect: Network is unreachable`, `Destination Host Unreachable`,
  `Error: Nexthop has invalid gateway.`, `RTNETLINK answers: File exists`. Endereço sem máscara
  vira /32, como no Linux (erro clássico, detectado como quase acerto).
- `ping` envia 4 pacotes e para (no Linux real, continua até Ctrl+C; o `ajuda` avisa). Tempo
  de resposta determinístico; TTL cai 1 por roteador.
- Simplificações: sem DNS, sem conflito de IP, sem rotas estáticas além da default; o gateway
  configurado não é apagado quando o endereço que o tornava alcançável é removido.
- Explicações dos erros em `content/errors/network.json`. A chave `código.reason` escolhe a
  variação (ex.: `host_unreachable.gateway`).

## Python

- **Pyodide 314.0.8** (Python 3.14 em WebAssembly) num Web Worker, criado na primeira tarefa de
  Python (~10 MB; o navegador guarda em cache). Os arquivos vêm do pacote npm e são copiados
  para `public/pyodide` no `npm install` (`scripts/copy-pyodide.ts`): o jogo não depende de CDN
  e a versão fica fixa. A pasta não vai para o git.
- `src/sim/python/harness.py` é o avaliador que roda dentro do Pyodide. Ele devolve **fatos**
  (saída, erro, valor retornado, estrutura do código via `ast`); quem decide se passou é
  `src/core/validators/python.ts`. Cada execução começa num ambiente limpo; cada caso de teste
  recebe uma cópia nova dos argumentos; `input()` é desativado (os dados chegam por parâmetro).
- Tracebacks mostram só as linhas do jogador (`File "<seu código>"`), com a explicação em
  português embaixo (`content/errors/python.json`, chave `Tipo` ou `Tipo.variação`, ex.:
  `SyntaxError.colon`). `NameError` sugere o nome parecido ("Você quis dizer `notas`?").
- Limite de **3 s** por pedido (o tempo de carregar o Python não conta). Laço infinito não tem
  como ser interrompido por dentro sem `SharedArrayBuffer` (que exigiria COOP/COEP): o worker é
  encerrado e recriado na hora (~2 s até ficar pronto de novo).
- Validadores: `python_function_defined` (quase acerto: função com nome parecido),
  `python_tests` (compara valores com tolerância; mostra argumentos e valores como literais
  Python; detecta `None` = "faltou o `return`?"), `python_ast` (chamadas e nós exigidos).
- Editor: **Monaco 0.57**, carregado sob demanda, só com a linguagem Python e alguns recursos
  (sem as outras linguagens). Mostra os espaços como pontinhos; Ctrl+Enter executa.
  `dompurify` (dependência do Monaco) está fixado numa versão corrigida via `overrides`.
- Testes rodam Python de verdade: o Pyodide também funciona no Node.

## Pedagogia: ensinar antes de cobrar

Todo conceito novo passa por três estágios (`stage` da missão):

1. **demo** (“eu faço”): a mentora Rita resolve uma tarefa parecida no modo focado, passo a
   passo, com balões. O jogador avança, volta e repete (◀ ▶ ↺). Nada é cobrado. Voltar um passo
   = restaurar o snapshot inicial e reaplicar os passos anteriores (por isso os simuladores são
   determinísticos e serializáveis).
2. **guided** (“nós fazemos”): checklist lateral; cada passo tem validador, dica e erros comuns.
   Se o jogador travar (~60 s com a aba visível sem progresso, ou 2 erros no mesmo passo), a
   Rita oferece ajuda. Código inicial com lacunas `# complete aqui`, com menos apoio a cada missão.
3. **challenge** (“você faz”): chamado de um colega, sem passo a passo; dicas progressivas e
   manual disponíveis. Errar não pune.

Apoios permanentes: **Manual do Técnico** (uma página por conceito aprendido, abre também no modo
focado), **modo livre** em cada computador, **erros traduzidos**, **revisão** (feedback sobre
conceito antigo linka a página do manual).

Fase 1: Rita aparece só como retrato 2D nos balões; modelo 3D na Fase 3.

### Implementação (Etapa 9)

- Abrir: na lista de Chamados (seu computador). Um chamado por estação; chamados de rede abrem
  no rack ("Atender no rack") e o jogador vai até lá. Concluídos podem ser refeitos sem XP.
- `src/core/missionRun.ts` (puro, testado): passo atual, erros no passo, tempo parado, dicas
  usadas e a oferta de ajuda (`stallReason`, limiares em `balance.json`).
  - Guiada: confere a partir do passo atual depois de cada comando (terminal) ou execução
    (Python); um comando pode cumprir mais de um passo. Comando sem erro que não resolve
    (ex.: `ls`) não conta como erro: explorar não é errar. Erro comum (`commonMistakes`)
    aparece na hora. Dica: uma por passo, conta uma vez.
  - Chamado: só confere ao clicar em **Entregar chamado**; mostra as mensagens do conteúdo
    (que não entregam a resposta). Até 3 dicas, em ordem.
  - O relógio de "parado" só anda com a aba visível e a tela do chamado à vista.
- Demonstração: ◀ Voltar / Próximo ▶ / Recomeçar. Voltar recria a sessão do estado inicial e
  refaz os comandos dos passos anteriores (determinístico); no Python, volta o código.
- Conclusão: `progressStore.completeMission` com as dicas usadas; cartão com XP, bônus e
  promoção. A tela da missão (`src/ui/mission/`) fica montada enquanto o jogo estiver aberto.

### Implementação (Etapa 10)

- **Manual do Técnico** (`src/ui/manual/ManualDrawer.tsx`, estado em `src/state/manualStore.ts`):
  gaveta à direita das telas focadas, aberta pelo botão **📖 Manual** da barra (computador e
  rack) ou pelo **Ver no manual** de um aviso de erro. Esc fecha.
  - Mostra só o que o jogador já viu: conceitos das missões concluídas mais os das missões
    abertas agora (`seenConcepts`). O resto aparece como "???" com a missão que ensina
    (`conceptTeacher`). Página: resumo, exemplo, explicação e erros comuns.
  - Cada aviso (`RunProgress.feedback`) leva o conceito do validador. Um erro comum pode
    apontar outra página com `concept` (ex.: `return` dentro do `for` abre "return", não
    "Divisão"). O validador de conteúdo confere que todo conceito citado tem página.
- **Promoção**: cada cargo em `ranks.json` tem `promotion`, a fala da Rita no cartão de
  conclusão. A de Júnior não promete a rede na hora: sem dicas, a promoção sai na guiada de
  Python, antes de liberar o rack.
- **Erros comuns** novos: `Logs` com L maiúsculo (term-02), IP sem máscara `/32` e gateway
  apontando para a impressora (net-02), `return` dentro do `for` (py-02). Cada um tem teste
  mostrando que é reconhecido e que a correção sugerida funciona.
- **Fase 1 inteira pela interface** (`src/ui/mission/PhaseOne.test.tsx`): as 9 missões em
  ordem, com os gabaritos digitados no terminal ou no editor (o Monaco vira um `<textarea>` e
  o Python roda no Pyodide do Node). Confere desbloqueio, XP, a promoção com a fala da Rita e
  que o rack só abre depois. Escolhido em vez de Playwright para rodar no `npm test` sem baixar
  navegador no Windows; a cena 3D e o foco continuam conferidos à mão no navegador.

### Grafo de conceitos

Cada missão declara `teaches: string[]` e `requires: string[]`. O validador de conteúdo (roda no
`prebuild` e nos testes) falha se algum conceito em `requires` não estiver em `teaches` de uma
missão no **fecho transitivo de pré-requisitos**. A ordem dos arquivos é irrelevante.

## Validação de missões

Determinística, nunca por comparação de texto. Validadores são uma união discriminada (Zod), com
um executor por tipo:

- `python_function_defined`: a função existe (e, opcionalmente, quantos parâmetros tem)
- `python_tests`: chama a função com entradas e compara o valor retornado (floats com tolerância)
- `python_ast`: estrutura via módulo `ast` (tem `return`, chama `len`...)
- `fs_exists`, `fs_not_exists`, `fs_glob_count`: estado do sistema de arquivos virtual
- `command_ran`: histórico interpretado (comando + caminho resolvido; `afterOthers` exige que
  rode depois de os outros validadores passarem)
- `net_ping`: o host A alcança o IP B (ida e volta)
- `net_iface_in_subnet`, `net_default_gateway`: configuração de um host
- `sql_result` (Fase 2+)

Os tipos estão em `src/core/content/schemas.ts`; os executores entram com cada simulador
(terminal: `src/core/validators/terminal.ts`). O validador de conteúdo recusa um tipo de
validador que a trilha não sabe executar (ex.: `net_ping` numa missão de terminal).
Na prática guiada, `commonMistakes[].detector` é um validador que, quando **passa**, indica o
erro descrito. O erro comum **reprova o passo** mesmo que o validador principal passe (ex.: os
`.log` foram para `logs`, mas o `notas.txt` foi junto).

Validadores de rede:

- `net_iface_in_subnet`: IP **e máscara** da rede pedida (192.168.1.70/30 não está "na rede
  192.168.1.0/24"); quase acerto: IP certo com máscara errada.
- `net_default_gateway`: o gateway padrão configurado.
- `net_ping`: o ping funciona agora (simulado) **e** o jogador testou com um `ping` bem-sucedido
  (testar faz parte do ofício). Se a rede já funciona mas falta testar, o feedback pede o ping.
  Sem mensagem no conteúdo, explica a causa da falha.
- Num **chamado**, o defeito costuma vir no estado inicial; por isso a `message` do conteúdo
  vence o diagnóstico automático, que entregaria a resposta. Descobrir a causa é o desafio; as
  dicas existem para isso.

Validadores de sistema de arquivos detectam quase-acertos automaticamente: maiúsculas diferentes
("Encontrei “Logs”, mas o nome pedido é “logs”"), lugar errado ("está em ~/docs, mas deveria
estar em ~"), tipo errado (arquivo em vez de pasta). Sem quase-acerto, vale a mensagem do JSON
da missão (interpolação `{got}`, `{expected}`, `{path}`) ou uma padrão em português.

### Gabarito

Missões guiadas e chamados podem ter `solution` (`commands` ou `code`), que nunca aparece para o
jogador. Testes automáticos garantem, para toda missão de terminal: o estado inicial **não**
passa; o gabarito passa em todos os validadores/passos sem gerar erro; o roteiro de cada
demonstração roda como o roteiro diz: um comando da demonstração só pode falhar se estiver
marcado com `"expectFailure": true` (a Rita erra de propósito para mostrar a correção). Vale
para terminal e rede; Python ganha o mesmo teste na Etapa 5.

## XP e progressão

Valores em `content/balance.json` (ajustáveis sem mexer em código):

- **challenge** e **guided**: XP = base + bônus (30% da base). Cada dica tira 1/3 do bônus.
  O XP base nunca é reduzido.
- **demo**: XP fixo pequeno, sem dicas.
- Na guiada, cada passo tem uma dica; o bônus zera ao usar `hintsToLoseBonus` dicas.
- Cargos e limiares de XP ficam em `content/ranks.json`. O XP total é sempre derivado das
  missões concluídas (não é guardado separado).
- A promoção é só por XP. Com bônus máximo, 5 missões já bastam para Júnior; por isso a trilha
  de rede tem os **dois** chamados de Estagiário como pré-requisito. Um teste garante que as
  missões de Estagiário promovem mesmo usando todas as dicas.

## Conteúdo (`/content`)

```
content/
  balance.json                 XP por estágio, regras de dicas, limiares de "travou"
  ranks.json                   cargos em ordem crescente de XP
  npcs/<id>.json               nome, cargo, setor, avatar (iniciais + cor)
  concepts/<id>.json           uma página do Manual do Técnico por conceito
  missions/<trilha>/<id>.json  uma missão; o nome do arquivo é igual ao id
  errors/<área>.json           explicação em português de cada erro (terminal, rede...)
  sandbox.json                 estado inicial do modo livre (terminal, Python, rede do rack)
```

`npm run validate:content` (também no `prebuild` e no `npm run check`) valida schemas,
referências (NPC, cargo, pré-requisitos, conceitos), ciclos e a ordem de ensino. Em
desenvolvimento, conteúdo inválido abre uma tela listando arquivo e problema.

## Save

`localStorage`, sempre dentro de try/catch, com `version` e migrações. Guarda as missões
concluídas (o XP sai delas) e as configurações. O terminal, o código e a rede de um chamado em
andamento ficam só enquanto o jogo estiver aberto (decisão da Etapa 8; salvar entre sessões fica
para uma fase futura). Configurações v2 (Etapa 11): `volume`, com migração da v1.

## Fase 1: as 9 missões

| Trilha                | Demo                                                           | Guiada                                               | Chamado                                                         |
| --------------------- | -------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------- |
| Terminal (Estagiário) | Rita organiza backups (`pwd ls cd mkdir mv`, `*.bak`, `ajuda`) | Organizar logs em `logs/` e listar                   | Carlos (Financeiro): mover `.csv` para `relatorios/` e conferir |
| Python (Estagiário)   | `somar_notas(notas)`: def, parâmetro, lista, for, return       | `calcular_media(notas)` com lacunas (`len`, divisão) | `media_vendas(vendas)` do zero                                  |
| Rede (Júnior)         | Rita configura PC: `ip addr`, máscara, ping, gateway           | IP, máscara e gateway para pingar o servidor         | "PC-07 não acessa o servidor": diagnosticar e corrigir          |

As 6 missões de Estagiário levam à promoção; a trilha de rede exige o cargo Júnior e os dois
chamados de Estagiário.

## Etapas da Fase 1

1. Base do projeto ✅
2. Modelo de conteúdo (schemas, grafo de conceitos, balanceamento, progressão, save, stores) ✅
3. Simulador de terminal ✅
4. Simulador de rede ✅
5. Python no worker ✅
6. Mundo em primeira pessoa ✅ (feita antes da 3, a pedido)
7. Sistema de foco ✅
8. Telas + modo livre (marco jogável) ✅
9. Fluxos de estágio (demo, guiada, chamado) ✅
10. Conteúdo final, manual, promoção, E2E ✅
11. Acabamento ✅

## Acabamento (Etapa 11)

- **Desempenho:** com a tela do computador/rack aberta ou o jogo pausado, a cena 3D para de
  desenhar (`src/game/RenderOnDemand.tsx`, `frameloop="demand"`) e só redesenha quando algo pede
  (janela redimensionada, FOV mudado no menu). Medido no Chromium: 0 chamadas de desenho do
  WebGL em 3 s focado ou pausado, contra ~1.700 por segundo explorando. Ao voltar, o primeiro quadro carrega o tempo
  parado: `Player` e `FocusCamera` limitam o `delta` a 0,1 s (`MAX_FRAME_DELTA`). O `Player`
  pede quadros até a física montar, para a tela inicial mostrar a visão dos olhos.
- **Sem WebGL:** `SceneErrorBoundary` mostra o que fazer (atualizar o navegador, ligar a
  aceleração de hardware, atualizar o driver) em vez de travar em "Carregando...".
- **Sons:** gerados na hora com Web Audio (`src/ui/audio/sounds.ts`), sem arquivos: chamado
  resolvido, promoção e aviso de erro (grave e baixo, para avisar sem punir). Volume no menu de
  pausa (0 = mudo), com prévia ao soltar o controle.
- **Acessibilidade:** axe-core sem violações no menu, computador, chamados (demo, guiada com
  aviso, conclusão), manual, terminal, Python e rack. Ajustes: contraste dos itens bloqueados,
  tema do Monaco com comentários #6A9955 (o verde do vs-dark não chegava a 4,5:1), a cena 3D
  numa região nomeada e um anel de foco único (`:focus-visible`) em todos os controles.
- **Windows:** `.gitattributes` com LF. Com `core.autocrlf=true`, o checkout viraria CRLF e o
  `prettier --check` falharia no `npm run check`.

## Assets

Primitivas e modelos low-poly gratuitos (Kenney, Quaternius, CC0). Nada de propriedade
intelectual de terceiros.
