# Pad2PS Dock

Fork unificado das duas extensões oficiais que compõem o desktop do **Zorin OS**, para
**GNOME Shell 46–51** (Fedora 45 / Wayland):

| Projeto | O que fornece | Código |
| --- | --- | --- |
| [Dash to Panel](https://github.com/home-sweet-gnome/dash-to-panel) | Barra de tarefas: monitores, ícones agrupados/separados, bandeja, relógio, Mostrar Área de Trabalho, ocultação inteligente | `extension/src/panel/` |
| [ArcMenu](https://gitlab.com/arcmenu/ArcMenu) | Menu Iniciar: layouts nativos, `GMenu.Tree`, busca, favoritos, pastas, botões de energia | `extension/src/menu/` |

Não é uma reimplementação visual: os arquivos reais dos dois projetos foram portados e
passaram a rodar sob **um único ciclo de vida** (`extension.js` / `prefs.js`), com o botão
do menu inserido **dentro da barra do Dash to Panel** — não existem dois painéis.

## Arquitetura

```
extension/
├── extension.js              ciclo de vida único (painel + menu)
├── prefs.js                  janela única de preferências
├── stylesheet.css            CSS real do Dash to Panel + ArcMenu
├── metadata.json             UUID pad2ps-dock@rbtswift, schema raiz
├── assets/                   logos oficiais do Pad2PS Dock
├── ui/                       diálogos .ui reais das preferências do Dash to Panel
├── data/                     ícones do ArcMenu + resources.gresource
├── schemas/
│   └── org.gnome.shell.extensions.pad2ps-dock.gschema.xml
└── src/
    ├── core/schemas.js       ids dos três schemas unificados
    ├── panel/                Dash to Panel (panel, taskbar, appIcons, intellihide, ...)
    └── menu/                 ArcMenu (menuButton, menulayouts/, settings/, searchProviders/)
```

### Integração barra ↔ menu

- `extension.js` cria o `PanelManager` do Dash to Panel e publica `global.pad2psDock`
  (`panelSettings`, `menuSettings`, `panels`).
- `src/menu/menuSubsystem.js` é o antigo `extension.js` do ArcMenu adaptado: pega os painéis
  de `global.pad2psDock.panels` e cria um `MenuController` por painel.
- O botão do ArcMenu entra na barra via `panel.addToStatusArea('ArcMenu', ...)`, à esquerda
  por padrão (`position-in-panel = Left`).
- `src/panel/extension.js` é uma ponte que reexporta as bindings vivas do ciclo de vida
  unificado para o código do Dash to Panel, que continua importando `./extension.js`.

### Schemas unificados

| Schema | Conteúdo |
| --- | --- |
| `org.gnome.shell.extensions.pad2ps-dock` | identidade/versão da extensão |
| `org.gnome.shell.extensions.pad2ps-dock.panel` | todas as chaves do Dash to Panel (247) |
| `org.gnome.shell.extensions.pad2ps-dock.menu` | todas as chaves do ArcMenu (148) |

## Padrões iniciais (estilo Zorin OS)

- Barra **inferior de 48px**, ícones de aplicativos com indicadores limpos de janela aberta.
- Bandeja do sistema, relógio `HH:mm` + data e botão fino de **Mostrar Área de Trabalho**
  no canto direito extremo.
- Menu no preset **Redmond** (duas colunas, categorias e busca à esquerda, pastas do usuário,
  Configurações e energia à direita). Nas preferências é possível trocar para **Eleven**
  (Windows 11), **Windows** (Windows 10) ou qualquer outro layout nativo do ArcMenu.
- Ícone do botão Iniciar: logo oficial do Pad2PS Dock
  (`resource:///org/gnome/shell/extensions/pad2ps-dock/icons/pad2ps-dock.svg`), trocável
  na aba do botão.

## Preferências

```bash
gnome-extensions prefs pad2ps-dock@rbtswift
```

Uma única `Adw.PreferencesWindow` com:

- **Menu** — exibição no painel, layout, tema, busca, atalhos (páginas reais do ArcMenu).
- **Menu Button** — aparência, texto, ícone e tamanho do botão Iniciar.
- **Taskbar · Position / Style / Behavior / Actions / Fine Tuning** — páginas reais do
  Dash to Panel (posição, tamanho, monitores, estilo dos ícones, ocultação).
- **About & Credits** — logo oficial do Pad2PS Dock e créditos aos dois projetos.

## Instalação

```bash
./scripts/install-local.sh     # compila schemas + resources e instala em ~/.local/share
```

Wayland: saia e entre na sessão (o Shell não recarrega extensões em tempo de execução).

## Pacotes

```bash
make packages                  # dist/*.zip, .rpm e .deb
make check                     # schemas, imports ESM e sintaxe dos 84 módulos
```

## Créditos e licença

- **Dash to Panel** — © 2016 Jason DeRose (jderose9) e Charles Gagnon (charlesg99),
  GPL-2.0-or-later.
- **ArcMenu** — © ArcMenu contributors, GPL-2.0-or-later.
- **Pad2PS Dock** — modificações e integração © Pad2PS (Ravi Rosa),
  GPL-3.0-or-later (ver `LICENSE`).
