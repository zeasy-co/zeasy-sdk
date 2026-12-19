/**
 * Cliente de navegador: fala só com o BFF; a sessão fica no cookie `HttpOnly`.
 *
 * @module @zeasy-co/sdk/browser
 */
import { analyticsModule } from './modules/analytics';
import { browserAuthModule } from './modules/auth';
import { cartModule } from './modules/cart';
import { contextModule } from './modules/context';
import { customerModule } from './modules/customer';
import { orderModule } from './modules/order';
import { paymentModule } from './modules/payment';
import { problemReportModule } from './modules/problem-report';
import { productModule } from './modules/product';
import { createTransport } from './transport';

export { ZeasyError, isZeasyError } from './errors';
export type * from './types';
export type { AnalyticsEnv, AnalyticsEvent, AnalyticsEventName, AnalyticsItem, Attribution, CheckoutMarketing } from './modules/analytics';

export interface BrowserStorefrontConfig {
  /** Onde o `createBff` está montado. Padrão `/api/zeasy`. */
  basePath?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Cliente para o navegador: fala só com o BFF da própria agência, que guarda a chave de app
 * e a sessão (cookie HttpOnly). Mesmos módulos do cliente de servidor, sem token.
 */
export function createBrowserStorefront(config: BrowserStorefrontConfig = {}) {
  const transport = createTransport({ baseUrl: config.basePath ?? '/api/zeasy', credentials: 'same-origin', trailingSlash: false, fetch: config.fetch, timeoutMs: config.timeoutMs });
  // O BFF troca esta loja pela configurada no servidor.
  const slug = '_';

  const context = contextModule(transport, slug);

  return {
    context,
    analytics: analyticsModule(context),
    product: productModule(transport, slug),
    auth: browserAuthModule(transport, slug),
    customer: customerModule(transport, slug),
    cart: cartModule(transport, slug),
    order: orderModule(transport, slug),
    payment: paymentModule(transport, slug),
    problemReport: problemReportModule(transport),
  };
}

export type BrowserStorefront = ReturnType<typeof createBrowserStorefront>;
