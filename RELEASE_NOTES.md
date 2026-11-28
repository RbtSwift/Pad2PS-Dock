# Pad2PS Dock 1.1.4

Fecha a aplicação da identidade visual: a página **Sobre** (preferências da extensão)
passa a exibir o logo oficial do Pad2PS Dock no lugar do símbolo antigo de quatro blocos.

# Pad2PS Dock 1.1.3

O menu **Windows 7** foi refeito do zero para seguir a arquitetura do menu do
Zorin OS, e a extensão passa a usar a identidade visual oficial do ecossistema.

## Menu Windows 7 no estilo Zorin OS (580 × 530)

- **Coluna esquerda de 340 px** (`#1b1b26`, padding 14 px) com a lista de
  categorias: Acessórios, Gráficos, Internet, Jogos, Multimídia, Escritório,
  Sistema e Utilitários — linhas de 42 px, raio 10 px, ícone de 24 px, nome em
  13,5 px e seta discreta à direita. Clicar em uma categoria troca **somente**
  a lista interna pelos apps daquela categoria, com "← Voltar às categorias"
  no topo.
- **Divisor de 1 px** e o botão **"Todos os Apps"** (42 px, raio 10 px) com a
  seta em magenta `#f86999`, abrindo a lista alfabética rolável dentro da
  própria coluna, virando "← Voltar".
- **Busca no rodapé esquerdo** (40 px, raio 10 px) com lupa e o placeholder
  "Digite para pesquisar...", filtrando sem mexer na coluna direita.
- **Coluna direita de 240 px** (`#13131c`, borda esquerda de 1 px, padding
  16 px): avatar circular de 40 px com o nome do usuário, as sete pastas
  pessoais (Pasta pessoal, Área de trabalho, Documentos, Downloads, Músicas,
  Imagens, Vídeos), as ferramentas (Programas, Configurações e **Aparência
  Pad2PS**, que abre as preferências da extensão) e, no rodapé, os quatro
  botões circulares de 36 px — sair, bloquear, reiniciar e desligar — que
  ficam em magenta no hover.
- A superfície mede exatamente 580 × 530 com raio 16 px e as colunas ocupam a
  altura inteira, sem faixa sobrando nem corte pelo `clip_to_allocation`.

## Identidade visual

- Ícones, logo da barra, logo simbólico e pacote passam a usar os arquivos
  oficiais do Pad2PS Dock (`assets/logo.svg`, `logo-symbolic.svg`,
  `logo-mono.svg`, `logo-512.png`).
- Novas traduções para as categorias, para o botão "Todos os Apps" e para os
  atalhos do menu ("Voltar às categorias", "Sair da sessão", "Bloquear tela",
  "Digite para pesquisar...").

## Instalação

```bash
./scripts/install-local.sh
```

O instalador compila os schemas e os catálogos `.mo` (`pt_BR` e `en`).
No Wayland é preciso sair da sessão e entrar novamente para o Shell carregar o
código novo.
