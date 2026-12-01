---
id: catalogo
title: Catálogo
sidebar_position: 3
---

# Catálogo

O catálogo é público: não exige comprador logado. O que aparece é o que o lojista publicou no canal, com **preço, política de venda e disponibilidade já resolvidos** para o canal. Nunca recalcule preço no front.

## Listar

```ts
// `search` ignora acento e caixa, aceita as palavras em qualquer ordem e
// procura no nome, na categoria, na descrição e no código do produto.
const pagina = await storefront.product.list({ search: 'burger', page: 1, pageSize: 50 });
console.log(pagina.count, pagina.results.length);

const todos = await storefront.product.listAll();
const destaques = await storefront.product.listAll({ isHighlight: true });

for await (const produto of storefront.product.iterate()) {
  console.log(produto.name);
}

const maisVendidos = await storefront.product.listBestSellers({ limit: 5 });
console.log(maisVendidos.map((p) => p.is_best_seller));
```

- `list` devolve uma página (`pageSize` até 100).
- `listAll` e `iterate` percorrem todas as páginas. Em catálogo grande, prefira `iterate` ou páginas para não carregar tudo na memória.
- `listBestSellers` traz primeiro os produtos destacados pelo lojista e depois os mais vendidos; a lista pode ter mais itens que `limit` quando há muitos destaques.

## Um produto

```ts
const item = await storefront.product.retrieve(product.id);

console.log(item.name, item.price, item.compare_at_price, item.available);
for (const sku of item.skus) {
  console.log(sku.id, sku.variant_values, sku.price, sku.available_quantity);
}
```

Campos que a vitrine usa:

| Campo | O que é |
|---|---|
| `skus` | combinações vendáveis (tamanho, cor...). O pedido sempre referencia um `sku_id` |
| `axes` | as opções de variação (por exemplo, "Tamanho") e seus valores |
| `customization_groups` | adicionais e observações; cada grupo traz `min_choices`, `max_choices` e `is_required` |
| `skus[].bundle.slots` | escolhas de um combo, com `min_choices` e `max_choices` |
| `price`, `compare_at_price` | preço atual e preço "de"; `is_from_price` indica "a partir de" |
| `available`, `skus[].available_quantity` | `available` diz se pode comprar; `available_quantity` traz o saldo quando a API o informa |
| `sales_policy` | mínimo, múltiplos e caixa de venda, quando o lojista define |

## Cotar uma configuração

Antes de colocar na sacola, cote. A cotação calcula o total com adicionais, combo e regra de quantidade, **sem gravar nada**:

```ts
import type { LineInput } from '@zeasy-co/sdk';

const linha: LineInput = {
  sku_id: product.skus.find((sku) => sku.available)!.id,
  quantity: 2,
  customizations: [{ choice_id: 'id-da-opcao', units: 1 }],
  components: [],
  observation: 'Sem cebola',
};

const cotacao = await storefront.product.quote(product.id, [linha], {
  catalogVersion: product.catalog_configuration_version,
});
console.log(cotacao.batch_total, cotacao.lines[0].unit_price);
```

Com variações, combos ou adicionais obrigatórios, não escolha o SKU na mão: use o módulo de [Variações e opções](./variacoes.md), que resolve o SKU e monta as linhas.

Se faltar uma escolha obrigatória, a API responde com `CUSTOMIZATION_MIN_NOT_MET` (adicionais) ou `BUNDLE_SLOT_MIN_NOT_MET` (combo), e o `fieldPath` aponta a linha e o campo. Mostre a mensagem e peça a escolha.

## Próximo passo

[Login e cadastro](./login.md): o pedido exige um comprador identificado.
