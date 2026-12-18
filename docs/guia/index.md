---
id: index
title: Vitrine com o SDK
sidebar_position: 1
slug: /vitrine
---

# Vitrine com o SDK

O `@zeasy-co/sdk` permite que uma agência crie o layout de ecommerce de um lojista e use a plataforma da Zeasy para tudo que não é layout: catálogo, conta do comprador, sacola, entrega, cupom, pagamento e acompanhamento do pedido.

O lojista cadastra produtos, preços, estoque, formas de entrega e pagamento no painel da Zeasy. Sua vitrine **lê** isso e **cria o pedido** pela mesma API que a Zeasy Shop, o Hub e o Menu usam. Você não implementa regra de preço, frete, estoque, pagamento nem status: o SDK só chama a API e devolve o que ela decidiu.

## Como as peças se encaixam

```text
Navegador do comprador
   │  createBrowserStorefront  (sem chave, sem token)
   ▼
Seu servidor
   ├─ createBff      → repassa só as rotas permitidas, com a credencial
   └─ createStorefront    → catálogo e páginas renderizadas no servidor
   ▼
API da Zeasy
```

- **Credencial da API** (`zk_...`): emitida pelo lojista no painel, enviada em `Authorization: Bearer`. É segredo de servidor e **nunca** vai ao navegador.
- **Sessão do comprador**: fica num cookie `HttpOnly` gravado pelo seu servidor. O JavaScript do navegador não lê o token.
- **Pedido aberto**: cada comprador tem no máximo um pedido aberto por loja, compartilhado com os outros canais da Zeasy. A sacola da sua vitrine é esse pedido.

## O que vem a seguir

| Passo | Página |
|---|---|
| Instalar e fazer a primeira chamada | [Guia de início](./inicio.md) |
| Listar produtos e cotar preço | [Catálogo](./catalogo.md) |
| Entrar e cadastrar comprador | [Login e cadastro](./login.md) |
| Montar o pedido | [Sacola](./sacola.md) |
| Endereço e frete | [Entrega](./entrega.md) |
| Desconto | [Cupom](./cupom.md) |
| Cobrar e confirmar | [Pagamento](./pagamento.md) |
| Depois da compra | [Acompanhamento](./acompanhamento.md) |
| Navegador sem expor a chave | [BFF e navegador](./bff.md) |
| Tratar falhas | [Erros](./erros.md) |
| Todos os métodos e tipos | [Referência](./referencia/index.md) |
