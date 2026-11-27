# Pad2PS Dock 1.0.2

Correção dos dois bugs do **Menu de Apps** encontrados na versão 1.0.1 em uso real no
**GNOME Shell 51.1** (Fedora 45 / Wayland).

## Correções

- **Largura colapsada:** o menu abria como uma tira vertical de poucos pixels. O tamanho da
  superfície era derivado da largura preferida do conteúdo, que é praticamente zero enquanto as
  `St.ScrollView` estão ocultas. Agora cada preset tem geometria explícita — 760×540 (Windows 7),
  860×560 (Windows 10), 760×660 (Windows 11) e 780×660 (GNOME/iOS) — limitada a 90% da largura e
  85% da altura do monitor do botão clicado, com piso de segurança em CSS (`min-width: 560px`,
  `min-height: 360px`). O conteúdo do popup passou a preencher a alocação (`x_expand`/`y_expand`),
  e as colunas internas têm largura mínima para que grades, busca e paginação não colapsem.
- **Menu travado aberto:** o popup usava `Main.pushModal()`, e o grab modal redirecionava todos os
  cliques para o próprio popup. O segundo clique no botão da dock/painel nunca chegava ao botão e
  clicar na área de trabalho não fechava nada. O grab modal foi removido: uma camada de dispensa
  cobre o monitor inteiro, fica acima da dock e abaixo do menu, e consome o clique no botão
  acionador fechando o menu — sem reabri-lo e sem abrir instâncias duplicadas.
- **Fechamento por teclado:** `Escape` agora é tratado por um handler no `global.stage` além do
  handler do próprio popup, funcionando mesmo sem grab modal.
- **Toggle:** `AppMenu.toggle()` fecha imediatamente quando `isOpen` é verdadeiro e tem guarda de
  reentrância contra cliques rápidos.

## Compatibilidade

Mantidas todas as correções da 1.0.1 para GNOME Shell 45–51 (orientação via
`Clutter.Orientation`, espaçamento por CSS, `PanelMenu.Button`, `addChrome` do Shell 51,
`Clutter.ActorAlign`) e o suporte multi-monitor (`primary`, `specific`, `all`).

## Pacotes

| Arquivo | Uso |
| --- | --- |
| `pad2ps-dock-1.0.2-1.fc45.noarch.rpm` | Fedora, Nobara, openSUSE |
| `pad2ps-dock_1.0.2_all.deb` | Ubuntu, Debian, Mint |
| `pad2ps-dock-1.0.2.zip` | Extensão para qualquer distro com GNOME Shell 45+ |

Instalação local a partir do código: `./scripts/install-local.sh` (Wayland exige sair e entrar na sessão).

---

# Pad2PS Dock 1.0.2 (English)

Fixes for the two **Applications Menu** bugs reported while running 1.0.1 on
**GNOME Shell 51.1** (Fedora 45 / Wayland).

## Fixes

- **Collapsed width:** the menu opened as a vertical strip a few pixels wide. Its size came from the
  content's preferred width, which is almost zero while `St.ScrollView` children are hidden. Each
  preset now has explicit geometry — 760×540 (Windows 7), 860×560 (Windows 10), 760×660
  (Windows 11) and 780×660 (GNOME/iOS) — clamped to 90% of the clicked monitor's width and 85% of
  its height, with a CSS safety floor (`min-width: 560px`, `min-height: 360px`). The popup content
  fills the allocation (`x_expand`/`y_expand`) and inner columns keep a minimum width so grids,
  search and pagination cannot collapse.
- **Stuck-open menu:** the popup used `Main.pushModal()`, and the modal grab redirected every click
  to the popup itself. The second click on the dock/panel button never reached the button and
  clicking the desktop closed nothing. The modal grab is gone: a dismiss layer covers the monitor,
  sits above the dock and below the menu, and consumes the trigger click to close the menu — without
  reopening it and without duplicate instances.
- **Keyboard dismissal:** `Escape` is handled by a `global.stage` handler in addition to the
  popup's own handler, so it works without a modal grab.
- **Toggle:** `AppMenu.toggle()` closes immediately when `isOpen` is true and has a re-entrancy
  guard against rapid clicks.

## Compatibility

All 1.0.1 fixes for GNOME Shell 45–51 are preserved (orientation through
`Clutter.Orientation`, CSS spacing, `PanelMenu.Button`, Shell 51 `addChrome`,
`Clutter.ActorAlign`) together with multi-monitor support (`primary`, `specific`, `all`).
