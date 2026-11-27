# Pad2PS Dock 1.1.0

Esta versão troca a base escrita do zero pelo **motor completo do Dhruva** e aplica a identidade,
os recursos e os presets do **Pad2PS** por cima. É a maior mudança arquitetural do projeto até aqui.

## Base open-source e licença

O **Pad2PS Dock** passa a ser um trabalho derivado do **[Dhruva](https://github.com/NarkAgni/dhruva)**,
desenvolvido por **NarkAgni** e distribuído sob a **GNU General Public License v3.0 (GPL-3.0)**.

- O núcleo herdado (`extension.js`, `prefs.js`, `src/`, `schemas/`, `stylesheet.css`, `icons/`, `po/`)
  foi renomeado para o UUID `pad2ps-dock@rbtswift`, o schema `org.gnome.shell.extensions.pad2ps-dock`
  e o domínio de tradução `pad2ps-dock@rbtswift`.
- Os **cabeçalhos de copyright e os avisos GPL-3.0 originais foram preservados intactos** em todos os
  arquivos herdados. Acima deles foi acrescentada a linha de modificação da equipe Pad2PS / RbtSwift,
  como pede a GPL-3.0.
- O projeto continua **software livre sob GPL-3.0-or-later**; o `package.json`, o spec RPM e os pacotes
  agora declaram essa licença (antes constava MIT).
- Créditos completos no `README.md` (PT-BR e EN) e na aba **Sobre** das preferências.

## Motor Dhruva preservado

- Busca instantânea do menu que **mantém o foco do teclado** enquanto filtra.
- Hover zoom com estilos de movimento, previews reais de janelas e efeitos de clique/minimizar.
- **Multi-monitor** completo (principal, monitor específico ou todos), com ocultação por tela.
- **Ocultação automática em tela cheia** por monitor, sem auto-hide na área de trabalho normal
  (`hide-mode = none` + `fullscreen-mode = hidden`).
- Pastas de apps, lixeira, relógio, pill de música, temas, blur e presets do Dhruva seguem disponíveis.

## Identidade Pad2PS

- **Logo oficial no botão do menu**, no lugar do ícone padrão do Dhruva.
- **Clique esquerdo** abre o Start Menu; **clique direito** abre o menu rápido do ecossistema com
  **Pad2PS Controller**, **Pad2PS Launcher**, **Pad2PS Connect**, **Configurações do Dock** e
  **Configurações do GNOME** (apps ausentes aparecem como “não instalado”).
- **Superfície sólida por padrão:** `#16161f`, borda `1px rgba(255,255,255,0.12)`, raio `18px`,
  ícones de `40px`, margem de `8px` e indicadores em **magenta `#ec4899`**. O slider de opacidade/blur
  continua nas preferências para quem quiser a dock translúcida.
- Paleta e textos do menu rápido seguem o padrão visual do ecossistema (magenta/roxo).

## Menu de aplicativos: quatro estilos reais

Novo seletor **Estilo do Menu** (`start-menu-style`) nas preferências:

- **Windows 7:** duas colunas — lista alfabética completa à esquerda, com ícones e textos
  estritamente alinhados à esquerda; à direita, Fixados, Locais e Configurações.
- **Windows 10:** lista alfabética à esquerda e área de *tiles* (Fixados + Recentes) à direita,
  sem caixas pesadas em volta dos ícones.
- **Windows 11:** busca em pílula, **Fixados** em grade paginada de 6 colunas, **Recomendados** e
  arquivos recentes. O botão **“Todos os apps ›”** alterna a visão **dentro do próprio painel**
  (com “‹ Voltar”) e **nunca** chama `Main.overview.showApps()`.
- **GNOME / iOS:** gaveta paginada com pílulas de categoria (Todas, Internet, Escritório, Multimídia,
  Gráficos, Desenvolvimento, Jogos, Sistema, Utilitários) e indicadores de página.

A busca, o teclado e a navegação são os do motor Dhruva em todos os estilos.

## Compatibilidade

- **Reversal Icon Theme** e qualquer tema ativo: ícones resolvidos pelo `St.IconTheme`, com opção de
  enquadramento circular para apps sem ícone próprio.
- GNOME Shell **45 a 51** (`shell-version` atualizado, `version: 6` no `metadata.json`).

## Empacotamento

- `dist/pad2ps-dock-1.1.0.zip`, `.rpm` (`1.1.0-1`) e `.deb` (`1.1.0`).
- Instalação local por `./scripts/install-local.sh` (schema compilado, ícones e extensão habilitada).

## Limitações do teste

A validação foi feita com o GNOME Shell 51.1 em modo headless (carregamento da extensão, schema e
construção dos quatro estilos). **Não houve inspeção visual em sessão Wayland real**; após o logout/login,
erros de runtime podem ser acompanhados com `journalctl --user -f -o cat /usr/bin/gnome-shell`.
