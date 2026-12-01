---
id: variacoes
title: Variações e opções
sidebar_position: 3.5
---

# Variações e opções

Um produto pode pedir escolhas antes de ir para a sacola: tamanho, adicionais obrigatórios, partes de um combo, quantidades por sabor, caixa fechada. O módulo `@zeasy-co/sdk/selection` guarda essas escolhas, diz o que falta e monta as linhas que a API espera. Ele é feito só de funções puras, sem rede e sem React: serve em qualquer framework, no navegador ou no servidor.

:::note
As regras de preço, estoque e validade continuam sendo da API. O módulo só impede que a tela envie uma seleção que a API já sabe que vai recusar e explica o motivo ao comprador. No fim, sempre cote com `product.quote`.
:::

## O que o catálogo descreve

| Campo do produto | O que significa |
|---|---|
| `axes` | variações (tamanho, cor, sabor). Cada eixo tem `selection.mode`: `single` (escolhe um valor), `multiple` ou `quantity` (distribui unidades entre os valores, como "2 Abacaxi e 3 Morango") |
| `skus` | cada combinação vendável, com preço, estoque e, em combo, as `bundle.slots` |
| `customization_groups` | adicionais e personalizações: `single`, `multiple` ou `quantity`, com mínimo, máximo e unidades |
| `sales_policy` | quantidade mínima e máxima, de quanto em quanto (`increment`), caixa fechada (`case_pack`) e se mistura SKUs |

## O fluxo de uma ficha de produto

A seleção é um objeto simples. Cada função recebe a seleção e devolve uma **nova**, sem alterar a anterior:

```ts
import { initialSelection, selectValue, toggleChoice, selectionProblems, toLines } from '@zeasy-co/sdk/selection';

let selecao = initialSelection(product);

const tamanho = product.axes[0];
if (tamanho) selecao = selectValue(product, selecao, tamanho.id, tamanho.values[0].id);

const molho = product.customization_groups[0];
if (molho) selecao = toggleChoice(selecao, molho, molho.choices[0].id);

const pendencias = selectionProblems(product, selecao);
if (pendencias.length === 0) {
  const linhas = toLines(product, selecao, 'Sem cebola');
  const cotacao = await storefront.product.quote(product.id, linhas, {
    catalogVersion: product.catalog_configuration_version,
  });
  console.log(cotacao.batch_total);
}
```

`initialSelection` já marca os valores padrão do lojista. `selectionProblems` devolve frases prontas para mostrar ("Escolha Tamanho", "Molho: escolha 1 opção"); vazia, a seleção pode ir para a sacola. Para uma seção da tela específica, use `missingSections`.

## Quatro cenários

### Tamanho e adicionais obrigatórios

`selectValue` troca o valor de um eixo e descarta escolhas que deixaram de existir. `isValueSelectable` diz se um valor ainda tem SKU vendável com o que já foi escolhido, para desabilitar o botão. `toggleChoice` liga e desliga uma opção de um grupo, respeitando `max_choices`.

### Combo

O combo está no SKU escolhido: `resolveSku(product, selecao.values)?.bundle?.slots`. Use `changeComponent` para escolher as partes e `slotHint` para o texto "Escolha 1 opção". `selectionProblems` e `toLines` já levam as partes (`components`) em conta.

### Quantidades por sabor

Quando um eixo é `quantity`, o comprador reparte unidades entre os valores. `changeAxisUnits` soma ou tira uma unidade, respeitando o teto de cada valor, o total e a quantidade de valores diferentes. `toLines` devolve **uma linha por sabor**, com os mesmos adicionais repetidos em cada uma.

```ts
import { changeAxisUnits, distributingAxis, initialSelection, toLines } from '@zeasy-co/sdk/selection';

const sabores = distributingAxis(product);
let caixa = initialSelection(product);

if (sabores) {
  caixa = changeAxisUnits(product, caixa, sabores.values[0].id, 1);
  caixa = changeAxisUnits(product, caixa, sabores.values[1].id, 1);
}

console.log(toLines(product, caixa).map((linha) => linha.quantity));
```

### Venda por atacado

A `sales_policy` define a regra de quantidade da linha. O módulo calcula o passo do botão +/− e para no máximo e no estoque:

```ts
import { minQuantity, nextQuantity, quantityProblem, quantityStep, resolveSku } from '@zeasy-co/sdk/selection';

const sku = resolveSku(product, {});
console.log(minQuantity(product), quantityStep(product));

const proxima = nextQuantity(product, sku, 12, 1);
console.log(proxima.quantity, proxima.atMax);
console.log(quantityProblem(product, 7));
```

`nextQuantity` devolve `quantity: 0` quando o comprador diminui abaixo do mínimo: é o sinal para tirar o item. As faixas de preço por quantidade ficam em `activeTier(sku, quantidade)` e `nextTier(sku, quantidade)`, para avisar "leve 50 e pague menos".

## Mostrar o que já está na sacola

| Função | Para quê |
|---|---|
| `describeLines(product, linhas)` | texto das escolhas de uma configuração ainda fora da sacola |
| `describeOrderLine(linha)` | texto de uma linha já gravada no pedido |
| `lineFromOrderLine(linha)` | volta uma linha do pedido para `LineInput`, para editar |
| `selectionFromLines(product, linhas)` | reconstrói a seleção a partir das linhas, para reabrir a ficha |
| `sameConfiguration(a, b)` | duas linhas são a mesma configuração (só a quantidade muda) |

## Produto simples

`requiresConfiguration(product)` diz se a ficha precisa abrir. Se não, `quickLine(product)` devolve a linha de um toque, sem tela de escolha.

## Próximo passo

[Sacola](./sacola.md).
