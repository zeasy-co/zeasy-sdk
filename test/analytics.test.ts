import { describe, expect, it, vi } from 'vitest';
import { analyticsModule, type AnalyticsEnv } from '../src/modules/analytics';
import type { ChannelContext } from '../src/types';

const contextWith = (trackers: { provider: string; id: string }[]) =>
  ({ retrieve: async () => ({ marketing: { trackers } }) as unknown as ChannelContext });

function makeEnv(extra: Partial<AnalyticsEnv> = {}) {
  const store = new Map<string, string>();
  const env: AnalyticsEnv = {
    location: { href: 'https://loja.com/produto?utm_source=instagram&utm_campaign=natal&fbclid=ABC&gclid=GG', search: '?utm_source=instagram&utm_campaign=natal&fbclid=ABC&gclid=GG' },
    document: { cookie: '_fbp=fb.1.123; _fbc=fb.1.456.ABC; outro=1', referrer: 'https://instagram.com/' },
    sessionStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value) },
    gtag: vi.fn(),
    fbq: vi.fn(),
    ttq: { track: vi.fn() },
    ...extra,
  };
  return env;
}

const item = { id: 'SKU-1', name: 'Camiseta', price: 50, quantity: 2 };
const all = [
  { provider: 'ga4', id: 'G-ABC1234567' },
  { provider: 'meta_pixel', id: '123456789012345' },
  { provider: 'tiktok_pixel', id: 'CABCDEF1234567890' },
];

describe('analytics', () => {
  it('não dispara nada sem consentimento', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith(all), env);
    await analytics.init();
    expect(analytics.track({ name: 'add_to_cart', items: [item] })).toBeNull();
    expect(env.gtag).not.toHaveBeenCalled();
    expect(env.fbq).not.toHaveBeenCalled();
  });

  it('não dispara quando o lojista não ligou nenhuma ferramenta', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith([]), env);
    await analytics.init();
    analytics.setConsent(true);
    expect(analytics.track({ name: 'view_item', items: [item] })).toBeNull();
    expect(env.fbq).not.toHaveBeenCalled();
  });

  it('dispara o evento no formato de cada ferramenta com o mesmo event_id', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith(all), env);
    await analytics.init();
    analytics.setConsent(true);
    const eventId = analytics.track({ name: 'add_to_cart', items: [item] });
    expect(eventId).toMatch(/[0-9a-f-]{36}/);
    expect(env.gtag).toHaveBeenCalledWith('event', 'add_to_cart', {
      currency: 'BRL',
      value: 100,
      items: [{ item_id: 'SKU-1', item_name: 'Camiseta', price: 50, quantity: 2 }],
    });
    expect(env.fbq).toHaveBeenCalledWith(
      'track',
      'AddToCart',
      expect.objectContaining({ currency: 'BRL', value: 100, content_ids: ['SKU-1'], content_type: 'product' }),
      { eventID: eventId },
    );
    expect((env.ttq as any).track).toHaveBeenCalledWith('AddToCart', expect.objectContaining({ value: 100 }), { event_id: eventId });
  });

  it('só dispara nas ferramentas ligadas', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith([{ provider: 'meta_pixel', id: '123456789012345' }]), env);
    await analytics.init();
    analytics.setConsent(true);
    analytics.track({ name: 'begin_checkout', items: [item] });
    expect(env.fbq).toHaveBeenCalledWith('track', 'InitiateCheckout', expect.anything(), expect.anything());
    expect(env.gtag).not.toHaveBeenCalled();
    expect((env.ttq as any).track).not.toHaveBeenCalled();
  });

  it('não quebra quando o código base da ferramenta não está na página', async () => {
    const env = makeEnv({ gtag: undefined, fbq: undefined, ttq: undefined });
    const analytics = analyticsModule(contextWith(all), env);
    await analytics.init();
    analytics.setConsent(true);
    expect(() => analytics.track({ name: 'view_item', items: [item] })).not.toThrow();
  });

  it('purchase usa o pedido como event_id e exige o transactionId', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith(all), env);
    await analytics.init();
    analytics.setConsent(true);
    expect(() => analytics.track({ name: 'purchase', items: [item] })).toThrow(/transactionId/);
    const eventId = analytics.track({ name: 'purchase', items: [item], transactionId: 'LOJ000123' });
    expect(eventId).toBe('LOJ000123');
    expect(env.gtag).toHaveBeenCalledWith('event', 'purchase', expect.objectContaining({ transaction_id: 'LOJ000123', value: 100 }));
    expect(env.fbq).toHaveBeenCalledWith('track', 'Purchase', expect.anything(), { eventID: 'LOJ000123' });
    expect((env.ttq as any).track).toHaveBeenCalledWith('CompletePayment', expect.anything(), { event_id: 'LOJ000123' });
  });

  it('usa o valor informado quando existe', async () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith(all), env);
    await analytics.init();
    analytics.setConsent(true);
    analytics.track({ name: 'purchase', items: [item], transactionId: 'LOJ1', value: 90, currency: 'USD' });
    expect(env.gtag).toHaveBeenCalledWith('event', 'purchase', expect.objectContaining({ value: 90, currency: 'USD' }));
  });
});

describe('origem da visita', () => {
  it('lê UTM, identificadores de clique, cookies e página de entrada', () => {
    const analytics = analyticsModule(contextWith([]), makeEnv());
    expect(analytics.attribution()).toEqual({
      landing_url: 'https://loja.com/produto?utm_source=instagram&utm_campaign=natal&fbclid=ABC&gclid=GG',
      utm_source: 'instagram',
      utm_campaign: 'natal',
      fbclid: 'ABC',
      gclid: 'GG',
      referrer: 'https://instagram.com/',
      fbp: 'fb.1.123',
      fbc: 'fb.1.456.ABC',
    });
  });

  it('guarda a primeira origem da sessão, mesmo em outra página', () => {
    const env = makeEnv();
    const analytics = analyticsModule(contextWith([]), env);
    analytics.attribution();
    env.location = { href: 'https://loja.com/carrinho', search: '' };
    expect(analytics.attribution().utm_source).toBe('instagram');
    expect(analytics.attribution().landing_url).toContain('/produto');
  });

  it('os campos do pedido só levam a origem com consentimento', async () => {
    const analytics = analyticsModule(contextWith(all), makeEnv());
    expect(analytics.checkoutFields()).toEqual({ attribution: {}, marketing_consent: false });
    analytics.setConsent(true);
    const fields = analytics.checkoutFields();
    expect(fields.marketing_consent).toBe(true);
    expect(fields.attribution.utm_source).toBe('instagram');
  });
});
