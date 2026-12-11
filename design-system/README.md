# Design system da Pepita

Esta pasta reúne as cores, a fonte, os espaços e os componentes do painel, num lugar só. O painel ainda não usa nada daqui. Isso só acontece quando a integração for decidida, num PR próprio.

| Arquivo | O que tem |
|---|---|
| `tokens.css` | As escalas de cor, os papéis de cada cor, a fonte, os espaços, os raios e as medidas fixas. |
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

## Os princípios

### 1. Escala de cores
São 7 matizes, cada uma com 10 passos, do 50 (quase branco) ao 900 (quase preto):

- **neutro:** fundo, superfícies, texto e bordas;
- **rosa:** a marca e a ação principal;
- **lilás:** a segunda cor da marca, usada no que está selecionado;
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
- **Os preenchimentos:** cada matiz tem `--fill-<cor>`, `--fill-<cor>-hover`, `--fill-<cor>-borda` e `--fill-<cor>-texto`. Servem para botões secundários e selos de categoria. Aqui a cor não quer dizer nada.
- **Os de feedback:** `--perigo-*`, `--aviso-*`, `--sucesso-*` e `--info-*`, cada um com `fundo`, `borda`, `texto`, `acao` e `acao-hover`. São usados só em avisos e selos de situação.

### 3. A cor nunca trabalha sozinha
Perigo, aviso, sucesso e informação sempre vêm com uma palavra e um ícone de forma diferente: octógono, triângulo, círculo com visto e círculo com "i".

### Regras que todo componente segue
- Contraste: texto com 4,5:1 ou mais, bordas e ícones com 3:1 ou mais.
- Fonte de 14px ou mais. Dentro dos campos, 16px, para o celular não dar zoom.
- Tudo que se clica tem pelo menos 44 × 44px.
- O foco do teclado sempre aparece, como um anel rosa (`--foco`).
- O estado desabilitado fica tracejado e continua legível, nunca só mais apagado.
- Quem liga "reduzir movimento" no aparelho não vê animações.
- Só existe tema claro, de propósito.

## Como trocar a fonte

A fonte fica num token só. Troque a linha `--fonte` em `tokens.css` e, se a fonte nova for um arquivo, o `@font-face` logo acima dela:

```css
--fonte: Figtree, system-ui, sans-serif;
```

## O que o painel usa hoje e o que muda

Esta lista compara o `style.css` atual com o design system e serve de guia para a integração.

**Manter** quer dizer que a ideia fica e só ganha os tokens novos. **Mudar** quer dizer que tem problema ou vai mudar de visual. **Juntar** quer dizer que hoje são cópias quase iguais que viram um componente só.

### Botões e links
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `.pill` | `.botao` | Mudar: a pílula preta vira o botão principal rosa. |
| `.ghost` | `.botao--neutro` (ou outra cor) | Mudar: os secundários podem usar qualquer preenchimento. |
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

### Cartão e navegação
| Hoje | Vira | Veredito e por quê |
|---|---|---|
| `.box` | `.cartao` | Mudar: fica branco sobre o fundo, com borda e raio vindos de token. |
| `.hh` + `details.help` | `.cartao__cabeca` + `.ajuda` | Manter. |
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
