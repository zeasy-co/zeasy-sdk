---
id: webhooks
title: Receber webhooks
sidebar_position: 9.7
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
