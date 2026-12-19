# Construir uma vitrine com o @zeasy-co/sdk (v0.3.1)

Este documento é o contexto completo para você, assistente de código, ajudar uma agência a construir o layout de ecommerce de uma loja sobre a plataforma Zeasy.

## Como trabalhar

- Responda em português. Escreva código TypeScript.
- Use somente o que está neste documento. Se uma função, rota ou campo não aparece aqui, ele não existe: não invente. Diga que não existe e pergunte.
- O SDK não calcula preço, frete, desconto, estoque nem status. Mostre o que a API devolve e nunca recalcule no front.
- A credencial da API (`apiKey`, `zk_...`) é um segredo de servidor. Ela nunca vai para o navegador, para o HTML, para variável pública (`NEXT_PUBLIC_*`) nem para o repositório. O navegador usa o BFF e o cliente de navegador descritos adiante.
- O pedido aberto do comprador é a sacola. Toda alteração de linha exige cotar antes (`preview`) e gravar com a cotação.
- Toda cobrança (Pix e cartão) exige `idempotencyKey`. Gere uma por tentativa de pagamento e reuse a mesma ao repetir a mesma tentativa.
- O pedido devolvido por toda alteração (item, endereço, entrega, cupom) é a fonte da verdade. Substitua o pedido em estado por ele e derive de lá a seleção da entrega, o frete, o desconto e o total. Não mantenha estado paralelo nem recalcule.
- Nunca guarde o id da sacola ou do pedido entre sessões (localStorage, cookie próprio, URL). Depois de login, cadastro ou logout, chame `cart.retrieve()` e use só o `cart.id` que ele devolver: o pedido é do comprador, e outro comprador recebe `ORDER_NOT_FOUND`.
- Não chame sacola, pedido ou checkout antes de existir sessão: sem ela a API responde `CUSTOMER_AUTH_REQUIRED` (401).
- Nunca engula um erro: mostre ao comprador a `message` do `ZeasyError`. Ao depurar, peça primeiro o status e o `error.code` da resposta, na aba Network, antes de alterar o código.
- Decida erros por `error.code`, nunca pelo texto de `message`. A tabela de códigos está no fim.
- Número de cartão e CVV passam pelo seu servidor só em trânsito, sem log e sem gravação.

## O que a agência precisa receber da Zeasy

| Informação | Variável sugerida |
|---|---|
| URL da API (`https://api.zeasy.cloud`) | `ZEASY_API_URL` |
| Credencial da API (`zk_...`) | `ZEASY_API_KEY` |
| Slug da loja | `ZEASY_BUSINESS_SLUG` |

## Instalação

```bash
npm install @zeasy-co/sdk
```

Requer Node 22 ou superior. O pacote tem três entradas: `@zeasy-co/sdk` (servidor), `@zeasy-co/sdk/bff` (rota que repassa as chamadas do navegador) e `@zeasy-co/sdk/browser` (cliente do navegador).

## Fluxo geral

catálogo → login → sacola → entrega → cupom → pagamento → acompanhamento. Cada seção abaixo traz o código desse passo. Nos trechos, `storefront` é o cliente de servidor (`createStorefront`) e `shopper` é o cliente preso à sessão do comprador (`storefront.withSession(token)`). No navegador, `createBrowserStorefront()` tem a mesma forma, sem `withSession`.

---

# Guia de início

Você precisa de Node 22 ou superior e de três informações da Zeasy:

| Informação | Para que serve |
|---|---|
| URL da API | `https://api.zeasy.cloud` |
| Credencial da API (`zk_...`) | emitida pelo lojista no painel, com os escopos da integração; segredo de servidor |
| Slug da loja | identifica o lojista, por exemplo `minha-loja` |

> **Atenção:** A credencial da API de Integração é gerada pelo lojista no painel (Sistema, API), que marca os escopos que ela terá: `catalog:read` (ler o catálogo), `customers:write` (cadastrar e autenticar clientes), `orders:create` (criar pedidos) e `payments:write` (cobrar o pedido). Cada chamada exige o escopo da sua rota. Ela aparece uma única vez, na criação. Nunca a coloque em código de navegador, no repositório ou em log. Guarde-a em variável de ambiente do servidor.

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

A lista dos códigos está em Erros (seção correspondente).

## Próximo passo

Catálogo (seção correspondente): listar produtos e cotar o preço de uma configuração.

---

# Catálogo

O catálogo é público: não exige comprador logado. O que aparece é o que o lojista publicou no canal, com **preço, política de venda e disponibilidade já resolvidos** para o canal. Nunca recalcule preço no front.

## Listar

```ts
// `search` ignora acento e caixa, aceita as palavras em qualquer ordem e
// procura no nome, na categoria, na descrição e no código do produto.
const pagina = await storefront.product.list({ search: 'burger', page: 1, pageSize: 50 });
console.log(pagina.count, pagina.results.length);

const todos = await storefront.product.listAll();
const destaques = await storefront.product.listAll({ isHighlight: true });

for await (const produto of storefront.product.iterate()) {
  console.log(produto.name);
}

const maisVendidos = await storefront.product.listBestSellers({ limit: 5 });
console.log(maisVendidos.map((p) => p.is_best_seller));
```

- `list` devolve uma página (`pageSize` até 100).
- `listAll` e `iterate` percorrem todas as páginas. Em catálogo grande, prefira `iterate` ou páginas para não carregar tudo na memória.
- `listBestSellers` traz primeiro os produtos destacados pelo lojista e depois os mais vendidos; a lista pode ter mais itens que `limit` quando há muitos destaques.

## Um produto

```ts
const item = await storefront.product.retrieve(product.id);

console.log(item.name, item.price, item.compare_at_price, item.available);
for (const sku of item.skus) {
  console.log(sku.id, sku.variant_values, sku.price, sku.available_quantity);
}
```

Campos que a vitrine usa:

| Campo | O que é |
|---|---|
| `skus` | combinações vendáveis (tamanho, cor...). O pedido sempre referencia um `sku_id` |
| `axes` | as opções de variação (por exemplo, "Tamanho") e seus valores |
| `customization_groups` | adicionais e observações; cada grupo traz `min_choices`, `max_choices` e `is_required` |
| `skus[].bundle.slots` | escolhas de um combo, com `min_choices` e `max_choices` |
| `price`, `compare_at_price` | preço atual e preço "de"; `is_from_price` indica "a partir de" |
| `available`, `skus[].available_quantity` | `available` diz se pode comprar; `available_quantity` traz o saldo quando a API o informa |
| `sales_policy` | mínimo, múltiplos e caixa de venda, quando o lojista define |

## Cotar uma configuração

Antes de colocar na sacola, cote. A cotação calcula o total com adicionais, combo e regra de quantidade, **sem gravar nada**:

```ts
import type { LineInput } from '@zeasy-co/sdk';

const linha: LineInput = {
  sku_id: product.skus.find((sku) => sku.available)!.id,
  quantity: 2,
  customizations: [{ choice_id: 'id-da-opcao', units: 1 }],
  components: [],
  observation: 'Sem cebola',
};

const cotacao = await storefront.product.quote(product.id, [linha], {
  catalogVersion: product.catalog_configuration_version,
});
console.log(cotacao.batch_total, cotacao.lines[0].unit_price);
```

Com variações, combos ou adicionais obrigatórios, não escolha o SKU na mão: use o módulo de Variações e opções (seção correspondente), que resolve o SKU e monta as linhas.

Se faltar uma escolha obrigatória, a API responde com `CUSTOMIZATION_MIN_NOT_MET` (adicionais) ou `BUNDLE_SLOT_MIN_NOT_MET` (combo), e o `fieldPath` aponta a linha e o campo. Mostre a mensagem e peça a escolha.

## Próximo passo

Login e cadastro (seção correspondente): o pedido exige um comprador identificado.

---

# Variações e opções

Um produto pode pedir escolhas antes de ir para a sacola: tamanho, adicionais obrigatórios, partes de um combo, quantidades por sabor, caixa fechada. O módulo `@zeasy-co/sdk/selection` guarda essas escolhas, diz o que falta e monta as linhas que a API espera. Ele é feito só de funções puras, sem rede e sem React: serve em qualquer framework, no navegador ou no servidor.

> **Nota:** As regras de preço, estoque e validade continuam sendo da API. O módulo só impede que a tela envie uma seleção que a API já sabe que vai recusar e explica o motivo ao comprador. No fim, sempre cote com `product.quote`.

## O que o catálogo descreve

| Campo do produto | O que significa |
|---|---|
| `axes` | variações (tamanho, cor, sabor). Cada eixo tem `selection.mode`: `single` (escolhe um valor), `multiple` ou `quantity` (distribui unidades entre os valores, como "2 Abacaxi e 3 Morango") |
| `skus` | cada combinação vendável, com preço, estoque e, em combo, as `bundle.slots` |
| `customization_groups` | adicionais e personalizações: `single`, `multiple` ou `quantity`, com mínimo, máximo e unidades |
| `sales_policy` | quantidade mínima e máxima, de quanto em quanto (`increment`), caixa fechada (`case_pack`) e se mistura SKUs |

## O fluxo de uma ficha de produto

A seleção é um objeto simples. Cada função recebe a seleção e devolve uma **nova**, sem alterar a anterior:

```ts
import { initialSelection, selectValue, toggleChoice, selectionProblems, toLines } from '@zeasy-co/sdk/selection';

let selecao = initialSelection(product);

const tamanho = product.axes[0];
if (tamanho) selecao = selectValue(product, selecao, tamanho.id, tamanho.values[0].id);

const molho = product.customization_groups[0];
if (molho) selecao = toggleChoice(selecao, molho, molho.choices[0].id);

const pendencias = selectionProblems(product, selecao);
if (pendencias.length === 0) {
  const linhas = toLines(product, selecao, 'Sem cebola');
  const cotacao = await storefront.product.quote(product.id, linhas, {
    catalogVersion: product.catalog_configuration_version,
  });
  console.log(cotacao.batch_total);
}
```

`initialSelection` já marca os valores padrão do lojista. `selectionProblems` devolve frases prontas para mostrar ("Escolha Tamanho", "Molho: escolha 1 opção"); vazia, a seleção pode ir para a sacola. Para uma seção da tela específica, use `missingSections`.

## Quatro cenários

### Tamanho e adicionais obrigatórios

`selectValue` troca o valor de um eixo e descarta escolhas que deixaram de existir. `isValueSelectable` diz se um valor ainda tem SKU vendável com o que já foi escolhido, para desabilitar o botão. `toggleChoice` liga e desliga uma opção de um grupo, respeitando `max_choices`.

### Combo

O combo está no SKU escolhido: `resolveSku(product, selecao.values)?.bundle?.slots`. Use `changeComponent` para escolher as partes e `slotHint` para o texto "Escolha 1 opção". `selectionProblems` e `toLines` já levam as partes (`components`) em conta.

### Quantidades por sabor

Quando um eixo é `quantity`, o comprador reparte unidades entre os valores. `changeAxisUnits` soma ou tira uma unidade, respeitando o teto de cada valor, o total e a quantidade de valores diferentes. `toLines` devolve **uma linha por sabor**, com os mesmos adicionais repetidos em cada uma.

```ts
import { changeAxisUnits, distributingAxis, initialSelection, toLines } from '@zeasy-co/sdk/selection';

const sabores = distributingAxis(product);
let caixa = initialSelection(product);

if (sabores) {
  caixa = changeAxisUnits(product, caixa, sabores.values[0].id, 1);
  caixa = changeAxisUnits(product, caixa, sabores.values[1].id, 1);
}

console.log(toLines(product, caixa).map((linha) => linha.quantity));
```

### Venda por atacado

A `sales_policy` define a regra de quantidade da linha. O módulo calcula o passo do botão +/− e para no máximo e no estoque:

```ts
import { minQuantity, nextQuantity, quantityProblem, quantityStep, resolveSku } from '@zeasy-co/sdk/selection';

const sku = resolveSku(product, {});
console.log(minQuantity(product), quantityStep(product));

const proxima = nextQuantity(product, sku, 12, 1);
console.log(proxima.quantity, proxima.atMax);
console.log(quantityProblem(product, 7));
```

`nextQuantity` devolve `quantity: 0` quando o comprador diminui abaixo do mínimo: é o sinal para tirar o item. As faixas de preço por quantidade ficam em `activeTier(sku, quantidade)` e `nextTier(sku, quantidade)`, para avisar "leve 50 e pague menos".

## Mostrar o que já está na sacola

| Função | Para quê |
|---|---|
| `describeLines(product, linhas)` | texto das escolhas de uma configuração ainda fora da sacola |
| `describeOrderLine(linha)` | texto de uma linha já gravada no pedido |
| `lineFromOrderLine(linha)` | volta uma linha do pedido para `LineInput`, para editar |
| `selectionFromLines(product, linhas)` | reconstrói a seleção a partir das linhas, para reabrir a ficha |
| `sameConfiguration(a, b)` | duas linhas são a mesma configuração (só a quantidade muda) |

## Produto simples

`requiresConfiguration(product)` diz se a ficha precisa abrir. Se não, `quickLine(product)` devolve a linha de um toque, sem tela de escolha.

## Próximo passo

Sacola (seção correspondente).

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

> **Dica:** Usando o BFF (seção correspondente), você não lida com token nem com cookie: o BFF guarda a sessão num cookie `HttpOnly` e o navegador usa `createBrowserStorefront`. Esta página descreve o caminho de servidor, para quem gerencia a sessão por conta própria.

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

> **Atenção:** O logout apaga o cookie, mas **não invalida o token** na API: ele continua válido até expirar. Por isso o token nunca deve chegar ao JavaScript do navegador, que é o que o BFF garante.

## Próximo passo

Sacola (seção correspondente).

---

# Sacola

A sacola **é** o pedido aberto do comprador. Existe no máximo um por comprador e loja, compartilhado com os outros canais da Zeasy: se o comprador começou pelo WhatsApp e continua na sua vitrine, os itens estão lá.

## Obter a sacola aberta

```ts
const { cart, warnings } = await shopper.cart.retrieve();
console.log(cart.order_id, cart.lines.length, cart.amount_value, warnings);
```

`cart.retrieve` devolve a sacola aberta ou cria um. Se o comprador chegou com itens na sacola local, envie-os na mesma chamada:

```ts
const lote = { lines: [{ sku_id: product.skus[0].id, quantity: 1, customizations: [], components: [] }] };
const { cart } = await shopper.cart.retrieve({ batches: [lote], idempotencyKey: 'sacola-inicial-maria' });
console.log(cart.lines.length);
```

Com `batches`, a chamada leva `Idempotency-Key`. Repetir com a mesma chave **não duplica** os itens, então é seguro reenviar depois de uma falha de rede. Sem `idempotencyKey`, o SDK gera uma nova a cada chamada.

### Não guarde o id da sacola

O id da sacola pertence ao comprador logado. Não o grave em `localStorage`, em cookie próprio nem na URL para reusar depois. Se o comprador entrar, sair ou trocar de conta, o id guardado deixa de valer e a API responde `ORDER_NOT_FOUND` ("Pedido não encontrado ou sem acesso"). Depois de qualquer login, cadastro ou logout, chame `cart.retrieve()` e use apenas o `cart.id` devolvido.

## Adicionar itens: cotar, depois gravar

Gravar sempre parte de uma cotação. A cotação carrega as versões de catálogo e de preço que você viu; se algo mudar até a gravação, a API recusa em vez de cobrar um valor diferente.

```ts
const cotacao = await shopper.cart.quoteLineItems(cartId, batch);
console.log(cotacao.batch_total);

const resultado = await shopper.cart.createLineItems(cartId, batch, cotacao);
console.log(resultado.order_line_ids, resultado.data.subtotal, resultado.warnings);
```

Se o preço mudou, a gravação falha com `PRICE_CHANGED`. Cote de novo, mostre o valor novo e peça confirmação:

```ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await shopper.cart.createLineItems(cartId, batch, quote);
} catch (error) {
  if (isZeasyError(error) && error.code === 'PRICE_CHANGED') {
    const nova = await shopper.cart.quoteLineItems(cartId, batch);
    console.log('Novo total', nova.batch_total);
  } else {
    throw error;
  }
}
```

## Alterar e remover

```ts
const draft = { quantity: 3, customizations: [], components: [] };

const edicao = await shopper.cart.quoteLineItemUpdate(cartId, lineId, draft);
await shopper.cart.updateLineItem(lineId, draft, edicao);

await shopper.cart.deleteLineItem(cartId, lineId);
await shopper.cart.deleteLineItems(cartId, [lineId]);
await shopper.cart.clearLineItems(cartId);
```

`updateLineItem` usa a versão da linha vinda de `quoteLineItemUpdate`; se outra aba alterou a linha, a API responde `CONCURRENT_MODIFICATION`: recarregue o pedido e refaça.

Toda gravação aceita `{ idempotencyKey }`. Sem ela, o SDK gera uma por chamada.

## Avisos

`warnings` traz efeitos colaterais, como um cupom removido porque a sacola mudou. Mostre-os ao comprador.

## Ler e cancelar

```ts
const atual = await shopper.order.retrieve(orderId);
console.log(atual.lines.map((l) => `${l.quantity}x ${l.product_name}`));

await shopper.order.cancel(orderId);
```

## Próximo passo

Entrega (seção correspondente).

---

# Entrega

O frete é **sempre calculado pela Zeasy**. O SDK só pede as opções e aplica a que o comprador escolher: qualquer valor de frete enviado pela vitrine é ignorado.

## Entrega ou retirada

```ts
await shopper.cart.update(cartId, { order_type: 'delivery' });
await shopper.cart.update(cartId, { order_type: 'pickup' });
```

Na retirada, os pontos estão em `order.business.pickup_locations`. A entrega só se aplica a pedido do tipo `delivery`. Defina o tipo do pedido (`delivery` ou `pickup`) antes de pedir as opções de entrega.

## Endereço do pedido

```ts
const { address, auto_selected } = await shopper.cart.createAddress(cartId, {
  address_type: 'home',
  postal_code: '01419001',
  street: 'Rua das Camélias',
  number: '420',
  neighborhood: 'Jardins',
  city: 'São Paulo',
  state: 'SP',
});
console.log(address.id, auto_selected);
```

`auto_selected` diz se o endereço já virou o endereço de entrega do pedido. Para usar um endereço que o comprador já tinha, escolha-o:

```ts
await shopper.cart.update(cartId, { delivery_address_id: addressId });
```

## Opções e aplicação

```ts
const { options, distance_km } = await shopper.cart.listShippingOptions(cartId);
console.log(distance_km);

for (const opcao of options) {
  console.log(opcao.type_display, opcao.fee, opcao.estimated_time);
}

const pedido = await shopper.cart.addShippingMethod(cartId, { id: options[0].id, rule_id: options[0].rule_id });
console.log(pedido.delivery_fee, pedido.amount_value);

await shopper.cart.deleteShippingMethod(cartId);
```

- A opção aplicada está em `pedido.delivery.option_id`. Marque como selecionada a opção com `opcao.id === pedido.delivery.option_id`. Não use `delivery.id` (é o id do pedido) nem `delivery.rule_id`: com transportadora (PAC, SEDEX) várias opções compartilham a mesma regra, e só `option_id` as distingue.
- Várias opções podem compartilhar a mesma regra (por exemplo PAC e SEDEX de uma transportadora). Por isso o `id` da opção é o que a identifica; `rule_id` não.
- A opção aplicada continua no pedido ao recarregar a página: ao montar a tela, marque o rádio a partir de `pedido.delivery.option_id`, e não só no clique.
- Trocar o endereço ou o tipo do pedido (entrega, retirada) **descarta** a opção aplicada: `delivery.option_id` volta nulo e o frete, a zero, até o comprador escolher de novo. Depois dessas trocas, liste as opções de novo.
- Mostre `delivery_fee` do pedido devolvido (frete `0` é "Grátis") e `amount_value` como total, que já inclui frete e cupom.
- Sem endereço no pedido, `options` responde `DELIVERY_OPTIONS_UNAVAILABLE`: peça o endereço antes.
- `free_shipping_min_amount` indica a partir de quanto o frete é grátis, quando a loja oferece.
- Depois de qualquer alteração na sacola, confira `delivery_fee` e `amount_value` no pedido devolvido em vez de assumir o valor anterior.

## Próximo passo

Cupom (seção correspondente).

---

# Cupom

## Cupons do comprador

```ts
const { coupons, points_balance } = await shopper.cart.listPromotions(cartId);

for (const cupom of coupons) {
  console.log(cupom.code, cupom.discount_display, cupom.eligible, cupom.blocked_reason);
}
console.log(points_balance);
```

Cada cupom informa se vale para este pedido (`eligible`) e, quando não vale, o motivo em `blocked_reason` e quanto falta em `missing_amount`. Cupons que custam pontos de fidelidade trazem `required_points`.

## Aplicar e remover

```ts
const comCupom = await shopper.cart.addPromotion(cartId, 'ZEASY10');
console.log(comCupom.discount, comCupom.amount_value);

const semCupom = await shopper.cart.removePromotion(cartId);
console.log(semCupom.discount);
```

Um código que não existe ou não vale para o pedido responde `COUPON_INVALID`. Mostre a mensagem junto ao campo.

## Próximo passo

Pagamento (seção correspondente).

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

> **Atenção:** Número e CVV do cartão passam pelo seu servidor. Não registre o corpo da requisição em log, não grave o cartão e não envie o cartão a serviço de monitoramento.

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

Acompanhamento (seção correspondente).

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

---

# Receber webhooks

A Zeasy avisa o servidor da agência quando algo acontece na loja: pedido criado, pago, com status novo, ou estoque baixado. O aviso chega como um `POST` no endereço configurado na credencial. O SDK confere a assinatura e entrega o evento já tipado.

Essa parte roda **no servidor**, nunca no navegador: ela usa o `webhook_secret`, que aparece uma única vez na criação da credencial.

## Receber e conferir

```ts
// @module
import { constructWebhookEvent, WebhookVerificationError } from '@zeasy-co/sdk/webhooks';

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();

  try {
    const event = constructWebhookEvent(rawBody, request.headers.get('x-zeasy-signature'), process.env.ZEASY_WEBHOOK_SECRET!);

    if (event.type === 'order.paid') {
      console.log('Pedido pago', event.data.order_id);
    }
    return new Response(null, { status: 200 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return new Response(null, { status: 400 });
    throw error;
  }
}
```

Passe o corpo **exatamente como chegou**, em texto ou bytes, antes de qualquer `JSON.parse`. Se o framework já converteu o corpo para objeto, a assinatura não confere.

## Eventos

| `type` | Quando | Campos de `data` |
|---|---|---|
| `order.created` | O comprador fechou o pedido | `order_id`, `source`, `payment_status`, `status` |
| `order.paid` | O pagamento foi confirmado | `order_id`, `source`, `payment_status` |
| `order.status_changed` | O status do pedido mudou | `order_id`, `source`, `payment_status`, `previous_status`, `status` |
| `stock.decremented` | Uma venda baixou o estoque de um SKU do seu sistema | `external_id`, `stock_quantity` (depois da baixa) |

O envelope traz também `id`, `created_at` e `environment` (`sandbox` ou `production`). Os campos de `data` são só identificadores e estados; para o pedido completo, consulte a API.

Para tratar cada evento com o tipo certo, escolha pelo `type`:

```ts
// @module
import { constructWebhookEvent } from '@zeasy-co/sdk/webhooks';

export function handle(rawBody: string, signature: string | null) {
  const event = constructWebhookEvent(rawBody, signature, process.env.ZEASY_WEBHOOK_SECRET!);

  switch (event.type) {
    case 'order.status_changed':
      return `${event.data.previous_status} -> ${event.data.status}`;
    case 'stock.decremented':
      return `${event.data.external_id}: ${event.data.stock_quantity}`;
    default:
      return event.id;
  }
}
```

## Responder e repetir

Responda `2xx` em até 10 segundos. Qualquer outra resposta conta como falha, e a Zeasy tenta de novo com o **mesmo `id`**, até 10 vezes ao longo de cerca de dois dias.

A entrega é **pelo menos uma vez**: o mesmo evento pode chegar mais de uma vez, e fora de ordem. Guarde o `id` dos eventos que você já processou e ignore os repetidos.

Quando uma assinatura falha, `constructWebhookEvent` lança `WebhookVerificationError` com o `code` `WEBHOOK_SIGNATURE_INVALID`. Um corpo assinado que não tem formato de evento lança `WEBHOOK_PAYLOAD_INVALID`. Em ambos os casos, responda 400 e não processe nada.

Se só precisar do sim ou não, use `verifyWebhookSignature(rawBody, signature, secret)`, que devolve `true` ou `false`.

---

# Acompanhamento

Depois do envio, o pedido segue pelo painel do lojista e o status chega pela API.

## Status do pedido

```ts
const pedido = await shopper.order.retrieve(orderId);
console.log(pedido.fulfillment_status, pedido.payment_status);
```

| `fulfillment_status` | Significa |
|---|---|
| `awaiting_acceptance` | enviado, aguardando o lojista aceitar |
| `accepted` | aceito |
| `preparing` | em preparo |
| `in_transit` | a caminho |
| `delivered` | entregue |
| `cancelled` | cancelado |

`payment_status` é `pending`, `paid`, `failed` ou `refunded`.

Para acompanhar sem baixar o pedido inteiro, use `payment.retrieveStatus`, que devolve os dois status e se o pedido ainda pode ser alterado (`is_editable`).

## Cancelar

```ts
const cancelado = await shopper.order.cancel(orderId);
console.log(cancelado.message);
```

O cancelamento depende do estado do pedido; se não for possível, a API responde com um erro explicando o motivo.

## Histórico do comprador

```ts
const perfil = await shopper.customer.retrieve();
for (const recente of perfil.recent_orders) {
  console.log(recente.order_id, recente.fulfillment_status, recente.total);
}
```

## Avaliação

```ts
await shopper.order.createFeedback(orderId, 'great', { reasons: ['fast_and_practical', 'easy_to_buy'] });
await shopper.order.createFeedback(orderId, 'poor', { comment: 'Chegou frio.' });
await shopper.order.createFeedback(orderId, 'ok');
```

- `great` exige `reasons`; `comment` só vale para `poor`.
- Motivos aceitos: `fast_and_practical`, `solved_my_doubts`, `attentive_service`, `easy_to_buy` e `personalized_offers`.
- Avaliar o mesmo pedido de novo não duplica: a API informa que já foi registrada.

## Relato de problema

```ts
await shopper.problemReport.create({ category: 'delivery', message: 'O entregador não encontrou o endereço.', screen: 'pedido' });
```

Categorias: `order`, `payment`, `catalog`, `delivery` e `other`. A mensagem tem de 10 a 2000 caracteres.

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

> **Atenção:** Configure `trustedProxyHops` conforme a sua hospedagem. Com o valor errado, os compradores passam a compartilhar o mesmo limite de chamadas por IP na API. Em produção, o BFF avisa no log quando não consegue ler o IP.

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

---

# Erros

Toda falha chega como `ZeasyError`. Decida pelo `code`, nunca pelo texto da `message`:

```ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await shopper.cart.createLineItems(cartId, batch, quote);
} catch (error) {
  if (!isZeasyError(error)) throw error;
  console.error(error.code, error.status, error.fieldPath, error.context, error.requestId);
}
```

| Campo | O que é |
|---|---|
| `code` | identifica a falha; é o que o seu código deve tratar |
| `message` | texto em português, próprio para mostrar ao comprador |
| `status` | status HTTP; `0` quando não houve resposta (`NETWORK_ERROR`) |
| `fieldPath` | campo da requisição que causou a falha, quando há um (por exemplo `document`) |
| `context` | detalhes da falha (campos que faltam, opção que não vale mais) |
| `requestId` | identificador da chamada; informe-o ao suporte da Zeasy |

A API pode devolver códigos que não estão na lista. Trate o desconhecido como erro genérico: mostre `message` e registre o `requestId`.

## Códigos

Os mesmos códigos estão no objeto `errorCodes` do SDK, para você usar no código.

| Código | O que aconteceu | O que fazer |
|---|---|---|
| `APP_IDENTITY_REQUIRED` | A API não recebeu uma credencial. | Confira `ZEASY_API_KEY`. É erro de configuração, não de comprador. |
| `API_KEY_INVALID` | A credencial da API de Integração não existe ou foi revogada. | Gere outra no painel (Sistema, API) e atualize `ZEASY_API_KEY`. É erro de configuração. |
| `API_SCOPE_DENIED` | A credencial não tem o escopo que esta chamada exige. | No painel, gere uma credencial com o escopo que a chamada exige: `catalog:read`, `customers:write`, `orders:create` ou `payments:write`. |
| `API_BUSINESS_MISMATCH` | A credencial pertence a outra loja. | Use a credencial gerada na loja de `businessSlug`. |
| `API_JSON_REQUIRED` | A chamada de escrita não veio como `application/json`. | Envie o corpo em JSON. O SDK já faz isso; só acontece ao chamar a API sem ele. |
| `CHANNEL_NOT_FOUND` | A loja não tem canal de venda ativo para esta chave. | Confira o slug e se o canal foi ativado. Mostre "loja indisponível". |
| `CHANNEL_UNAVAILABLE` | A loja está pausada ou em manutenção. | Mostre `channel.maintenance_message` de `context.get()`; não ofereça compra. |
| `CUSTOMER_AUTH_REQUIRED` | Não há sessão de comprador válida. | Leve o comprador ao login e repita a chamada depois. |
| `CUSTOMER_NOT_FOUND` | Não existe conta com esse contato. | Ofereça o cadastro (`sendSignupCode`) se `auth.config().signup_allowed`. |
| `CUSTOMER_NOT_REGISTERED` | A loja só aceita clientes já cadastrados. | Informe que o acesso é restrito; não ofereça cadastro. |
| `CUSTOMER_SIGNUP_DISABLED` | A loja não aceita cadastro novo. | Esconda o cadastro quando `auth.config().signup_allowed` for falso. |
| `OTP_INVALID` | O código digitado está errado. | Peça para digitar de novo. |
| `OTP_EXPIRED` | O código expirou. | Envie um código novo. |
| `OTP_TOO_MANY_ATTEMPTS` | Muitas tentativas erradas com este código. | Envie um código novo. |
| `OTP_RATE_LIMITED` | Códigos pedidos demais para este contato. | Peça para aguardar alguns minutos antes de pedir outro. |
| `CUSTOMER_PHONE_TAKEN` | O telefone já pertence a outra conta. | Peça outro telefone ou leve o comprador a entrar na conta dele. |
| `CUSTOMER_FIELD_INVALID` | Um campo do cadastro é inválido (`fieldPath` diz qual). | Mostre `message` junto ao campo. |
| `CUSTOMER_FIELD_NOT_EDITABLE` | Este campo não pode ser alterado nesta sessão. | Não ofereça a edição deste campo. |
| `CUSTOMER_FIELDS_REQUIRED` | Faltam dados do cadastro para a operação (`context.missing_fields`). | Peça só os campos devolvidos, grave com `cart.updateCustomerFields` e repita. |
| `SESSION_BUSINESS_MISMATCH` | A sessão é de outra loja. | Descarte a sessão e leve ao login. |
| `SESSION_SCOPE_FORBIDDEN` | A sessão só vale para um pedido e não permite esta ação. | Leve o comprador ao login completo. |
| `SESSION_CONFLICT` | O navegador já tem a sessão de outro cliente. | Peça para encerrar a sessão atual antes de continuar. |
| `ORDER_NOT_FOUND` | O pedido não existe ou não é deste comprador. | Busque a sacola aberta com `cart.retrieve()`. |
| `ORDER_ACCESS_DENIED` | O comprador não tem acesso a este pedido. | Busque a sacola aberta com `cart.retrieve()`. |
| `ORDER_ALREADY_PAID` | O pedido já foi pago. | Vá para o acompanhamento; não cobre de novo. |
| `PRICE_CHANGED` | O preço mudou entre a cotação e a gravação. | Cote de novo, mostre o valor novo e peça confirmação antes de gravar. |
| `CONCURRENT_MODIFICATION` | A linha foi alterada em outra aba ou aparelho. | Recarregue o pedido e refaça a alteração. |
| `CONFIGURATION_ALREADY_EXISTS` | Esta configuração do produto já está no pedido. | Altere a quantidade da linha existente em vez de adicionar outra. |
| `INVALID_DRAFT` | A requisição de linha está incompleta (por exemplo, sem `Idempotency-Key`). | É erro de integração; corrija o código. |
| `BUNDLE_SLOT_MIN_NOT_MET` | Faltam escolhas obrigatórias no combo. | Mostre `message` e exija a escolha do grupo indicado em `context.slot_id`. |
| `CUSTOMIZATION_MIN_NOT_MET` | Faltam opções obrigatórias do produto. | Mostre `message` e exija a escolha do grupo indicado. |
| `DELIVERY_OPTIONS_UNAVAILABLE` | Não há opções de entrega para este pedido (por exemplo, sem endereço). | Peça o endereço de entrega antes de listar as opções. |
| `DELIVERY_NOT_APPLICABLE` | O pedido não é de entrega. | Ajuste `order_type` com `cart.update` antes de aplicar frete. |
| `DELIVERY_OPTION_REJECTED` | A opção de entrega escolhida não vale mais. | Liste as opções de novo e peça uma nova escolha. |
| `COUPON_INVALID` | O cupom não existe ou não vale para este pedido. | Mostre `message` e mantenha o campo aberto. |
| `PIX_UNAVAILABLE` | A loja não consegue gerar Pix agora. | Ofereça outra forma de pagamento. |
| `PAYMENT_UNAVAILABLE` | A loja não consegue cobrar online agora. | Ofereça pagamento na entrega, se a loja aceitar. |
| `PAYMENT_METHOD_UNSUPPORTED` | A forma de pagamento não é aceita neste canal. | Liste as formas em `order.payment_methods`. |
| `CARD_NOT_FOUND` | O cartão salvo não existe mais. | Atualize a lista com `customer.cards.list()`. |
| `FEEDBACK_INVALID` | A avaliação não pôde ser registrada. | Mostre `message`. |
| `IDEMPOTENCY_KEY_REUSED` | A `Idempotency-Key` já foi usada com outro conteúdo. | Gere uma chave nova para a nova operação. |
| `VALIDATION_ERROR` | A API recusou os dados enviados (`context.details` traz o motivo por campo). | Mostre o detalhe junto aos campos. |
| `THROTTLED` | Chamadas demais em pouco tempo. | Aguarde e tente de novo; evite repetir em laço. |
| `NETWORK_ERROR` | O SDK não conseguiu falar com a Zeasy (sem rede ou tempo esgotado). | Ofereça tentar de novo. Em cobrança, repita com a mesma `idempotencyKey`. |
| `INVALID_RESPONSE` | A resposta da Zeasy veio vazia ou inválida. | Trate como falha temporária e registre o `requestId`. |
| `UNKNOWN_ERROR` | A API devolveu um erro sem código. | Mostre `message` e registre o `requestId`. |
| `ROUTE_NOT_FOUND` | O BFF não repassa esta rota. | Use só os métodos do SDK; é erro de integração. |
| `PAYLOAD_TOO_LARGE` | O corpo da requisição passou do limite do BFF. | Reduza o corpo (`maxBodyBytes` do `createBff`). |
| `BACKEND_UNAVAILABLE` | O BFF não conseguiu falar com a Zeasy. | Ofereça tentar de novo. |
| `INVALID_REQUEST` | O BFF não conseguiu ler a requisição. | Confira o corpo enviado. |

---

# Tipos do SDK

Assinaturas exatas de tudo que o pacote exporta. Os nomes de tipo abreviados (por exemplo `v as PixCharge`) são resolvidos pelas definições do arquivo `payment.d.ts`.

### index.d.ts

```ts
import { C as ChannelContext, a as CatalogPage, b as CatalogItem, L as LineInput, B as BatchQuote, c as CustomerProfile, A as AuthConfig, d as AddressInput, e as AddressBookEntry, S as SavedCard, f as LineBatch, O as OrderDetail, g as OrderWarning, h as OrderMutation, i as LineDraft, D as DeliveryOptions, j as OrderAddressResult, k as AvailableCoupon, l as CustomerOperation, m as CustomerField, n as CustomerFieldsResult, F as FeedbackScore, o as FeedbackReason, P as PixCharge, p as CardChargeInput, q as CardCharge, r as PaymentStatusBody, s as ProblemCategory } from './types-DKgCtATk.js';
export { t as AddressType, u as Brand, v as BundleChoice, w as BundleSlot, x as BusinessAddress, y as BusinessHourRange, z as CardHolderAddress, E as CatalogCategory, G as ContextBusiness, H as CustomerAddress, I as CustomizationChoice, J as CustomizationGroup, K as DeliveryOption, N as DiscountInfo, Q as FulfillmentStatus, R as InputMode, T as MarketingProvider, M as MarketingTrackerInfo, U as Money, V as NewCardData, W as OrderLine, X as OrderPaymentMethod, Y as OrderSummary, Z as OrderType, _ as PaymentDisclosure, $ as PaymentDisclosureMethod, a0 as PaymentStatus, a1 as PickupLocation, a2 as ProductImage, a3 as ProfileAddress, a4 as SalesPolicy, a5 as Sku, a6 as VariantAxis } from './types-DKgCtATk.js';
import { P as ProductListOptions, b as Contact, c as CodeSent, d as CodeDelivery, e as ProfileChanges, f as AddressPage, M as MutationOptions, g as CartChanges, h as ChargeOptions } from './errors-D9sjLD1d.js';
export { i as AnalyticsEnv, A as AnalyticsEvent, j as AnalyticsEventName, k as AnalyticsItem, a as Attribution, C as CheckoutMarketing, Z as ZeasyError, m as ZeasyErrorInit, l as isZeasyError } from './errors-D9sjLD1d.js';

declare const SESSION_COOKIE = "store_token";
interface AuthSession<TCustomer = unknown> {
    customer: TCustomer;
    /** Token da sessão; passe a `zeasy.withSession(token)`. */
    session: string;
    /** Cabeçalhos `Set-Cookie` da API, para o BFF repassar ao navegador. */
    setCookie: string[];
}
/** Valor do cookie `store_token` num cabeçalho `Cookie` de requisição. */
declare function sessionFromCookie(cookieHeader: string | null | undefined): string | null;

interface StorefrontConfig {
    /** Endereço do backoffice da Zeasy, sem barra final. */
    baseUrl: string;
    /** Credencial da API de Integração (`zk_...`) com os escopos de vitrine, emitida pelo lojista no painel. Segredo de servidor: nunca vai ao navegador. */
    apiKey?: string;
    /** Chave de app do canal de venda, só para os apps da própria Zeasy. Use `apiKey`. */
    appKey?: string;
    /** Slug da loja do seller. */
    businessSlug: string;
    fetch?: typeof fetch;
    /** Padrão de 30 segundos por chamada. */
    timeoutMs?: number;
}
declare function createStorefront(config: StorefrontConfig): {
    context: {
        retrieve(): Promise<ChannelContext>;
    };
    product: {
        list: (options?: ProductListOptions) => Promise<CatalogPage>;
        iterate: (options?: Omit<ProductListOptions, "page">) => AsyncGenerator<CatalogItem>;
        listAll(options?: Omit<ProductListOptions, "page">): Promise<CatalogItem[]>;
        listBestSellers(options?: {
            limit?: number;
        }): Promise<CatalogItem[]>;
        retrieve(productId: string): Promise<CatalogItem>;
        quote(productId: string, lines: LineInput[], options?: {
            catalogVersion?: number;
        }): Promise<BatchQuote>;
    };
    auth: {
        verifyLoginCode: (contact: Contact, code: string) => Promise<AuthSession<CustomerProfile>>;
        verifySignupCode: (contact: Contact, code: string, name: string) => Promise<AuthSession<CustomerProfile>>;
        retrieveConfig(): Promise<AuthConfig>;
        sendLoginCode(contact: Contact): Promise<CodeSent>;
        sendSignupCode(contact: Contact, name: string): Promise<CodeSent>;
        retrieveCodeStatus(contact: Contact, purpose: "login" | "signup"): Promise<CodeDelivery>;
    };
    /** Cliente preso à sessão de um comprador; o SDK não guarda sessão entre chamadas. */
    withSession(session: string): {
        auth: {
            logout(): Promise<{
                message: string;
                setCookie: string[];
            }>;
        };
        customer: {
            retrieve(): Promise<CustomerProfile>;
            update(changes: ProfileChanges): Promise<CustomerProfile>;
            listAddress(options?: {
                page?: number;
                pageSize?: number;
            }): Promise<AddressPage>;
            createAddress(input: AddressInput): Promise<AddressBookEntry>;
            deleteAddress(addressId: number): Promise<void>;
            setDefaultAddress(addressId: number): Promise<unknown>;
            listCard(): Promise<SavedCard[]>;
            deleteCard(cardId: string): Promise<void>;
        };
        cart: {
            retrieve(options?: {
                batches?: LineBatch[];
            } & MutationOptions): Promise<{
                cart: OrderDetail;
                warnings: OrderWarning[];
            }>;
            update(cartId: string, changes: CartChanges): Promise<OrderDetail>;
            complete(cartId: string): Promise<OrderDetail>;
            quoteLineItems(cartId: string, batch: LineBatch): Promise<BatchQuote>;
            createLineItems(cartId: string, batch: LineBatch, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation>;
            retrieveLineItem(lineId: string): Promise<Record<string, unknown>>;
            quoteLineItemUpdate(cartId: string, lineId: string, draft: LineDraft): Promise<BatchQuote>;
            updateLineItem(lineId: string, draft: LineDraft, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation>;
            deleteLineItem(cartId: string, lineId: string, options?: MutationOptions): Promise<OrderMutation>;
            deleteLineItems(cartId: string, lineIds: string[], options?: MutationOptions): Promise<OrderMutation>;
            clearLineItems(cartId: string, options?: MutationOptions): Promise<OrderMutation>;
            listShippingOptions(cartId: string): Promise<DeliveryOptions>;
            addShippingMethod(cartId: string, option: {
                id: string;
                rule_id?: string;
            }): Promise<OrderDetail>;
            deleteShippingMethod(cartId: string): Promise<OrderDetail>;
            createAddress(cartId: string, input: AddressInput): Promise<OrderAddressResult>;
            listPromotions(cartId: string): Promise<{
                coupons: AvailableCoupon[];
                points_balance: number;
            }>;
            addPromotion(cartId: string, code: string): Promise<OrderDetail>;
            removePromotion(cartId: string): Promise<OrderDetail>;
            retrieveRequirements(cartId: string, operation: CustomerOperation): Promise<{
                operation: CustomerOperation;
                missing_fields: CustomerField[];
            }>;
            updateCustomerFields(cartId: string, values: Partial<Record<CustomerField, string>>): Promise<CustomerFieldsResult>;
            updateCustomerName(cartId: string, name: string): Promise<OrderDetail>;
        };
        order: {
            retrieve(orderId: string): Promise<OrderDetail>;
            cancel(orderId: string): Promise<{
                message: string;
            }>;
            createFeedback(orderId: string, score: FeedbackScore, extra?: {
                reasons?: FeedbackReason[];
                comment?: string;
            }): Promise<{
                message: string;
            }>;
        };
        payment: {
            createPix(cartId: string, options: ChargeOptions): Promise<PixCharge>;
            createCard(cartId: string, input: CardChargeInput, options: ChargeOptions): Promise<CardCharge>;
            retrieveStatus(cartId: string): Promise<PaymentStatusBody>;
        };
        problemReport: {
            create(report: {
                category: ProblemCategory;
                message: string;
                screen?: string;
            }): Promise<{
                message: string;
            }>;
        };
    };
};
type Storefront = ReturnType<typeof createStorefront>;
type StorefrontSession = ReturnType<Storefront['withSession']>;

interface ErrorCodeInfo {
    /** O que aconteceu, em linguagem de produto. */
    meaning: string;
    /** O que o código da vitrine deve fazer. */
    action: string;
}
/** Códigos de `ZeasyError.code` que a vitrine deve tratar. A API pode devolver outros: trate o desconhecido como erro genérico e mostre `message`. */
declare const errorCodes: {
    APP_IDENTITY_REQUIRED: {
        meaning: string;
        action: string;
    };
    API_KEY_INVALID: {
        meaning: string;
        action: string;
    };
    API_SCOPE_DENIED: {
        meaning: string;
        action: string;
    };
    API_BUSINESS_MISMATCH: {
        meaning: string;
        action: string;
    };
    API_JSON_REQUIRED: {
        meaning: string;
        action: string;
    };
    CHANNEL_NOT_FOUND: {
        meaning: string;
        action: string;
    };
    CHANNEL_UNAVAILABLE: {
        meaning: string;
        action: string;
    };
    CUSTOMER_AUTH_REQUIRED: {
        meaning: string;
        action: string;
    };
    CUSTOMER_NOT_FOUND: {
        meaning: string;
        action: string;
    };
    CUSTOMER_NOT_REGISTERED: {
        meaning: string;
        action: string;
    };
    CUSTOMER_SIGNUP_DISABLED: {
        meaning: string;
        action: string;
    };
    OTP_INVALID: {
        meaning: string;
        action: string;
    };
    OTP_EXPIRED: {
        meaning: string;
        action: string;
    };
    OTP_TOO_MANY_ATTEMPTS: {
        meaning: string;
        action: string;
    };
    OTP_RATE_LIMITED: {
        meaning: string;
        action: string;
    };
    CUSTOMER_PHONE_TAKEN: {
        meaning: string;
        action: string;
    };
    CUSTOMER_FIELD_INVALID: {
        meaning: string;
        action: string;
    };
    CUSTOMER_FIELD_NOT_EDITABLE: {
        meaning: string;
        action: string;
    };
    CUSTOMER_FIELDS_REQUIRED: {
        meaning: string;
        action: string;
    };
    SESSION_BUSINESS_MISMATCH: {
        meaning: string;
        action: string;
    };
    SESSION_SCOPE_FORBIDDEN: {
        meaning: string;
        action: string;
    };
    SESSION_CONFLICT: {
        meaning: string;
        action: string;
    };
    ORDER_NOT_FOUND: {
        meaning: string;
        action: string;
    };
    ORDER_ACCESS_DENIED: {
        meaning: string;
        action: string;
    };
    ORDER_ALREADY_PAID: {
        meaning: string;
        action: string;
    };
    PRICE_CHANGED: {
        meaning: string;
        action: string;
    };
    CONCURRENT_MODIFICATION: {
        meaning: string;
        action: string;
    };
    CONFIGURATION_ALREADY_EXISTS: {
        meaning: string;
        action: string;
    };
    INVALID_DRAFT: {
        meaning: string;
        action: string;
    };
    BUNDLE_SLOT_MIN_NOT_MET: {
        meaning: string;
        action: string;
    };
    CUSTOMIZATION_MIN_NOT_MET: {
        meaning: string;
        action: string;
    };
    DELIVERY_OPTIONS_UNAVAILABLE: {
        meaning: string;
        action: string;
    };
    DELIVERY_NOT_APPLICABLE: {
        meaning: string;
        action: string;
    };
    DELIVERY_OPTION_REJECTED: {
        meaning: string;
        action: string;
    };
    COUPON_INVALID: {
        meaning: string;
        action: string;
    };
    PIX_UNAVAILABLE: {
        meaning: string;
        action: string;
    };
    PAYMENT_UNAVAILABLE: {
        meaning: string;
        action: string;
    };
    PAYMENT_METHOD_UNSUPPORTED: {
        meaning: string;
        action: string;
    };
    CARD_NOT_FOUND: {
        meaning: string;
        action: string;
    };
    FEEDBACK_INVALID: {
        meaning: string;
        action: string;
    };
    IDEMPOTENCY_KEY_REUSED: {
        meaning: string;
        action: string;
    };
    VALIDATION_ERROR: {
        meaning: string;
        action: string;
    };
    THROTTLED: {
        meaning: string;
        action: string;
    };
    NETWORK_ERROR: {
        meaning: string;
        action: string;
    };
    INVALID_RESPONSE: {
        meaning: string;
        action: string;
    };
    UNKNOWN_ERROR: {
        meaning: string;
        action: string;
    };
    ROUTE_NOT_FOUND: {
        meaning: string;
        action: string;
    };
    PAYLOAD_TOO_LARGE: {
        meaning: string;
        action: string;
    };
    BACKEND_UNAVAILABLE: {
        meaning: string;
        action: string;
    };
    INVALID_REQUEST: {
        meaning: string;
        action: string;
    };
};
type ZeasyErrorCode = keyof typeof errorCodes;

export { AddressBookEntry, AddressInput, AddressPage, AuthConfig, type AuthSession, AvailableCoupon, BatchQuote, CardCharge, CardChargeInput, CartChanges, CatalogItem, CatalogPage, ChannelContext, ChargeOptions, CodeDelivery, CodeSent, Contact, CustomerField, CustomerFieldsResult, CustomerOperation, CustomerProfile, DeliveryOptions, type ErrorCodeInfo, FeedbackReason, FeedbackScore, LineBatch, LineDraft, LineInput, MutationOptions, OrderAddressResult, OrderDetail, OrderMutation, OrderWarning, PaymentStatusBody, PixCharge, ProblemCategory, ProductListOptions, ProfileChanges, SESSION_COOKIE, SavedCard, type Storefront, type StorefrontConfig, type StorefrontSession, type ZeasyErrorCode, createStorefront, errorCodes, sessionFromCookie };
```

### bff.d.ts

```ts
interface BffConfig {
    /** Endereço do backoffice da Zeasy. */
    baseUrl: string;
    /** Credencial da API de Integração (`zk_...`) com os escopos de vitrine; só existe aqui, nunca no navegador. */
    apiKey?: string;
    /** Chave de app do canal, só para os apps da própria Zeasy. Use `apiKey`. */
    appKey?: string;
    /** Loja única atendida por este BFF; o que o navegador mandar é substituído por ela. */
    businessSlug: string;
    /** Onde o handler está montado; o navegador chama `{basePath}/api/v1/...`. Padrão `/api/zeasy`. */
    basePath?: string;
    /** `Path` do cookie de sessão no navegador. Padrão `/`. */
    cookiePath?: string;
    /** Proxies confiáveis à frente do BFF, para achar o IP do comprador no `X-Forwarded-For`. Padrão 1. */
    trustedProxyHops?: number;
    /** Padrão 256 KiB. */
    maxBodyBytes?: number;
    /** Padrão 20 segundos. */
    timeoutMs?: number;
    fetch?: typeof fetch;
}
type BffHandler = (request: Request) => Promise<Response>;
/** Handler (`Request` → `Response`) que repassa as chamadas do navegador à API com a chave de app, presas à loja configurada. */
declare function createBff(config: BffConfig): BffHandler;

export { type BffConfig, type BffHandler, createBff };
```

### browser.d.ts

```ts
import { A as AnalyticsEvent, a as Attribution, C as CheckoutMarketing, P as ProductListOptions, b as Contact, c as CodeSent, d as CodeDelivery, e as ProfileChanges, f as AddressPage, M as MutationOptions, g as CartChanges, h as ChargeOptions } from './errors-D9sjLD1d.js';
export { i as AnalyticsEnv, j as AnalyticsEventName, k as AnalyticsItem, Z as ZeasyError, l as isZeasyError } from './errors-D9sjLD1d.js';
import { C as ChannelContext, M as MarketingTrackerInfo, a as CatalogPage, b as CatalogItem, L as LineInput, B as BatchQuote, c as CustomerProfile, A as AuthConfig, d as AddressInput, e as AddressBookEntry, S as SavedCard, f as LineBatch, O as OrderDetail, g as OrderWarning, h as OrderMutation, i as LineDraft, D as DeliveryOptions, j as OrderAddressResult, k as AvailableCoupon, l as CustomerOperation, m as CustomerField, n as CustomerFieldsResult, F as FeedbackScore, o as FeedbackReason, P as PixCharge, p as CardChargeInput, q as CardCharge, r as PaymentStatusBody, s as ProblemCategory } from './types-DKgCtATk.js';
export { t as AddressType, u as Brand, v as BundleChoice, w as BundleSlot, x as BusinessAddress, y as BusinessHourRange, z as CardHolderAddress, E as CatalogCategory, G as ContextBusiness, H as CustomerAddress, I as CustomizationChoice, J as CustomizationGroup, K as DeliveryOption, N as DiscountInfo, Q as FulfillmentStatus, R as InputMode, T as MarketingProvider, U as Money, V as NewCardData, W as OrderLine, X as OrderPaymentMethod, Y as OrderSummary, Z as OrderType, _ as PaymentDisclosure, $ as PaymentDisclosureMethod, a0 as PaymentStatus, a1 as PickupLocation, a2 as ProductImage, a3 as ProfileAddress, a4 as SalesPolicy, a5 as Sku, a6 as VariantAxis } from './types-DKgCtATk.js';

interface BrowserStorefrontConfig {
    /** Onde o `createBff` está montado. Padrão `/api/zeasy`. */
    basePath?: string;
    fetch?: typeof fetch;
    timeoutMs?: number;
}
/**
 * Cliente para o navegador: fala só com o BFF da própria agência, que guarda a chave de app
 * e a sessão (cookie HttpOnly). Mesmos módulos do cliente de servidor, sem token.
 */
declare function createBrowserStorefront(config?: BrowserStorefrontConfig): {
    context: {
        retrieve(): Promise<ChannelContext>;
    };
    analytics: {
        init(): Promise<MarketingTrackerInfo[]>;
        setConsent(granted: boolean): void;
        readonly consent: boolean;
        track(event: AnalyticsEvent): string | null;
        attribution(): Attribution;
        checkoutFields(): CheckoutMarketing;
    };
    product: {
        list: (options?: ProductListOptions) => Promise<CatalogPage>;
        iterate: (options?: Omit<ProductListOptions, "page">) => AsyncGenerator<CatalogItem>;
        listAll(options?: Omit<ProductListOptions, "page">): Promise<CatalogItem[]>;
        listBestSellers(options?: {
            limit?: number;
        }): Promise<CatalogItem[]>;
        retrieve(productId: string): Promise<CatalogItem>;
        quote(productId: string, lines: LineInput[], options?: {
            catalogVersion?: number;
        }): Promise<BatchQuote>;
    };
    auth: {
        verifyLoginCode: (contact: Contact, code: string) => Promise<{
            customer: CustomerProfile;
        }>;
        verifySignupCode: (contact: Contact, code: string, name: string) => Promise<{
            customer: CustomerProfile;
        }>;
        logout(): Promise<{
            message: string;
        }>;
        retrieveConfig(): Promise<AuthConfig>;
        sendLoginCode(contact: Contact): Promise<CodeSent>;
        sendSignupCode(contact: Contact, name: string): Promise<CodeSent>;
        retrieveCodeStatus(contact: Contact, purpose: "login" | "signup"): Promise<CodeDelivery>;
    };
    customer: {
        retrieve(): Promise<CustomerProfile>;
        update(changes: ProfileChanges): Promise<CustomerProfile>;
        listAddress(options?: {
            page?: number;
            pageSize?: number;
        }): Promise<AddressPage>;
        createAddress(input: AddressInput): Promise<AddressBookEntry>;
        deleteAddress(addressId: number): Promise<void>;
        setDefaultAddress(addressId: number): Promise<unknown>;
        listCard(): Promise<SavedCard[]>;
        deleteCard(cardId: string): Promise<void>;
    };
    cart: {
        retrieve(options?: {
            batches?: LineBatch[];
        } & MutationOptions): Promise<{
            cart: OrderDetail;
            warnings: OrderWarning[];
        }>;
        update(cartId: string, changes: CartChanges): Promise<OrderDetail>;
        complete(cartId: string): Promise<OrderDetail>;
        quoteLineItems(cartId: string, batch: LineBatch): Promise<BatchQuote>;
        createLineItems(cartId: string, batch: LineBatch, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation>;
        retrieveLineItem(lineId: string): Promise<Record<string, unknown>>;
        quoteLineItemUpdate(cartId: string, lineId: string, draft: LineDraft): Promise<BatchQuote>;
        updateLineItem(lineId: string, draft: LineDraft, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation>;
        deleteLineItem(cartId: string, lineId: string, options?: MutationOptions): Promise<OrderMutation>;
        deleteLineItems(cartId: string, lineIds: string[], options?: MutationOptions): Promise<OrderMutation>;
        clearLineItems(cartId: string, options?: MutationOptions): Promise<OrderMutation>;
        listShippingOptions(cartId: string): Promise<DeliveryOptions>;
        addShippingMethod(cartId: string, option: {
            id: string;
            rule_id?: string;
        }): Promise<OrderDetail>;
        deleteShippingMethod(cartId: string): Promise<OrderDetail>;
        createAddress(cartId: string, input: AddressInput): Promise<OrderAddressResult>;
        listPromotions(cartId: string): Promise<{
            coupons: AvailableCoupon[];
            points_balance: number;
        }>;
        addPromotion(cartId: string, code: string): Promise<OrderDetail>;
        removePromotion(cartId: string): Promise<OrderDetail>;
        retrieveRequirements(cartId: string, operation: CustomerOperation): Promise<{
            operation: CustomerOperation;
            missing_fields: CustomerField[];
        }>;
        updateCustomerFields(cartId: string, values: Partial<Record<CustomerField, string>>): Promise<CustomerFieldsResult>;
        updateCustomerName(cartId: string, name: string): Promise<OrderDetail>;
    };
    order: {
        retrieve(orderId: string): Promise<OrderDetail>;
        cancel(orderId: string): Promise<{
            message: string;
        }>;
        createFeedback(orderId: string, score: FeedbackScore, extra?: {
            reasons?: FeedbackReason[];
            comment?: string;
        }): Promise<{
            message: string;
        }>;
    };
    payment: {
        createPix(cartId: string, options: ChargeOptions): Promise<PixCharge>;
        createCard(cartId: string, input: CardChargeInput, options: ChargeOptions): Promise<CardCharge>;
        retrieveStatus(cartId: string): Promise<PaymentStatusBody>;
    };
    problemReport: {
        create(report: {
            category: ProblemCategory;
            message: string;
            screen?: string;
        }): Promise<{
            message: string;
        }>;
    };
};
type BrowserStorefront = ReturnType<typeof createBrowserStorefront>;

export { AddressBookEntry, AddressInput, AnalyticsEvent, Attribution, AuthConfig, AvailableCoupon, BatchQuote, type BrowserStorefront, type BrowserStorefrontConfig, CardCharge, CardChargeInput, CatalogItem, CatalogPage, ChannelContext, CheckoutMarketing, CustomerField, CustomerFieldsResult, CustomerOperation, CustomerProfile, DeliveryOptions, FeedbackReason, FeedbackScore, LineBatch, LineDraft, LineInput, MarketingTrackerInfo, OrderAddressResult, OrderDetail, OrderMutation, OrderWarning, PaymentStatusBody, PixCharge, ProblemCategory, SavedCard, createBrowserStorefront };
```

### errors.d.ts

```ts
import { Z as OrderType, e as AddressBookEntry } from './types-DKgCtATk.js';

interface ChargeOptions {
    /** Obrigatória. Guarde-a por tentativa de pagamento e reenvie a mesma ao repetir: chave nova cobra de novo. */
    idempotencyKey: string;
}

type AnalyticsEventName = 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase';
interface AnalyticsItem {
    id: string;
    name: string;
    price: number;
    quantity?: number;
}
interface AnalyticsEvent {
    name: AnalyticsEventName;
    items: AnalyticsItem[];
    /** Total do evento; padrão: soma de preço × quantidade dos itens. */
    value?: number;
    /** Padrão `BRL`. */
    currency?: string;
    /** Obrigatório em `purchase`: use o `order_id` do pedido, o mesmo que a Zeasy usa no envio pelo servidor. */
    transactionId?: string;
    /** Padrão: UUID novo. Em `purchase`, o `transactionId`. */
    eventId?: string;
}
interface Attribution {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
    fbclid?: string;
    gclid?: string;
    ttclid?: string;
    fbc?: string;
    fbp?: string;
    ttp?: string;
    landing_url?: string;
    referrer?: string;
}
interface CheckoutMarketing {
    attribution: Attribution;
    marketing_consent: boolean;
}
interface AnalyticsEnv {
    location?: {
        href: string;
        search: string;
    };
    document?: {
        cookie: string;
        referrer: string;
    };
    sessionStorage?: {
        getItem(key: string): string | null;
        setItem(key: string, value: string): void;
    };
    [global: string]: unknown;
}

interface CartChanges {
    order_type?: OrderType;
    delivery_address_id?: number;
    payment?: string;
    pay_on_delivery?: boolean;
    notes?: string;
    /** Origem da visita e consentimento de marketing: use `analytics.checkoutFields()`. */
    attribution?: Attribution;
    marketing_consent?: boolean;
}
interface MutationOptions {
    /** Padrão: UUID novo. Reenvie a mesma chave para repetir a chamada sem duplicar. */
    idempotencyKey?: string;
}

interface AddressPage {
    pagination: {
        count: number;
        page: number;
        pages: number;
        page_size: number;
        next: string | null;
        previous: string | null;
    };
    results: AddressBookEntry[];
}
interface ProfileChanges {
    name?: string;
    email?: string;
    wa_id?: string;
    document?: string;
}

type Contact = {
    email: string;
    phone?: undefined;
} | {
    phone: string;
    email?: undefined;
};
interface CodeSent {
    success: true;
    sent: boolean;
    message: string;
}
type CodeDelivery = 'ok' | 'delivered' | 'failed';

interface ProductListOptions {
    search?: string;
    isHighlight?: boolean;
    page?: number;
    /** Máximo de 100 por página. */
    pageSize?: number;
}

interface ZeasyErrorInit {
    code: string;
    message: string;
    status: number;
    fieldPath?: string | null;
    context?: Record<string, unknown>;
    requestId?: string | null;
}
declare class ZeasyError extends Error {
    readonly code: string;
    readonly status: number;
    readonly fieldPath: string | null;
    readonly context: Record<string, unknown>;
    readonly requestId: string | null;
    constructor(init: ZeasyErrorInit);
    /** Monta o erro a partir da resposta da API, no envelope `{error: {...}, request_id}` ou no formato antigo do DRF. */
    static fromResponse(status: number, body: unknown, headerRequestId?: string | null): ZeasyError;
    static network(cause: unknown): ZeasyError;
}
declare function isZeasyError(value: unknown): value is ZeasyError;

export { type AnalyticsEvent as A, type CheckoutMarketing as C, type MutationOptions as M, type ProductListOptions as P, ZeasyError as Z, type Attribution as a, type Contact as b, type CodeSent as c, type CodeDelivery as d, type ProfileChanges as e, type AddressPage as f, type CartChanges as g, type ChargeOptions as h, type AnalyticsEnv as i, type AnalyticsEventName as j, type AnalyticsItem as k, isZeasyError as l, type ZeasyErrorInit as m };
```

### selection.d.ts

```ts
import { w as BundleSlot, J as CustomizationGroup, a5 as Sku, a6 as VariantAxis, b as CatalogItem, L as LineInput, W as OrderLine } from './types-DKgCtATk.js';

interface Selection {
    values: Record<string, string>;
    axisUnits: Record<string, number>;
    quantity: number;
    choiceUnits: Record<string, number>;
    componentQuantities: Record<string, number>;
}
/** Opção que o comprador distribui em quantidades por valor (2 Abacaxi + 3 Morango); vira uma linha por valor. */
declare function distributingAxis(product: CatalogItem): VariantAxis | undefined;
declare function isSellable(sku: Sku): boolean;
declare function sellableSkus(product: CatalogItem): Sku[];
/** Menor quantidade que a política aceita: mínimo, caixa fechada ou 1. */
declare function minQuantity(product: CatalogItem): number;
/** Passo do +/-: caixa fechada, senão "de N em N", senão 1. */
declare function quantityStep(product: CatalogItem): number;
/** Próxima quantidade do +/-; abaixo do mínimo devolve 0 (tirar o item) e `atMax` avisa que bateu no teto. */
declare function nextQuantity(product: CatalogItem, sku: Sku | undefined, current: number, delta: 1 | -1): {
    quantity: number;
    atMax: boolean;
};
/** Texto do primeiro limite de quantidade (mínimo, máximo, incremento, caixa fechada) que `quantity` não cumpre. */
declare function quantityProblem(product: CatalogItem, quantity: number, label?: string): string | null;
type PriceTier = Sku['price_tiers'][number];
/** Faixa de preço por quantidade que vale para `quantity` (a de maior `min_quantity` atingida); a API faz o cálculo final. */
declare function activeTier(sku: Sku, quantity: number): PriceTier | null;
/** Próxima faixa de preço ainda não atingida, para avisar "leve N e pague menos". */
declare function nextTier(sku: Sku, quantity: number): PriceTier | null;
/** Teto de unidades de uma linha: o menor entre o estoque do SKU e o máximo da política de venda. */
declare function maxQuantityFor(product: CatalogItem, sku: Sku | undefined): number | null;
declare function clampQuantity(product: CatalogItem, value: number, sku: Sku | undefined): number;
declare function initialSelection(product: CatalogItem): Selection;
/** Recompõe a ficha inteira a partir das linhas de uma configuração (irmãs no eixo distribuído). */
declare function selectionFromLines(product: CatalogItem, lines: LineInput[]): Selection;
/** SKU da combinação escolhida; produto sem variação tem um SKU só. Com eixo distribuído, o SKU do primeiro valor alocado. */
declare function resolveSku(product: CatalogItem, values: Record<string, string>, axisUnits?: Record<string, number>): Sku | undefined;
/** Opções fixas (fora do eixo distribuído) que ainda não têm valor escolhido. */
declare function pendingFixedAxes(product: CatalogItem, values: Record<string, string>): VariantAxis[];
/** SKU que junta um valor do eixo distribuído com os valores já escolhidos nos demais eixos. */
declare function resolveSkuForValue(product: CatalogItem, values: Record<string, string>, valueId: string): Sku | undefined;
/** Valor escolhível quando existe SKU vendável com ele e com as demais escolhas já feitas. */
declare function isValueSelectable(product: CatalogItem, values: Record<string, string>, axisId: string, valueId: string): boolean;
declare function selectValue(product: CatalogItem, selection: Selection, axisId: string, valueId: string): Selection;
declare function axisTotal(axis: VariantAxis, selection: Selection): number;
declare function axisDistinct(axis: VariantAxis, selection: Selection): number;
declare function canIncrementAxisValue(product: CatalogItem, selection: Selection, valueId: string): boolean;
declare function changeAxisUnits(product: CatalogItem, selection: Selection, valueId: string, delta: number): Selection;
/** Primeiro limite do eixo distribuído ainda não atendido, com a mensagem pro comprador. */
declare function axisProblem(product: CatalogItem, selection: Selection): string | null;
declare function axisHint(axis: VariantAxis): string;
declare function groupDistinct(group: CustomizationGroup, selection: Selection): number;
declare function groupUnits(group: CustomizationGroup, selection: Selection): number;
declare function isGroupRequired(group: CustomizationGroup): boolean;
declare function isPriceTierGroup(group: CustomizationGroup): boolean;
declare function toggleChoice(selection: Selection, group: CustomizationGroup, choiceId: string): Selection;
declare function canIncrementChoice(selection: Selection, group: CustomizationGroup, choiceId: string): boolean;
declare function changeChoiceUnits(selection: Selection, group: CustomizationGroup, choiceId: string, delta: number): Selection;
declare function isGroupFull(group: CustomizationGroup, selection: Selection): boolean;
declare function slotCount(slot: BundleSlot, selection: Selection): number;
declare function changeComponent(selection: Selection, slot: BundleSlot, choiceId: string, delta: number): Selection;
declare function groupHint(group: CustomizationGroup): string;
declare function slotHint(slot: BundleSlot): string;
declare const axisSection: (axisId: string) => string;
declare const slotSection: (slotId: string) => string;
declare const groupSection: (groupId: string) => string;
type OptionEntry = {
    kind: 'slot';
    slot: BundleSlot;
} | {
    kind: 'group';
    group: CustomizationGroup;
};
/** Partes do combo e personalizações numa lista só, por `position`; empate: parte do combo antes; sem `position`, no fim na ordem original. */
declare function orderedOptions(slots: BundleSlot[], groups: CustomizationGroup[]): OptionEntry[];
/** Seções na ordem da ficha: variações, partes do combo e personalizações. */
declare function sectionIds(product: CatalogItem, selection: Selection): string[];
/** Seções que ainda impedem a compra, na ordem da ficha. */
declare function missingSections(product: CatalogItem, selection: Selection): string[];
declare function toLine(product: CatalogItem, selection: Selection, observation?: string): LineInput | null;
/** Uma linha por valor alocado no eixo distribuído (personalização repetida em cada uma); sem ele, uma linha só. */
declare function toLines(product: CatalogItem, selection: Selection, observation?: string): LineInput[];
/** Produto que precisa abrir a ficha antes de ir para a sacola. */
declare function requiresConfiguration(product: CatalogItem): boolean;
declare function hasOptions(product: CatalogItem): boolean;
/** Linha de um toque para produto que não pede escolha. */
declare function quickLine(product: CatalogItem): LineInput | null;
declare function lineFromOrderLine(line: OrderLine): LineInput;
/** Mesma configuração (SKU, personalização, combo e observação), quantidade à parte. */
declare function sameConfiguration(a: LineInput, b: LineInput): boolean;
/** Texto da configuração de uma linha ainda na sacola, com os nomes do cardápio. */
declare function describeLine(product: CatalogItem, line: LineInput): string[];
/** Texto de uma configuração inteira na sacola: eixo distribuído vira "Sabor: 2x Abacaxi, 3x Morango". */
declare function describeLines(product: CatalogItem, lines: LineInput[]): string[];
/** Texto da configuração de uma linha gravada no pedido. */
declare function describeOrderLine(line: OrderLine): string[];
/** Tudo que ainda impede a compra, em frases para o comprador; vazio quando a seleção pode ir para a sacola. */
declare function selectionProblems(product: CatalogItem, selection: Selection): string[];
/** Unidades que a seleção vai pedir: soma do eixo distribuído ou a quantidade da linha. */
declare function selectedQuantity(product: CatalogItem, selection: Selection): number;

export { type OptionEntry, type Selection, activeTier, axisDistinct, axisHint, axisProblem, axisSection, axisTotal, canIncrementAxisValue, canIncrementChoice, changeAxisUnits, changeChoiceUnits, changeComponent, clampQuantity, describeLine, describeLines, describeOrderLine, distributingAxis, groupDistinct, groupHint, groupSection, groupUnits, hasOptions, initialSelection, isGroupFull, isGroupRequired, isPriceTierGroup, isSellable, isValueSelectable, lineFromOrderLine, maxQuantityFor, minQuantity, missingSections, nextQuantity, nextTier, orderedOptions, pendingFixedAxes, quantityProblem, quantityStep, quickLine, requiresConfiguration, resolveSku, resolveSkuForValue, sameConfiguration, sectionIds, selectValue, selectedQuantity, selectionFromLines, selectionProblems, sellableSkus, slotCount, slotHint, slotSection, toLine, toLines, toggleChoice };
```

### types.d.ts

```ts
type Money = string;
interface BusinessHourRange {
    days: number[];
    open_time: string;
    close_time: string;
    is_closed: boolean;
}
interface BusinessAddress {
    street: string;
    number: string;
    complement: string | null;
    neighborhood: string;
    city: string;
    state: string;
    postal_code: string;
    latitude: number | null;
    longitude: number | null;
}
interface ContextBusiness {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    email: string | null;
    website: string | null;
    wa_id: string | null;
    document: string | null;
    timezone: string;
    currency: string;
    hours: BusinessHourRange[];
    address: BusinessAddress | null;
}
interface Brand {
    logo: string | null;
    favicon: string | null;
    primary_color: string;
    secondary_color: string;
    font_family: 'system' | 'serif' | 'rounded' | 'mono';
    instagram_url: string;
    facebook_url: string;
    tiktok_url: string;
    whatsapp_number: string;
    footer_text: string;
}
type MarketingProvider = 'ga4' | 'meta_pixel' | 'tiktok_pixel' | 'google_ads';
/** Ferramenta de marketing ligada pelo lojista; só o ID público, nunca segredo. */
interface MarketingTrackerInfo {
    provider: MarketingProvider;
    id: string;
}
interface ChannelContext {
    business: ContextBusiness;
    brand: Brand;
    marketing?: {
        trackers: MarketingTrackerInfo[];
    };
    channel: {
        kind: string;
        status: 'active' | 'paused';
        is_under_maintenance: boolean;
        maintenance_message: string;
        customer_access: 'open' | 'existing_only';
        settings: Record<string, unknown>;
        settings_version: number;
        config: Record<string, unknown>;
    };
}
type InputMode = 'single' | 'multiple' | 'quantity';
interface ProductImage {
    id: string;
    image_url: string | null;
    order: number;
    is_primary: boolean;
    alt_text: string | null;
}
interface CatalogCategory {
    id: string;
    name: string;
    slug: string;
}
interface VariantAxis {
    id: string;
    name: string;
    selection: {
        mode: InputMode;
        min_distinct: number;
        max_distinct: number | null;
        min_units: number;
        max_units: number | null;
        max_units_per_value: number | null;
        scope: 'configuration' | 'order';
    };
    values: {
        id: string;
        name: string;
        image: string | null;
        is_default: boolean;
    }[];
}
interface BundleChoice {
    id: string;
    component_sku_id: string;
    name: string;
    quantity_per_bundle_unit: number;
    price: Money | null;
    available: boolean;
}
interface BundleSlot {
    id: string;
    name: string;
    position?: number;
    min_choices: number;
    max_choices: number;
    is_required: boolean;
    choices: BundleChoice[];
}
interface Sku {
    id: string;
    code: string;
    values: string[];
    variant_values: Record<string, string>;
    price: Money | null;
    compare_at_price: Money | null;
    price_tiers: {
        min_quantity: number;
        unit_price: Money;
    }[];
    price_unavailable: boolean;
    available: boolean;
    available_quantity: number | null;
    image: string | null;
    bundle: {
        inventory_policy: string;
        slots: BundleSlot[];
    } | null;
}
interface CustomizationChoice {
    id: string;
    name: string;
    description: string;
    price: Money | null;
}
interface CustomizationGroup {
    id: string;
    name: string;
    position?: number;
    input_mode: InputMode;
    min_choices: number;
    max_choices: number | null;
    min_units: number;
    max_units: number | null;
    max_units_per_choice: number | null;
    is_required: boolean;
    choices: CustomizationChoice[];
}
interface SalesPolicy {
    id: string;
    target: 'product' | 'sku';
    min_total: number | null;
    max_total: number | null;
    increment: number | null;
    case_pack: number | null;
    allow_sku_mix: boolean;
}
interface CatalogItem {
    id: string;
    name: string;
    description: string | null;
    slug: string;
    brand: string | null;
    category: CatalogCategory | null;
    is_highlight: boolean;
    is_best_seller?: boolean;
    availability: string;
    catalog_configuration_version: number;
    image: string | null;
    images: ProductImage[];
    available: boolean;
    price: Money | null;
    compare_at_price: Money | null;
    is_from_price: boolean;
    axes: VariantAxis[];
    skus: Sku[];
    customization_groups: CustomizationGroup[];
    sales_policy: SalesPolicy | null;
}
interface CatalogPage {
    count: number;
    next: string | null;
    previous: string | null;
    results: CatalogItem[];
}
interface LineInput {
    sku_id: string;
    quantity: number;
    customizations: {
        choice_id: string;
        units: number;
    }[];
    components: {
        slot_id: string;
        bundle_choice_id: string;
        quantity: number;
    }[];
    observation?: string;
}
interface BatchQuote {
    product_id: string;
    observed_catalog_configuration_version: number;
    lines: {
        sku_id: string;
        quantity: number;
        unit_price: Money;
        line_total: Money;
        price_breakdown: Record<string, unknown>[];
    }[];
    batch_total: Money;
    price_version: string;
    request_id: string;
    availability_scope?: string;
    observed_line_version?: number;
}
interface AuthConfig {
    login_identity_kind: 'email' | 'phone';
    customer_access: 'open' | 'existing_only';
    signup_allowed: boolean;
}
interface OrderSummary {
    id: string;
    order_id: string;
    created_at: string;
    fulfillment_status: FulfillmentStatus;
    payment_status: PaymentStatus;
    is_enabled: boolean;
    total: Money;
    items_count: number;
}
interface ProfileAddress {
    id: number;
    street: string;
    number: string;
    complement: string;
    neighborhood: string;
    city: string;
    state: string;
    postal_code: string;
    is_default: boolean;
}
interface CustomerProfile {
    id: string;
    name: string;
    email: string;
    phone_number: string;
    document: string | null;
    addresses: ProfileAddress[];
    recent_orders: OrderSummary[];
    stats: {
        orders_this_month: number;
        spent_this_month: Money;
    };
    saved_cards: SavedCard[];
}
type AddressType = 'home' | 'work' | 'delivery' | 'billing' | 'other';
interface AddressBookEntry extends ProfileAddress {
    address_type: AddressType;
    created_at: string;
}
interface CustomerAddress {
    id: number;
    created_at: string;
    updated_at: string;
    postal_code: string;
    street: string;
    number: string;
    complement: string;
    neighborhood: string;
    city: string;
    state: string;
    latitude: number | null;
    longitude: number | null;
    address_type: AddressType;
    is_default: boolean;
    order_only: boolean;
    customer: string;
}
interface AddressInput {
    address_type?: AddressType;
    postal_code: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
    is_default?: boolean;
}
type FulfillmentStatus = 'awaiting_acceptance' | 'accepted' | 'preparing' | 'in_transit' | 'delivered' | 'cancelled';
type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
type OrderType = 'delivery' | 'pickup';
interface OrderPaymentMethod {
    id: string;
    payment_type: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_SLIP' | 'CASH';
    payment_type_display: string;
    display_name: string;
    method_type: 'online' | 'offline';
    method_type_display: string;
    in_checkout: boolean;
    on_delivery: boolean;
    fee_type: 'PERCENT' | 'AMOUNT';
    fee_value: Money | null;
    fee_display: string;
    max_installments: number;
    charged_online: boolean;
    is_active: boolean;
}
interface OrderLine {
    id: string;
    configuration_id: string;
    sku_id: string;
    product_id: string;
    quantity: number;
    version: number;
    status: 'active' | 'cancelled';
    observation: string;
    product_name: string;
    sku_code: string;
    variant_values: {
        axis: string;
        value: string;
    }[];
    image: string | null;
    sku_unit_price: Money;
    unit_price: Money;
    compare_at_price: Money | null;
    line_total: Money;
    price_breakdown: Record<string, unknown>[];
    customizations: {
        choice_id: string | null;
        group_name: string;
        choice_name: string;
        units: number;
        unit_price: Money;
    }[];
    components: {
        slot_id: string | null;
        bundle_choice_id: string | null;
        slot_name: string;
        product_name: string;
        sku_code: string;
        quantity: number;
        unit_price: Money;
    }[];
}
interface DeliveryOption {
    id: string;
    rule_id?: string;
    type: string;
    type_display: string;
    fee: number;
    estimated_time: string;
    description: string;
    distance_km: number | null;
    free_shipping_min_amount: number | null;
}
interface PickupLocation {
    id: string;
    name: string;
    street: string;
    number: string;
    complement: string | null;
    neighborhood: string;
    city: string;
    state: string;
    postal_code: string;
}
interface DiscountInfo {
    type: 'coupon' | 'sale' | 'manual';
    discount_percentage: Money;
    discount_amount: Money;
    coupon_discount: Money;
    sale_discount: Money;
    applied_at: string | null;
    coupon_code?: string;
    points_used?: number;
    coupon_details?: {
        required_points: number;
        expiration_date: string | null;
    };
    description?: string;
}
interface OrderDetail {
    id: string;
    order_id: string;
    fulfillment_status: FulfillmentStatus;
    payment_status: PaymentStatus;
    is_enabled: boolean;
    order_type: OrderType;
    created_at: string;
    updated_at: string;
    subtotal: Money;
    delivery_fee: Money;
    amount_value: Money;
    payment: OrderPaymentMethod | null;
    pay_on_delivery: boolean;
    payment_fee: Money;
    notes: string | null;
    discount: Money;
    discount_info: DiscountInfo | null;
    customer: {
        id: string;
        name: string;
        email: string | null;
        wa_id: string | null;
        document: string | null;
        addresses: CustomerAddress[];
    };
    lines: OrderLine[];
    delivery: {
        id: string;
        type: OrderType;
        fee: Money;
        rule_id: string | null;
        option_id: string | null;
        estimated_time: string | null;
    };
    delivery_address: CustomerAddress | null;
    payment_methods: OrderPaymentMethod[];
    business: {
        payment_disclosures?: Partial<Record<PaymentDisclosureMethod, PaymentDisclosure | null>>;
        id: string;
        name: string;
        description: string | null;
        slug: string;
        business_type: string;
        business_category: string;
        document: string | null;
        document_type: string | null;
        wa_id: string | null;
        email: string | null;
        website: string | null;
        timezone: string;
        currency: string;
        has_payment_provider: boolean;
        online_payment_minimum: Money | null;
        brand: Brand;
        pickup_locations: PickupLocation[];
    };
    delivery_options: DeliveryOption[];
}
interface LineBatch {
    configuration_id?: string;
    lines: LineInput[];
    expected_catalog_configuration_version?: number;
}
type LineDraft = Omit<LineInput, 'sku_id'>;
interface OrderWarning {
    code: string;
    message: string;
}
interface OrderMutation {
    success: true;
    data: OrderDetail;
    warnings: OrderWarning[];
    order_line_ids?: string[];
    order_line_id?: string;
    configuration_id?: string;
    price_version?: string;
}
interface AvailableCoupon {
    id: string;
    code: string;
    discount_type: 'percentage' | 'fixed_amount';
    discount_value: Money;
    discount_display: string;
    estimated_discount: Money;
    expiration_date: string;
    required_points: number;
    allowed_payment_methods: string[];
    eligible: boolean;
    blocked_reason: string | null;
    min_order_value: Money | null;
    scope_products: unknown;
    blocked_kind: string | null;
    missing_amount: Money;
}
type CustomerOperation = 'confirm_order' | 'confirm_pay_on_delivery' | 'start_online_payment';
type CustomerField = 'phone' | 'email' | 'document';
interface PaymentDisclosure {
    provider: string;
    name: string;
    legal_name: string;
    statement: string;
    seal_url: string | null;
    support: {
        phone: string | null;
        email: string | null;
        note: string | null;
    };
}
type PaymentDisclosureMethod = 'pix' | 'card' | 'boleto';
interface PixCharge {
    success: true;
    transaction_id: string;
    status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'canceled' | 'refunded';
    qr_code_data: string | null;
    qr_code_image_url: string | null;
    amount: Money;
    expires_at: string | null;
    request_id: string;
    disclosure?: PaymentDisclosure | null;
}
interface CardHolderAddress {
    postal_code: string;
    address_number: string;
}
interface SavedCard {
    id: string;
    brand: string;
    last_four: string;
    expiration_date: string;
    is_default: boolean;
}
interface NewCardData {
    holder_name: string;
    number: string;
    expiration: string;
    cvv: string;
    brand: string;
    holder?: CardHolderAddress;
}
/** Cartão digitado agora ou um dos salvos (`card_id`), nunca os dois. */
type CardChargeInput = {
    installments: number;
    card: NewCardData;
    card_id?: undefined;
} | {
    installments: number;
    card_id: string;
    card?: undefined;
};
interface CardCharge {
    success: boolean;
    status: PixCharge['status'];
    transaction_id: string;
    message: string | null;
    request_id: string;
}
interface PaymentStatusBody {
    success: true;
    fulfillment_status: FulfillmentStatus;
    payment_status: PaymentStatus;
    is_enabled: boolean;
    is_editable: boolean;
    edit_block_reason: string | null;
    transaction: {
        id: string;
        status: PixCharge['status'];
        method_type: 'pix' | 'credit_card';
        paid_at: string | null;
    } | null;
}
type FeedbackScore = 'poor' | 'ok' | 'great';
type FeedbackReason = 'fast_and_practical' | 'solved_my_doubts' | 'attentive_service' | 'easy_to_buy' | 'personalized_offers';
interface DeliveryOptions {
    options: DeliveryOption[];
    distance_km: number | null;
}
interface OrderAddressResult {
    address: CustomerAddress;
    auto_selected: boolean;
    order: OrderDetail | null;
}
interface CustomerFieldsResult {
    name: string;
    email: string | null;
    document: string | null;
    phone: string | null;
}
type ProblemCategory = 'order' | 'payment' | 'catalog' | 'delivery' | 'other';

export type { PaymentDisclosureMethod as $, AuthConfig as A, BatchQuote as B, ChannelContext as C, DeliveryOptions as D, CatalogCategory as E, FeedbackScore as F, ContextBusiness as G, CustomerAddress as H, CustomizationChoice as I, CustomizationGroup as J, DeliveryOption as K, LineInput as L, MarketingTrackerInfo as M, DiscountInfo as N, OrderDetail as O, PixCharge as P, FulfillmentStatus as Q, InputMode as R, SavedCard as S, MarketingProvider as T, Money as U, NewCardData as V, OrderLine as W, OrderPaymentMethod as X, OrderSummary as Y, OrderType as Z, PaymentDisclosure as _, CatalogPage as a, PaymentStatus as a0, PickupLocation as a1, ProductImage as a2, ProfileAddress as a3, SalesPolicy as a4, Sku as a5, VariantAxis as a6, CatalogItem as b, CustomerProfile as c, AddressInput as d, AddressBookEntry as e, LineBatch as f, OrderWarning as g, OrderMutation as h, LineDraft as i, OrderAddressResult as j, AvailableCoupon as k, CustomerOperation as l, CustomerField as m, CustomerFieldsResult as n, FeedbackReason as o, CardChargeInput as p, CardCharge as q, PaymentStatusBody as r, ProblemCategory as s, AddressType as t, Brand as u, BundleChoice as v, BundleSlot as w, BusinessAddress as x, BusinessHourRange as y, CardHolderAddress as z };
```

### webhooks.d.ts

```ts
type WebhookEnvironment = 'sandbox' | 'production';
interface WebhookEnvelope<Type extends string, Data> {
    /** Identifica o evento e não muda em reentregas: use para ignorar o que já foi processado. */
    id: string;
    type: Type;
    created_at: string;
    environment: WebhookEnvironment;
    data: Data;
}
interface OrderCreatedData {
    order_id: string;
    source: string;
    payment_status: string;
    status: string;
}
interface OrderPaidData {
    order_id: string;
    source: string;
    payment_status: string;
}
interface OrderStatusChangedData {
    order_id: string;
    source: string;
    payment_status: string;
    previous_status: string;
    status: string;
}
interface StockDecrementedData {
    external_id: string;
    /** Quantidade já depois da baixa. */
    stock_quantity: number;
}
type WebhookEvent = WebhookEnvelope<'order.created', OrderCreatedData> | WebhookEnvelope<'order.paid', OrderPaidData> | WebhookEnvelope<'order.status_changed', OrderStatusChangedData> | WebhookEnvelope<'stock.decremented', StockDecrementedData>;
type WebhookEventType = WebhookEvent['type'];
type WebhookErrorCode = 'WEBHOOK_SIGNATURE_INVALID' | 'WEBHOOK_PAYLOAD_INVALID';
declare class WebhookVerificationError extends Error {
    readonly code: WebhookErrorCode;
    constructor(code: WebhookErrorCode, message: string);
}
/** `true` quando `signature` é o HMAC-SHA256 do corpo bruto com o `webhook_secret`. */
declare function verifyWebhookSignature(rawBody: string | Uint8Array, signature: string | null | undefined, secret: string): boolean;
/**
 * Confere a assinatura do corpo bruto e devolve o evento tipado.
 * Passe o corpo exatamente como chegou, antes de qualquer `JSON.parse`.
 */
declare function constructWebhookEvent(rawBody: string | Uint8Array, signature: string | null | undefined, secret: string): WebhookEvent;

export { type OrderCreatedData, type OrderPaidData, type OrderStatusChangedData, type StockDecrementedData, type WebhookEnvironment, type WebhookErrorCode, type WebhookEvent, type WebhookEventType, WebhookVerificationError, constructWebhookEvent, verifyWebhookSignature };
```
