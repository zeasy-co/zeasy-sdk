---
id: inicio
title: Guia de início
sidebar_position: 2
---

# Guia de início

Você precisa de Node 22 ou superior e de três informações da Zeasy:

| Informação | Para que serve |
|---|---|
| URL da API | `https://api.zeasy.cloud` |
| Credencial da API (`zk_...`) | emitida pelo lojista no painel, com os escopos da integração; segredo de servidor |
| Slug da loja | identifica o lojista, por exemplo `minha-loja` |

:::danger
A credencial da API de Integração é gerada pelo lojista no painel (Sistema, API), que marca os escopos que ela terá: `catalog:read` (ler o catálogo), `customers:write` (cadastrar e autenticar clientes), `orders:create` (criar pedidos) e `payments:write` (cobrar o pedido). Cada chamada exige o escopo da sua rota. Ela aparece uma única vez, na criação. Nunca a coloque em código de navegador, no repositório ou em log. Guarde-a em variável de ambiente do servidor.
:::

## Instalar

```bash
npm install @zeasy-co/sdk
```

## Primeira chamada

```ts
import { createStorefront } from '@zeasy-co/sdk';

const storefront = createStorefront({
  baseUrl: process.env.ZEASY_API_URL!,
  apiKey: process.env.ZEASY_API_KEY!,
  businessSlug: process.env.ZEASY_BUSINESS_SLUG!,
});

const context = await storefront.context.retrieve();
console.log(context.business.name, context.brand.primary_color);

const produtos = await storefront.product.listAll();
console.log(`${produtos.length} produtos`);
```

`context.retrieve()` devolve o nome e os dados da loja, a marca (logo, cores, fonte, redes sociais) e o estado do canal. Use a marca para montar o seu layout com as cores do lojista.

## Se algo falhar

Toda falha da API chega como `ZeasyError`, com `code`, `status` e `requestId`:

```ts
import { createStorefront, isZeasyError } from '@zeasy-co/sdk';

try {
  await storefront.context.retrieve();
} catch (error) {
  if (isZeasyError(error) && error.code === 'APP_IDENTITY_REQUIRED') {
    console.error('A credencial está errada, revogada ou sem escopo.');
  } else {
    throw error;
  }
}
```

A lista dos códigos está em [Erros](./erros.md).

## Próximo passo

[Catálogo](./catalogo.md): listar produtos e cotar o preço de uma configuração.
