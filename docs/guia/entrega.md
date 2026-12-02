---
id: entrega
title: Entrega
sidebar_position: 6
---

# Entrega

O frete é **sempre calculado pela Zeasy**. O SDK só pede as opções e aplica a que o comprador escolher: qualquer valor de frete enviado pela vitrine é ignorado.

## Entrega ou retirada

```ts
await shopper.cart.update(cartId, { order_type: 'delivery' });
await shopper.cart.update(cartId, { order_type: 'pickup' });
```

Na retirada, os pontos estão em `order.business.pickup_locations`. A entrega só se aplica a pedido do tipo `delivery`. Defina o tipo do pedido (`delivery` ou `pickup`) antes de pedir as opções de entrega.

## Endereço do pedido

```ts
const { address, auto_selected } = await shopper.cart.createAddress(cartId, {
  address_type: 'home',
  postal_code: '01419001',
  street: 'Rua das Camélias',
  number: '420',
  neighborhood: 'Jardins',
  city: 'São Paulo',
  state: 'SP',
});
console.log(address.id, auto_selected);
```

`auto_selected` diz se o endereço já virou o endereço de entrega do pedido. Para usar um endereço que o comprador já tinha, escolha-o:

```ts
await shopper.cart.update(cartId, { delivery_address_id: addressId });
```

## Opções e aplicação

```ts
const { options, distance_km } = await shopper.cart.listShippingOptions(cartId);
console.log(distance_km);

for (const opcao of options) {
  console.log(opcao.type_display, opcao.fee, opcao.estimated_time);
}

const pedido = await shopper.cart.addShippingMethod(cartId, { id: options[0].id, rule_id: options[0].rule_id });
console.log(pedido.delivery_fee, pedido.amount_value);

await shopper.cart.deleteShippingMethod(cartId);
```

- A opção aplicada está em `pedido.delivery.option_id`. Marque como selecionada a opção com `opcao.id === pedido.delivery.option_id`. Não use `delivery.id` (é o id do pedido) nem `delivery.rule_id`: com transportadora (PAC, SEDEX) várias opções compartilham a mesma regra, e só `option_id` as distingue.
- Sem endereço no pedido, `options` responde `DELIVERY_OPTIONS_UNAVAILABLE`: peça o endereço antes.
- `free_shipping_min_amount` indica a partir de quanto o frete é grátis, quando a loja oferece.
- Depois de qualquer alteração na sacola, confira `delivery_fee` e `amount_value` no pedido devolvido em vez de assumir o valor anterior.

## Próximo passo

[Cupom](./cupom.md).
