# Pad2PS Dock 1.0.1

Correção de compatibilidade com o **GNOME Shell 51.1** (Fedora 45 / Wayland) e primeira versão com
**suporte a multi-monitor**.

## Correções

- **GNOME Shell 51:** o Shell removeu `St.BoxLayout:vertical` (depreciado desde a versão 48). Todas as caixas
  agora usam `orientation: Clutter.Orientation.*`, com detecção automática para continuar funcionando no
  GNOME Shell 45–47, onde a propriedade `vertical` ainda é a única disponível.
- **Espaçamento:** `St.BoxLayout` não expõe `spacing` como propriedade GObject; o espaçamento passou a ser
  aplicado por CSS (`spacing: Npx`), que funciona em todas as versões suportadas.
- **Botão do painel:** o GNOME Shell 51 exige um `PanelMenu.Button` real em `addToStatusArea()`; o botão da logo
  foi migrado para essa classe, mantendo clique esquerdo (menu de aplicativos) e direito (menu rápido).
- **Chrome:** `addChrome()` não aceita mais `affectsInputRegion` no Shell 51; a dock usa apenas `affectsStruts`
  e `trackFullscreen`, compatíveis com 45–51.
- **Alinhamento:** enums migrados de `St.Align` para `Clutter.ActorAlign`, usados pelo Shell atual.
- **Visão geral:** a dock é ocultada ao abrir o overview e restaurada ao fechar, sem sobrepor o dash.

## Multi-monitor

- Nova chave **`monitor-mode`**: `primary` (padrão), `specific` e `all`.
- Nova chave **`monitor-index`** para escolher o monitor específico.
- Preferências em PT-BR/EN com seção **Multi-monitor**, incluindo seletor com nome, resolução e marcação do
  monitor principal.
- Em `all`, cada tela recebe uma dock independente, com geometria, orientação, intellihide e pré-visualizações
  próprios.
- O menu de aplicativos (Windows 7/10/11/GNOME), o menu de contexto e as pré-visualizações são posicionados no
  monitor do botão clicado — inclusive em monitores secundários com resoluções diferentes.
- O modo barra completa considera a altura do painel do GNOME apenas no monitor principal.

## Pacotes

| Arquivo | Uso |
| --- | --- |
| `pad2ps-dock-1.0.1-1.fc45.noarch.rpm` | Fedora, Nobara, openSUSE |
| `pad2ps-dock_1.0.1_all.deb` | Ubuntu, Debian, Mint |
| `pad2ps-dock-1.0.1.zip` | Extensão para qualquer distro com GNOME Shell 45+ |

Instalação local a partir do código: `./scripts/install-local.sh` (Wayland exige sair e entrar na sessão).

---

# Pad2PS Dock 1.0.1 (English)

Compatibility fix for **GNOME Shell 51.1** (Fedora 45 / Wayland) and the first release with
**multi-monitor support**.

## Fixes

- **GNOME Shell 51:** the Shell removed `St.BoxLayout:vertical` (deprecated since 48). Every box now uses
  `orientation: Clutter.Orientation.*`, with automatic detection so GNOME Shell 45–47 still works through the
  legacy `vertical` property.
- **Spacing:** `St.BoxLayout` does not expose `spacing` as a GObject property; spacing is now applied through
  CSS (`spacing: Npx`), supported across the whole range.
- **Panel button:** GNOME Shell 51 requires a real `PanelMenu.Button` in `addToStatusArea()`; the logo button was
  migrated to that class, keeping left click (applications menu) and right click (quick menu).
- **Chrome:** `addChrome()` no longer accepts `affectsInputRegion` on Shell 51; the dock passes only
  `affectsStruts` and `trackFullscreen`, valid on 45–51.
- **Alignment:** enums moved from `St.Align` to `Clutter.ActorAlign`, as used by the current Shell.
- **Overview:** the dock hides while the overview is open and returns afterwards, without overlapping the dash.

## Multi-monitor

- New **`monitor-mode`** key: `primary` (default), `specific` and `all`.
- New **`monitor-index`** key to select the specific monitor.
- PT-BR/EN preferences with a **Multi-monitor** section, including a selector showing name, resolution and the
  primary marker.
- In `all`, every screen gets an independent dock with its own geometry, orientation, intellihide and previews.
- The applications menu (Windows 7/10/11/GNOME), context menus and previews are positioned on the monitor of the
  clicked button, including secondary screens with different resolutions.
- Full-bar mode accounts for the GNOME panel height only on the primary monitor.

## Packages

| File | Use |
| --- | --- |
| `pad2ps-dock-1.0.1-1.fc45.noarch.rpm` | Fedora, Nobara, openSUSE |
| `pad2ps-dock_1.0.1_all.deb` | Ubuntu, Debian, Mint |
| `pad2ps-dock-1.0.1.zip` | Extension for any distro with GNOME Shell 45+ |

Local source install: `./scripts/install-local.sh` (Wayland requires logging out and back in).

---

# Pad2PS Dock 1.0.0

Primeira versão pública do dock modular do ecossistema **Pad2PS** para GNOME Shell 45 a 51, em Wayland e X11.

## Destaques

- **Logo oficial no painel:** botão com a logo do Pad2PS Dock (colorida ou simbólica), clique esquerdo para o
  menu de aplicativos e clique direito para o menu rápido do ecossistema.
- **Modos Flutuante e Barra Completa** com troca instantânea, cantos arredondados, fundo translúcido, relógio,
  controles rápidos, alinhamento centralizado ou à esquerda e posição em qualquer borda.
- **Quatro presets de menu:** Windows 7, Windows 10, Windows 11 e GNOME/iOS (gaveta paginada com pastas
  automáticas por categoria).
- **Reversal Icon Theme:** ícones resolvidos pelo tema ativo, atualização em `changed::icon-theme` sem reiniciar
  o Shell e enquadramento circular opcional para aplicativos sem ícone próprio.
- **Intellihide**, agrupamento de janelas, contagem de janelas nos indicadores e pré-visualizações ao vivo.
- **Preferências GTK4/Libadwaita** com cores, opacidade, raio, tamanho, espaçamento, margem, comportamento e
  idioma (PT-BR / EN), aplicados em tempo real.

---

# Pad2PS Dock 1.0.0 (English)

First public release of the **Pad2PS** modular dock for GNOME Shell 45 to 51, on Wayland and X11.

## Highlights

- **Official logo in the panel:** Pad2PS Dock logo button (full colour or symbolic), left click for the
  applications menu, right click for the ecosystem quick menu.
- **Floating and Full Bar modes** switched instantly, with rounded corners, translucent background, clock,
  quick settings, centred or start alignment and any screen edge.
- **Four menu presets:** Windows 7, Windows 10, Windows 11 and GNOME/iOS (paginated drawer with automatic
  category folders).
- **Reversal Icon Theme:** icons resolved through the active theme, refreshed on `changed::icon-theme` with no
  Shell restart, plus optional circular framing for apps without a dedicated icon.
- **Intellihide**, window grouping, window counts on indicators and live previews.
- **GTK4/Libadwaita preferences** for colours, opacity, radius, size, spacing, margin, behaviour and language
  (PT-BR / EN), applied live.
