import { authModule, sessionAuthModule } from './modules/auth';
import { catalogModule } from './modules/catalog';
import { contextModule } from './modules/context';
import { checkoutModule } from './modules/checkout';
import { couponsModule } from './modules/coupons';
import { customerModule } from './modules/customer';
import { deliveryModule } from './modules/delivery';
import { feedbackModule } from './modules/feedback';
import { ordersModule } from './modules/orders';
import { paymentModule } from './modules/payment';
import { createTransport } from './transport';

export interface ZeasyConfig {
  /** Endereço do backoffice da Zeasy, sem barra final. */
  baseUrl: string;
  /** Credencial da API de Integração (`pk_...`) com os escopos de vitrine, emitida pelo lojista no painel. Segredo de servidor: nunca vai ao navegador. */
  apiKey?: string;
  /** Chave de app do canal de venda, só para os apps da própria Zeasy. Use `apiKey`. */
  appKey?: string;
  /** Slug da loja do seller. */
  businessSlug: string;
  fetch?: typeof fetch;
  /** Padrão de 30 segundos por chamada. */
  timeoutMs?: number;
}

export function createZeasy(config: ZeasyConfig) {
  if (!config.baseUrl) throw new Error('createZeasy: baseUrl é obrigatório.');
  if (!config.apiKey && !config.appKey) throw new Error('createZeasy: apiKey (ou appKey) é obrigatório; appKey vazio não vale.');
  if (!config.businessSlug) throw new Error('createZeasy: businessSlug é obrigatório.');

  const transport = createTransport({ baseUrl: config.baseUrl, apiKey: config.apiKey, appKey: config.appKey, fetch: config.fetch, timeoutMs: config.timeoutMs });
  const slug = config.businessSlug;

  return {
    context: contextModule(transport, slug),
    catalog: catalogModule(transport, slug),
    auth: authModule(transport, slug),

    /** Cliente preso à sessão de um comprador; o SDK não guarda sessão entre chamadas. */
    withSession(session: string) {
      if (!session) throw new Error('withSession: session é obrigatório.');
      return {
        auth: sessionAuthModule(transport, session),
        customer: customerModule(transport, slug, session),
        orders: ordersModule(transport, slug, session),
        delivery: deliveryModule(transport, slug, session),
        coupons: couponsModule(transport, slug, session),
        checkout: checkoutModule(transport, slug, session),
        payment: paymentModule(transport, slug, session),
        feedback: feedbackModule(transport, session),
      };
    },
  };
}

export type Zeasy = ReturnType<typeof createZeasy>;
export type ZeasySession = ReturnType<Zeasy['withSession']>;
