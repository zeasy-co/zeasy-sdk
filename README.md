# @zeasy-co/sdk

Monte o frontend de uma loja com o seu próprio layout e use a Zeasy para o resto: produtos, conta do comprador, sacola, entrega, cupom, pagamento e acompanhamento do pedido.

[![npm](https://img.shields.io/npm/v/@zeasy-co/sdk)](https://www.npmjs.com/package/@zeasy-co/sdk)
[![CI](https://github.com/zeasy-co/zeasy-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/zeasy-co/zeasy-sdk/actions/workflows/ci.yml)
[![licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

## Instalação

```bash
npm install @zeasy-co/sdk
```

Requer Node 22 ou superior. Sem dependências.

## Primeiros passos

```ts
import { createStorefront } from '@zeasy-co/sdk';

const storefront = createStorefront({
  baseUrl: process.env.ZEASY_API_URL!,
  apiKey: process.env.ZEASY_API_KEY!,
  businessSlug: 'minha-loja',
});

const produtos = await storefront.product.listAll();
```

A Zeasy informa a URL da API, a credencial e o slug da loja.

> **A credencial é segredo de servidor.** Nunca a coloque no navegador, em variável pública (`NEXT_PUBLIC_*`), no HTML ou no repositório. Para a página rodar no navegador, use o BFF e o cliente de navegador, descritos abaixo.

## Onde roda cada peça

| Peça | Importe de | Roda no | Tem a credencial? |
|---|---|---|---|
| `createStorefront` | `@zeasy-co/sdk` | servidor | sim |
| `createBff` | `@zeasy-co/sdk/bff` | servidor (uma rota da sua aplicação) | sim |
| `createBrowserStorefront` | `@zeasy-co/sdk/browser` | navegador | **não** |

## Comprador logado

```ts
const { session, setCookie } = await storefront.auth.verifyLoginCode({ email }, code);
const shopper = storefront.withSession(session);

const { cart } = await shopper.cart.retrieve();
const quote = await shopper.cart.quoteLineItems(cart.order_id, batch);
await shopper.cart.createLineItems(cart.order_id, batch, quote);
```

Repasse `setCookie` ao navegador. O `logout` apaga o cookie, mas o token só expira na API: descarte-o no servidor.

## Vitrine no navegador

Monte o BFF numa rota da sua aplicação. Ele guarda a credencial e a sessão do comprador (cookie `HttpOnly`):

```ts
// app/api/zeasy/[...path]/route.ts (Next.js)
import { createBff } from '@zeasy-co/sdk/bff';

const handler = createBff({ baseUrl: process.env.ZEASY_API_URL!, apiKey: process.env.ZEASY_API_KEY!, businessSlug: 'minha-loja' });
export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
```

No navegador, o cliente tem a mesma forma, sem credencial nem token:

```ts
import { createBrowserStorefront } from '@zeasy-co/sdk/browser';

const storefront = createBrowserStorefront();
await storefront.auth.verifyLoginCode({ email }, code);
const { cart } = await storefront.cart.retrieve();
```

Exemplo completo em [`examples/next-storefront`](examples/next-storefront).

## O que o SDK oferece

Os nomes seguem um padrão: `list`, `retrieve`, `create`, `update`, `delete`, com o subrecurso no fim do nome (`createLineItems`, `listAddress`).

| Módulo | Métodos |
|---|---|
| `context` | `retrieve` |
| `product` | `list`, `listAll`, `iterate`, `listBestSellers`, `retrieve`, `quote` |
| `auth` | `retrieveConfig`, `sendLoginCode`, `verifyLoginCode`, `sendSignupCode`, `verifySignupCode`, `retrieveCodeStatus`, `logout` |
| `customer` | `retrieve`, `update`, `listAddress`, `createAddress`, `deleteAddress`, `setDefaultAddress`, `listCard`, `deleteCard` |
| `cart` | `retrieve`, `update`, `complete`, `quoteLineItems`, `createLineItems`, `retrieveLineItem`, `quoteLineItemUpdate`, `updateLineItem`, `deleteLineItem`, `deleteLineItems`, `clearLineItems`, `listShippingOptions`, `addShippingMethod`, `deleteShippingMethod`, `createAddress`, `listPromotions`, `addPromotion`, `removePromotion`, `retrieveRequirements`, `updateCustomerFields`, `updateCustomerName` |
| `order` | `retrieve`, `cancel`, `createFeedback` |
| `payment` | `createPix`, `createCard`, `retrieveStatus` |
| `problemReport` | `create` |

`context` e `product` ficam em `storefront`. O resto fica no objeto de `storefront.withSession(session)`.

## Opções

**`createStorefront`**

| Opção | Obrigatória | O que é |
|---|---|---|
| `baseUrl` | sim | endereço da API da Zeasy |
| `apiKey` | sim | credencial da API de Integração (`pk_...`), emitida pelo lojista no painel |
| `businessSlug` | sim | slug da loja |
| `timeoutMs` | não | tempo máximo de cada chamada (padrão 30 000) |
| `fetch` | não | outra implementação de `fetch` |

**`createBff`** aceita as mesmas opções (menos `fetch`) e mais:

| Opção | Padrão | O que é |
|---|---|---|
| `basePath` | `/api/zeasy` | onde a rota está montada |
| `cookiePath` | `/` | `Path` do cookie de sessão |
| `trustedProxyHops` | `1` | quantos proxies confiáveis estão na frente (IP do comprador) |
| `maxBodyBytes` | `262144` | tamanho máximo do corpo da requisição |

## Erros

Toda falha chega como `ZeasyError`. Decida pelo `code`, nunca pelo texto:

```ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await shopper.cart.createLineItems(cartId, batch, quote);
} catch (error) {
  if (isZeasyError(error) && error.code === 'PRICE_CHANGED') {
    // cote de novo e mostre o novo valor
  }
}
```

`ZeasyError` traz `code`, `status`, `fieldPath`, `context` e `requestId`. Todos os códigos, com o que fazer em cada um, estão em [`docs/guia/erros.md`](docs/guia/erros.md) e no objeto `errorCodes`.

## Para mais

- [Guias](docs/guia): início, catálogo, login, sacola, entrega, cupom, pagamento e acompanhamento.
- [`docs/sdk-docs-llm.md`](docs/sdk-docs-llm.md): tudo isso num arquivo só, para colar num assistente de código (Claude ou outro). Link direto: https://raw.githubusercontent.com/zeasy-co/zeasy-sdk/main/docs/sdk-docs-llm.md
- [Contribuir](CONTRIBUTING.md).

## Licença

MIT. Veja [`LICENSE`](LICENSE).
