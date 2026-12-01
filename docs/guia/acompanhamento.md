---
id: acompanhamento
title: Acompanhamento
sidebar_position: 9
---

# Acompanhamento

Depois do envio, o pedido segue pelo painel do lojista e o status chega pela API.

## Status do pedido

```ts
const pedido = await me.orders.get(orderId);
console.log(pedido.fulfillment_status, pedido.payment_status);
```

| `fulfillment_status` | Significa |
|---|---|
| `awaiting_acceptance` | enviado, aguardando o lojista aceitar |
| `accepted` | aceito |
| `preparing` | em preparo |
| `in_transit` | a caminho |
| `delivered` | entregue |
| `cancelled` | cancelado |

`payment_status` é `pending`, `paid`, `failed` ou `refunded`.

Para acompanhar sem baixar o pedido inteiro, use `payment.status`, que devolve os dois status e se o pedido ainda pode ser alterado (`is_editable`).

## Cancelar

```ts
const cancelado = await me.orders.cancel(orderId);
console.log(cancelado.message);
```

O cancelamento depende do estado do pedido; se não for possível, a API responde com um erro explicando o motivo.

## Histórico do comprador

```ts
const perfil = await me.customer.me();
for (const recente of perfil.recent_orders) {
  console.log(recente.order_id, recente.fulfillment_status, recente.total);
}
```

## Avaliação

```ts
await me.feedback.rate(orderId, 'great', { reasons: ['fast_and_practical', 'easy_to_buy'] });
await me.feedback.rate(orderId, 'poor', { comment: 'Chegou frio.' });
await me.feedback.rate(orderId, 'ok');
```

- `great` exige `reasons`; `comment` só vale para `poor`.
- Motivos aceitos: `fast_and_practical`, `solved_my_doubts`, `attentive_service`, `easy_to_buy` e `personalized_offers`.
- Avaliar o mesmo pedido de novo não duplica: a API informa que já foi registrada.

## Relato de problema

```ts
await me.feedback.reportProblem({ category: 'delivery', message: 'O entregador não encontrou o endereço.', screen: 'pedido' });
```

Categorias: `order`, `payment`, `catalog`, `delivery` e `other`. A mensagem tem de 10 a 2000 caracteres.
