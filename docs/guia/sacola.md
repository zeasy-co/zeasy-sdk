---
id: sacola
title: Sacola
sidebar_position: 5
---

# Sacola

A sacola **é** o pedido aberto do comprador. Existe no máximo um por comprador e loja, compartilhado com os outros canais da Zeasy: se o comprador começou pelo WhatsApp e continua na sua vitrine, os itens estão lá.

## Obter o pedido aberto

```ts
const { order, warnings } = await me.orders.getOrCreate();
console.log(order.order_id, order.lines.length, order.amount_value, warnings);
```

`getOrCreate` devolve o pedido aberto ou cria um. Se o comprador chegou com itens na sacola local, envie-os na mesma chamada:

```ts
const lote = { lines: [{ sku_id: product.skus[0].id, quantity: 1, customizations: [], components: [] }] };
const { order } = await me.orders.getOrCreate({ batches: [lote], idempotencyKey: 'sacola-inicial-maria' });
console.log(order.lines.length);
```

Com `batches`, a chamada leva `Idempotency-Key`. Repetir com a mesma chave **não duplica** os itens, então é seguro reenviar depois de uma falha de rede. Sem `idempotencyKey`, o SDK gera uma nova a cada chamada.

## Adicionar itens: cotar, depois gravar

Gravar sempre parte de uma cotação. A cotação carrega as versões de catálogo e de preço que você viu; se algo mudar até a gravação, a API recusa em vez de cobrar um valor diferente.

```ts
const cotacao = await me.orders.lines.preview(orderId, batch);
console.log(cotacao.batch_total);

const resultado = await me.orders.lines.add(orderId, batch, cotacao);
console.log(resultado.order_line_ids, resultado.data.subtotal, resultado.warnings);
```

Se o preço mudou, a gravação falha com `PRICE_CHANGED`. Cote de novo, mostre o valor novo e peça confirmação:

```ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await me.orders.lines.add(orderId, batch, quote);
} catch (error) {
  if (isZeasyError(error) && error.code === 'PRICE_CHANGED') {
    const nova = await me.orders.lines.preview(orderId, batch);
    console.log('Novo total', nova.batch_total);
  } else {
    throw error;
  }
}
```

## Alterar e remover

```ts
const draft = { quantity: 3, customizations: [], components: [] };

const edicao = await me.orders.lines.previewEdit(orderId, lineId, draft);
await me.orders.lines.update(lineId, draft, edicao);

await me.orders.lines.remove(orderId, lineId);
await me.orders.lines.removeMany(orderId, [lineId]);
await me.orders.lines.clear(orderId);
```

`update` usa a versão da linha vinda de `previewEdit`; se outra aba alterou a linha, a API responde `CONCURRENT_MODIFICATION`: recarregue o pedido e refaça.

Toda gravação aceita `{ idempotencyKey }`. Sem ela, o SDK gera uma por chamada.

## Avisos

`warnings` traz efeitos colaterais, como um cupom removido porque a sacola mudou. Mostre-os ao comprador.

## Ler e cancelar

```ts
const atual = await me.orders.get(orderId);
console.log(atual.lines.map((l) => `${l.quantity}x ${l.product_name}`));

await me.orders.cancel(orderId);
```

## Próximo passo

[Entrega](./entrega.md).
