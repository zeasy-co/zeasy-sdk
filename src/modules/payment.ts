import type { Transport } from '../transport';
import type { CardCharge, CardChargeInput, PaymentStatusBody, PixCharge } from '../types';

export interface ChargeOptions {
  /** Obrigatória. Guarde-a por tentativa de pagamento e reenvie a mesma ao repetir: chave nova cobra de novo. */
  idempotencyKey: string;
}

function requireKey(options: ChargeOptions): Record<string, string> {
  if (!options?.idempotencyKey) throw new Error('idempotencyKey é obrigatória em cobranças.');
  return { 'Idempotency-Key': options.idempotencyKey };
}

export function paymentModule(transport: Transport, businessSlug: string, session?: string) {
  const path = (cartId: string, suffix: string) => `/api/v1/ordering/orders/${encodeURIComponent(cartId)}/${suffix}/`;

  return {
    /** Gera a cobrança Pix; exige `start_online_payment` satisfeito (ver `cart.retrieveRequirements`). */
    createPix(cartId: string, options: ChargeOptions): Promise<PixCharge> {
      return transport.request<PixCharge>({ method: 'POST', path: path(cartId, 'pix'), headers: requireKey(options), session });
    },

    /** Cobra no cartão, novo ou salvo. O corpo passa pelo seu servidor: não registre número nem CVV. */
    createCard(cartId: string, input: CardChargeInput, options: ChargeOptions): Promise<CardCharge> {
      return transport.request<CardCharge>({ method: 'POST', path: path(cartId, 'payment'), headers: requireKey(options), body: input, session });
    },

    /** Estado do pagamento e do pedido; use para acompanhar o Pix até `succeeded`. */
    retrieveStatus(cartId: string): Promise<PaymentStatusBody> {
      return transport.request<PaymentStatusBody>({ method: 'GET', path: path(cartId, 'payment-status'), query: { business_slug: businessSlug }, session });
    },
  };
}
