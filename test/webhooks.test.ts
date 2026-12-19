import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { constructWebhookEvent, verifyWebhookSignature, WebhookVerificationError } from '../src/webhooks';

const SECRET = 'whsec-teste';
const sign = (body: string, secret = SECRET) => createHmac('sha256', secret).update(body).digest('hex');

const paid = JSON.stringify({
  id: '5b9f6c1e-3c1a-4f5e-9d6e-0c2f4b7a1d20',
  type: 'order.paid',
  created_at: '2026-12-19T17:42:10.512000+00:00',
  environment: 'sandbox',
  data: { order_id: 'LOJ000123', source: 'ecommerce', payment_status: 'paid' },
});

describe('verifyWebhookSignature', () => {
  it('aceita a assinatura correta, de string ou de bytes', () => {
    expect(verifyWebhookSignature(paid, sign(paid), SECRET)).toBe(true);
    expect(verifyWebhookSignature(new TextEncoder().encode(paid), sign(paid), SECRET)).toBe(true);
  });

  it('aceita a assinatura em maiúsculas ou com espaços', () => {
    expect(verifyWebhookSignature(paid, ` ${sign(paid).toUpperCase()} `, SECRET)).toBe(true);
  });

  it('recusa corpo alterado, segredo errado e assinatura ausente', () => {
    expect(verifyWebhookSignature(`${paid} `, sign(paid), SECRET)).toBe(false);
    expect(verifyWebhookSignature(paid, sign(paid, 'outro'), SECRET)).toBe(false);
    expect(verifyWebhookSignature(paid, null, SECRET)).toBe(false);
    expect(verifyWebhookSignature(paid, '', SECRET)).toBe(false);
    expect(verifyWebhookSignature(paid, sign(paid), '')).toBe(false);
  });

  it('recusa assinatura que não é hexadecimal ou tem tamanho errado', () => {
    expect(verifyWebhookSignature(paid, 'zzzz', SECRET)).toBe(false);
    expect(verifyWebhookSignature(paid, sign(paid).slice(0, 10), SECRET)).toBe(false);
  });
});

describe('constructWebhookEvent', () => {
  it('devolve o evento tipado', () => {
    const event = constructWebhookEvent(paid, sign(paid), SECRET);
    expect(event.type).toBe('order.paid');
    if (event.type === 'order.paid') expect(event.data.order_id).toBe('LOJ000123');
  });

  it('lança com a assinatura inválida, sem ler o corpo', () => {
    expect(() => constructWebhookEvent('não é json', 'abc', SECRET)).toThrowError(
      expect.objectContaining({ name: 'WebhookVerificationError', code: 'WEBHOOK_SIGNATURE_INVALID' }),
    );
  });

  it('lança quando o corpo assinado não é JSON', () => {
    const body = 'não é json';
    expect(() => constructWebhookEvent(body, sign(body), SECRET)).toThrowError(expect.objectContaining({ code: 'WEBHOOK_PAYLOAD_INVALID' }));
  });

  it('lança com tipo de evento desconhecido ou formato incompleto', () => {
    const unknown = JSON.stringify({ ...JSON.parse(paid), type: 'order.exploded' });
    expect(() => constructWebhookEvent(unknown, sign(unknown), SECRET)).toThrow(WebhookVerificationError);
    const partial = JSON.stringify({ type: 'order.paid' });
    expect(() => constructWebhookEvent(partial, sign(partial), SECRET)).toThrow(WebhookVerificationError);
  });
});
