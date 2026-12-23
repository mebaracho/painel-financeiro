# Design system da Pepita

Esta pasta reúne as cores, a fonte, os espaços e os componentes do painel, num lugar só. O painel ainda não usa nada daqui. Isso só acontece quando a integração for decidida, num PR próprio.

| Arquivo | O que tem |
|---|---|
| `icones/` | Os ícones Lucide usados, um arquivo SVG por ícone, e a licença. |
| `tokens.css` | As escalas de cor, os papéis de cada cor, a escala tipográfica e os estilos de texto, os espaços, os raios e as medidas fixas. |
| `componentes.css` | Os componentes: botões, links, campos, avisos, selos, cartão, navegação, seletor de período e alternador. |
| `index.html` | A vitrine, que mostra cada componente em todas as variações e estados, com "quando usar", "quando não usar" e o código para copiar. |

## Como ver a vitrine

Na pasta do projeto, rode `python3 -m http.server` e abra `localhost:8000/design-system/index.html`.

## Como usar um componente

1. Linke os dois arquivos, nesta ordem:
   ```html
   <link rel="stylesheet" href="design-system/tokens.css">
   <link rel="stylesheet" href="design-system/componentes.css">
   ```
2. Copie o código do componente na vitrine, no bloco "Código" de cada um.
3. Troque só o texto. As cores, os tamanhos e os estados (mouse em cima, foco, desabilitado) já vêm prontos.

**Utilitários:** três classes de uma regra só, que valem em qualquer lugar: `.sr-only` (o texto fica só para o leitor de tela), `.so-toque` e `.so-clique` (um texto para quem toca na tela e outro para quem usa mouse, sempre os dois juntos). Estão na seção Utilitários da vitrine.

## Os princípios

### 1. Escala de cores
São 7 matizes, cada uma com 10 passos, do 50 (quase branco) ao 900 (quase preto):

- **neutro:** fundo, superfícies, texto e bordas;
- **rosa:** a marca, a ação principal e o que está selecionado;
- **lilás:** a segunda cor da marca, para destaques e ilustrações;
- **coral:** perigo;
- **amarelo:** aviso;
- **verde:** sucesso;
- **azul:** informação.

O mesmo passo tem o mesmo contraste com o fundo em todas as matizes, então o número já diz onde a cor pode ir:

| Passo | Uso |
|---|---|
| 50 a 200 | Fundos |
| 300 e 400 | Enfeite, nunca com texto em cima |
| 500 | Bordas e ícones (contraste de 3:1) |
| 600 a 900 | Texto (contraste de 4,5:1 ou mais) |

### 2. Papéis (cores semânticas)
Os componentes nunca usam um passo direto, como `--rosa-700`. Eles usam um papel, como `--acao`, `--texto` ou `--perigo-fundo`, e o papel aponta para um passo da escala. Assim, para mudar uma cor, basta mudar uma linha em `tokens.css`.

Há três tipos de papel:

- **Os de sempre:** `--fundo`, `--superficie`, `--borda`, `--texto`, `--acao`, `--foco`, `--selecionado` e outros.
- **Os preenchimentos:** cada matiz tem `--fill-<cor>`, `--fill-<cor>-hover`, `--fill-<cor>-borda` e `--fill-<cor>-texto`. Servem para botões secundários e selos de grupo. A categoria de um lançamento usa `.categoria` (texto com ícone, sem fundo). Aqui a cor não quer dizer nada.
- **Os de feedback:** `--perigo-*`, `--aviso-*`, `--sucesso-*` e `--info-*`, cada um com `fundo`, `borda`, `texto`, `acao` e `acao-hover`. São usados só em avisos e selos de situação.

### 3. A cor nunca trabalha sozinha
Perigo, aviso, sucesso e informação sempre vêm com uma palavra e um ícone de forma diferente: octógono, triângulo, círculo com visto e círculo com "i".

### 4. Tipografia
Funciona em dois níveis, como as cores.

**Escala.** São os 9 únicos tamanhos de letra: `--fonte-14`, `16`, `20`, `24`, `32`, `40`, `48`, `64` e `80` (o número é o tamanho em px). Cada passo cresce mais ou menos 1,25 vez, arredondado para múltiplos de 4px. Cada tamanho tem a sua entrelinha (`--entrelinha-14` = 20px, `--entrelinha-16` = 24px e assim por diante). Os pesos são `--peso-normal` (400), `--peso-medio` (500), `--peso-forte` (600) e `--peso-extra` (700). O 700 fica só em títulos (h1 e h2), `tipo-destaque` e `tipo-numero`. Valores comuns em reais (listas, números de apoio, valor no meio da frase) usam 600. O h1 de toda tela leva a classe `.tipo-titulo-1`.

**Estilos.** O nome do trabalho de cada texto. É o que os componentes usam:

| Estilo | Fonte | Tamanho / entrelinha | Peso | Para quê |
|---|---|---|---|---|
| `--tipo-destaque` | Bricolage Grotesque | 48 a 80px / 1,05 | 700 | O número mais importante da tela |
| `--tipo-numero` | Bricolage Grotesque | 48px (32px no celular) / 1,1 | 700 | Números secundários, perto do destaque |
| `--tipo-titulo-1` | Bricolage Grotesque | 32 a 48px / 1,1 | 700 | O título da tela (h1) |
| `--tipo-titulo-2` | Bricolage Grotesque | 24 / 32px | 700 | Título de cartão (h2) e o nome "Pepita" no menu |
| `--tipo-titulo-3` | Nunito | 20 / 28px | 600 | Subtítulo dentro do cartão (h3) |
| `--tipo-grande` | Nunito | 20 / 28px | 400 | Texto de abertura |
| `--tipo-corpo` | Nunito | 16 / 24px | 400 | Texto corrido, campos e botões |
| `--tipo-pequeno` | Nunito | 14 / 20px | 400 | Notas, legendas, selos e datas |

Cada estilo tem `-linha` (entrelinha) e os títulos têm também `-fonte`, `-peso` e `-espaco` (espaçamento entre letras). O destaque, o número e o título 1 encolhem sozinhos no celular. No HTML, as classes `.tipo-destaque`, `.tipo-numero`, `.tipo-titulo-1` … `.tipo-pequeno` aplicam o estilo; `.tipo-suave` deixa o texto na cor suave e `.tipo-medida` limita o parágrafo a uns 68 caracteres por linha.

**Regra:** um `tipo-destaque` por tela; números secundários usam `tipo-numero`.
- **Início:** só "Resultado do mês até hoje" é destaque; "Livre para gastar" usa `tipo-numero` (`.destaque--secundario`).
- **Mês:** o Resultado é o destaque; Entrou e Saiu usam `tipo-numero`.
- **Ano:** não tem destaque, de propósito. O gráfico é o elemento principal.
- **Reserva:** o total na reserva é o destaque.

### 5. Espaços e raios
Os dois seguem a mesma ideia das cores: uma **escala** de 4 em 4px e **papéis** com o nome do trabalho.

| Escala de espaço | Valor |
|---|---|
| `--espaco-fio` | 2px (só entre partes de gráfico e linhas de texto coladas) |
| `--espaco-1` a `--espaco-8` | 4, 8, 12, 16, 24, 32, 48 e 64px |

| Papel de espaço | Passo | Para quê |
|---|---|---|
| `--respiro-junto` | 4px | ícone e texto, rótulo e ajuda |
| `--respiro-grupo` | 8px | itens de um mesmo grupo: botões lado a lado, selos |
| `--respiro-interno` | 12px | por dentro de peças pequenas: aviso, item de lista |
| `--respiro-bloco` | 16px | entre as partes de dentro de um cartão |
| `--respiro-cartao` | 24px (16px no celular) | por dentro do cartão |
| `--respiro-secao` | 32px (24px no celular) | entre cartões e seções |
| `--respiro-tela` | 48px (16px no celular) | borda da tela e topo da página |

Regra: quanto mais ligadas duas coisas, menor o espaço entre elas.

| Papel de raio | Valor | Para quê |
|---|---|---|
| `--raio-marca` | 4px | pontas de barras e amostras de gráfico |
| `--raio-detalhe` | 8px | caixa de marcar, esqueleto de texto |
| `--raio-controle` | 12px | campos, colunas, blocos de esqueleto |
| `--raio-bloco` | 16px | avisos, números, lista vazia, navegação |
| `--raio-cartao` | 24px | cartões |
| `--raio-pilula` | redondo | botões, selos, alternadores e medidores |

Regra do raio aninhado: quando uma peça fica perto da borda de outra (até 16px), raio de dentro = raio de fora − espaço entre as duas, nunca menos que 4px. Assim as curvas ficam paralelas. Exemplo: a barra de navegação do celular tem raio 16px e 4px de respiro, então o item escolhido tem 12px.

O teste confere que nenhum componente tem raio ou `gap` escrito direto em px.

**Amostra de cor:** a marca do banco e os quadradinhos das legendas usam `--tamanho-amostra` (14px): pequena para caber ao lado do nome, sempre junto da palavra.

**Exceções de medida** (ficam em px de propósito):

| Onde | Medida | Por quê |
|---|---|---|
| Ponta do balão da Pepita | 18px | É a forma do balão, não um ícone. |
| Ponto "agora" do progresso da Revisão | 36px de largura | É a forma alongada do ponto atual, não um espaço. |
| Barra mínima de gráfico | 3px | Garante que um valor pequeno continue visível. |
| Ícone na ajuda do Registrar gasto | -3px (vertical-align) | Ajuste óptico para alinhar o ícone com a linha do texto. |

### 6. Ícones
Todos vêm da **Lucide** (lucide.dev, licença ISC, em `icones/LICENSE`). Só os ícones usados ficam no projeto, como arquivos SVG originais em `icones/`, sem depender de site externo.

- **No HTML:** copie o `<svg>` do arquivo, sem `width` e `height`, com `aria-hidden="true"` e `data-icone="<nome>"`. Botão só com ícone leva o nome em `aria-label`.
- **Tamanho:** sempre por token, nunca em px: `--icone-pequeno` (16px) em selos e textos pequenos, `--icone-medio` (20px) em botões e campos, `--icone-grande` (24px) em avisos, no menu e no desfazer. O visto da caixa de marcar usa o pequeno. O traço é sempre 2, e a cor vem do texto (`currentColor`).
- **No CSS:** setas e vistos que não estão no HTML (seleção, caixa de marcar, linhas que abrem, ajuda) usam o mesmo ícone como máscara: `--icone-chevron-baixo`, `--icone-chevron-direita`, `--icone-visto` e `--icone-ajuda`, no começo de `componentes.css`.
- **Ícone novo:** baixe o SVG do site da Lucide para `icones/`. Nunca desenhe à mão. O teste confere que todo ícone da vitrine é um arquivo dessa pasta, sem mudanças.

### 7. A Pepita
- **Desenhos:** as 5 expressões ficam em `../pepita/`: `neutra`, `feliz`, `surpresa`, `triste` e `apaixonada`. A brava não se usa.
- **Fala da Pepita** (`.fala`): o desenho com um balão lilás e uma frase. A expressão segue a situação (feliz no azul, surpresa na atenção, triste no grave, neutra sem dados, apaixonada numa conquista), mas a frase sempre diz tudo sozinha: o desenho tem `alt` vazio.

### Tokens reservados
Estes tokens existem, mas nenhuma tela usa ainda. Ficam no `tokens.css` de propósito: a escala completa deixa criar um componente novo sem inventar cor nem tamanho. Antes de usar um deles, confira na vitrine se o contraste serve para o trabalho.

| Grupo | Tokens reservados | Por que ficam |
|---|---|---|
| Neutro | `--neutro-400`, `--neutro-600` | Completam a escala de 10 passos. |
| Rosa | `--rosa-50`, `--rosa-400`, `--rosa-900` | Completam a escala. |
| Lilás | `--lilas-50`, `--lilas-100`, `--lilas-400` | Completam a escala. |
| Petróleo | `--petroleo-50` a `--petroleo-400` | Só os passos escuros servem para gráfico; os claros completam a escala. |
| Coral, amarelo, verde e azul | os passos 50, 100, 400, 600 e 900 de cada | As mensagens usam os passos do meio; o resto completa a escala. |
| Fundo escuro | `--superficie-inversa` (e `-hover`, `-destaque`), `--texto-inverso`, `--texto-inverso-suave`, `--foco-inverso` | Para uma peça escura sobre o fundo claro. Nenhuma tela tem uma ainda. |
| Marca | `--marca` | O rosa da marca como papel. Hoje a marca usa `--acao` e `--rosa-700` direto. |
| Letra | `--fonte-40`, `--fonte-64` | Completam a escala de tamanhos; os estilos de texto pulam esses passos. |
| Espaço | `--espaco-8` (64px), `--respiro-interno`, `--respiro-tela` | O 64px completa a escala. Os dois papéis estão descritos acima, mas as telas ainda usam o passo direto. |

### Exceções de medida no site
O `style.css` não tem cor, tamanho de letra, peso, raio nem espaço solto. Ficam em px só medidas de layout, que não são escala:

| Onde | Medida | Por quê |
|---|---|---|
| Largura do menu lateral e da página | 240px e 1360px | Medidas de layout da tela inteira. |
| Altura da barra de menu do celular | 56px (no espaço que sobra embaixo da tela e do desfazer) | É a altura do item da `.navegacao--barra`. |
| Largura do painel à direita | 440px | É a largura do `.painel` do design system. |
| Esqueleto de carregamento | 88px de altura | O bloco vazio não recebe a classe `.esqueleto--bloco`; usa as mesmas cores e o mesmo brilho. |
| Área de texto e campo do valor no Registrar | 70px e 56px de altura | Tamanho do campo, não espaço. |
| Colunas de algumas grades | 136px, 140px, 160px, 180px, 320px, 16rem, 44rem | Larguras mínimas das colunas. |
| Fio das tabelas e das listas | 1px | O fio fino de separar linhas, mais leve que a borda de controle (1,5px). |
| Entrelinha do texto base (`body`) | 1,5 | É uma proporção, não um tamanho: cada texto que herda a entrelinha fica com 1,5 vez o seu tamanho. Um token em px deixaria os textos maiores apertados. |

### Regras que todo componente segue
- Contraste: texto com 4,5:1 ou mais, bordas e ícones com 3:1 ou mais.
- Texto só com os estilos de tipografia, nunca um tamanho solto. Nada abaixo de 14px. Dentro dos campos, 16px, para o celular não dar zoom.
- Tudo que se clica tem pelo menos 44 × 44px.
- O foco do teclado sempre aparece, como um anel rosa (`--foco`).
- O estado desabilitado fica tracejado e continua legível, nunca só mais apagado.
- Quem liga "reduzir movimento" no aparelho não vê animações.
- Só existe tema claro, de propósito.

### 8. Vocabulário e voz
Um nome por conceito, igual em todas as telas.

| Use | Não use | Onde |
|---|---|---|
| Entrou | Entradas | Totais do que chegou (números, barras, legendas). "Entrada" fica só para um item: "O que é cada entrada?" |
| Saiu | Saídas | Totais do que saiu |
| Entrou e saiu em 2026 | Entradas e saídas | Título de gráfico |
| Resultado do mês até hoje | Saldo, disponível | Mês aberto (Início e Mês) |
| Sobrou / Faltou | Resultado, saldo | Mês fechado e totais do ano |
| Livre para gastar | Disponível, saldo | O que ainda dá para gastar no mês |
| Combinado | (para grupo) | O quanto gastar por mês num cartão ou numa categoria (Combinados, Início, Revisão) |
| Limite | Combinado | O valor de cada grupo (Necessidades, Desejos, Futuro) no Para onde foi e em "Limites dos grupos" na Revisão. Selos: "Passou do limite" e "Perto do limite" |
| Saldo | (só para conta e vale) | O dinheiro numa conta de banco ou num vale do Caju |
| Caju (benefícios) | Caju | Título do cartão dos vales |
| No ritmo / Abaixo do ritmo / Sem prazo | Fora do prazo | Selo de prazo do objetivo |
| Prioridade | | Selo do objetivo prioritário (Reserva financeira) |
| Toque (celular) / Clique (computador) | | Instrução para abrir algo |

**Data no topo:** igual nas 4 telas, "Dezembro de 2026 · até hoje, dia 22". No Mês, o seletor diz o mês, e o "até hoje" só aparece no mês de hoje. No Ano, aparece o período do ano. O selo "Em aberto" fica só no Mês.

**Voz da Pepita:** fala do mês ou da coisa, sem "você" no diagnóstico ("Dezembro está no vermelho", "A CNH está no ritmo"). "Você" só quando ela convida a agir ("vale olhar ele primeiro"). A fala cita só o problema mais grave. Sem travessão.

## Fontes

São duas, as duas gratuitas e com licença livre (SIL Open Font License). Os arquivos ficam em `../fonts/`, com a licença de cada uma:

- **Bricolage Grotesque** nos títulos: o título da tela, os títulos de cartão, o número em destaque e o nome "Pepita" no menu.
- **Nunito** em todo o resto: texto, botões, campos, selos e valores. Ela tem algarismos de mesma largura, então os valores em reais se alinham nas listas.

Cada estilo de texto diz qual fonte usa (`--tipo-titulo-2-fonte`, por exemplo). Para trocar uma fonte, mude a linha dela em `tokens.css` e, se for um arquivo novo, o `@font-face` no começo do arquivo:

```css
--fonte-titulo: "Bricolage Grotesque", system-ui, sans-serif;
--fonte-texto: Nunito, system-ui, sans-serif;
```

Uma fonte de texto nova precisa ter algarismos de mesma largura e licença que permita uso em site, porque o repositório é público.

## O que o painel usa hoje e o que muda

Esta lista compara o `style.css` atual com o design system e serve de guia para a integração.

**Manter** quer dizer que a ideia fica e só ganha os tokens novos. **Mudar** quer dizer que tem problema ou vai mudar de visual. **Juntar** quer dizer que hoje são cópias quase iguais que viram um componente só.

### Botões e links
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `.pill` | `.botao` | Mudar: a pílula preta vira o botão principal rosa. |
| `.ghost` | `.botao--secundario` (rosa suave) | Mudar: o secundário padrão é rosa suave, para não parecer desativado. Outras cores servem para separar grupos. |
| `.tentar` | `.botao` | Juntar: é uma cópia da `.pill` com outro tamanho. |
| `.undo` | `.botao--discreto` | Juntar e mudar: hoje tem cerca de 29px de altura, abaixo dos 44px. |
| `.x` | `.botao--icone` | Mudar: hoje tem 36px. |
| `.linkb` | `.link-botao` | Manter. |
| `.yr button` | `.alternador` | Juntar. |

### Campos
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `input`, `select`, `textarea` | `.controle` | Mudar: a borda de hoje não chega a 3:1 e o foco não tem anel. |
| Rótulos dos formulários | `.campo` | Manter, com rótulo, ajuda, controle e erro. |
| `input[aria-invalid]` | `.campo__erro` | Mudar: o erro ganha ícone e frase, não só a borda vermelha. |
| `.chk` | `.marcar` | Mudar: a caixa ganha desenho próprio e a linha inteira tem 44px. |
| `fieldset.fg` | `.grupo-campos` | Manter. |
| `.campo-sug`, `.sugestao` | `.campo__sugestao` | Mudar: a sugestão aparece embaixo e só entra no campo com "Usar". |

### Avisos e selos
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `.al` | `.aviso` | Manter a estrutura e mudar as cores. O ícone muda de forma em cada nível. |
| `.maisav` | `.avisos-mais` | Manter. |
| `.chip`, `.tag` | `.selo` | Juntar: eram dois selos quase iguais. |
| `.resumo-imp` | `.aviso--grande` | Juntar. |

### Números
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| Dois `.destaque__valor` lado a lado no Início | `.destaque` + `.destaque--secundario` | Mudar: um `tipo-destaque` por tela, números secundários usam `tipo-numero`. Dois números do mesmo tamanho disputam o olhar. |
| Entrou, Saiu e Resultado do Mês em `.numeros` | `.destaque` (Resultado) + dois `.destaque--secundario` | Mudar: o Resultado é o destaque da tela; Entrou e Saiu usam `tipo-numero`. |
| Ano | nenhum `.destaque` | Ano não tem destaque, o gráfico é o elemento principal. |

### Cartão e navegação
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `.box` | `.cartao` | Mudar: fica branco sobre o fundo, com borda e raio vindos de token. |
| `.hh` + `details.help` | `.cartao__cabeca` + `.ajuda` | Manter. |
| h3 dos objetivos na Reserva em `.cartao__titulo` | `.cartao__titulo--3` | Mudar: dentro da seção "Para que você está guardando" (h2 em tipo-titulo-2), o nome do objetivo é h3 em tipo-titulo-3 (Nunito 20px, 600). |
| `.erro-bloco` | Aviso perigo dentro do `.cartao` | Manter o comportamento. |
| `.carregando` | `.esqueleto` | Manter. |
| `.side`, `.mnav` | `.navegacao` (lateral ou `--barra`) | Juntar e mudar: hoje tem cores escritas direto no código. |
| `.mon` | `.seletor-periodo` | Mudar: o desabilitado hoje fica com 35% de opacidade. |

### Ficam para o próximo lote (dados e gráficos)
`.row` + `.bar`, `.fl`, `.hc`, `.apoio`, `.resultado .big`, `table.stack`, `.dot` e `details.mc`.

## Teste

`tests/design-system.test.js` confere:
- a vitrine em 1280px e em 390px: contraste, fonte de 14px ou mais, alvos de 44px, a página caber na tela, a fonte carregar e o console ficar sem erros;
- se toda variável usada nos componentes existe nos tokens;
- se nenhum componente tem cor escrita direto.

Para rodar, use `cd tests && npm test`.
