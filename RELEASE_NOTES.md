# Pad2PS Dock 3.0.0

Reconstrução completa: porta fiel do Deepin Desktop Environment para o GNOME Shell 51.

## Reconstruído do zero

Todo o código-fonte, os estilos e o schema da série 2.x foram descartados. A árvore
`extension/` foi reescrita a partir dos repositórios oficiais do Deepin (clonados e
estudados em `/tmp/deepin-v3-refs` e removidos ao final): `dde-dock`, `dde-launcher`,
`dde-launchpad`, `deepin-system-monitor`, `dde-grand-search`, `dde-session-ui`,
`dde-clipboard`, `dde-file-manager`, `dde-calendar` e `dde-network-core`.
Mantidos apenas `.git/`, `metadata.json`, `LICENSE` e os scripts de build/release/CI.

## Dock ancorada na borda (dde-dock)

- Registro com `Main.layoutManager.addChrome(actor, {affectsStruts, trackFullscreen})`.
- Posição recalculada explicitamente em `notify::width`, `notify::height`,
  reconstrução dos módulos e `monitors-changed`.
- **Fashion**: cápsula com `border-radius: 18px`, margem de `10px` da borda.
- **Efficient**: barra contínua de `40px` encostada na borda, `border-radius: 0`.
- Quatro bordas (inferior, superior, esquerda, direita), nunca no centro da tela.
- Uma dock por monitor ou apenas no monitor principal, criadas/destruídas dinamicamente.
- Ocultação em três modos (sempre visível, inteligente, auto-ocultar).
- Barra superior do GNOME oculta por padrão e restaurada no `disable()`.

## Módulos DDE

- Launcher (ícone de grade) e botão de multitarefa.
- Aplicativos fixados e abertos, com arrastar para reordenar, separador e menu de
  contexto (fixar/desafixar, nova janela, encerrar).
- Monitor de sistema (CPU/RAM de `/proc`, popover com barras e processos encerráveis).
- Área de transferência com histórico, fixar, copiar de volta e limpar.
- Teclado (`mru-sources`), bateria (UPower), notificações, lixeira com contagem,
  toggles de rede/volume/energia, relógio 24h com calendário e botão de energia.
- Filete lateral *Mostrar Área de Trabalho* no canto extremo.

## Menu de aplicativos

- **Deepin Tela Cheia** (dde-launcher) e **Deepin Janela Compacta** (dde-launchpad,
  610×480), com o box do `PopupMenu` zerado (sem fundo, borda, sombra ou padding).
- Grade paginada (7×4 por padrão) com bolinhas, scroll e setas; categorias via
  `gi://GMenu` (`applications.menu`) + `gi://Shell`.
- Busca unificada (dde-grand-search) em Aplicativos, Arquivos recentes,
  Configurações, Cálculo e Web.
- Quick Look (dde-file-manager) com miniatura/trecho, metadados e *Abrir*/*Abrir Pasta*.
- Overlay de energia (dde-session-ui): desligar, reiniciar, suspender, bloquear e
  encerrar sessão.

## Aparência

Sem tema customizado: vidro `rgba(240, 242, 245, 0.80)` no claro,
`rgba(30, 32, 38, 0.80)` no escuro, borda `1px rgba(255, 255, 255, 0.22)`,
acento nativo `#0081ff`, acompanhando o esquema do sistema ou escolha manual.

## Preferências

`Adw.PreferencesWindow` com quatro páginas: **Dock**, **Menu de aplicativos**,
**Aparência** e **Módulos da dock** — 31 chaves GSettings, com `this.getSettings()`
nativo e schema compilado.

## Compatibilidade GNOME 51

- `orientation: Clutter.Orientation.VERTICAL|HORIZONTAL` em todos os widgets St.
- `add_child` / `remove_child` / `remove_all_children`.
- Nenhum `add_actor`, `remove_actor` ou `destroy_all_children`.

## Validação

- `node --check` em todos os `.js`; `glib-compile-schemas --strict` no schema.
- `make check`: 31 chaves, tipos conferidos e 100% de cobertura nas preferências.
- `gnome-extensions prefs pad2ps-dock@rbtswift` abre sem erros.
- Sessão aninhada (`dbus-run-session -- gnome-shell --nested --wayland`) usada para
  comprovar a ancoragem inferior da dock; o log do Shell não registra exceções no
  `enable()`.
