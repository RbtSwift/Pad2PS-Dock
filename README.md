<div align="center">

<img src="https://www.pad2ps.com.br/logos/dock.svg" alt="Pad2PS Dock" width="104" />

# Pad2PS Dock

**Dock modular para GNOME Shell com quatro menus de aplicativos, dois modos de barra e suporte nativo ao Reversal Icon Theme.**

[![Versão](https://img.shields.io/badge/vers%C3%A3o-1.0.2-EC4899?style=flat-square)](https://github.com/RbtSwift/Pad2PS-Dock/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-A855F7?style=flat-square)](LICENSE)
[![Plataformas](https://img.shields.io/badge/plataformas-Linux%20%C2%B7%20GNOME%2045%2B-121218?style=flat-square)](#-português)
[![Portal](https://img.shields.io/badge/portal-pad2ps.com.br-F472B6?style=flat-square)](https://pad2ps.com.br/dock)

[Português](#-português) · [English](#-english)

</div>

---

## 🇧🇷 Português

### Visão geral & ecossistema Pad2PS

O **Pad2PS Dock** é a camada de ambiente do ecossistema **Pad2PS**: um dock completo para GNOME Shell
(Wayland e X11) que substitui a barra de favoritos e o menu de aplicativos por uma experiência modular,
consistente e traduzida para português e inglês.

Ele faz parte da suíte gratuita e open-source **Pad2PS**, junto de:

- **[Pad2PS Controller](https://github.com/RbtSwift/Pad2PS-Controller)** — testador e tradutor visual de controles.
- **[Pad2PS Launcher](https://github.com/RbtSwift/Pad2PS-Launcher)** — central de jogos estilo console.
- **[Pad2PS Connect](https://github.com/RbtSwift/Pad2PS-Connect)** — integração local entre PC e Android.

Portal oficial: **[pad2ps.com.br](https://pad2ps.com.br)** · Compatível com **GNOME Shell 45, 46, 47, 48, 49, 50 e 51**.

### Principais recursos

- **Logo oficial no painel:** o botão principal usa a logo do Pad2PS Dock (colorida ou simbólica), com clique
  esquerdo para abrir o menu de aplicativos e clique direito para o menu rápido do ecossistema.
- **Dois modos de barra, troca instantânea:**
  - **Flutuante** (estilo Deepin Fashion / macOS): ilha centralizada, cantos arredondados, fundo translúcido,
    separador entre fixados e janelas abertas e realce suave ao passar o mouse.
  - **Barra completa** (estilo Windows / Deepin Efficient): ocupa 100% da borda escolhida (inferior, superior,
    esquerda ou direita), com relógio/calendário, controles rápidos e alinhamento centralizado ou à esquerda.
- **Quatro presets de menu de aplicativos, alternáveis em um clique:**
  - **Windows 7:** duas colunas com todos os aplicativos e busca à esquerda; locais, Configurações, Terminal,
    configurações do dock e botões de energia à direita.
  - **Windows 10:** lista alfabética à esquerda e grade de blocos com os aplicativos fixados à direita.
  - **Windows 11:** painel centralizado com busca, grade de fixados e seção *Recomendados*.
  - **GNOME / iOS:** gaveta translúcida paginada, com pastas automáticas por categoria (Jogos, Internet,
    Multimídia, Gráficos, Escritório, Desenvolvimento, Sistema e Utilitários).
- **Compatibilidade total com o [Reversal Icon Theme](https://github.com/yeyushengfan258/Reversal-icon-theme):**
  todos os ícones são resolvidos pelo `St.IconTheme` ativo e recarregados no evento `changed::icon-theme`,
  sem reiniciar o Shell. A opção **“Enquadrar ícones sem suporte no estilo circular”** padroniza aplicativos
  de terceiros sem ícone próprio no tema.
- **Intellihide, agrupamento e pré-visualizações:** ocultação inteligente quando uma janela cobre a dock,
  agrupamento por aplicativo, contagem de janelas no indicador e miniaturas ao vivo ao passar o mouse.
- **Multi-monitor:** exibe a dock no **monitor principal**, em um **monitor específico** ou em **todos os monitores**,
  com posicionamento e ocultação independentes por tela. Menus, menus de contexto e pré-visualizações abrem sempre
  no monitor do botão clicado, respeitando a resolução e as coordenadas de cada tela.
- **Painel de preferências GTK4/Libadwaita:** cores (sólida, gradiente ou Pad2PS Dark/Magenta), opacidade,
  raio, tamanho dos ícones, espaçamento, margem, posição, presets, idioma e comportamento — tudo em tempo real.
- **Bilíngue:** interface do menu e preferências em **PT-BR** e **EN**, com opção de seguir o idioma do sistema.

### Instalação & atualizações

**1. Site oficial e GitHub Releases (recomendado)**

- Portal: **[pad2ps.com.br/dock](https://pad2ps.com.br/dock)**
- Releases: **[github.com/RbtSwift/Pad2PS-Dock/releases](https://github.com/RbtSwift/Pad2PS-Dock/releases)**

| Formato | Comando |
| --- | --- |
| Fedora / Nobara / openSUSE | `sudo dnf install ./pad2ps-dock-1.0.2-1.*.noarch.rpm` |
| Ubuntu / Debian / Mint | `sudo apt install ./pad2ps-dock_1.0.2_all.deb` |
| Qualquer distro (extensão) | `gnome-extensions install --force pad2ps-dock-1.0.2.zip` |

**2. Instalação local a partir do código**

```bash
git clone https://github.com/RbtSwift/Pad2PS-Dock.git
cd Pad2PS-Dock
./scripts/install-local.sh
```

O script copia a extensão para `~/.local/share/gnome-shell/extensions/pad2ps-dock@rbtswift`,
compila o schema GSettings e instala `pad2ps-dock.svg` / `pad2ps-dock-symbolic.svg` no tema de ícones
do usuário. **No Wayland é necessário sair e entrar na sessão** para o Shell carregar a extensão; no X11,
`Alt+F2` → `r`.

Depois de instalada:

```bash
gnome-extensions enable pad2ps-dock@rbtswift
gnome-extensions prefs pad2ps-dock@rbtswift
```

### Desenvolvimento & compilação local

Requisitos: GNOME Shell 45+, `gjs`, `glib2` (`glib-compile-schemas`), `zip`, `jq`, `rpmbuild` (para `.rpm`)
e `ar`/`tar` (para `.deb`).

```bash
make build        # compila o schema e gera dist/pad2ps-dock-1.0.2.zip
make packages     # gera .zip, .rpm e .deb em dist/
make install      # instala localmente e habilita a extensão
make clean        # remove artefatos de build
```

Estrutura do repositório:

```text
extension/            Código GJS (extension.js, prefs.js, lib/, schemas/, stylesheet.css, icons/)
assets/               Logo oficial, variante simbólica e monocromática
scripts/              install-local.sh, uninstall-local.sh, build-packages.sh
packaging/rpm/        Spec RPM noarch
dist/                 Artefatos gerados (ignorado pelo Git)
```

Para iterar no código: edite `extension/`, rode `make install` e reinicie a sessão (Wayland) ou o Shell (X11).
Mensagens de erro aparecem em `journalctl --user -f -o cat /usr/bin/gnome-shell`.

**Notas técnicas:** o efeito de vidro é obtido com transparência, gradiente e elevação — o Shell não expõe
desfoque de fundo para extensões. As pré-visualizações usam `Clutter.Clone` das janelas reais, portanto são
ao vivo. O painel superior do GNOME permanece; em modo “barra completa” na borda superior, a dock é ancorada
logo abaixo dele.

### Comunidade, suporte & créditos

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Dock/issues](https://github.com/RbtSwift/Pad2PS-Dock/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contato:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Desenvolvido por **Pad2PS (Ravi Rosa)** sob licença **MIT**. Projeto independente, sem vínculo oficial com
GNOME Foundation, Sony Interactive Entertainment, Microsoft ou Nintendo. Marcas citadas pertencem aos seus
respectivos proprietários e aparecem apenas como referência de layout.

---

## 🇬🇧 English

### Overview & Pad2PS ecosystem

**Pad2PS Dock** is the desktop layer of the **Pad2PS** ecosystem: a complete GNOME Shell dock (Wayland and X11)
that replaces the favourites bar and applications menu with a modular, consistent experience localized in
Portuguese and English.

It is part of the free, open-source **Pad2PS** suite, alongside:

- **[Pad2PS Controller](https://github.com/RbtSwift/Pad2PS-Controller)** — gamepad tester and visual translator.
- **[Pad2PS Launcher](https://github.com/RbtSwift/Pad2PS-Launcher)** — console-style game hub.
- **[Pad2PS Connect](https://github.com/RbtSwift/Pad2PS-Connect)** — local PC-to-Android bridge.

Official portal: **[pad2ps.com.br](https://pad2ps.com.br)** · Supports **GNOME Shell 45, 46, 47, 48, 49, 50 and 51**.

### Highlights

- **Official logo in the panel:** the main button uses the Pad2PS Dock logo (full colour or symbolic); left click
  opens the applications menu, right click opens the ecosystem quick menu.
- **Two bar modes, switched instantly:**
  - **Floating** (Deepin Fashion / macOS style): centred island, configurable corners, translucent background,
    separator between pinned and open windows, and a soft hover highlight.
  - **Full bar** (Windows / Deepin Efficient style): spans 100% of the chosen edge (bottom, top, left or right),
    with clock/calendar, quick settings and centred or start alignment.
- **Four applications-menu presets, one click apart:**
  - **Windows 7:** two columns with all applications and search on the left; places, Settings, Terminal, dock
    preferences and power controls on the right.
  - **Windows 10:** alphabetical list on the left, pinned tile grid on the right.
  - **Windows 11:** centred panel with search, pinned grid and a *Recommended* section.
  - **GNOME / iOS:** translucent paginated drawer with automatic category folders (Games, Internet, Multimedia,
    Graphics, Office, Development, System and Utilities).
- **Full [Reversal Icon Theme](https://github.com/yeyushengfan258/Reversal-icon-theme) compatibility:** every icon
  resolves through the active `St.IconTheme` and refreshes on `changed::icon-theme`, with no Shell restart.
  **“Frame unsupported icons in circular style”** standardizes third-party apps without a dedicated theme icon.
- **Intellihide, grouping and previews:** hides the dock when a window covers it, groups windows per app, shows
  window counts on the indicator and renders live thumbnails on hover.
- **Multi-monitor:** shows the dock on the **primary monitor**, on a **specific monitor** or on **every monitor**,
  with independent positioning and intellihide per screen. Menus, context menus and previews always open on the
  monitor of the clicked button, honouring each screen's resolution and coordinates.
- **GTK4/Libadwaita preferences:** colours (solid, gradient or Pad2PS Dark/Magenta), opacity, radius, icon size,
  spacing, margin, edge, presets, language and behaviour — all applied live.
- **Bilingual:** menu and preferences in **PT-BR** and **EN**, with a follow-system option.

### Installation & updates

**1. Official website and GitHub Releases (recommended)**

- Portal: **[pad2ps.com.br/dock](https://pad2ps.com.br/dock)**
- Releases: **[github.com/RbtSwift/Pad2PS-Dock/releases](https://github.com/RbtSwift/Pad2PS-Dock/releases)**

| Format | Command |
| --- | --- |
| Fedora / Nobara / openSUSE | `sudo dnf install ./pad2ps-dock-1.0.2-1.*.noarch.rpm` |
| Ubuntu / Debian / Mint | `sudo apt install ./pad2ps-dock_1.0.2_all.deb` |
| Any distro (extension) | `gnome-extensions install --force pad2ps-dock-1.0.2.zip` |

**2. Local installation from source**

```bash
git clone https://github.com/RbtSwift/Pad2PS-Dock.git
cd Pad2PS-Dock
./scripts/install-local.sh
```

The script copies the extension to `~/.local/share/gnome-shell/extensions/pad2ps-dock@rbtswift`,
compiles the GSettings schema and installs `pad2ps-dock.svg` / `pad2ps-dock-symbolic.svg` into the user icon
theme. **On Wayland you must log out and back in** so the Shell loads the extension; on X11 use `Alt+F2` → `r`.

Then enable and configure it:

```bash
gnome-extensions enable pad2ps-dock@rbtswift
gnome-extensions prefs pad2ps-dock@rbtswift
```

### Development & local builds

Requirements: GNOME Shell 45+, `gjs`, `glib2` (`glib-compile-schemas`), `zip`, `jq`, `rpmbuild` (for `.rpm`)
and `ar`/`tar` (for `.deb`).

```bash
make build        # compiles the schema and writes dist/pad2ps-dock-1.0.2.zip
make packages     # builds .zip, .rpm and .deb into dist/
make install      # installs locally and enables the extension
make clean        # removes build artefacts
```

Repository layout:

```text
extension/            GJS source (extension.js, prefs.js, lib/, schemas/, stylesheet.css, icons/)
assets/               Official logo, symbolic and monochrome variants
scripts/              install-local.sh, uninstall-local.sh, build-packages.sh
packaging/rpm/        noarch RPM spec
dist/                 Generated artefacts (git-ignored)
```

To iterate: edit `extension/`, run `make install` and restart the session (Wayland) or the Shell (X11).
Errors are logged in `journalctl --user -f -o cat /usr/bin/gnome-shell`.

**Technical notes:** the frosted look uses translucency, gradients and elevation — the Shell exposes no backdrop
blur API to extensions. Previews use `Clutter.Clone` of real windows, so they are live. The GNOME top panel stays;
in full-bar mode on the top edge the dock is anchored right below it.

### Community, support & credits

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Dock/issues](https://github.com/RbtSwift/Pad2PS-Dock/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contact:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Built by **Pad2PS (Ravi Rosa)** under the **MIT** license. Independent project, not affiliated with the GNOME
Foundation, Sony Interactive Entertainment, Microsoft or Nintendo. Trademarks belong to their respective owners
and appear only as layout references.
