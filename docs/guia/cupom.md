---
id: cupom
title: Cupom
sidebar_position: 7
---

# Cupom

## Cupons do comprador

```ts
const { coupons, points_balance } = await shopper.cart.listPromotions(cartId);

for (const cupom of coupons) {
  console.log(cupom.code, cupom.discount_display, cupom.eligible, cupom.blocked_reason);
}
console.log(points_balance);
```

Cada cupom informa se vale para este pedido (`eligible`) e, quando não vale, o motivo em `blocked_reason` e quanto falta em `missing_amount`. Cupons que custam pontos de fidelidade trazem `required_points`.

## Aplicar e remover

```ts
const comCupom = await shopper.cart.addPromotion(cartId, 'ZEASY10');
console.log(comCupom.discount, comCupom.amount_value);

const semCupom = await shopper.cart.removePromotion(cartId);
console.log(semCupom.discount);
```

Um código que não existe ou não vale para o pedido responde `COUPON_INVALID`. Mostre a mensagem junto ao campo.

## Próximo passo

[Pagamento](./pagamento.md).
