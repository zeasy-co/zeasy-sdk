---
id: login
title: Login e cadastro
sidebar_position: 4
---

# Login e cadastro

Não existe compra anônima: o pedido pertence a um comprador. A entrada é por **código de uso único** enviado ao contato (e-mail ou telefone, conforme a loja), sem senha.

## Como a loja identifica o comprador

```ts
const config = await storefront.auth.retrieveConfig();
console.log(config.login_identity_kind, config.signup_allowed);
```

`login_identity_kind` diz se o contato é `email` ou `phone`; `signup_allowed` diz se a loja aceita cadastro novo. Monte o formulário a partir disso.

## Entrar

```ts
await storefront.auth.sendLoginCode({ email });
const { customer, session, setCookie } = await storefront.auth.verifyLoginCode({ email }, code);
console.log(customer.name, setCookie.length);
```

## Cadastrar

```ts
await storefront.auth.sendSignupCode({ email }, 'Maria Souza');
const entrada = await storefront.auth.verifySignupCode({ email }, code, 'Maria Souza');
console.log(entrada.customer.id);
```

Se o contato não existe, o login responde `CUSTOMER_NOT_FOUND`: ofereça o cadastro. `codeStatus` informa se o último código foi entregue.

## A sessão

`verify*` devolve três coisas:

| Retorno | Para que serve |
|---|---|
| `customer` | perfil do comprador |
| `session` | token da sessão (7 dias) |
| `setCookie` | cabeçalhos `Set-Cookie` da API |

Com a sessão você cria o cliente do comprador. O SDK não guarda estado: cada cliente nasce preso a um token.

```ts
const shopper = storefront.withSession(sessionToken);
const perfil = await shopper.customer.retrieve();
console.log(perfil.email, perfil.addresses.length);
```

:::tip
Usando o [BFF](./bff.md), você não lida com token nem com cookie: o BFF guarda a sessão num cookie `HttpOnly` e o navegador usa `createBrowserStorefront`. Esta página descreve o caminho de servidor, para quem gerencia a sessão por conta própria.
:::

### Guardar a sessão no seu servidor

Grave o token num cookie `HttpOnly` seu e leia-o de volta com `sessionFromCookie`:

```ts
import { sessionFromCookie } from '@zeasy-co/sdk';

async function sacolaAtual(request: Request) {
  const token = sessionFromCookie(request.headers.get('cookie'));
  if (!token) return null;
  const { cart } = await storefront.withSession(token).cart.retrieve();
  return cart;
}
```

Se repassar o `Set-Cookie` da API ao navegador, troque o `Path` e remova o `Domain`: a API grava o cookie com o caminho da loja. O BFF faz isso por você.

### Depois do login

1. Chame `cart.retrieve()` com a sessão nova. Se havia itens na sacola local, envie-os em `batches`.
2. Descarte qualquer id de sacola ou pedido guardado antes do login.
3. Só então chame entrega, cupom e pagamento.

Chamadas de sacola ou checkout antes da sessão existir respondem `CUSTOMER_AUTH_REQUIRED` (401). Com o BFF, a sessão está no cookie `HttpOnly` `store_token`; se as chamadas seguintes voltam 401 logo após o login, confira nas DevTools (Application, Cookies) se o cookie foi gravado e se o `cookiePath` do BFF cobre as rotas do checkout.

## Dados do comprador

```ts
await shopper.customer.update({ name: 'Maria Souza' });

const endereco = await shopper.customer.createAddress({
  postal_code: '01419001',
  street: 'Rua das Camélias',
  number: '420',
  neighborhood: 'Jardins',
  city: 'São Paulo',
  state: 'SP',
  is_default: true,
});
console.log(endereco.id);

const lista = await shopper.customer.listAddress();
console.log(lista.results.length);
await shopper.customer.setDefaultAddress(addressId);
```

A API não deixa remover o único endereço cadastrado (`VALIDATION_ERROR`).

## Sair

```ts
const saida = await shopper.auth.logout();
console.log(saida.setCookie);
```

:::warning
O logout apaga o cookie, mas **não invalida o token** na API: ele continua válido até expirar. Por isso o token nunca deve chegar ao JavaScript do navegador, que é o que o BFF garante.
:::

## Próximo passo

[Sacola](./sacola.md).
