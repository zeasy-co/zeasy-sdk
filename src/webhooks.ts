import { createHmac, timingSafeEqual } from 'node:crypto';

export type WebhookEnvironment = 'sandbox' | 'production';

interface WebhookEnvelope<Type extends string, Data> {
  /** Identifica o evento e não muda em reentregas: use para ignorar o que já foi processado. */
  id: string;
  type: Type;
  created_at: string;
  environment: WebhookEnvironment;
  data: Data;
}

export interface OrderCreatedData {
  order_id: string;
  source: string;
  payment_status: string;
  status: string;
}

export interface OrderPaidData {
  order_id: string;
  source: string;
  payment_status: string;
}

export interface OrderStatusChangedData {
  order_id: string;
  source: string;
  payment_status: string;
  previous_status: string;
  status: string;
}

export interface StockDecrementedData {
  external_id: string;
  /** Quantidade já depois da baixa. */
  stock_quantity: number;
}

export type WebhookEvent =
  | WebhookEnvelope<'order.created', OrderCreatedData>
  | WebhookEnvelope<'order.paid', OrderPaidData>
  | WebhookEnvelope<'order.status_changed', OrderStatusChangedData>
  | WebhookEnvelope<'stock.decremented', StockDecrementedData>;

export type WebhookEventType = WebhookEvent['type'];

export type WebhookErrorCode = 'WEBHOOK_SIGNATURE_INVALID' | 'WEBHOOK_PAYLOAD_INVALID';

export class WebhookVerificationError extends Error {
  readonly code: WebhookErrorCode;

  constructor(code: WebhookErrorCode, message: string) {
    super(message);
    this.name = 'WebhookVerificationError';
    this.code = code;
  }
}

const EVENT_TYPES: readonly string[] = ['order.created', 'order.paid', 'order.status_changed', 'stock.decremented'];

const asBytes = (body: string | Uint8Array) => (typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body));

/** `true` quando `signature` é o HMAC-SHA256 do corpo bruto com o `webhook_secret`. */
export function verifyWebhookSignature(rawBody: string | Uint8Array, signature: string | null | undefined, secret: string): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac('sha256', secret).update(asBytes(rawBody)).digest();
  const received = Buffer.from(signature.trim().toLowerCase(), 'hex');
  return received.length === expected.length && timingSafeEqual(expected, received);
}

/**
 * Confere a assinatura do corpo bruto e devolve o evento tipado.
 * Passe o corpo exatamente como chegou, antes de qualquer `JSON.parse`.
 */
export function constructWebhookEvent(rawBody: string | Uint8Array, signature: string | null | undefined, secret: string): WebhookEvent {
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    throw new WebhookVerificationError('WEBHOOK_SIGNATURE_INVALID', 'Assinatura do webhook inválida.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(asBytes(rawBody).toString('utf8'));
  } catch {
    throw new WebhookVerificationError('WEBHOOK_PAYLOAD_INVALID', 'O corpo do webhook não é JSON.');
  }
  const event = parsed as Partial<WebhookEvent> | null;
  if (!event || typeof event !== 'object' || typeof event.id !== 'string' || typeof event.type !== 'string' || !event.data || typeof event.data !== 'object') {
    throw new WebhookVerificationError('WEBHOOK_PAYLOAD_INVALID', 'O corpo do webhook não tem o formato de evento da Zeasy.');
  }
  if (!EVENT_TYPES.includes(event.type)) {
    throw new WebhookVerificationError('WEBHOOK_PAYLOAD_INVALID', `Tipo de evento desconhecido: ${event.type}.`);
  }
  return event as WebhookEvent;
}
