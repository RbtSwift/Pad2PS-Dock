# Pad2PS Dock 1.1.2

Esta versão refaz a janela de configurações por completo, adiciona o seletor de
idioma e corrige de vez os três menus que ainda apareciam quebrados.

## Configurações em 9 categorias

A janela agora é uma barra lateral com nove categorias, uma por tipo de ajuste,
com **100% das chaves do `gschema.xml` com controle na interface** (validado por
`scripts/check-prefs-coverage.py`):

1. **Estilos & Idioma** — idioma da interface e os cards de preset
2. **Layout & Monitores** — borda, modo dock/barra/painel, alinhamento, margens e multi-monitor
3. **Ícones, Pastas & Zoom** — tamanho, hover zoom, animações, indicadores e pastas de apps
4. **Painel & Módulos** — espaços de trabalho, bandeja, relógios, área de trabalho, locais e pastas
5. **Pílula de Música** — ativação, posição, controles e ações do mouse
6. **Menu de Apps** — os quatro estilos, botão de apps, conteúdo e busca
7. **Aparência & Desfoque** — superfície, opacidades, cantos, bordas, vidro e separadores
8. **Comportamento & Prévias** — modos de ocultação, atrasos, prévias de janelas e atalhos
9. **Sobre & Créditos** — versão, links, dados salvos, backup, restauração e créditos

## Idioma na hora, sem reiniciar

Nova chave `ui-language` (`auto`, `pt_BR`, `en`). A troca vale imediatamente na
janela de configurações, no menu de apps, no menu rápido e na dock, porque a
tradução passa a ser resolvida em tempo de execução (`src/i18n.js` +
dicionário gerado a partir de `scripts/i18n/pt_BR.tsv`).

## Menus corrigidos

- **Windows 10 (780 × 520)** — rail fixo de 48 px com hambúrguer no topo e atalhos
  na base (usuário, documentos, imagens, configurações, energia); lista A–Z de
  250 px com rolagem interna real; grade rígida de 482 px com tiles de 136 × 90 e
  278 × 90, sem sobrepor colunas. Digitar filtra a lista.
- **Windows 7 (540 × 490)** — colunas de 320 px e 220 px com a altura exata do
  menu; dez itens compactos, "Todos os Programas ▸" trocando só a lista interna,
  busca no rodapé e split button de energia.
- **GNOME / iOS (820 × 580)** — busca centralizada no topo, pílulas compactas,
  grade 6 × 4 (24 apps) com a quarta linha inteira visível e paginação por bolinhas.
- **Comum aos três** — a superfície agora mede exatamente a largura do estilo
  (antes sobrava uma faixa de 18 px à direita e o conteúdo era cortado em 2 px
  pela borda); o Windows 7 e o Windows 10 ocupam a superfície inteira, sem
  margem interna, e nenhuma lista é mais cortada pelo `clip_to_allocation`.

## Instalação

```bash
./scripts/install-local.sh
```

O instalador compila os schemas e os catálogos `.mo` (`pt_BR` e `en`).
No Wayland é preciso sair da sessão e entrar novamente para o Shell carregar o
código novo.
