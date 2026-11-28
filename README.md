# Pad2PS Dock 3.0.1 — Deepin Edition

![Versão](https://img.shields.io/badge/vers%C3%A3o-3.0.1-0081ff)
![GNOME Shell](https://img.shields.io/badge/GNOME_Shell-45--51-4a86cf)
![Licença](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0--or--later-green)

Porta fiel do **Deepin Desktop Environment (DDE)** para o **GNOME Shell 51**
(Fedora 45 / Wayland), escrita em GJS puro e sem dependências externas.

A 3.0.0 é uma reconstrução completa: o código, os estilos e o schema anteriores
foram descartados e a arquitetura foi refeita a partir dos repositórios oficiais
do Deepin — sem paletas customizadas, mantendo apenas o vidro translúcido,
as proporções e as cores nativas do DDE.

## O que é porta de quê

| Módulo | Origem oficial | O que foi portado |
| --- | --- | --- |
| Dock | [`dde-dock`](https://github.com/linuxdeepin/dde-dock) | Modos *Fashion* e *Efficient*, posições, multi-monitor, bandeja, relógio, área de trabalho e ocultação |
| Menu de apps | [`dde-launcher`](https://github.com/linuxdeepin/dde-launcher), [`dde-launchpad`](https://github.com/linuxdeepin/dde-launchpad) | Tela cheia com grade/categorias e janela compacta 640×500 (grade 5×3) |
| Monitor | [`deepin-system-monitor`](https://github.com/linuxdeepin/deepin-system-monitor) | CPU/RAM na dock e popover de processos |
| Busca | [`dde-grand-search`](https://github.com/linuxdeepin/dde-grand-search) | Busca agrupada por seções |
| Energia | [`dde-session-ui`](https://github.com/linuxdeepin/dde-session-ui) | Overlay de sessão com cinco ações |
| Clipboard | [`dde-clipboard`](https://github.com/linuxdeepin/dde-clipboard) | Histórico visual com fixar, copiar e limpar |
| Quick Look | [`dde-file-manager`](https://github.com/linuxdeepin/dde-file-manager) | Pré-visualização de recentes |
| Calendário | [`dde-calendar`](https://github.com/linuxdeepin/dde-calendar) | Popover mensal no relógio |
| Rede/volume | [`dde-network-core`](https://github.com/linuxdeepin/dde-network-core) | Toggles rápidos na bandeja |

## Arquitetura

```text
extension/
├── extension.js                  # Extension: cria/destrói o DockManager
├── prefs.js                      # Adw.PreferencesWindow (4 páginas)
├── prefs.css
├── stylesheet.css                # vidro Deepin claro/escuro + launcher + overlay
├── metadata.json                 # 3.0.1 (20)
├── assets/                       # ícones da extensão
├── schemas/                      # 31 chaves GSettings
└── src/
    ├── core/
    │   ├── settings.js           # getSettings() nativo + fallback schemas/
    │   ├── theme.js              # claro/escuro nativo do Deepin
    │   ├── catalog.js            # GMenu applications.menu + recentes
    │   ├── search.js             # Grand Search + avaliador aritmético
    │   ├── preview.js            # Quick Look (dde-file-manager)
    │   └── actions.js            # apps, arquivos, lixeira, logind
    ├── dock/
    │   ├── manager.js            # docks por monitor, painel do GNOME
    │   ├── dock.js               # Fashion/Efficient + ancoragem na borda
    │   ├── appItem.js            # ícone, indicador, menu, DND
    │   ├── indicators.js         # teclado, bateria, notificações, lixeira, toggles
    │   ├── systemMonitor.js      # CPU/RAM + processos
    │   ├── clipboard.js          # histórico da área de transferência
    │   ├── clock.js              # relógio + calendário
    │   ├── intellihide.js        # Sempre / Inteligente / Auto-ocultar
    │   ├── powerOverlay.js       # overlay de sessão
    │   └── metrics.js            # /proc assíncrono
    ├── launcher/
    │   └── launcher.js           # tela cheia + janela compacta + busca
    └── prefs/
        └── widgets.js            # ComboRow / SwitchRow / SpinRow ligados ao schema
```

### Posicionamento (regra de ouro)

Cada dock é registrada com `Main.layoutManager.addChrome(actor, {affectsStruts, trackFullscreen})`
e a posição é **calculada explicitamente** após cada mudança de tamanho:

- `notify::width` e `notify::height` do ator;
- reconstrução dos módulos;
- `monitors-changed` do `LayoutManager`;
- mudança de modo/posição nas preferências.

Coordenadas usadas:

| Modo | Tamanho | Posição |
| --- | --- | --- |
| Fashion | cápsula com `border-radius: 18px` e espessura `ícone + 16px` | centralizada na borda, margem de `10px` |
| Efficient | barra contínua, `40px` de espessura | de ponta a ponta, encostada na borda (`border-radius: 0`) |

A dock nunca nasce no centro da tela: a posição é derivada do retângulo do monitor
(`monitor.x/y/width/height`) e limitada a ele.

## Recursos

- **Dock DDE**: Fashion flutuante ou Efficient, quatro bordas, `Sempre visível`,
  `Ocultação inteligente` (só esconde quando uma janela cobre a dock) e `Auto-ocultar`.
- **Multi-monitor**: apenas o monitor principal ou uma instância por monitor.
- **Barra do GNOME** oculta por padrão (restaurada no `disable()`).
- **Launcher**: grade paginada com 7×4 por padrão (`DEFAULT_COLUMNS = 7` no
  dde-launcher), categorias vindas do `GMenu`, tela cheia ou janela 640×500.
- **Grand Search**: Aplicativos, Arquivos recentes, Configurações, Cálculo e Web.
- **Quick Look**: imagem, trecho de texto, metadados, *Abrir* e *Abrir Pasta*.
- **Monitor**: CPU/RAM de `/proc` (assíncrono), barras, load average e até 6 processos
  com botão de encerrar.
- **Plugins**: clipboard, multitarefa, teclado (`mru-sources`), bateria (UPower),
  notificações, lixeira, relógio 24h com calendário, energia, área de trabalho e
  toggles de rede/volume.
- **Visual**: `rgba(242, 244, 248, 0.78)` no claro, `rgba(30, 33, 40, 0.78)` no escuro,
  borda `1px rgba(255, 255, 255, 0.30)`, sombra `0 8px 24px rgba(0,0,0,.28)` e acento Deepin `#0081ff`.

## Instalação

```bash
./scripts/install-local.sh          # compila o schema, instala e habilita
gnome-extensions prefs pad2ps-dock@rbtswift
```

No Wayland é necessário sair e entrar da sessão para o Shell carregar a nova versão.

## Empacotamento

```bash
make check        # glib-compile-schemas --strict + cobertura das preferências
make packages     # zip, rpm e deb em dist/
```

O zip inclui `src/`, `schemas/gschemas.compiled`, `assets/` e `prefs.css`.

## Compatibilidade

- GNOME Shell **45–51** (validado em 51.1 / Fedora 45).
- Somente `orientation: Clutter.Orientation.VERTICAL|HORIZONTAL` (a propriedade
  `vertical` foi removida no Shell 51).
- `add_child` / `remove_child` / `remove_all_children` (nada de `add_actor`).
- `this.getSettings()` nativo, com fallback para `schemas/` local.

## Licença

GPL-3.0-or-later. As referências do Deepin pertencem à UnionTech e são GPL-3.0.
