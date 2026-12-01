import { authModule, sessionAuthModule } from './modules/auth';
import { cartModule } from './modules/cart';
import { contextModule } from './modules/context';
import { customerModule } from './modules/customer';
import { orderModule } from './modules/order';
import { paymentModule } from './modules/payment';
import { problemReportModule } from './modules/problem-report';
import { productModule } from './modules/product';
import { createTransport } from './transport';

export interface StorefrontConfig {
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

export function createStorefront(config: StorefrontConfig) {
  if (!config.baseUrl) throw new Error('createStorefront: baseUrl é obrigatório.');
  if (!config.apiKey && !config.appKey) throw new Error('createStorefront: apiKey (ou appKey) é obrigatório; appKey vazio não vale.');
  if (!config.businessSlug) throw new Error('createStorefront: businessSlug é obrigatório.');

  const transport = createTransport({ baseUrl: config.baseUrl, apiKey: config.apiKey, appKey: config.appKey, fetch: config.fetch, timeoutMs: config.timeoutMs });
  const slug = config.businessSlug;

  return {
    context: contextModule(transport, slug),
    product: productModule(transport, slug),
    auth: authModule(transport, slug),

    /** Cliente preso à sessão de um comprador; o SDK não guarda sessão entre chamadas. */
    withSession(session: string) {
      if (!session) throw new Error('withSession: session é obrigatório.');
      return {
        auth: sessionAuthModule(transport, session),
        customer: customerModule(transport, slug, session),
        cart: cartModule(transport, slug, session),
        order: orderModule(transport, slug, session),
        payment: paymentModule(transport, slug, session),
        problemReport: problemReportModule(transport, session),
      };
    },
  };
}

export type Storefront = ReturnType<typeof createStorefront>;
export type StorefrontSession = ReturnType<Storefront['withSession']>;
