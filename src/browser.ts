/**
 * Cliente de navegador: fala só com o BFF; a sessão fica no cookie `HttpOnly`.
 *
 * @module @zeasy-co/sdk/browser
 */
import { browserAuthModule } from './modules/auth';
import { catalogModule } from './modules/catalog';
import { checkoutModule } from './modules/checkout';
import { contextModule } from './modules/context';
import { couponsModule } from './modules/coupons';
import { customerModule } from './modules/customer';
import { deliveryModule } from './modules/delivery';
import { feedbackModule } from './modules/feedback';
import { ordersModule } from './modules/orders';
import { paymentModule } from './modules/payment';
import { createTransport } from './transport';

export { ZeasyError, isZeasyError } from './errors';
export type * from './types';

export interface ZeasyBrowserConfig {
  /** Onde o `createBff` está montado. Padrão `/api/zeasy`. */
  basePath?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Cliente para o navegador: fala só com o BFF da própria agência, que guarda a chave de app
 * e a sessão (cookie HttpOnly). Mesmos módulos do cliente de servidor, sem token.
 */
export function createZeasyBrowser(config: ZeasyBrowserConfig = {}) {
  const transport = createTransport({ baseUrl: config.basePath ?? '/api/zeasy', credentials: 'same-origin', trailingSlash: false, fetch: config.fetch, timeoutMs: config.timeoutMs });
  // O BFF troca esta loja pela configurada no servidor.
  const slug = '_';

  return {
    context: contextModule(transport, slug),
    catalog: catalogModule(transport, slug),
    auth: browserAuthModule(transport, slug),
    customer: customerModule(transport, slug),
    orders: ordersModule(transport, slug),
    delivery: deliveryModule(transport, slug),
    coupons: couponsModule(transport, slug),
    checkout: checkoutModule(transport, slug),
    payment: paymentModule(transport, slug),
    feedback: feedbackModule(transport),
  };
}

export type ZeasyBrowser = ReturnType<typeof createZeasyBrowser>;
