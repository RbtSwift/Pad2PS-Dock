<div align="center">

<img src="assets/pad2ps-dock.svg" alt="Pad2PS Dock" width="104" />

# Pad2PS Dock

**Dock para GNOME Shell reconstruída do zero com a arquitetura e as proporções do DDE (Deepin).**

[![Versão](https://img.shields.io/badge/vers%C3%A3o-2.0.0-F86999?style=flat-square)](https://github.com/RbtSwift/Pad2PS-Dock/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPLv3-A855F7?style=flat-square)](LICENSE)
[![Plataformas](https://img.shields.io/badge/plataformas-Linux%20%C2%B7%20GNOME%2045%2B-14141E?style=flat-square)](#-português)
[![Portal](https://img.shields.io/badge/portal-pad2ps.com.br-F472B6?style=flat-square)](https://pad2ps.com.br/dock)

[Português](#-português) · [English](#-english)

</div>

---

## 🇧🇷 Português

### O que mudou na 2.0.0

A versão 2.0.0 é uma **reconstrução completa**. Toda a base JavaScript/CSS anterior — herdada do motor
Dhruva e acumulada em 14 versões — foi descartada, porque era ela que produzia os conflitos de layout,
as bordas quebradas e os bugs recorrentes. O código novo é **GJS puro** (`gi://St`, `gi://Clutter`,
`gi://GMenu`, `gi://Shell`, `gi://Gio`, `gi://GLib`), modular e sem dívida técnica.

A referência visual e arquitetural passou a ser o **DDE (Deepin Desktop Environment)**:

| Referência | O que foi estudado e aplicado |
| --- | --- |
| [dde-dock](https://github.com/linuxdeepin/dde-dock) | Modos **Fashion** (cápsula flutuante, raio 12–18) e **Efficient** (barra contínua), tamanho de ícone 40–100px, relógio, bandeja e botão de área de trabalho. |
| [dde-launchpad](https://github.com/linuxdeepin/dde-launchpad) | Launchpad compacto: busca no topo, categorias, grade de apps e rodapé com energia/configurações; variante em tela cheia com grade translúcida. |
| [dde-launcher](https://github.com/linuxdeepin/dde-launcher) | Modo janela em duas colunas com perfil, pastas do usuário, atalhos do sistema e botões de energia. |

### Arquitetura

```text
extension/
├── extension.js              # enable()/disable() mínimos
├── prefs.js                  # janela de preferências (sidebar lateral)
├── stylesheet.css            # paleta #14141e / #f86999 e todos os componentes
├── prefs.css
├── assets/                   # logo oficial (colorida, simbólica e PNG)
├── schemas/                  # 21 chaves, todas tipadas
└── src/
    ├── core/
    │   ├── settings.js       # fachada tipada do GSettings (um só lugar)
    │   ├── lifecycle.js      # CleanupBag: sinais, timers e atores
    │   ├── catalog.js        # apps + categorias reais via GMenu
    │   └── actions.js        # energia, logout, pastas e .desktop
    ├── dock/
    │   ├── dock.js           # Fashion/Efficient, geometria, zoom, sinais
    │   ├── item.js           # ícone, indicador, menu de contexto
    │   └── modules.js        # relógio, pílula de áreas, bandeja, desktop
    ├── launcher/
    │   └── launcher.js       # Launchpad, Fullscreen e Windows 7
    └── prefs/widgets.js      # linhas Adw ligadas ao GSettings
```

### Recursos

**Dock (inspirada no `dde-dock`)**

- **Deepin Fashion:** cápsula centralizada flutuando perto da borda, cantos arredondados limpos e sombra suave.
- **Deepin Efficient:** barra de ponta a ponta com pílula de áreas de trabalho, apps, bandeja, relógio e
  botão de mostrar área de trabalho no canto.
- **Zoom suave no hover:** o slot do ícone cresce e os vizinhos acompanham com queda gradual
  (1 / 0,55 / 0,22), sem cortes.
- **Indicadores de janela aberta** (traço, ponto, linha ou nenhum) e **separador** entre apps fixados e abertos.
- **Relógio sincronizado** com `org.gnome.desktop.interface clock-format`: `24h` → `%H:%M`, `12h` → `%l:%M %p`.
- **Logo oficial** no botão do menu, com tamanho dinâmico por GSettings (aplicado em tempo real).
- Clique direito no ícone: nova janela, fechar, fixar/remover dos favoritos.

**Menu de aplicativos (inspirado no `dde-launchpad` / `dde-launcher`)**

- **Deepin Launchpad:** janela compacta com busca no topo, chips de categoria, grade de aplicativos e
  rodapé com suspender/reiniciar/desligar/sair e configurações.
- **Deepin Fullscreen:** grade translúcida em tela cheia com busca instantânea.
- **Windows 7 / Zorin:** duas colunas — categorias, busca e lista à esquerda; perfil de 260px, pastas do
  usuário, atalhos do sistema e botões circulares de energia à direita.
- **Categorias reais** lidas do `applications.menu` com `gi://GMenu` (e fallback pelos arquivos `.desktop`
  se o GMenu não estiver disponível), com botão **← Voltar**.
- **Teclado:** `↑` `↓` `←` `→` navegam, `Enter` abre, `Esc` fecha, e a busca recebe foco automaticamente.
- **Zero artefatos de borda:** o `PopupMenu.box` pai é zerado por CSS
  (`background: transparent; border: none; box-shadow: none; padding: 0`), então nunca aparece uma ponta
  quadrada atrás da superfície arredondada.

**Preferências**

- Sidebar lateral com as páginas **Dock**, **Menu de Apps**, **Relógio & Módulos** e **Sobre & Créditos**.
- O interruptor **Formato 24 horas** grava direto no GSettings do sistema — sem chave duplicada para
  dessincronizar.

### Instalação

**Pacotes e releases:** [github.com/RbtSwift/Pad2PS-Dock/releases](https://github.com/RbtSwift/Pad2PS-Dock/releases)

| Formato | Comando |
| --- | --- |
| Fedora / Nobara / openSUSE | `sudo dnf install ./pad2ps-dock-2.0.0-1.*.noarch.rpm` |
| Ubuntu / Debian / Mint | `sudo apt install ./pad2ps-dock_2.0.0_all.deb` |
| Qualquer distro (extensão) | `gnome-extensions install --force pad2ps-dock-2.0.0.zip` |

**A partir do código:**

```bash
git clone https://github.com/RbtSwift/Pad2PS-Dock.git
cd Pad2PS-Dock
./scripts/install-local.sh      # copia para ~/.local/share/gnome-shell/extensions e compila o schema
gnome-extensions prefs pad2ps-dock@rbtswift
```

No **Wayland** é preciso sair e entrar na sessão para o Shell recarregar a extensão; no **X11**, `Alt+F2` → `r`.

### Desenvolvimento

```bash
make check      # schema estrito + cobertura de chaves (tipos conferidos)
make build      # gera dist/pad2ps-dock-2.0.0.zip
make packages   # gera .zip, .rpm e .deb em dist/
make install    # instala localmente e habilita
```

Erros em tempo real: `journalctl --user -f -o cat /usr/bin/gnome-shell`.

### Créditos & licença

Distribuído sob **GPL-3.0-or-later**.

- **Pad2PS (Ravi Rosa / RbtSwift)** — código novo, identidade visual, paleta `#14141e` + `#f86999`,
  empacotamento e documentação.
- **Linux Deepin** — `dde-dock`, `dde-launcher` e `dde-launchpad` (GPL-3.0) serviram de referência visual e
  arquitetural para os modos, proporções e fluxos do menu de aplicativos. Nenhum código foi copiado.

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Dock/issues](https://github.com/RbtSwift/Pad2PS-Dock/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **Contato:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Projeto independente, sem vínculo oficial com a GNOME Foundation, a Deepin Technology ou a Microsoft.
Marcas citadas pertencem aos seus respectivos proprietários e aparecem apenas como referência de layout.

---

## 🇬🇧 English

### What changed in 2.0.0

Version 2.0.0 is a **complete rebuild**. The whole previous JavaScript/CSS base — inherited from the Dhruva
engine and accumulated over 14 releases — was thrown away, because it was the source of the layout
conflicts, broken borders and recurring bugs. The new code is **plain GJS** (`gi://St`, `gi://Clutter`,
`gi://GMenu`, `gi://Shell`, `gi://Gio`, `gi://GLib`), modular and free of technical debt.

The visual and architectural reference is now the **DDE (Deepin Desktop Environment)**:

| Reference | What was studied and applied |
| --- | --- |
| [dde-dock](https://github.com/linuxdeepin/dde-dock) | **Fashion** (floating rounded capsule, radius 12–18) and **Efficient** (continuous bar) modes, 40–100px icons, clock, tray and show-desktop button. |
| [dde-launchpad](https://github.com/linuxdeepin/dde-launchpad) | Compact launchpad: top search bar, categories, app grid and a power/settings footer; full-screen translucent grid variant. |
| [dde-launcher](https://github.com/linuxdeepin/dde-launcher) | Two-column windowed mode with profile, user folders, system shortcuts and power buttons. |

### Architecture

```text
extension/
├── extension.js              # minimal enable()/disable()
├── prefs.js                  # preferences window (left sidebar)
├── stylesheet.css            # #14141e / #f86999 palette and every component
├── prefs.css
├── assets/                   # official logo (colour, symbolic and PNG)
├── schemas/                  # 21 keys, all typed
└── src/
    ├── core/                 # settings, lifecycle, GMenu catalog, actions
    ├── dock/                 # dock, item, clock/workspace/tray modules
    ├── launcher/             # Launchpad, Fullscreen and Windows 7
    └── prefs/widgets.js      # Adw rows bound to GSettings
```

### Highlights

- **Deepin Fashion:** centred floating capsule with clean rounded corners; **Deepin Efficient:** full-width
  bar with workspace pill, tray, clock and a show-desktop button in the corner.
- **Smooth hover zoom** where the slot grows and neighbours follow with a falloff, never clipping icons.
- **Running-window indicators** (dash, dot, line or none) and a **separator** between pinned and running apps.
- **Clock synchronised** with `org.gnome.desktop.interface clock-format` (24h `%H:%M`, 12h `%l:%M %p`).
- **Three app menus:** Deepin Launchpad, Deepin Fullscreen and Windows 7 two-column, with real `applications.menu`
  categories via `gi://GMenu`, **← Back**, full keyboard navigation and automatic search focus.
- **No border artefacts:** the parent `PopupMenu.box` is fully neutralised by CSS.
- **Preferences sidebar** with Dock, Menu, Clock & Modules and About pages; the 24-hour switch writes to the
  system setting, so nothing can drift out of sync.

### Install

```bash
git clone https://github.com/RbtSwift/Pad2PS-Dock.git
cd Pad2PS-Dock
./scripts/install-local.sh
gnome-extensions prefs pad2ps-dock@rbtswift
```

On **Wayland** log out and back in; on **X11** press `Alt+F2` and type `r`.

### Build

```bash
make check      # strict schema + key coverage (types checked)
make build      # dist/pad2ps-dock-2.0.0.zip
make packages   # .zip, .rpm and .deb into dist/
```

### Credits & licence

Released under **GPL-3.0-or-later**. **Pad2PS (Ravi Rosa / RbtSwift)** wrote the new code, visual identity,
packaging and documentation. **Linux Deepin**'s `dde-dock`, `dde-launcher` and `dde-launchpad` (GPL-3.0) were
the visual and architectural reference; no code was copied.

Independent project, not affiliated with the GNOME Foundation, Deepin Technology or Microsoft.
