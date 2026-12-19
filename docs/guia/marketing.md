---
id: marketing
title: Marketing e rastreamento
sidebar_position: 9.5
---

# Marketing e rastreamento

O lojista liga Google Analytics 4, Pixel da Meta e Pixel do TikTok uma vez, no painel da Zeasy. Você não guarda nenhum ID: o SDK lê quais ferramentas estão ligadas e dispara os eventos só nelas.

O SDK **não carrega** o código das ferramentas. A página inclui o código base de cada uma (o que cria `gtag`, `fbq` e `ttq`), com os IDs que o lojista informou, que vêm de `analytics.init()`.

## Passo a passo

```ts
// @module
import { createBrowserStorefront } from '@zeasy-co/sdk/browser';

const storefront = createBrowserStorefront();

const ferramentas = await storefront.analytics.init();
console.log(ferramentas);

storefront.analytics.setConsent(true);

storefront.analytics.track({
  name: 'add_to_cart',
  items: [{ id: 'SKU-1', name: 'Camiseta', price: 50, quantity: 2 }],
});
```

`init` devolve `[{ provider: 'meta_pixel', id: '123456789012345' }]`, por exemplo. `setConsent(true)` só depois de o comprador aceitar o aviso de cookies da sua loja: **sem consentimento, nada é disparado**, nem no navegador nem pela Zeasy no servidor.

## Eventos

| `name` | Quando disparar |
|---|---|
| `view_item` | O comprador abriu um produto |
| `add_to_cart` | Um item entrou na sacola |
| `begin_checkout` | O comprador começou a fechar o pedido |
| `purchase` | O pedido foi enviado ou pago; exige `transactionId` |

O valor padrão é a soma de preço × quantidade dos itens, e a moeda padrão é `BRL`. Use `value` e `currency` para informar outro.

`track` devolve o `eventId` que foi enviado, ou `null` quando nada foi disparado (sem consentimento ou sem ferramenta ligada). Em `purchase`, o `eventId` é o `transactionId`, que deve ser o `order_id` do pedido: a Zeasy usa o mesmo identificador ao enviar a compra pelo servidor, e as ferramentas contam a venda uma vez só.

## Origem da venda

Antes de enviar o pedido, leve a origem da visita e o consentimento para a Zeasy:

```ts
// @module
import { createBrowserStorefront } from '@zeasy-co/sdk/browser';

const storefront = createBrowserStorefront();
const cartId = 'LOJ000123';

await storefront.cart.update(cartId, storefront.analytics.checkoutFields());
```

`checkoutFields()` devolve `attribution` (UTM, identificadores de clique `fbclid`, `gclid` e `ttclid`, cookies da Meta e do TikTok, página de entrada e origem da visita) e `marketing_consent`. Sem consentimento, a origem não vai. O BFF acrescenta o IP e o navegador reais do comprador; o que o navegador mandar nesses dois campos é descartado.

Com isso a Zeasy envia a compra pelo servidor quando o pagamento confirma, inclusive o Pix pago depois que o comprador saiu da página.
