import type { ChannelContext, MarketingProvider, MarketingTrackerInfo } from '../types';

export type AnalyticsEventName = 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase';

export interface AnalyticsItem {
  id: string;
  name: string;
  price: number;
  quantity?: number;
}

export interface AnalyticsEvent {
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

export interface Attribution {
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

export interface CheckoutMarketing {
  attribution: Attribution;
  marketing_consent: boolean;
}

export interface AnalyticsEnv {
  location?: { href: string; search: string };
  document?: { cookie: string; referrer: string };
  sessionStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  [global: string]: unknown;
}

const STORAGE_KEY = 'zeasy.attribution';
const QUERY_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ttclid'] as const;

const newId = () => globalThis.crypto.randomUUID();

const lineValue = (items: AnalyticsItem[]) => items.reduce((sum, item) => sum + item.price * (item.quantity ?? 1), 0);

const META_EVENT: Record<AnalyticsEventName, string> = {
  view_item: 'ViewContent',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  purchase: 'Purchase',
};

const TIKTOK_EVENT: Record<AnalyticsEventName, string> = {
  view_item: 'ViewContent',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  purchase: 'CompletePayment',
};

function cookie(env: AnalyticsEnv, name: string): string | undefined {
  const match = (env.document?.cookie ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/**
 * Eventos de loja para Google Analytics 4, Pixel da Meta e Pixel do TikTok.
 *
 * O SDK dispara nas ferramentas que o lojista ligou no painel e só com consentimento do comprador.
 * Ele não carrega os códigos das ferramentas: a vitrine inclui o código base de cada uma (`gtag`, `fbq`, `ttq`).
 */
export function analyticsModule(context: { retrieve(): Promise<ChannelContext> }, env: AnalyticsEnv = globalThis as unknown as AnalyticsEnv) {
  let trackers: MarketingTrackerInfo[] = [];
  let consent = false;

  const has = (provider: MarketingProvider) => trackers.some((tracker) => tracker.provider === provider);
  const call = (name: string): ((...args: unknown[]) => void) | undefined => {
    const fn = env[name];
    return typeof fn === 'function' ? (fn as (...args: unknown[]) => void) : undefined;
  };

  function dispatch(event: AnalyticsEvent, eventId: string) {
    const currency = event.currency ?? 'BRL';
    const value = event.value ?? lineValue(event.items);
    const items = event.items.map((item) => ({ ...item, quantity: item.quantity ?? 1 }));

    const gtag = call('gtag');
    if (has('ga4') && gtag) {
      gtag('event', event.name, {
        currency,
        value,
        ...(event.transactionId ? { transaction_id: event.transactionId } : {}),
        items: items.map((item) => ({ item_id: item.id, item_name: item.name, price: item.price, quantity: item.quantity })),
      });
    }

    const fbq = call('fbq');
    if (has('meta_pixel') && fbq) {
      fbq(
        'track',
        META_EVENT[event.name],
        {
          currency,
          value,
          content_type: 'product',
          content_ids: items.map((item) => item.id),
          contents: items.map((item) => ({ id: item.id, quantity: item.quantity, item_price: item.price })),
        },
        { eventID: eventId },
      );
    }

    const ttq = env.ttq as { track?: (...args: unknown[]) => void } | undefined;
    if (has('tiktok_pixel') && ttq && typeof ttq.track === 'function') {
      ttq.track(
        TIKTOK_EVENT[event.name],
        {
          currency,
          value,
          content_type: 'product',
          contents: items.map((item) => ({ content_id: item.id, content_name: item.name, price: item.price, quantity: item.quantity })),
        },
        { event_id: eventId },
      );
    }
  }

  function readAttribution(): Attribution {
    const stored = env.sessionStorage?.getItem(STORAGE_KEY);
    const known: Attribution = stored ? JSON.parse(stored) : {};
    if (known.landing_url) return { ...known, ...cookies() };
    const fresh: Attribution = { landing_url: env.location?.href };
    const search = new URLSearchParams(env.location?.search ?? '');
    for (const field of QUERY_FIELDS) {
      const value = search.get(field);
      if (value) fresh[field] = value;
    }
    if (env.document?.referrer) fresh.referrer = env.document.referrer;
    env.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return { ...fresh, ...cookies() };
  }

  function cookies(): Attribution {
    const result: Attribution = {};
    const fbc = cookie(env, '_fbc');
    const fbp = cookie(env, '_fbp');
    const ttp = cookie(env, '_ttp');
    if (fbc) result.fbc = fbc;
    if (fbp) result.fbp = fbp;
    if (ttp) result.ttp = ttp;
    return result;
  }

  return {
    /** Lê do contexto da loja quais ferramentas estão ligadas. Chame uma vez ao abrir a vitrine. */
    async init(): Promise<MarketingTrackerInfo[]> {
      trackers = (await context.retrieve()).marketing?.trackers ?? [];
      return trackers;
    },

    /** Sem consentimento nada é disparado. Registre a escolha do comprador aqui. */
    setConsent(granted: boolean) {
      consent = granted === true;
    },

    get consent() {
      return consent;
    },

    /** Dispara o evento nas ferramentas ligadas. Devolve o `eventId`, ou `null` se nada foi enviado. */
    track(event: AnalyticsEvent): string | null {
      if (!consent || trackers.length === 0) return null;
      if (event.name === 'purchase' && !event.transactionId) throw new Error('track: purchase exige transactionId (o order_id do pedido).');
      const eventId = event.eventId ?? (event.name === 'purchase' ? event.transactionId! : newId());
      dispatch(event, eventId);
      return eventId;
    },

    /** Origem da visita (UTM, identificadores de clique e cookies da Meta e do TikTok); guarda a primeira da sessão. */
    attribution(): Attribution {
      return readAttribution();
    },

    /** Campos para `cart.update`: a origem e o consentimento vão com o pedido, para a Zeasy enviar a compra pelo servidor. */
    checkoutFields(): CheckoutMarketing {
      return { attribution: consent ? readAttribution() : {}, marketing_consent: consent };
    },
  };
}
