# Changelog

## [Unreleased]

### Adicionado
- `@zeasy-co/sdk/webhooks`, para o servidor da agência: `constructWebhookEvent` confere a assinatura `X-Zeasy-Signature` do corpo bruto e devolve o evento tipado (`order.created`, `order.paid`, `order.status_changed`, `stock.decremented`); `verifyWebhookSignature` devolve só sim ou não; `WebhookVerificationError` traz `WEBHOOK_SIGNATURE_INVALID` ou `WEBHOOK_PAYLOAD_INVALID`. Guia `Receber webhooks`.
- `analytics` no cliente de navegador: `init()` lê do contexto da loja as ferramentas de marketing ligadas pelo lojista (`ChannelContext.marketing.trackers`), `setConsent()` registra o consentimento do comprador e `track()` dispara `view_item`, `add_to_cart`, `begin_checkout` e `purchase` em Google Analytics 4, Pixel da Meta e Pixel do TikTok, com `eventId` para a Zeasy e a ferramenta contarem a venda uma vez. Sem consentimento ou sem ferramenta ligada, nada é disparado. O SDK não carrega o código base das ferramentas.
- `analytics.attribution()` e `analytics.checkoutFields()`: origem da visita (UTM, `fbclid`, `gclid`, `ttclid`, cookies da Meta e do TikTok) e consentimento, para enviar em `cart.update` (`CartChanges.attribution` e `marketing_consent`).
- O BFF preenche `client_ip` e `client_user_agent` da origem com o IP e o navegador reais do comprador e descarta o que o navegador mandar nesses campos.
- Guia `Marketing e rastreamento`.

## [0.3.1] - 2026-12-18

### Alterado
- **Quebra de contrato:** os códigos de erro da credencial passam a `API_KEY_INVALID`, `API_SCOPE_DENIED` e `API_BUSINESS_MISMATCH` (antes `PARTNER_*`), como o backend devolve; novo `API_JSON_REQUIRED`. A tabela de erros dos guias e o `sdk-docs-llm.md` acompanham.

## [0.3.0] - 2026-12-18 (não publicada)

### Alterado
- Documentação (guias e `sdk-docs-llm.md`): a credencial `zk_...` substitui a "chave de app" na lista do que a agência recebe, e a URL da API é `https://api.zeasy.cloud`. A variável sugerida passa a ser `ZEASY_API_KEY`.
- **Quebra de contrato:** `apiKey` passa a ser enviada como `Authorization: Bearer zk_...` (antes `PartnerKey pk_...`). Chaves novas começam com `zk_`; o esquema antigo deixou de ser aceito pela API.

## [0.2.2] - 2026-12-02

### Adicionado
- `OrderPaymentMethod.charged_online`: `true` só quando a Zeasy cobra a forma agora. O guia de pagamento manda mostrar formulário de cobrança só nesse caso.
- `OrderDetail.delivery.option_id`: id da opção de entrega aplicada. O guia de entrega explica como marcar a opção escolhida.

### Alterado
- Documentação (guias e `sdk-docs-llm.md`): o pedido devolvido é a fonte da verdade; não guardar o id da sacola entre sessões e refazer a sacola depois do login; sessão e `CUSTOMER_AUTH_REQUIRED`; opção de entrega aplicada, várias opções por regra e descarte ao trocar endereço; não engolir erro e pedir status e `error.code` ao depurar.

## [0.2.1] - 2026-12-01

### Alterado
- Documentação: a credencial da API de Integração deixa de ser descrita como acesso à "vitrine"; os escopos são independentes e a mensagem do erro `PARTNER_SCOPE_DENIED` pede o escopo da chamada.
- Guia do catálogo descreve a busca (sem acento, palavras em qualquer ordem, vários campos).

## [0.2.0] - 2026-11-30

### Adicionado
- Módulo `@zeasy-co/sdk/selection`: lógica de escolha de produto em funções puras, sem rede nem framework. Cobre variações (eixos `single`, `multiple` e `quantity`), adicionais, partes de combo, regras de quantidade da `sales_policy` (mínimo, máximo, incremento, caixa fechada), faixas de preço, lista de pendências (`selectionProblems`), montagem das linhas (`toLines`) e descrição de linhas da sacola e do pedido.
- Guia "Variações e opções".

### Alterado (quebra de API)
- `createZeasy` virou `createStorefront`; `createZeasyBrowser` virou `createBrowserStorefront`. Tipos: `Zeasy` → `Storefront`, `ZeasySession` → `StorefrontSession`, `ZeasyConfig` → `StorefrontConfig`, `ZeasyBrowser` → `BrowserStorefront`, `OrderChanges` → `CartChanges`, `CatalogListOptions` → `ProductListOptions`.
- Os módulos seguem um padrão só: verbos `list`, `retrieve`, `create`, `update`, `delete`, com o subrecurso no fim do nome.
- `catalog` virou `product` (`bestSellers` → `listBestSellers`, `get` → `retrieve`).
- A sacola tem módulo próprio, `cart`, que reúne o que estava em `orders`, `orders.lines`, `delivery`, `coupons` e `checkout`: `getOrCreate` → `cart.retrieve` (devolve `{ cart, warnings }`), `lines.add` → `createLineItems`, `lines.preview` → `quoteLineItems`, `delivery.options` → `listShippingOptions`, `delivery.apply` → `addShippingMethod`, `coupons.apply` → `addPromotion`, `checkout.confirm` → `complete`.
- O pedido fechado ficou em `order` (`retrieve`, `cancel`, `createFeedback`); o relato de problema em `problemReport.create`.
- `customer`: `me` → `retrieve`, `addresses.*` e `cards.*` viraram `listAddress`, `createAddress`, `deleteAddress`, `setDefaultAddress`, `listCard`, `deleteCard`.
- `payment`: `pix`, `card` e `status` viraram `createPix`, `createCard` e `retrieveStatus`.
- `context.get` → `retrieve`; `auth.config` → `retrieveConfig`; `auth.codeStatus` → `retrieveCodeStatus`.
- README reescrito e `CONTRIBUTING.md` com o que é de quem mantém o repo.

Tabela completa de migração (nome antigo → novo):

| Antes | Agora |
|---|---|
| `orders.getOrCreate` | `cart.retrieve` |
| `orders.update` | `cart.update` |
| `orders.get` | `order.retrieve` |
| `orders.cancel` | `order.cancel` |
| `orders.lines.preview` | `cart.quoteLineItems` |
| `orders.lines.add` | `cart.createLineItems` |
| `orders.lines.get` | `cart.retrieveLineItem` |
| `orders.lines.previewEdit` | `cart.quoteLineItemUpdate` |
| `orders.lines.update` | `cart.updateLineItem` |
| `orders.lines.remove` | `cart.deleteLineItem` |
| `orders.lines.removeMany` | `cart.deleteLineItems` |
| `orders.lines.clear` | `cart.clearLineItems` |
| `delivery.options` | `cart.listShippingOptions` |
| `delivery.apply` | `cart.addShippingMethod` |
| `delivery.discard` | `cart.deleteShippingMethod` |
| `delivery.addAddress` | `cart.createAddress` |
| `coupons.list` | `cart.listPromotions` |
| `coupons.apply` | `cart.addPromotion` |
| `coupons.remove` | `cart.removePromotion` |
| `checkout.requirements` | `cart.retrieveRequirements` |
| `checkout.fillCustomerFields` | `cart.updateCustomerFields` |
| `checkout.setCustomerName` | `cart.updateCustomerName` |
| `checkout.confirm` | `cart.complete` |
| `feedback.rate` | `order.createFeedback` |
| `feedback.reportProblem` | `problemReport.create` |
| `catalog.listAll` | `product.listAll` |
| `catalog.bestSellers` | `product.listBestSellers` |
| `catalog.get` | `product.retrieve` |
| `catalog.list`, `iterate`, `quote` | `product.list`, `iterate`, `quote` |

### Adicionado
- `apiKey` em `createZeasy` e `createBff`: credencial da API de Integração (`pk_...`) enviada como `Authorization: PartnerKey`. `appKey` segue valendo só para os apps da Zeasy.
- Códigos de erro `PARTNER_KEY_INVALID`, `PARTNER_SCOPE_DENIED` e `PARTNER_BUSINESS_MISMATCH` no guia de erros.
- `npm run docs:llm`: gera e versiona `docs/sdk-docs-llm.md`, documento único com instruções, guias, erros e tipos, para a agência colar num assistente de código.

### Alterado
- Guias de pagamento e entrega dizem quais valores de `payment_type` existem e que o tipo do pedido vem antes das opções de entrega.

## [0.1.0] - 2026-11-30

### Adicionado
- Cliente `createZeasy` com transporte por `fetch`, chave de app no cabeçalho `X-Zeasy-App-Key` e timeout configurável.
- `ZeasyError` tipado sobre o envelope de erro da API (`code`, `status`, `fieldPath`, `context`, `requestId`) e `NETWORK_ERROR` para falha de rede.
- Módulo `context`: marca, dados da loja e estado do canal.
- Módulo `catalog`: `list`, `listAll`, `iterate`, `bestSellers`, `get` e `quote`.
- Módulo `auth`: `config`, `sendLoginCode`, `verifyLoginCode`, `sendSignupCode`, `verifySignupCode`, `codeStatus`; os `verify*` devolvem `{ customer, session, setCookie }`.
- `withSession(token)`: cliente preso à sessão de um comprador, com `auth.logout`, `customer` (perfil, endereços, cartões) e `orders`.
- `orders`: `getOrCreate` (com `batches`), `get`, `update`, `cancel`; `orders.lines`: `preview`, `add`, `get`, `previewEdit`, `update`, `remove`, `removeMany`, `clear`, com `Idempotency-Key` automática e as versões esperadas tiradas da cotação.
- `delivery`: `options`, `apply`, `discard`, `addAddress`. `coupons`: `list`, `apply`, `remove`.
- `checkout`: `requirements`, `fillCustomerFields`, `setCustomerName`, `confirm`.
- `payment`: `pix`, `card`, `status`; `Idempotency-Key` obrigatória e sem valor padrão nas cobranças.
- `feedback`: `rate` e `reportProblem`.
- `sessionFromCookie` para ler `store_token` do cabeçalho `Cookie` da requisição.
- `@zeasy-co/sdk/bff`: `createBff`, handler `Request` → `Response` com lista fechada de rotas, chave de app injetada, loja presa, limite de corpo, IP do comprador e cookie de sessão regravado sem `Domain`.
- `@zeasy-co/sdk/browser`: `createZeasyBrowser`, os mesmos módulos sem chave nem token, pela sessão em cookie do BFF; `auth.verify*` devolve só o cliente.
- Exemplo `examples/next-storefront` (catálogo no servidor; login, sacola e fechamento no navegador).
- `errorCodes`: catálogo tipado dos códigos de `ZeasyError` com significado e ação; `FeedbackReason` tipado.
- Documentação para agências em `docs/guia` (início, sete fluxos, BFF e navegador, erros), referência gerada pelo TypeDoc e scripts `docs`, `docs:check` (compila cada trecho `ts` contra o SDK), `docs:erros`, `docs:reference` e `docs:sync` (publica no `docs-app`).
- Licença MIT.
- Pacote renomeado para `@zeasy-co/sdk` (o escopo `@zeasy` não estava disponível no npm).
- Metadados do pacote, workflow de CI e workflow de release (tag `vX.Y.Z` na `main` publica no npm com provenance).
- Pacote ESM e CJS com tipos.

### Alterado
- Guias e exemplo usam `ZEASY_API_KEY` e dizem como o lojista gera a credencial no painel.
- Guias de pagamento e entrega dizem quais valores de `payment_type` existem e que o tipo do pedido vem antes das opções de entrega.
