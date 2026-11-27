# Pad2PS Dock 1.0.3

Redesenho completo do acabamento visual da **dock** e dos **quatro presets de menu de
aplicativos**, inspirado na arquitetura e no polimento do dock **Dhruva** (GJS/CSS no
GNOME Shell 45–51) e mantendo a identidade Pad2PS.

## Dock

- **Superfície sólida por padrão:** `#16161f` com borda `1px solid rgba(255,255,255,0.12)`
  e sombra `0 8px 28px rgba(0,0,0,0.55)`. A dock deixa de nascer translúcida; o controle
  **Opacidade / Transparência** nas preferências segue disponível para quem quiser o efeito de vidro.
- **Modo flutuante (Deepin Fashion):** cápsula centralizada, raio `18px`, `padding: 6px 10px`,
  margem de `8px` da borda, logo Pad2PS de `38×38` com brilho suave no hover, divisor vertical
  de `1px × 24px` e ícones de `40px` sem caixas ou bordas em repouso.
- **Indicadores em pílula:** aplicativo aberto mostra pílula magenta de `14×3` (`#ec4899`,
  raio `99px`) sob o ícone; o app em foco usa `20×3` na barra completa; aplicativos fechados
  mostram apenas um ponto discreto de `4×4`.
- **Modo barra completa (Deepin Efficient / Windows):** 100% da largura, raio `0`, borda superior
  de `1px`, altura fixa de `46px`, ícones limitados a `30px`, relógio de duas linhas (hora em
  negrito sobre a data curta) e ações rápidas de **Rede**, **Som** e **Energia** à direita.
- **Zoom de hover fluido:** os ícones crescem a partir da borda da dock (pivô inferior, escala
  `1.2` + leve elevação, `180ms`) e voltam com `150ms`, no espírito do magnifier do Dhruva,
  sem cortar o ícone ampliado.
- **Menu de energia dedicado** no botão de energia da barra completa (Bloquear, Sair, Suspender,
  Reiniciar, Desligar).

## Menu de aplicativos

- **Regra comum aos quatro presets:** nenhum cartão, fundo cinza ou borda em volta dos ícones em
  repouso. Os ícones flutuam limpos e recebem apenas o realce suave `rgba(255,255,255,0.08)` com
  raio `14px` no `:hover`, além de anel de foco magenta para navegação por teclado.
- **Windows 7 (740×520):** coluna esquerda `#1b1b26` com Fixados, Recentes, botão
  **Todos os Programas** que alterna para a árvore alfabética e busca com lupa à direita;
  coluna direita `#111118` com avatar/nome do usuário, locais, Sistema/Extensões/Terminal e botão
  dividido **Desligar / Bloquear / Reiniciar**.
- **Windows 10 (840×540):** rail estreito de `48px` com ações simbólicas na base, coluna central de
  `260px` com busca e lista alfabética, e área de tiles estilo Metro com seções
  *Produtividade*, *Jogos & Mídia* e *Ecossistema Pad2PS*.
- **Windows 11 (660×640):** busca em pílula de `40px`, cabeçalho **Fixados** com atalho
  **Todos os apps**, grade de 6×3 ícones de `44px` sem cartões, **Recomendados** em 2×3 linhas
  compactas e rodapé de `52px` com avatar, nome e energia.
- **GNOME/iOS (820×620):** busca centralizada de `360×38`, pílulas compactas de categoria
  (Todas, Jogos, Internet, Multimídia, Escritório, Sistema), grade de 6×4 ícones de `52px` com
  espaçamento generoso e rodapé com bolinhas de paginação, Configurações e Bloquear.
- **Superfícies e tipografia:** raio de `18px` nas bordas, barras de rolagem finas de `4px`,
  entrada animada (fade + escala a partir da borda ancorada), dicas de busca legíveis e
  espaçamento derivado da escala tipográfica usada no Dhruva.

## Comportamento

- **Tela cheia por monitor:** além de `global.display.get_monitor_in_fullscreen()`, a dock agora
  varre as janelas visíveis daquele monitor (`is_fullscreen()`), como o Dhruva, cobrindo jogos e
  VMs que não acionam o sinal do display. Os struts são suspensos enquanto a dock está oculta.
- **Multi-monitor (`primary`, `specific`, `all`)** preservado no GNOME Shell 51.1 / Wayland, com
  menu, menus de contexto e previews sempre no monitor do botão clicado.
- **Compatibilidade com o Reversal Icon Theme:** ícones grandes (44–52px nos menus, 40px na dock)
  resolvidos pelo `St.IconTheme` ativo, atualizados em `changed::icon-theme` sem reiniciar o Shell.
- **Logo oficial Pad2PS:** clique esquerdo abre o menu de aplicativos, clique direito abre o menu
  rápido do ecossistema.

## Pacotes

| Arquivo | Uso |
| --- | --- |
| `pad2ps-dock-1.0.3-1.fc45.noarch.rpm` | Fedora, Nobara, openSUSE |
| `pad2ps-dock_1.0.3_all.deb` | Ubuntu, Debian, Mint |
| `pad2ps-dock-1.0.3.zip` | Extensão para qualquer distro com GNOME Shell 45+ |

Instalação local a partir do código: `./scripts/install-local.sh` (Wayland exige sair e entrar na sessão).

---

# Pad2PS Dock 1.0.3 (English)

A complete visual finish pass over the **dock** and the **four applications-menu presets**,
using the **Dhruva** dock (GJS/CSS on GNOME Shell 45–51) as a technical and visual reference
while keeping the Pad2PS identity.

## Dock

- **Solid surface by default:** `#16161f` with a `1px solid rgba(255,255,255,0.12)` border and a
  `0 8px 28px rgba(0,0,0,0.55)` shadow. The dock no longer starts translucent; the
  **Opacity / Transparency** preference remains for anyone who prefers the glass look.
- **Floating mode (Deepin Fashion):** centred capsule, `18px` radius, `6px 10px` padding, an `8px`
  edge margin, a `38×38` Pad2PS logo with a soft hover glow, a `1px × 24px` divider and `40px`
  icons with no resting plate or border.
- **Pill indicators:** a running app shows a `14×3` magenta pill (`#ec4899`, `99px` radius) under
  its icon, the focused app uses `20×3` in the full bar, and closed apps show only a discreet
  `4×4` dot.
- **Full bar mode (Deepin Efficient / Windows):** 100% width, `0` radius, `1px` top border, fixed
  `46px` height, icons capped at `30px`, a two-line clock (bold time above a short date) and
  **Network**, **Sound** and **Power** quick actions on the right.
- **Fluid hover zoom:** icons grow from the dock edge (bottom pivot, `1.2` scale plus a small lift,
  `180ms`) and settle back in `150ms`, following Dhruva's magnifier feel without clipping.
- **Dedicated power menu** on the full-bar power button (Lock, Log Out, Suspend, Restart, Shut Down).

## Applications menu

- **Shared rule across all four presets:** no card, grey background or border around resting icons.
  Icons float clean and only receive the soft `rgba(255,255,255,0.08)` highlight with a `14px`
  radius on `:hover`, plus a magenta focus ring for keyboard navigation.
- **Windows 7 (740×520):** left column `#1b1b26` with Pinned, Recent, an **All Programs** button
  that swaps to the alphabetical tree and a search field with its magnifier on the right; right
  column `#111118` with avatar/user name, places, System/Extensions/Terminal and a split
  **Shut Down / Lock / Restart** button.
- **Windows 10 (840×540):** a narrow `48px` rail with symbolic actions at the bottom, a `260px`
  centre column with search and the alphabetical list, and a Metro-style tile area with
  *Productivity*, *Games & Media* and *Pad2PS Ecosystem* sections.
- **Windows 11 (660×640):** `40px` pill search, a **Pinned** header with an **All apps** shortcut,
  a 6×3 grid of bare `44px` icons, **Recommended** in 2×3 compact rows and a `52px` footer with
  avatar, name and power.
- **GNOME/iOS (820×620):** centred `360×38` search, compact category pills (All, Games, Internet,
  Multimedia, Office, System), a 6×4 grid of `52px` icons with generous spacing, and a footer with
  pagination dots, Settings and Lock.
- **Surfaces and typography:** `18px` outer radius, thin `4px` scrollbars, an entrance animation
  (fade plus scale from the anchored edge), readable search hints and spacing derived from
  Dhruva's type scale.

## Behaviour

- **Per-monitor fullscreen:** on top of `global.display.get_monitor_in_fullscreen()`, the dock now
  scans the visible windows of that monitor (`is_fullscreen()`) like Dhruva, covering games and VMs
  that never flip the display flag. Struts are released while the dock is hidden.
- **Multi-monitor (`primary`, `specific`, `all`)** preserved on GNOME Shell 51.1 / Wayland, with
  menus, context menus and previews always on the monitor of the clicked button.
- **Reversal Icon Theme compatibility:** large icons (44–52px in menus, 40px on the dock) resolved
  through the active `St.IconTheme` and refreshed on `changed::icon-theme` without a Shell restart.
- **Official Pad2PS logo:** left click opens the applications menu, right click opens the ecosystem
  quick menu.

## Packages

| File | Use |
| --- | --- |
| `pad2ps-dock-1.0.3-1.fc45.noarch.rpm` | Fedora, Nobara, openSUSE |
| `pad2ps-dock_1.0.3_all.deb` | Ubuntu, Debian, Mint |
| `pad2ps-dock-1.0.3.zip` | Extension for any distro with GNOME Shell 45+ |

Local install from source: `./scripts/install-local.sh` (Wayland requires logging out and back in).
