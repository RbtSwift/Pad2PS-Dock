<div align="center">

<img src="https://www.pad2ps.com.br/logos/dock.svg" alt="Pad2PS Dock" width="104" />

# Pad2PS Dock

**Dock modular para GNOME Shell com quatro menus de aplicativos, dois modos de barra e suporte nativo ao Reversal Icon Theme.**

[![Versão](https://img.shields.io/badge/vers%C3%A3o-1.1.9-EC4899?style=flat-square)](https://github.com/RbtSwift/Pad2PS-Dock/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPLv3-A855F7?style=flat-square)](LICENSE)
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

> **Base open-source:** o **Pad2PS Dock** é construído sobre a arquitetura do
> **[Dhruva](https://github.com/NarkAgni/dhruva)**, desenvolvido por **NarkAgni** e distribuído sob a
> **GNU General Public License v3.0 (GPL-3.0)**. O Pad2PS adapta e estende esse motor com identidade visual
> própria, suporte ao **Reversal Icon Theme** e presets adicionais de menu (Windows 7, Windows 10, Windows 11
> e GNOME). Os créditos e avisos originais são preservados em todos os arquivos herdados.

### Principais recursos

- **Motor Dhruva completo:** busca instantânea que mantém o foco do teclado, hover zoom com estilos de
  movimento, pré-visualizações reais de janelas, múltiplos monitores e ocultação automática em tela cheia.
- **Menu rápido do ecossistema:** clique direito na logo abre atalhos para **Pad2PS Controller**, **Pad2PS
  Launcher**, **Pad2PS Connect**, **Configurações do Dock** e **Configurações do GNOME**.
- **Logo oficial no painel:** o botão principal usa a logo do Pad2PS Dock (colorida ou simbólica), com clique
  esquerdo para abrir o menu de aplicativos e clique direito para o menu rápido do ecossistema.
- **Superfície sólida e bem definida por padrão:** `#16161f` com borda sutil de 1px, sombra suave e acentos
  em magenta `#ec4899` / roxo `#a855f7`. O controle **Opacidade / Transparência** das preferências deixa a dock
  translúcida para quem preferir o efeito de vidro.
- **Dois modos de barra, troca instantânea:**
  - **Flutuante** (estilo Deepin Fashion / macOS): cápsula centralizada com raio de 18px, logo de 38px,
    divisor vertical fino, ícones de 40px sem caixas em repouso e indicador em pílula magenta sob o app aberto.
  - **Barra completa** (estilo Windows / Deepin Efficient): 100% da borda escolhida, altura de 46px, relógio de
    duas linhas, ações rápidas de Rede/Som/Energia e alinhamento centralizado ou à esquerda.
- **Zoom de hover fluido:** os ícones crescem a partir da borda da dock (escala 1.2 + leve elevação, 180ms) e
  voltam suavemente, sem cortes, no espírito do magnifier do Dhruva.
- **Quatro presets de menu de aplicativos, alternáveis em um clique:**
  - **Windows 7:** duas colunas — lista alfabética completa à esquerda (ícones e textos estritamente
    alinhados à esquerda) e, à direita, Fixados, Locais e Configurações.
  - **Windows 10:** lista alfabética à esquerda e área de *tiles* de Fixados + Recentes à direita, sem
    caixas pesadas em volta dos ícones.
  - **Windows 11:** busca em pílula, **Fixados** em grade paginada de 6 colunas, **Recomendados** e arquivos
    recentes, com o botão **Todos os apps ›** abrindo a lista completa **dentro do painel**.
  - **GNOME / iOS:** gaveta paginada com pílulas de categoria (Todas, Internet, Escritório, Multimídia,
    Gráficos, Desenvolvimento, Jogos, Sistema, Utilitários) e indicadores de página minimalistas.
- **Ícones limpos em todos os presets:** nenhum cartão, fundo cinza ou borda em repouso — apenas o realce suave
  no hover e um anel de foco magenta para navegação por teclado.
- **Compatibilidade total com o [Reversal Icon Theme](https://github.com/yeyushengfan258/Reversal-icon-theme):**
  todos os ícones são resolvidos pelo `St.IconTheme` ativo e recarregados no evento `changed::icon-theme`,
  sem reiniciar o Shell. A opção **“Enquadrar ícones sem suporte no estilo circular”** padroniza aplicativos
  de terceiros sem ícone próprio no tema.
- **Intellihide, agrupamento e pré-visualizações:** ocultação inteligente quando uma janela cobre a dock,
  agrupamento por aplicativo, contagem de janelas no indicador e miniaturas ao vivo ao passar o mouse.
- **Tela cheia por monitor:** a dock se oculta completamente e libera os struts quando há jogo, vídeo ou VM em
  tela cheia naquele monitor (`get_monitor_in_fullscreen` + varredura de janelas visíveis, como no Dhruva),
  voltando a aparecer ao sair da tela cheia.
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
| Fedora / Nobara / openSUSE | `sudo dnf install ./pad2ps-dock-1.1.0-1.*.noarch.rpm` |
| Ubuntu / Debian / Mint | `sudo apt install ./pad2ps-dock_1.0.3_all.deb` |
| Qualquer distro (extensão) | `gnome-extensions install --force pad2ps-dock-1.1.0.zip` |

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
make build        # compila o schema e gera dist/pad2ps-dock-1.1.0.zip
make packages     # gera .zip, .rpm e .deb em dist/
make install      # instala localmente e habilita a extensão
make clean        # remove artefatos de build
```

Estrutura do repositório:

```text
extension/            Código GJS (extension.js, prefs.js, src/, schemas/, stylesheet.css, icons/)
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

### Créditos, licença & comunidade

O **Pad2PS Dock** é distribuído sob a **GNU General Public License v3.0 ou posterior (GPL-3.0-or-later)**,
a mesma licença do projeto que lhe serve de base.

- **Dhruva** — arquitetura, motor de dock, menu de aplicativos, preferências e CSS originais, desenvolvidos por
  **[NarkAgni](https://github.com/NarkAgni)** e publicados em **[github.com/NarkAgni/dhruva](https://github.com/NarkAgni/dhruva)**
  sob a **GPL-3.0**. O Pad2PS Dock é um trabalho derivado: preserva os cabeçalhos de copyright e os avisos
  GPL-3.0 originais em cada arquivo herdado e acrescenta, acima deles, a linha de modificação da equipe Pad2PS.
- **Pad2PS (Ravi Rosa / RbtSwift)** — identidade visual, logo oficial, paleta `#16161f` com acentos magenta e
  roxo, menu rápido do ecossistema, presets Windows 7, Windows 10, Windows 11 e GNOME, integração com o
  Reversal Icon Theme, documentação e empacotamento `.rpm` / `.deb`.

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Dock/issues](https://github.com/RbtSwift/Pad2PS-Dock/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contato:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Projeto independente, sem vínculo oficial com a GNOME Foundation, Sony Interactive Entertainment,
Microsoft ou Nintendo. Marcas citadas pertencem aos seus respectivos proprietários e aparecem apenas como
referência de layout.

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

> **Open-source base:** **Pad2PS Dock** is built on the architecture of
> **[Dhruva](https://github.com/NarkAgni/dhruva)**, developed by **NarkAgni** and distributed under the
> **GNU General Public License v3.0 (GPL-3.0)**. Pad2PS adapts and extends that engine with its own visual
> identity, **Reversal Icon Theme** support and additional menu presets (Windows 7, Windows 10, Windows 11
> and GNOME). The original copyright and licence notices are preserved in every inherited file.

### Highlights

- **Complete Dhruva engine:** instant search that keeps keyboard focus, hover zoom with motion styles, real
  window previews, multiple monitors and automatic fullscreen hiding.
- **Ecosystem quick menu:** right-clicking the logo opens shortcuts to **Pad2PS Controller**, **Pad2PS
  Launcher**, **Pad2PS Connect**, **Dock Settings** and **GNOME Settings**.
- **Official logo in the panel:** the main button uses the Pad2PS Dock logo (full colour or symbolic); left click
  opens the applications menu, right click opens the ecosystem quick menu.
- **Solid, well-defined surface by default:** `#16161f` with a subtle 1px border, a soft shadow and magenta
  `#ec4899` / purple `#a855f7` accents. The **Opacity / Transparency** preference turns the dock translucent
  for anyone who prefers the glass look.
- **Two bar modes, switched instantly:**
  - **Floating** (Deepin Fashion / macOS style): centred capsule with an 18px radius, 38px logo, thin vertical
    divider, bare 40px icons and a magenta pill indicator under running apps.
  - **Full bar** (Windows / Deepin Efficient style): spans 100% of the chosen edge at a 46px height, with a
    two-line clock, Network/Sound/Power quick actions and centred or start alignment.
- **Fluid hover zoom:** icons grow from the dock edge (1.2 scale plus a small lift, 180ms) and settle back
  smoothly without clipping, following Dhruva's magnifier feel.
- **Four applications-menu presets, one click apart:**
  - **Windows 7:** two columns — the full alphabetical list on the left (icons and text strictly
    left-aligned) and Pinned, Places and Settings on the right.
  - **Windows 10:** alphabetical list on the left and a Pinned + Recent tiles area on the right, with no
    heavy boxes around icons.
  - **Windows 11:** pill search, paginated 6-column **Pinned** grid, **Recommended** and recent files, with
    **All apps ›** opening the full list **inside the panel**.
  - **GNOME / iOS:** paginated drawer with category pills (All, Internet, Office, Multimedia, Graphics,
    Development, Games, System, Utilities) and minimal page indicators.
- **Clean icons in every preset:** no card, grey background or resting border — only the soft hover highlight
  and a magenta focus ring for keyboard navigation.
- **Full [Reversal Icon Theme](https://github.com/yeyushengfan258/Reversal-icon-theme) compatibility:** every icon
  resolves through the active `St.IconTheme` and refreshes on `changed::icon-theme`, with no Shell restart.
  **“Frame unsupported icons in circular style”** standardizes third-party apps without a dedicated theme icon.
- **Intellihide, grouping and previews:** hides the dock when a window covers it, groups windows per app, shows
  window counts on the indicator and renders live thumbnails on hover.
- **Per-monitor fullscreen:** the dock hides completely and releases its struts while a game, video or VM is
  fullscreen on that monitor (`get_monitor_in_fullscreen` plus a visible-window scan, as Dhruva does), then
  returns when fullscreen ends.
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
| Fedora / Nobara / openSUSE | `sudo dnf install ./pad2ps-dock-1.1.0-1.*.noarch.rpm` |
| Ubuntu / Debian / Mint | `sudo apt install ./pad2ps-dock_1.0.3_all.deb` |
| Any distro (extension) | `gnome-extensions install --force pad2ps-dock-1.1.0.zip` |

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
make build        # compiles the schema and writes dist/pad2ps-dock-1.1.0.zip
make packages     # builds .zip, .rpm and .deb into dist/
make install      # installs locally and enables the extension
make clean        # removes build artefacts
```

Repository layout:

```text
extension/            GJS source (extension.js, prefs.js, src/, schemas/, stylesheet.css, icons/)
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

### Credits, licence & community

**Pad2PS Dock** is released under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)**, the
same licence as the project it is built on.

- **Dhruva** — original architecture, dock engine, applications menu, preferences and CSS, developed by
  **[NarkAgni](https://github.com/NarkAgni)** and published at **[github.com/NarkAgni/dhruva](https://github.com/NarkAgni/dhruva)**
  under **GPL-3.0**. Pad2PS Dock is a derivative work: it preserves the original copyright headers and GPL-3.0
  notices in every inherited file and adds the Pad2PS modification line above them.
- **Pad2PS (Ravi Rosa / RbtSwift)** — visual identity, official logo, the `#16161f` surface with magenta and
  purple accents, the ecosystem quick menu, the Windows 7, Windows 10, Windows 11 and GNOME presets, Reversal
  Icon Theme integration, documentation and `.rpm` / `.deb` packaging.

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Dock/issues](https://github.com/RbtSwift/Pad2PS-Dock/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contact:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Independent project, not affiliated with the GNOME Foundation, Sony Interactive Entertainment, Microsoft
or Nintendo. Trademarks belong to their respective owners and appear only as layout references.
