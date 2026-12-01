import { describe, expect, it } from 'vitest';
import { createStorefront, isZeasyError, ZeasyError } from '../src';
import { BASE, fakeFetch, fixture } from './helpers';

const make = (responses: Parameters<typeof fakeFetch>[0]) => {
  const { impl, calls } = fakeFetch(responses);
  return { storefront: createStorefront({ baseUrl: BASE, appKey: 'chave-secreta', businessSlug: 'zeasy-burger', fetch: impl }), calls };
};

const pathOf = (call: { url: URL }) => `${call.url.pathname}${call.url.search}`;

describe('context', () => {
  it('chama a rota do contrato e devolve o contexto', async () => {
    const cap = fixture('context');
    const { storefront, calls } = make([{ status: cap.status, body: cap.body }]);
    const context = await storefront.context.retrieve();
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(calls[0].method).toBe('GET');
    expect(context.business.slug).toBe('zeasy-burger');
    expect(context.brand.primary_color).toBeTruthy();
  });

  it('com a credencial da API de Integração envia Authorization PartnerKey e não a chave de app', async () => {
    const cap = fixture('context');
    const { impl, calls } = fakeFetch([{ status: 200, body: cap.body }]);
    await createStorefront({ baseUrl: BASE, apiKey: 'pk_credencial', businessSlug: 'zeasy-burger', fetch: impl }).context.retrieve();
    expect(calls[0].headers.get('Authorization')).toBe('PartnerKey pk_credencial');
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBeNull();
    expect(calls[0].url.href).not.toContain('pk_credencial');
  });

  it('envia a chave de app e nunca no corpo ou na URL', async () => {
    const cap = fixture('context');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    await storefront.context.retrieve();
    expect(calls[0].headers.get('X-Zeasy-App-Key')).toBe('chave-secreta');
    expect(calls[0].url.href).not.toContain('chave-secreta');
  });

  it('transforma APP_IDENTITY_REQUIRED em ZeasyError com os campos do envelope', async () => {
    const cap = fixture('context_no_key');
    const { storefront } = make([{ status: cap.status, body: cap.body }]);
    const error = await storefront.context.retrieve().catch((e) => e);
    expect(isZeasyError(error)).toBe(true);
    expect(error).toMatchObject({ code: 'APP_IDENTITY_REQUIRED', status: 403, requestId: cap.body.request_id, fieldPath: null });
  });
});

describe('catalog', () => {
  it('list chama a rota do contrato e devolve a página', async () => {
    const cap = fixture('catalog');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    const page = await storefront.product.list();
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(page.count).toBe(cap.body.data.count);
    expect(page.results[0].skus.length).toBeGreaterThan(0);
  });

  it('list envia busca, destaque e paginação', async () => {
    const cap = fixture('catalog');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    await storefront.product.list({ search: 'burger', isHighlight: true, page: 2, pageSize: 50 });
    const q = calls[0].url.searchParams;
    expect(Object.fromEntries(q)).toEqual({ business_slug: 'zeasy-burger', search: 'burger', is_highlight: 'true', page: '2', page_size: '50' });
  });

  it('listAll percorre as páginas com page_size 100 até next ser nulo', async () => {
    const item = fixture('catalog').body.data.results[0];
    const page = (n: number, next: string | null) => ({ status: 200, body: { success: true, data: { count: 3, next, previous: null, results: [{ ...item, id: `p${n}` }] } } });
    const { storefront, calls } = make([page(1, 'x'), page(2, 'x'), page(3, null)]);
    const items = await storefront.product.listAll();
    expect(items.map((i) => i.id)).toEqual(['p1', 'p2', 'p3']);
    expect(calls.map((c) => c.url.searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(calls.every((c) => c.url.searchParams.get('page_size') === '100')).toBe(true);
  });

  it('get chama a rota do contrato', async () => {
    const cap = fixture('product_detail');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    const product = await storefront.product.retrieve(cap.body.data.id);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(product.id).toBe(cap.body.data.id);
  });

  it('listBestSellers envia limit e devolve a lista', async () => {
    const item = fixture('catalog').body.data.results[0];
    const { storefront, calls } = make([{ status: 200, body: { success: true, data: [{ ...item, is_best_seller: true }] } }]);
    const list = await storefront.product.listBestSellers({ limit: 3 });
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/catalog/best-sellers/');
    expect(calls[0].url.searchParams.get('limit')).toBe('3');
    expect(list[0].is_best_seller).toBe(true);
  });

  it('quote envia o corpo do contrato e devolve a cotação', async () => {
    const cap = fixture('product_quote');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    const body = cap.request.body as { business_slug: string; lines: any[]; expected_catalog_configuration_version?: number };
    const quote = await storefront.product.quote(cap.body.data.product_id, body.lines, { catalogVersion: body.expected_catalog_configuration_version });
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url.pathname + calls[0].url.search).toBe(cap.request.path);
    expect(calls[0].body).toEqual(cap.request.body);
    expect(quote.batch_total).toBe(cap.body.data.batch_total);
    expect(quote.price_version).toBeTruthy();
  });

  it('quote com composição incompleta vira ZeasyError com field_path e context', async () => {
    const cap = fixture('product_quote_missing_required');
    const { storefront } = make([{ status: cap.status, body: cap.body }]);
    const body = cap.request.body as { lines: any[] };
    const error = await storefront.product.quote('4a0d6ddc-9b92-4278-bcdb-c022c26c8cfe', body.lines).catch((e) => e);
    expect(error).toBeInstanceOf(ZeasyError);
    expect(error).toMatchObject({ code: 'BUNDLE_SLOT_MIN_NOT_MET', status: 422, fieldPath: 'lines[0].components' });
    expect(error.context).toMatchObject({ min_choices: 1, selected: 0 });
  });
});

describe('transporte', () => {
  it('erro de rede vira NETWORK_ERROR com status 0', async () => {
    const storefront = createStorefront({ baseUrl: BASE, appKey: 'k', businessSlug: 's', fetch: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch });
    const error = await storefront.context.retrieve().catch((e) => e);
    expect(error).toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('erro do DRF no formato antigo preserva code e message', async () => {
    const { storefront } = make([{ status: 429, body: { error: true, message: 'Muitas requisições', code: 'THROTTLED', details: { wait: 10 } } }]);
    const error = await storefront.context.retrieve().catch((e) => e);
    expect(error).toMatchObject({ code: 'THROTTLED', status: 429, message: 'Muitas requisições' });
    expect(error.context).toEqual({ details: { wait: 10 } });
  });

  it('usa X-Request-ID da resposta quando o corpo não traz', async () => {
    const { storefront } = make([{ status: 500, body: {}, headers: { 'X-Request-ID': 'abc-123' } }]);
    const error = await storefront.context.retrieve().catch((e) => e);
    expect(error.requestId).toBe('abc-123');
  });

  it('remove a barra final do baseUrl', async () => {
    const { impl, calls } = fakeFetch([{ status: 200, body: fixture('context').body }]);
    await createStorefront({ baseUrl: `${BASE}///`, appKey: 'k', businessSlug: 'zeasy-burger', fetch: impl }).context.retrieve();
    expect(calls[0].url.origin).toBe(BASE);
  });

  it('recusa configuração incompleta', () => {
    expect(() => createStorefront({ baseUrl: '', appKey: 'k', businessSlug: 's' })).toThrow('baseUrl');
    expect(() => createStorefront({ baseUrl: BASE, appKey: '', businessSlug: 's' })).toThrow('appKey');
    expect(() => createStorefront({ baseUrl: BASE, businessSlug: 's' })).toThrow('apiKey');
    expect(() => createStorefront({ baseUrl: BASE, appKey: 'k', businessSlug: '' })).toThrow('businessSlug');
  });
});
