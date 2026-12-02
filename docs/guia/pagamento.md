---
id: pagamento
title: Pagamento
sidebar_position: 8
---

# Pagamento

O pagamento tem dois caminhos, conforme o que o lojista aceita:

| Caminho | Quando | Como |
|---|---|---|
| **Na entrega** (dinheiro, maquininha) | forma marcada `on_delivery` | `cart.complete` |
| **Online** (Pix, cartão) | forma marcada `in_checkout` | `payment.createPix` ou `payment.createCard` |

## Formas de pagamento

```ts
const pedido = await shopper.order.retrieve(orderId);

for (const forma of pedido.payment_methods) {
  console.log(forma.id, forma.payment_type, forma.on_delivery, forma.in_checkout, forma.max_installments);
}
```

`payment_type` é `'PIX'`, `'CREDIT_CARD'`, `'DEBIT_CARD'`, `'BANK_SLIP'` ou `'CASH'`. Para cobrar com Pix, escolha a forma com `payment_type === 'PIX'`; para cartão de crédito, `'CREDIT_CARD'`.

**Só mostre formulário de cobrança (QR Code, dados do cartão) quando `forma.charged_online` for `true`.** O campo é `true` apenas se a Zeasy cobra aquela forma agora: ela está no checkout, é online e a loja tem conta aprovada cujo provedor a processa (por exemplo, um provedor só de Pix não cobra cartão). Com `false`, a forma é só informativa: o comprador a escolhe, não digita cartão nem recebe QR Code, e o lojista confirma o pagamento depois. Cartão de débito nunca é cobrado online. Não decida isso por `has_payment_provider`, que vale para a loja inteira.

Escolha a forma no pedido:

```ts
await shopper.cart.update(cartId, { payment: paymentMethodId, pay_on_delivery: true, notes: 'Troco para R$ 100' });
```

## Dados que faltam do comprador

A exigência varia por operação: confirmar o pedido pede telefone e e-mail; pagar online pede também CPF ou CNPJ. Pergunte à API o que falta e peça **só isso**:

```ts
const { missing_fields } = await shopper.cart.retrieveRequirements(cartId, 'start_online_payment');

if (missing_fields.length > 0) {
  await shopper.cart.updateCustomerFields(cartId, { phone: '11999998888', document: '12345678909' });
}
```

As operações são `confirm_order`, `confirm_pay_on_delivery` e `start_online_payment`. Se você pular essa checagem, a cobrança falha com `CUSTOMER_FIELDS_REQUIRED` e traz os campos em `error.context.missing_fields`.

## Confirmar sem pagamento online

```ts
const enviado = await shopper.cart.complete(cartId);
console.log(enviado.is_enabled, enviado.fulfillment_status);
```

`is_enabled` passa a verdadeiro: o pedido saiu do carrinho e foi enviado ao lojista.

## Pix

```ts
const cobranca = await shopper.payment.createPix(cartId, { idempotencyKey: tentativaId });
console.log(cobranca.qr_code_data, cobranca.expires_at);
```

Mostre o QR Code (`qr_code_image_url`) ou o código copia e cola (`qr_code_data`) e acompanhe o pagamento:

```ts
const situacao = await shopper.payment.retrieveStatus(cartId);
console.log(situacao.payment_status, situacao.transaction?.status);
```

Repita `status` a cada poucos segundos até `payment_status` ser `paid` (ou a transação falhar ou expirar).

## Cartão

```ts
const resultado = await shopper.payment.createCard(
  cartId,
  {
    installments: 1,
    card: { holder_name: 'MARIA SOUZA', number: '4111111111111111', expiration: '12/2030', cvv: '123', brand: 'visa' },
  },
  { idempotencyKey: tentativaId },
);
console.log(resultado.status);

await shopper.payment.createCard(cartId, { installments: 1, card_id: cartaoSalvoId }, { idempotencyKey: outraTentativaId });
```

:::danger
Número e CVV do cartão passam pelo seu servidor. Não registre o corpo da requisição em log, não grave o cartão e não envie o cartão a serviço de monitoramento.
:::

## A `idempotencyKey` é obrigatória

Em cobrança, o SDK **não** gera a chave por você. Uma chave nova a cada chamada cobraria duas vezes se o comprador repetisse depois de uma falha de rede. A regra:

- gere **uma chave por tentativa de pagamento do pedido** (por exemplo, ao abrir a tela de pagamento) e guarde-a;
- ao repetir a mesma tentativa, reenvie a **mesma** chave;
- só gere uma chave nova quando o comprador de fato começar outra tentativa (outra forma de pagamento, por exemplo).

```ts
const tentativa = crypto.randomUUID();
await shopper.payment.createPix(cartId, { idempotencyKey: tentativa });
```

## Próximo passo

[Acompanhamento](./acompanhamento.md).
