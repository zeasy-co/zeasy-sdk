---
id: sacola
title: Sacola
sidebar_position: 5
---

# Sacola

A sacola **é** o pedido aberto do comprador. Existe no máximo um por comprador e loja, compartilhado com os outros canais da Zeasy: se o comprador começou pelo WhatsApp e continua na sua vitrine, os itens estão lá.

## Obter a sacola aberta

```ts
const { cart, warnings } = await shopper.cart.retrieve();
console.log(cart.order_id, cart.lines.length, cart.amount_value, warnings);
```

`cart.retrieve` devolve a sacola aberta ou cria um. Se o comprador chegou com itens na sacola local, envie-os na mesma chamada:

```ts
const lote = { lines: [{ sku_id: product.skus[0].id, quantity: 1, customizations: [], components: [] }] };
const { cart } = await shopper.cart.retrieve({ batches: [lote], idempotencyKey: 'sacola-inicial-maria' });
console.log(cart.lines.length);
```

Com `batches`, a chamada leva `Idempotency-Key`. Repetir com a mesma chave **não duplica** os itens, então é seguro reenviar depois de uma falha de rede. Sem `idempotencyKey`, o SDK gera uma nova a cada chamada.

### Não guarde o id da sacola

O id da sacola pertence ao comprador logado. Não o grave em `localStorage`, em cookie próprio nem na URL para reusar depois. Se o comprador entrar, sair ou trocar de conta, o id guardado deixa de valer e a API responde `ORDER_NOT_FOUND` ("Pedido não encontrado ou sem acesso"). Depois de qualquer login, cadastro ou logout, chame `cart.retrieve()` e use apenas o `cart.id` devolvido.

## Adicionar itens: cotar, depois gravar

Gravar sempre parte de uma cotação. A cotação carrega as versões de catálogo e de preço que você viu; se algo mudar até a gravação, a API recusa em vez de cobrar um valor diferente.

```ts
const cotacao = await shopper.cart.quoteLineItems(cartId, batch);
console.log(cotacao.batch_total);

const resultado = await shopper.cart.createLineItems(cartId, batch, cotacao);
console.log(resultado.order_line_ids, resultado.data.subtotal, resultado.warnings);
```

Se o preço mudou, a gravação falha com `PRICE_CHANGED`. Cote de novo, mostre o valor novo e peça confirmação:

```ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await shopper.cart.createLineItems(cartId, batch, quote);
} catch (error) {
  if (isZeasyError(error) && error.code === 'PRICE_CHANGED') {
    const nova = await shopper.cart.quoteLineItems(cartId, batch);
    console.log('Novo total', nova.batch_total);
  } else {
    throw error;
  }
}
```

## Alterar e remover

```ts
const draft = { quantity: 3, customizations: [], components: [] };

const edicao = await shopper.cart.quoteLineItemUpdate(cartId, lineId, draft);
await shopper.cart.updateLineItem(lineId, draft, edicao);

await shopper.cart.deleteLineItem(cartId, lineId);
await shopper.cart.deleteLineItems(cartId, [lineId]);
await shopper.cart.clearLineItems(cartId);
```

`updateLineItem` usa a versão da linha vinda de `quoteLineItemUpdate`; se outra aba alterou a linha, a API responde `CONCURRENT_MODIFICATION`: recarregue o pedido e refaça.

Toda gravação aceita `{ idempotencyKey }`. Sem ela, o SDK gera uma por chamada.

## Avisos

`warnings` traz efeitos colaterais, como um cupom removido porque a sacola mudou. Mostre-os ao comprador.

## Ler e cancelar

```ts
const atual = await shopper.order.retrieve(orderId);
console.log(atual.lines.map((l) => `${l.quantity}x ${l.product_name}`));

await shopper.order.cancel(orderId);
```

## Próximo passo

[Entrega](./entrega.md).
