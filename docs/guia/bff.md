---
id: bff
title: BFF e navegador
sidebar_position: 10
---

# BFF e navegador

O navegador do comprador **não pode** falar direto com a Zeasy: a credencial apareceria no código da página. A solução é um BFF no seu servidor, que guarda a credencial e a sessão.

## O que o BFF faz

- repassa **só** as rotas que o SDK usa; qualquer outra responde `ROUTE_NOT_FOUND`;
- injeta a credencial e descarta qualquer chave ou token que o navegador enviar;
- prende todas as chamadas à loja configurada (o `business_slug` do navegador é trocado);
- repassa o `Idempotency-Key` e o IP do comprador;
- grava a sessão num cookie `HttpOnly`, sem `Domain`, que o JavaScript do navegador não lê;
- limita o tamanho do corpo e responde 502 quando a Zeasy não responde.

## Montar o BFF

Em Next.js (App Router), crie `app/api/zeasy/[...path]/route.ts`:

```ts
// @module
import { createBff } from '@zeasy-co/sdk/bff';

const handler = createBff({
  baseUrl: process.env.ZEASY_API_URL!,
  apiKey: process.env.ZEASY_API_KEY!,
  businessSlug: process.env.ZEASY_BUSINESS_SLUG!,
});

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
```

O handler recebe um `Request` e devolve um `Response`; funciona em qualquer framework Node que use essa interface.

| Opção | Padrão | Para que serve |
|---|---|---|
| `basePath` | `/api/zeasy` | onde o handler está montado |
| `cookiePath` | `/` | `Path` do cookie de sessão |
| `trustedProxyHops` | `1` | quantos proxies confiáveis existem à frente do BFF, para achar o IP do comprador |
| `maxBodyBytes` | 256 KiB | limite do corpo |
| `timeoutMs` | 20 s | tempo máximo por chamada à Zeasy |

:::warning
Configure `trustedProxyHops` conforme a sua hospedagem. Com o valor errado, os compradores passam a compartilhar o mesmo limite de chamadas por IP na API. Em produção, o BFF avisa no log quando não consegue ler o IP.
:::

## Usar no navegador

```ts
import { createBrowserStorefront, isZeasyError } from '@zeasy-co/sdk/browser';

const storefront = createBrowserStorefront({ basePath: '/api/zeasy' });

async function entrar(email: string, code: string) {
  try {
    const { customer } = await storefront.auth.verifyLoginCode({ email }, code);
    return customer;
  } catch (error) {
    if (isZeasyError(error) && error.code === 'OTP_INVALID') return null;
    throw error;
  }
}

async function adicionar(skuId: string) {
  const lote = { lines: [{ sku_id: skuId, quantity: 1, customizations: [], components: [] }] };
  const { cart } = await storefront.cart.retrieve({ batches: [lote] });
  return cart;
}
```

O cliente de navegador tem os mesmos módulos do cliente de servidor (`product`, `auth`, `customer`, `cart`, `order`, `payment`, `problemReport`), mas **sem `withSession`**: a sessão é o cookie, que o navegador envia sozinho. `verifyLoginCode` e `verifySignupCode` devolvem só o `customer`.

## Misturar servidor e navegador

Páginas de catálogo se beneficiam de renderização no servidor (SEO, velocidade): use `createStorefront` nos componentes de servidor. Ações do comprador (login, sacola, pagamento) rodam no navegador com `createBrowserStorefront`.

O repositório do SDK traz um exemplo completo em `examples/next-storefront`.

## Checklist de segurança

- A credencial só existe em variável de ambiente do servidor.
- O código do navegador importa `@zeasy-co/sdk/browser`, nunca `@zeasy-co/sdk`.
- Não registre corpos de requisição do pagamento.
- Sirva a vitrine em HTTPS, para o cookie de sessão trafegar protegido.
- O logout apaga o cookie, mas não invalida o token na API. O token nunca chega ao JavaScript do navegador, e esse é o ponto da arquitetura.
