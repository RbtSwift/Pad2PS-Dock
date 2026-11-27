# Pad2PS Dock 1.1.1

Renovação visual e estrutural completa: o motor Dhruva continua igual por baixo,
mas a camada visual, a tradução e o aplicativo de Configurações agora são Pad2PS de ponta a ponta.

## Menu de aplicativos

- **Corrigido o bug do "Todos os apps" esticado.** O menu passou a ter altura fixa por estilo
  (Windows 11 `560px`, Windows 10 `520px`, Windows 7 `490px`, GNOME `560px`), sempre limitada a
  `82%` da altura do monitor ativo, com três blocos rígidos: topo fixo, centro rolável e rodapé fixo.
  A lista rola dentro do menu e nunca mais estica a janela até o topo da tela.
- **Windows 7 fiel:** `540 × 490`, coluna esquerda de `320px` (`#1c1c28`, 10 linhas de `36px`),
  botão **Todos os programas ▸** que troca apenas a lista pela árvore alfabética rolável,
  busca de `34px` no rodapé esquerdo, coluna direita de `220px` (`#101018`) com avatar quadrado,
  links de pastas e botão dividido **Desligar ▸**.
- **Windows 10 fiel:** `780 × 520`, rail de `48px` (`#0e0e16`) com hambúrguer e atalhos,
  lista A–Z de `250px` (`#151520`) com letras magenta e **live tiles** de `144×96` e `294×96`
  em `#1f1f2e` / `#28192b` na coluna de `482px`.
- **Windows 11** mantém busca em pílula, grade de fixados e recentes em duas colunas.
- Superfície sólida `#14141e` a `0.97`, borda `1px` clara e sombra profunda nos quatro menus.

## Tradução

- **100% em português do Brasil:** 618 textos da interface (menus, Configurações, presets,
  descrições, diálogos e mensagens) escritos diretamente em PT-BR no código, mantendo as chaves
  `gettext` e um catálogo inglês em `po/en.po` para quem usa o sistema em `en_US`.

## Configurações

- Nova janela com **quatro abas** (`Estilos & Presets`, `Dock e monitores`, `Menu de apps`,
  `Aparência e Sobre`) usando o view switcher do libadwaita no topo.
- Cabeçalho com logo, título **Configurações do Pad2PS Dock**, botão **Restaurar padrões**
  (com confirmação) e atalho para o repositório.
- `prefs.css` próprio: acento magenta `#ec4899`, roxo `#a855f7` e controles no padrão Pad2PS.

## Presets

Pad2PS Barra Completa (Padrão), GNOME Clássico+, Dock macOS, Barra Windows 11,
Barra Clássica, Pad2PS Deepin Flutuante, Dock Lateral Ubuntu, Painel Minimalista e Vitrine de Efeitos.

## Base e licença

Continua um trabalho derivado do **Dhruva** de **NarkAgni**, sob **GPL-3.0-or-later**,
com os avisos originais preservados.
