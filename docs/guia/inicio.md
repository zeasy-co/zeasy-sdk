---
id: inicio
title: Guia de início
sidebar_position: 2
---

# Guia de início

Você precisa de Node 22 ou superior e de três informações da Zeasy:

| Informação | Para que serve |
|---|---|
| URL da API | endereço do backoffice da Zeasy |
| Chave de app | identifica o canal de venda da loja; segredo de servidor |
| Slug da loja | identifica o lojista, por exemplo `minha-loja` |

:::danger
A chave de app dá acesso ao canal de venda da loja. Nunca a coloque em código de navegador, no repositório ou em log. Guarde-a em variável de ambiente do servidor.
:::

## Instalar

```bash
npm install @zeasy-co/sdk
```

## Primeira chamada

```ts
import { createZeasy } from '@zeasy-co/sdk';

const zeasy = createZeasy({
  baseUrl: process.env.ZEASY_API_URL!,
  appKey: process.env.ZEASY_APP_KEY!,
  businessSlug: process.env.ZEASY_BUSINESS_SLUG!,
});

const context = await zeasy.context.get();
console.log(context.business.name, context.brand.primary_color);

const produtos = await zeasy.catalog.listAll();
console.log(`${produtos.length} produtos`);
```

`context.get()` devolve o nome e os dados da loja, a marca (logo, cores, fonte, redes sociais) e o estado do canal. Use a marca para montar o seu layout com as cores do lojista.

## Se algo falhar

Toda falha da API chega como `ZeasyError`, com `code`, `status` e `requestId`:

```ts
import { createZeasy, isZeasyError } from '@zeasy-co/sdk';

try {
  await zeasy.context.get();
} catch (error) {
  if (isZeasyError(error) && error.code === 'APP_IDENTITY_REQUIRED') {
    console.error('A chave de app está errada ou ausente.');
  } else {
    throw error;
  }
}
```

A lista dos códigos está em [Erros](./erros.md).

## Próximo passo

[Catálogo](./catalogo.md): listar produtos e cotar o preço de uma configuração.
