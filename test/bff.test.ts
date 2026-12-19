import { describe, expect, it, vi } from 'vitest';
import { createBff } from '../src/bff';
import { createBrowserStorefront } from '../src/browser';
import { fakeFetch, fixture } from './helpers';

const ORIGIN = 'https://loja.exemplo.test';
const TOKEN = 'aaa.bbb.ccc';
const BACKEND_COOKIE = 'store_token=aaa.bbb.ccc; Domain=api.zeasy.test; expires=Fri, 25 Sep 2026 19:30:24 GMT; HttpOnly; Max-Age=604800; SameSite=Lax; Path=/zeasy-burger';

const setup = (responses: Parameters<typeof fakeFetch>[0] = [{ status: 200, body: { ok: true } }], extra: Partial<Parameters<typeof createBff>[0]> = {}) => {
  const backend = fakeFetch(responses);
  const bff = createBff({ baseUrl: 'https://api.zeasy.test/', appKey: 'chave-secreta', businessSlug: 'zeasy-burger', fetch: backend.impl, ...extra });
  return { bff, calls: backend.calls };
};
const req = (path: string, init: RequestInit = {}) => new Request(`${ORIGIN}/api/zeasy/api/v1/${path}`, init);

describe('origem da venda', () => {
  const patch = (body: unknown, headers: Record<string, string> = {}) =>
    req('ordering/orders/ZEA000003/', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Navegador/1', 'X-Forwarded-For': '203.0.113.7', ...headers }, body: JSON.stringify(body) });

  it('preenche IP e navegador do comprador e descarta o que o navegador mandou', async () => {
    const { bff, calls } = setup();
    await bff(patch({ marketing_consent: true, attribution: { utm_source: 'x', client_ip: '1.1.1.1', client_user_agent: 'falso' } }, { 'X-Forwarded-For': '203.0.113.7, 10.0.0.1' }));
    expect(calls[0].body).toEqual({
      marketing_consent: true,
      attribution: { utm_source: 'x', client_ip: '203.0.113.7', client_user_agent: 'Navegador/1' },
    });
  });

  it('sem IP confiável não deixa passar o IP que o navegador mandou', async () => {
    const { bff, calls } = setup();
    await bff(patch({ attribution: { client_ip: '1.1.1.1' } }, { 'X-Forwarded-For': '' }));
    expect(calls[0].body.attribution.client_ip).toBeUndefined();
  });

  it('não mexe em corpo sem origem', async () => {
    const { bff, calls } = setup();
    await bff(patch({ notes: 'oi' }));
    expect(calls[0].body).toEqual({ notes: 'oi' });
  });
});

describe('allowlist', () => {
  it('recusa rota fora da lista sem chamar a API', async () => {
    const { bff, calls } = setup();
    for (const [method, path] of [['GET', 'orders/'], ['GET', 'team/members/'], ['POST', 'store/auth/config/'], ['DELETE', 'ordering/catalog/'], ['GET', 'ordering/orders/ZEA1/secret/']]) {
      const response = await bff(req(path, { method }));
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('ROUTE_NOT_FOUND');
    }
    expect(calls).toHaveLength(0);
  });

  it('recusa caminho fora do basePath', async () => {
    const { bff, calls } = setup();
    expect((await bff(new Request(`${ORIGIN}/outra/api/v1/ordering/catalog/`))).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['GET', 'sales-channel/context/'],
    ['GET', 'ordering/catalog/best-sellers/'],
    ['DELETE', 'ordering/orders/ZEA000003/items/clear/'],
    ['DELETE', 'ordering/orders/ZEA000003/delivery/'],
    ['PATCH', 'ordering/orders/ZEA000003/customer-name/'],
    ['POST', 'ordering/problem-reports/'],
    ['GET', 'store/cards/'],
  ])('aceita %s %s', async (method, path) => {
    const { bff, calls } = setup();
    expect((await bff(req(path, { method, body: method === 'GET' || method === 'DELETE' ? undefined : '{}' }))).status).toBe(200);
    expect(calls).toHaveLength(1);
  });
});

describe('repasse', () => {
  it('injeta a chave de app, prende a loja na query e mantém a barra final', async () => {
    const { bff, calls } = setup();
    await bff(req('ordering/catalog/?business_slug=outra-loja&search=burger'));
    expect(calls[0].url.origin + calls[0].url.pathname).toBe('https://api.zeasy.test/api/v1/ordering/catalog/');
    expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({ business_slug: 'zeasy-burger', search: 'burger' });
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBe('chave-secreta');
  });

  it('com a credencial da API de Integração repassa Authorization Bearer e ignora o Authorization do navegador', async () => {
    const { bff, calls } = setup(undefined, { appKey: undefined, apiKey: 'zk_credencial' });
    await bff(req('ordering/catalog/', { headers: { Authorization: 'Bearer roubada' } }));
    expect(calls[0].headers.get('Authorization')).toBe('Bearer zk_credencial');
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBeNull();
  });

  it('descarta a chave e o token que o navegador mandar nos cabeçalhos', async () => {
    const { bff, calls } = setup();
    await bff(req('ordering/catalog/', { headers: { 'X-Zeasy-App-Key': 'roubada', 'X-Store-Token': 'x.y.z', Authorization: 'Bearer abc' } }));
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBe('chave-secreta');
    expect(calls[0].headers.get('X-Store-Token')).toBeNull();
    expect(calls[0].headers.get('Authorization')).toBeNull();
  });

  it('troca business_slug do corpo pelo da loja e repassa Idempotency-Key e user-agent', async () => {
    const { bff, calls } = setup();
    await bff(req('ordering/orders/get-or-create/', { method: 'POST', headers: { 'Idempotency-Key': 'k-1', 'User-Agent': 'Navegador/1', 'Content-Type': 'application/json' }, body: JSON.stringify({ business_slug: 'outra-loja', batches: [] }) }));
    expect(calls[0].body).toEqual({ business_slug: 'zeasy-burger', batches: [] });
    expect(calls[0].headers.get('Idempotency-Key')).toBe('k-1');
    expect(calls[0].headers.get('User-Agent')).toBe('Navegador/1');
    expect(calls[0].headers.get('Content-Type')).toBe('application/json');
  });

  it('repassa o cookie de sessão válido e ignora token malformado', async () => {
    const { bff, calls } = setup([{ status: 200, body: {} }, { status: 200, body: {} }]);
    await bff(req('store/customers/me/', { headers: { Cookie: `a=1; store_token=${TOKEN}; b=2` } }));
    await bff(req('store/customers/me/', { headers: { Cookie: 'store_token=nao-e-jwt; <script>' } }));
    expect(calls[0].headers.get('Cookie')).toBe(`store_token=${TOKEN}`);
    expect(calls[1].headers.get('Cookie')).toBeNull();
  });

  it('só repassa o IP do comprador quando a cadeia tem proxies confiáveis suficientes', async () => {
    const { bff, calls } = setup([{ status: 200, body: {} }, { status: 200, body: {} }], { trustedProxyHops: 1 });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await bff(req('ordering/catalog/', { headers: { 'X-Forwarded-For': '203.0.113.7, 10.0.0.1' } }));
    await bff(req('ordering/catalog/', { headers: { 'X-Forwarded-For': '10.0.0.1' } }));
    expect(calls[0].headers.get('X-Forwarded-For')).toBe('203.0.113.7');
    expect(calls[1].headers.get('X-Forwarded-For')).toBeNull();
  });
});

describe('resposta', () => {
  it('reescreve o Set-Cookie: sem Domain, Path no cookiePath e demais atributos', async () => {
    const { bff } = setup([{ status: 200, body: {}, setCookie: [BACKEND_COOKIE] }]);
    const response = await bff(req('store/auth/login/verify-otp/', { method: 'POST', body: '{}' }));
    const cookie = response.headers.getSetCookie()[0];
    expect(cookie).toContain('store_token=aaa.bbb.ccc');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toMatch(/Domain=/i);
    expect(cookie).not.toContain('/zeasy-burger');
    expect(cookie).toMatch(/Path=\/$/);
  });

  it('respeita cookiePath configurado', async () => {
    const { bff } = setup([{ status: 200, body: {}, setCookie: [BACKEND_COOKIE] }], { cookiePath: '/loja' });
    const response = await bff(req('store/auth/logout/', { method: 'POST', body: '{}' }));
    expect(response.headers.getSetCookie()[0]).toMatch(/Path=\/loja$/);
  });

  it('devolve status, corpo de erro e X-Request-ID da API sem cache', async () => {
    const cap = fixture('me_logged_out');
    const { bff } = setup([{ status: cap.status, body: cap.body, headers: { 'X-Request-ID': 'req-9' } }]);
    const response = await bff(req('store/customers/me/'));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('CUSTOMER_AUTH_REQUIRED');
    expect(response.headers.get('x-request-id')).toBe('req-9');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('responde 204 sem corpo', async () => {
    const { bff } = setup([{ status: 204, body: null }]);
    const response = await bff(req('store/addresses/4/', { method: 'DELETE' }));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
  });

  it('API fora do ar vira 502 BACKEND_UNAVAILABLE', async () => {
    const bff = createBff({ baseUrl: 'https://api.zeasy.test', appKey: 'k', businessSlug: 'zeasy-burger', fetch: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch });
    const response = await bff(req('ordering/catalog/'));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe('BACKEND_UNAVAILABLE');
  });
});

describe('limites', () => {
  it('corpo maior que o limite vira 413 sem chamar a API', async () => {
    const { bff, calls } = setup([{ status: 200, body: {} }], { maxBodyBytes: 20 });
    const response = await bff(req('ordering/orders/get-or-create/', { method: 'POST', body: JSON.stringify({ x: 'a'.repeat(100) }) }));
    expect(response.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it('configuração inválida falha ao criar', () => {
    expect(() => createBff({ baseUrl: '', appKey: 'k', businessSlug: 's' })).toThrow('baseUrl');
    expect(() => createBff({ baseUrl: 'x', appKey: '', businessSlug: 's' })).toThrow('appKey');
    expect(() => createBff({ baseUrl: 'x', appKey: 'k', businessSlug: '../x' })).toThrow('businessSlug');
  });
});

describe('cliente de navegador pelo BFF', () => {
  const wire = (responses: Parameters<typeof fakeFetch>[0]) => {
    const { bff, calls } = setup(responses);
    const browser = createBrowserStorefront({ fetch: ((input: RequestInfo | URL, init?: RequestInit) => bff(new Request(new URL(String(input), ORIGIN), init))) as typeof fetch });
    return { browser, calls };
  };

  it('lista o catálogo e a API recebe a loja do servidor e a chave', async () => {
    const cap = fixture('catalog');
    const { browser, calls } = wire([{ status: 200, body: cap.body }]);
    const page = await browser.product.list({ search: 'burger' });
    expect(page.count).toBe(cap.body.data.count);
    expect(calls[0].url.searchParams.get('business_slug')).toBe('zeasy-burger');
    expect(calls[0].url.searchParams.get('search')).toBe('burger');
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBe('chave-secreta');
  });

  it('chama o BFF sem barra final e a API recebe com barra', async () => {
    const seen: string[] = [];
    const { bff, calls } = setup([{ status: 200, body: fixture('catalog').body }]);
    const browser = createBrowserStorefront({ fetch: ((input: RequestInfo | URL, init?: RequestInit) => { seen.push(String(input)); return bff(new Request(new URL(String(input), ORIGIN), init)); }) as typeof fetch });
    await browser.product.list();
    expect(seen[0]).toBe('/api/zeasy/api/v1/ordering/catalog?business_slug=_');
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/catalog/');
  });

  it('verifyLoginCode devolve só o cliente: a sessão fica no cookie do BFF', async () => {
    const cap = fixture('login_verify_otp');
    const { browser, calls } = wire([{ status: 200, body: cap.body, setCookie: [BACKEND_COOKIE] }]);
    const result = await browser.auth.verifyLoginCode({ email: 'a@b.co' }, '630088');
    expect(result).toEqual({ customer: cap.body.customer });
    expect(calls[0].body.business_slug).toBe('zeasy-burger');
  });

  it('erro da API chega como ZeasyError no navegador', async () => {
    const cap = fixture('get_or_create_logged_out');
    const { browser } = wire([{ status: cap.status, body: cap.body }]);
    const error = await browser.cart.retrieve().catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_AUTH_REQUIRED', status: 401, requestId: cap.body.request_id });
  });

  it('todo método do SDK de navegador está na lista de rotas do BFF', async () => {
    const { bff, calls } = setup([{ status: 200, body: { success: true, data: {} } }]);
    const browser = createBrowserStorefront({ fetch: ((input: RequestInfo | URL, init?: RequestInit) => bff(new Request(new URL(String(input), ORIGIN), init))) as typeof fetch });
    const U = '4a0d6ddc-9b92-4278-bcdb-c022c26c8cfe';
    const O = 'ZEA000003';
    const quote = { product_id: U, observed_catalog_configuration_version: 0, lines: [], batch_total: '0', price_version: 'v', request_id: 'r', observed_line_version: 1 };
    const batch = { lines: [] };
    const draft = { quantity: 1, customizations: [], components: [] };
    const contact = { email: 'a@b.co' };
    const address = { postal_code: '01419001', street: 'R', number: '1', neighborhood: 'B', city: 'C', state: 'SP' };
    const key = { idempotencyKey: 'k' };
    const invocations: (() => Promise<unknown>)[] = [
      () => browser.context.retrieve(),
      () => browser.product.list(),
      () => browser.product.listBestSellers(),
      () => browser.product.retrieve(U),
      () => browser.product.quote(U, []),
      () => browser.auth.retrieveConfig(),
      () => browser.auth.sendLoginCode(contact),
      () => browser.auth.verifyLoginCode(contact, '1'),
      () => browser.auth.sendSignupCode(contact, 'N'),
      () => browser.auth.verifySignupCode(contact, '1', 'N'),
      () => browser.auth.retrieveCodeStatus(contact, 'login'),
      () => browser.auth.logout(),
      () => browser.customer.retrieve(),
      () => browser.customer.update({ name: 'N' }),
      () => browser.customer.listAddress(),
      () => browser.customer.createAddress(address),
      () => browser.customer.deleteAddress(4),
      () => browser.customer.setDefaultAddress(4),
      () => browser.customer.listCard(),
      () => browser.customer.deleteCard(U),
      () => browser.cart.retrieve(),
      () => browser.order.retrieve(O),
      () => browser.cart.update(O, { notes: 'n' }),
      () => browser.order.cancel(O),
      () => browser.cart.quoteLineItems(O, batch),
      () => browser.cart.createLineItems(O, batch, quote),
      () => browser.cart.retrieveLineItem(U),
      () => browser.cart.quoteLineItemUpdate(O, U, draft),
      () => browser.cart.updateLineItem(U, draft, quote),
      () => browser.cart.deleteLineItem(O, U),
      () => browser.cart.deleteLineItems(O, [U]),
      () => browser.cart.clearLineItems(O),
      () => browser.cart.listShippingOptions(O),
      () => browser.cart.addShippingMethod(O, { id: 'x' }),
      () => browser.cart.deleteShippingMethod(O),
      () => browser.cart.createAddress(O, address),
      () => browser.cart.listPromotions(O),
      () => browser.cart.addPromotion(O, 'C'),
      () => browser.cart.removePromotion(O),
      () => browser.cart.retrieveRequirements(O, 'confirm_order'),
      () => browser.cart.updateCustomerFields(O, { email: 'a@b.co' }),
      () => browser.cart.updateCustomerName(O, 'N'),
      () => browser.cart.complete(O),
      () => browser.payment.createPix(O, key),
      () => browser.payment.createCard(O, { installments: 1, card_id: 'c' }, key),
      () => browser.payment.retrieveStatus(O),
      () => browser.order.createFeedback(O, 'ok'),
      () => browser.problemReport.create({ category: 'other', message: 'mensagem longa o bastante' }),
    ];
    for (const run of invocations) {
      const before = calls.length;
      await run().catch(() => undefined);
      expect(calls.length, run.toString()).toBe(before + 1);
    }
  });
});
