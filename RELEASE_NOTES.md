# Pad2PS Dock 2.1.1

Correção de compatibilidade com o GNOME Shell 48–51.

## Crash corrigido
- `Error: No property vertical on StBoxLayout` — a propriedade `vertical` dos widgets St foi
  depreciada no GNOME Shell 48 e removida no 51. As 17 ocorrências no projeto passaram a usar
  `orientation: Clutter.Orientation.VERTICAL` (e `Clutter.Orientation.HORIZONTAL` onde havia
  `vertical: false`), com `import Clutter from 'gi://Clutter'` em todos os arquivos afetados:
  `src/launcher/launcher.js` (9), `src/dock/systemMonitor.js` (4), `src/dock/powerOverlay.js` (2),
  `src/dock/modules.js` (1) e `src/dock/item.js` (1).

## Varredura preventiva (GNOME 51)
- Nenhum uso de `add_actor`, `remove_actor` ou `destroy_all_children`; o projeto já usa
  `add_child` / `remove_child` e destrói filhos iterando `get_first_child()`.
- `Main.panel.statusArea`, `Main.messageTray` e `PopupMenu` são acessados com optional chaining e
  `try/catch`, então continuam funcionando quando o Shell muda a estrutura interna.

## Validação em sessão aninhada
- `gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800` (GNOME Shell 51.1) com a
  extensão instalada: estado **ACTIVE**, `version-name` 2.1.1, nenhum `JS ERROR`.
- Segunda execução com todos os módulos opcionais ligados (monitor do sistema, layout de teclado,
  notificações, lixeira e intellihide em `autohide`): também **ACTIVE**, zero erros de runtime.

# Pad2PS Dock 2.1.0

Correção do crash de carregamento e integração dos módulos inspirados no Deepin,
todos dentro da própria dock — sem aplicativos separados.

## Correção crítica
- `DockSettings` deixa de instanciar `Gio.Settings` pelo `schema_id` e passa a usar
  `Extension#getSettings()` / `ExtensionPreferences#getSettings()`. O fallback abre
  `schemas/gschemas.compiled` com `Gio.SettingsSchemaSource.new_from_directory`
  apontando para a pasta da extensão via `import.meta.url`, eliminando o
  `GSettings schema org.gnome.shell.extensions.pad2ps-dock not found`.
- `scripts/install-local.sh` sempre roda `glib-compile-schemas --strict`, copia o
  `gschemas.compiled` para a pasta instalada e valida com
  `gsettings --schemadir … list-keys` (33 chaves).

## Monitor de sistema embutido (deepin-system-monitor)
- Indicador compacto opcional com CPU e RAM em tempo real.
- Leitura assíncrona de `/proc/stat`, `/proc/meminfo` e `/proc/net/dev`: o Shell
  nunca bloqueia esperando o disco.
- Popover com barras de CPU, memória e rede e os processos mais ativos, com botão
  de encerrar (SIGTERM, apenas processos do próprio usuário).

## Busca unificada estilo Grand Search (dde-grand-search)
- Seções: Aplicativos, Arquivos recentes (`~/.local/share/recently-used.xbel`),
  Configurações (painéis do gnome-control-center), Cálculo rápido e Web.
- Calculadora com descida recursiva (sem `eval`), resultado copiado ao ativar.
- Cada seção pode ser desligada nas preferências.

## Overlay de energia (dde-session-ui)
- Modal translúcido com botões circulares que acendem em `#f86999` no hover e no
  foco de teclado: Desligar, Reiniciar, Suspender, Bloquear e Sair.
- `Esc` fecha, `←`/`→` navegam, `Enter` executa; clique fora também fecha.

## Módulos rápidos da dock (dde-dock)
- **Intellihide:** sempre visível, ocultação inteligente (some quando a janela em
  foco cobre a dock) e auto-ocultar (reaparece na borda inferior).
- **Layout de teclado:** lê `org.gnome.desktop.input-sources`, alterna no clique e
  reescreve `mru-sources` (a chave `current` está depreciada e é ignorada).
- **Bateria:** percentual e estado via UPower; some sozinha sem bateria.
- **Notificações:** contador das notificações pendentes da bandeja.
- **Lixeira:** contagem de itens, clique abre e botão direito esvazia.
- **Relógio:** reativo ao formato do sistema e abre o calendário do GNOME.

## Preferências
- A página "Relógio & Módulos" virou **Painel & Módulos**, com grupos para monitor,
  indicadores rápidos, ocultação inteligente e busca unificada.

# Pad2PS Dock 2.0.0

Reconstrução completa. A base JS/CSS herdada do motor Dhruva foi descartada e a
extensão foi reescrita do zero em GJS puro, seguindo a arquitetura e as
proporções do DDE (Deepin): dde-dock, dde-launcher e dde-launchpad.

## Dock (inspirada no dde-dock)
- **Deepin Fashion:** cápsula flutuante centralizada, cantos arredondados
  (14px por padrão), margem de 10px da borda e sombra suave.
- **Deepin Efficient:** barra contínua de ponta a ponta, com pílula de áreas de
  trabalho, bandeja, relógio e botão de mostrar área de trabalho no canto.
- Zoom suave no hover: o slot cresce e os vizinhos acompanham com queda
  gradual (1 / 0,55 / 0,22), sem cortar ícones.
- Indicadores de janela aberta (traço, ponto, linha ou nenhum) e separador
  entre apps fixados e abertos.
- Relógio lido de `org.gnome.desktop.interface clock-format` — 24h usa `%H:%M`,
  12h usa `%l:%M %p` — atualizado em tempo real quando o formato muda.
- Botão do menu com a logo oficial e tamanho dinâmico por GSettings.
- Clique direito no ícone: nova janela, fechar e fixar/remover dos favoritos.

## Menu de aplicativos (dde-launchpad / dde-launcher)
- **Deepin Launchpad:** janela compacta com busca no topo, categorias, grade de
  apps e rodapé com energia e configurações.
- **Deepin Fullscreen:** grade translúcida em tela cheia com busca instantânea.
- **Windows 7 / Zorin:** duas colunas, com perfil de 260px, pastas do usuário,
  atalhos do sistema e botões circulares de energia.
- Categorias lidas de verdade do `applications.menu` via `gi://GMenu`, com
  botão **← Voltar**, navegação por teclado (↑ ↓ ← →, Enter, Esc) e foco
  automático na busca ao abrir.
- `PopupMenu.box` zerado por CSS (`background`, `border`, `box-shadow`,
  `padding`): nenhuma ponta quadrada atrás da superfície arredondada.

## Preferências
- Sidebar lateral reciclada da versão anterior, agora com as páginas Dock,
  Menu de Apps, Relógio & Módulos e Sobre & Créditos.
- O interruptor "Formato 24 horas" grava direto no GSettings do sistema, sem
  chave duplicada para dessincronizar.

## Interno
- Base 100% nova: `extension.js` mínimo, `src/core` (settings, lifecycle,
  catálogo, ações), `src/dock`, `src/launcher` e `src/prefs`.
- `enable()`/`disable()` passam por um `CleanupBag`: nenhum sinal, timer ou ator
  sobrevive ao desligamento.
- Schema reduzido de 177 para 21 chaves, todas tipadas em um único lugar.

# Pad2PS Dock 1.1.9

Três defeitos reais, encontrados lendo os repositórios de referência inteiros em
vez de comparar só as funções do menu.

## Prévia das janelas ao passar o ponteiro

- `show-apps-preview` ("Prévia ao passar o ponteiro") só ligava tooltips: nunca
  mostrou miniatura nenhuma. Agora o ponteiro sobre um ícone da dock abre, depois
  de 420 ms, um cartão com a **miniatura ao vivo** de cada janela do app, o nome
  e a contagem — o mesmo `show-window-previews` do Zorin Taskbar.
- Clique na miniatura ativa a janela; **botão do meio** fecha a janela; o cartão
  fecha ao sair com o ponteiro e nunca rouba o foco do teclado nem pausa o zoom.
- A opção de menu do 1.1.8 (**Ver prévias das N janelas abertas**) continua no
  menu de contexto do Iniciar.

## Relógio em 24 h

- O controle "Formato 24 horas" estava ligado à chave **booleana**
  `use-24h-clock` com `get_string`/`set_string`: o GLib recusava a escrita e o
  valor nunca mudava. Agora o switch grava `clock-format` em
  `org.gnome.desktop.interface` (fonte real do painel) e espelha o booleano, com
  o relógio da dock reagindo na hora.

## Letras A-Z legíveis

- Os separadores alfabéticos estavam em 8,25–12 **px** e sumiam como pontinhos.
  Agora são 9,5–10,5 pt em negrito, com espaçamento de letra, filete separador
  entre as seções e trilha A-Z mais larga — na lista "Todos os apps", no
  Windows 7 e no Windows 10.

# Pad2PS Dock 1.1.8

Fecha o que faltava no menu de contexto: prévia das janelas dos apps abertos,
no espírito do `show-window-previews` do Zorin Taskbar.

## Prévia dos apps abertos

- Qualquer app com janelas abertas ganhou **Ver prévias das N janelas abertas**
  no menu de contexto (Windows 7/10/11, GNOME e busca). Um clique abre um
  painel com a **miniatura ao vivo** de cada janela, o título e a contagem.
- Clique na miniatura ativa a janela e fecha o menu; **botão do meio** fecha a
  janela (como no WindowPreview do Zorin Taskbar); `Esc` ou clique fora volta
  ao menu; com três ou mais janelas a fileira rola na horizontal.
- As miniaturas usam `Clutter.Clone` do ator do compositor e caem para um
  cartão vazio quando a janela não tem ator (minimizada durante a animação),
  então nunca aparece imagem quebrada.

# Pad2PS Dock 1.1.7

Revisão de estabilidade feita sobre ArcMenu, Gnomenu, Andromeda, Dash to Panel
e Dash to Dock: navegação por teclado em todos os presets, categorias lidas do
`applications.menu` com fallback, menu de contexto completo e o perfil de volta
na rail do Windows 10.

## Menu de apps

- **Setas em todos os presets**: o Windows 11, a busca e o *Todos os apps* não
  tinham navegação por setas — só o Windows 7/10 tratava as teclas. Agora
  `←`/`→`/`↑`/`↓` andam pelo foco da view ativa e, com o menu recém-aberto,
  `↓`/`→` já entram no primeiro item. `Enter` abre e `Esc` fecha (com `Esc`
  limpando antes a busca e os popups de pasta/contexto).
- **Foco automático com `global.stage.set_key_focus`**: a busca (Windows 11,
  GNOME) e o campo do painel (Windows 7/10) recebem o foco assim que o menu
  abre, inclusive quando o ator só fica mapeado no primeiro idle.
- **Menu de contexto completo**: clicar com o botão direito em qualquer app
  abre **Abrir**, **Nova janela**, as ações do desktop file, a opção de GPU,
  **Fixar/Desafixar no Iniciar**, **Fixar/Desafixar na dock** e, quando o GNOME
  Software está instalado, **Ver detalhes na loja** (`gnome-software
  --details=<id>`), como o *App Details* do ArcMenu.
- **Categorias infalíveis**: a leitura via `GMenu.Tree` agora casa o id do menu
  **e** o nome traduzido do diretório (`Accessories`/`Acessórios`), ignora
  diretórios `NoDisplay`, descarta apps com `should_show()` falso e, quando o
  índice do Shell está desatualizado, monta o `Shell.App` a partir do
  `Gio.AppInfo` da entrada — o mesmo fallback do `_loadCategory` do ArcMenu.
- **Cache com prazo e sem vazamento**: a árvore é recarregada a cada 60 s (app
  instalado aparece sem reiniciar a sessão) e é solta em `StartMenu.destroy()`,
  então o `disable()` não deixa `GMenu.Tree` viva.

## Windows 10

- A rail ganhou a **foto da conta** acima de Configurações/Energia, como no
  menu do Windows 10; clicar abre Configurações, **Aparência Pad2PS**,
  Bloquear e Sair.

## Blindagem de ciclo de vida

- Auditoria de `connect()`, `GLib.timeout_add()` e atores de `enable()`:
  `StartMenu`, `HomeView`, `PresetHomeView` e o overlay continuam destruindo
  timers (`TimeoutTracker`), sinais (`connectObject`/`disconnectObject`) e
  atores no `disable()`; o único estado global que sobrava — o cache da
  `GMenu.Tree` — passou a ser liberado explicitamente.

# Pad2PS Dock 1.1.6

Refaz o menu Windows 7 em cima da arquitetura do ArcMenu e deixa a categoria
de cada app editável.

## Categorias por app (Windows 7)

- Botão direito num app → **Categoria no menu** abre as oito categorias com um
  ✓ na atual. A escolha fica em `win7-app-categories` (app → categoria) e manda
  mais que o desktop file: o app aparece só na categoria escolhida.
  **Categoria automática** desfaz a escolha.
- Preferências → Menu ganhou a seção **Categorias do menu Windows 7**, que
  mostra quantos apps estão classificados à mão e restaura tudo de uma vez.

## O que veio do ArcMenu

- **Tooltip de nome cortado**: linha do Windows 7/10 e célula do GNOME agora
  mostram o nome completo num balão quando o texto foi truncado pela
  reticência — mesma ideia do `Tooltip` do ArcMenu, que consulta
  `label.get_layout().is_ellipsized()` antes de aparecer.
- **Área de fixados no Windows 7**: os apps (e pastas) fixados no Iniciar
  aparecem no topo do painel esquerdo, como no menu do Windows 7 e no layout
  Redmond do ArcMenu. Some ao entrar numa categoria, em Todos os Apps e
  enquanto se pesquisa; reage a fixar/desafixar na hora.
- **Opções de sessão completas**: o Win7 ganhou o botão **⋯** ao lado dos quatro
  atalhos de energia, abrindo trocar de usuário, suspender, hibernar, sair,
  bloquear, reiniciar e desligar — o mesmo conjunto do `PowerOptionsBox` do
  ArcMenu, sem espremer a fileira de ícones.

## Menu Windows 7

- A superfície arredondada única pinta fundo, borda e sombra (como o
  `.arcmenu-menu`); os dois painéis viraram tintas translúcidas por cima dela,
  então não aparecem mais cantos quadrados nem o fundo da dock na borda.
- As colunas perderam largura e altura fixas: o painel esquerdo fica com o
  espaço restante e a altura acompanha a área do menu, sem cortar o rodapé em
  telas baixas.
- O campo de busca do painel recebe o foco ao abrir o menu (antes o foco ia
  para a busca oculta do topo e digitar não fazia nada). As setas navegam pela
  lista, **Enter** abre o primeiro resultado, **Esc** limpa a busca e digitar
  com uma linha focada volta para o campo, como no ArcMenu.
- Clique direito numa linha abre o menu do aplicativo (abrir, nova janela,
  fixar na dock…).
- Lista de categorias e coluna de atalhos agora rolam, e o cabeçalho de letra
  ficou limpo, sem o ícone de pasta que desalinhava as linhas.
- As categorias voltaram a listar apps: `Shell.App` não tem `get_categories()`
  (isso vem do desktop file), e a exceção esvaziava o painel antes do **Voltar**
  ser criado. O botão de voltar entra antes da lista e a resolução da categoria
  tem fallback, então uma falha não deixa mais o menu vazio.
- O botão **Todos os Apps** troca ícone e rótulo para **← Voltar** e some
  enquanto há uma pesquisa ativa.

# Pad2PS Dock 1.1.5

Fecha as pendências do menu Windows 7, do relógio e do botão de aplicativos.

## Menu Windows 7 / Zorin

- As categorias agora listam os aplicativos reais: o clique troca a lista de
  categorias pela lista rolável de apps daquela categoria, com **← Voltar** no
  topo. A classificação usa as categorias do desktop file e também a árvore
  `applications.menu` via `gi://GMenu` (como o ArcMenu), então apps Flatpak sem
  `Categories` deixam de ficar de fora.
- Some as pontas quadradas atrás dos cantos arredondados: o `PopupMenu.box`
  fica transparente, sem borda, sem sombra e sem padding, e a superfície
  arredondada única desenha a borda de 1 px com raio de 16 px.
- Coluna direita de 240 → **260 px** (menu de 600 × 530), com o subtítulo
  **Pad2PS OS** aparecendo inteiro sob o nome do usuário.

## Relógio

- A dock passa a seguir `org.gnome.desktop.interface`
  (`clock-format` e `clock-show-seconds`) e reage a `changed::` na hora:
  `%H:%M` em 24h e `%l:%M %p` em 12h, com segundos quando ligados.

## Barra e botão de aplicativos

- O rótulo **"Aplicativos"** ao lado dos espaços de trabalho fica oculto por
  padrão, com um novo interruptor em **Painel & Módulos**.
- O controle **Tamanho do ícone** (Menu de Apps) vale para a logo padrão, para
  o ícone personalizado e para a grade clássica, e redimensiona o ícone da dock
  em tempo real ao arrastar o slider.

## Identidade visual

- `assets/pad2ps-dock.png` e `extension/icons/pad2ps-dock.png` atualizados com
  os arquivos oficiais, e os pacotes rpm/deb/zip instalam os SVGs novos.

# Pad2PS Dock 1.1.4

Fecha a aplicação da identidade visual: a página **Sobre** (preferências da extensão)
passa a exibir o logo oficial do Pad2PS Dock no lugar do símbolo antigo de quatro blocos.

# Pad2PS Dock 1.1.3

O menu **Windows 7** foi refeito do zero para seguir a arquitetura do menu do
Zorin OS, e a extensão passa a usar a identidade visual oficial do ecossistema.

## Menu Windows 7 no estilo Zorin OS (580 × 530)

- **Coluna esquerda de 340 px** (`#1b1b26`, padding 14 px) com a lista de
  categorias: Acessórios, Gráficos, Internet, Jogos, Multimídia, Escritório,
  Sistema e Utilitários — linhas de 42 px, raio 10 px, ícone de 24 px, nome em
  13,5 px e seta discreta à direita. Clicar em uma categoria troca **somente**
  a lista interna pelos apps daquela categoria, com "← Voltar às categorias"
  no topo.
- **Divisor de 1 px** e o botão **"Todos os Apps"** (42 px, raio 10 px) com a
  seta em magenta `#f86999`, abrindo a lista alfabética rolável dentro da
  própria coluna, virando "← Voltar".
- **Busca no rodapé esquerdo** (40 px, raio 10 px) com lupa e o placeholder
  "Digite para pesquisar...", filtrando sem mexer na coluna direita.
- **Coluna direita de 240 px** (`#13131c`, borda esquerda de 1 px, padding
  16 px): avatar circular de 40 px com o nome do usuário, as sete pastas
  pessoais (Pasta pessoal, Área de trabalho, Documentos, Downloads, Músicas,
  Imagens, Vídeos), as ferramentas (Programas, Configurações e **Aparência
  Pad2PS**, que abre as preferências da extensão) e, no rodapé, os quatro
  botões circulares de 36 px — sair, bloquear, reiniciar e desligar — que
  ficam em magenta no hover.
- A superfície mede exatamente 580 × 530 com raio 16 px e as colunas ocupam a
  altura inteira, sem faixa sobrando nem corte pelo `clip_to_allocation`.

## Identidade visual

- Ícones, logo da barra, logo simbólico e pacote passam a usar os arquivos
  oficiais do Pad2PS Dock (`assets/logo.svg`, `logo-symbolic.svg`,
  `logo-mono.svg`, `logo-512.png`).
- Novas traduções para as categorias, para o botão "Todos os Apps" e para os
  atalhos do menu ("Voltar às categorias", "Sair da sessão", "Bloquear tela",
  "Digite para pesquisar...").

## Instalação

```bash
./scripts/install-local.sh
```

O instalador compila os schemas e os catálogos `.mo` (`pt_BR` e `en`).
No Wayland é preciso sair da sessão e entrar novamente para o Shell carregar o
código novo.
