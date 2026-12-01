# @zeasy-co/sdk

SDK Node da Zeasy para montar vitrines de ecommerce sobre a plataforma. Roda no servidor: a chave de app é segredo e nunca vai ao navegador.

```ts
import { createZeasy, isZeasyError } from '@zeasy-co/sdk';

const zeasy = createZeasy({
  baseUrl: process.env.ZEASY_API_URL!,
  appKey: process.env.ZEASY_APP_KEY!,
  businessSlug: 'minha-loja',
});

const produtos = await zeasy.catalog.listAll();
```

Comprador logado:

```ts
const { session, setCookie } = await zeasy.auth.verifyLoginCode({ email }, code);
const me = zeasy.withSession(session);
const { order } = await me.orders.getOrCreate();
```

Repasse `setCookie` ao navegador. O `logout` apaga o cookie, mas o token só expira na API: descarte-o no servidor.

## Vitrine com navegador

A chave de app nunca vai ao navegador. Monte o BFF no servidor e use o cliente de navegador, que não tem chave nem token:

```ts
// app/api/zeasy/[...path]/route.ts (Next.js)
import { createBff } from '@zeasy-co/sdk/bff';

const handler = createBff({ baseUrl: process.env.ZEASY_API_URL!, appKey: process.env.ZEASY_APP_KEY!, businessSlug: 'minha-loja' });
export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
```

```ts
// componente de cliente
import { createZeasyBrowser } from '@zeasy-co/sdk/browser';

const zeasy = createZeasyBrowser();
await zeasy.auth.verifyLoginCode({ email }, code); // a sessão vai para um cookie HttpOnly
const { order } = await zeasy.orders.getOrCreate();
```

O BFF só repassa as rotas do SDK, troca a loja do navegador pela configurada, repassa `Idempotency-Key` e o IP do comprador (`trustedProxyHops`) e regrava o cookie de sessão com `Path` próprio (`cookiePath`, padrão `/`). Exemplo completo em `examples/next-storefront`.

Erros da API chegam como `ZeasyError` com `code`, `status`, `fieldPath`, `context` e `requestId`.

Requer Node 22 ou superior.

## Usar com um assistente de código

O arquivo [`docs/vitrine-para-claude.md`](docs/vitrine-para-claude.md) reúne instruções, guias, códigos de erro e tipos do SDK. Cole o conteúdo no início de uma conversa com o Claude (ou outro assistente de código) e peça a tela que quiser montar. Link direto para copiar: https://raw.githubusercontent.com/zeasy-co/zeasy-sdk/main/docs/vitrine-para-claude.md

## Documentação

Os guias ficam em `docs/guia` e são a fonte da documentação publicada no `docs-app`. `npm run docs` regenera a página de erros e a referência, compila todo trecho `ts` dos guias contra o SDK (a documentação quebra junto com a API) e sincroniza com o `docs-app`. Não edite a cópia no `docs-app`.

## Licença

MIT. Veja `LICENSE`.
