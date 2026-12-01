import { describe, expect, it } from 'vitest';
import { createStorefront } from '../src';
import { BASE, fakeFetch, fixture } from './helpers';

const make = (responses: Parameters<typeof fakeFetch>[0]) => {
  const { impl, calls } = fakeFetch(responses);
  const storefront = createStorefront({ baseUrl: BASE, appKey: 'k', businessSlug: 'zeasy-burger', fetch: impl });
  return { shopper: storefront.withSession('tok'), calls };
};
const pathOf = (call: { url: URL }) => `${call.url.pathname}${call.url.search}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ORDER = 'ZEA000003';

describe('orders', () => {
  it('cart.retrieve sem itens não manda Idempotency-Key', async () => {
    const cap = fixture('get_or_create_empty');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const { cart, warnings } = await shopper.cart.retrieve();
    expect(calls[0].body).toEqual(cap.request.body);
    expect(calls[0].headers.get('Idempotency-Key')).toBeNull();
    expect(cart.order_id).toBe(cap.body.order.order_id);
    expect(warnings).toEqual(cap.body.warnings);
  });

  it('cart.retrieve com batches manda Idempotency-Key e o corpo do contrato', async () => {
    const cap = fixture('get_or_create_lines');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const batches = (cap.request.body as { batches: never[] }).batches;
    await shopper.cart.retrieve({ batches });
    expect(calls[0].body).toEqual(cap.request.body);
    expect(calls[0].headers.get('Idempotency-Key')).toMatch(UUID);
  });

  it('cart.retrieve respeita a chave informada, para reenviar sem duplicar', async () => {
    const cap = fixture('get_or_create_lines');
    const { shopper, calls } = make([{ status: 200, body: cap.body }, { status: 200, body: cap.body }]);
    const batches = (cap.request.body as { batches: never[] }).batches;
    await shopper.cart.retrieve({ batches, idempotencyKey: 'minha-chave' });
    await shopper.cart.retrieve({ batches, idempotencyKey: 'minha-chave' });
    expect(calls.map((c) => c.headers.get('Idempotency-Key'))).toEqual(['minha-chave', 'minha-chave']);
  });

  it('cart.retrieve sem sessão de cliente vira CUSTOMER_AUTH_REQUIRED', async () => {
    const cap = fixture('get_or_create_logged_out');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.cart.retrieve().catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_AUTH_REQUIRED', status: 401, requestId: cap.body.request_id });
  });

  it('get, update e cancel usam as rotas do contrato', async () => {
    const detail = fixture('order_detail');
    const patch = fixture('order_type_delivery');
    const cancel = fixture('cancel_open_cart');
    const { shopper, calls } = make([{ status: 200, body: detail.body }, { status: 200, body: patch.body }, { status: 200, body: cancel.body }]);
    expect((await shopper.order.retrieve(ORDER)).order_id).toBe(ORDER);
    await shopper.cart.update(ORDER, { order_type: 'delivery' });
    const result = await shopper.order.cancel('ZEA000004');
    expect(pathOf(calls[0])).toBe(detail.request.path);
    expect(calls[1].method).toBe('PATCH');
    expect(pathOf(calls[1])).toBe(patch.request.path);
    expect(calls[1].body).toEqual(patch.request.body);
    expect(calls[2].url.pathname).toBe('/api/v1/ordering/orders/ZEA000004/cancel/');
    expect(result.message).toBe(cancel.body.message);
    expect(calls.every((c) => c.headers.get('X-Store-Token') === 'tok')).toBe(true);
  });
});

describe('cart: itens', () => {
  const batch = () => {
    const cap = fixture('lines_preview_new');
    return { cap, batch: cap.request.body as { lines: never[] } };
  };

  it('preview cota sem gravar', async () => {
    const { cap, batch: b } = batch();
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const quote = await shopper.cart.quoteLineItems(ORDER, b);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(calls[0].body).toEqual(cap.request.body);
    expect(quote.batch_total).toBe(cap.body.data.batch_total);
  });

  it('add leva as três versões da cotação e uma Idempotency-Key', async () => {
    const { cap, batch: b } = batch();
    const add = fixture('lines_add');
    const { shopper, calls } = make([{ status: 200, body: cap.body }, { status: 200, body: add.body }]);
    const quote = await shopper.cart.quoteLineItems(ORDER, b);
    const result = await shopper.cart.createLineItems(ORDER, b, quote);
    expect(pathOf(calls[1])).toBe(add.request.path);
    expect(calls[1].body.expected_catalog_configuration_version).toBe(quote.observed_catalog_configuration_version);
    expect(calls[1].body.expected_price_version).toBe(quote.price_version);
    expect(calls[1].body.lines).toEqual(b.lines);
    expect(calls[1].headers.get('Idempotency-Key')).toMatch(UUID);
    expect(result.order_line_ids?.length).toBeGreaterThan(0);
    expect(result.data.order_id).toBe(ORDER);
  });

  it('add com PRICE_CHANGED chega como erro tipado, sem retry', async () => {
    const { cap, batch: b } = batch();
    const conflict = { error: { code: 'PRICE_CHANGED', message: 'O preço mudou.', field_path: null, context: { price_version: 'sha256:novo' } }, request_id: 'r1' };
    const { shopper, calls } = make([{ status: cap.status, body: cap.body }, { status: 409, body: conflict }]);
    const quote = await shopper.cart.quoteLineItems(ORDER, b);
    const error = await shopper.cart.createLineItems(ORDER, b, quote).catch((e) => e);
    expect(error).toMatchObject({ code: 'PRICE_CHANGED', status: 409, requestId: 'r1' });
    expect(error.context).toEqual({ price_version: 'sha256:novo' });
    expect(calls).toHaveLength(2);
  });

  it('quoteLineItemUpdate e updateLineItem trocam a linha com a versão da linha cotada', async () => {
    const pre = fixture('line_preview_update');
    const upd = fixture('line_update');
    const { shopper, calls } = make([{ status: 200, body: pre.body }, { status: 200, body: upd.body }]);
    const draft = pre.request.body as { quantity: number; customizations: never[]; components: never[]; observation: string };
    const lineId = '3901bdfc-62c4-406d-b39f-e531a319891a';
    const quote = await shopper.cart.quoteLineItemUpdate(ORDER, lineId, draft);
    await shopper.cart.updateLineItem(lineId, draft, quote);
    expect(pathOf(calls[0])).toBe(pre.request.path);
    expect(calls[1].method).toBe('PUT');
    expect(pathOf(calls[1])).toBe(upd.request.path);
    expect(calls[1].body).toMatchObject({ ...draft, expected_line_version: quote.observed_line_version, expected_price_version: quote.price_version });
    expect(calls[1].headers.get('Idempotency-Key')).toMatch(UUID);
  });

  it('remove manda a Idempotency-Key que a API exige', async () => {
    const del = fixture('line_delete');
    const { shopper, calls } = make([{ status: 200, body: del.body }]);
    await shopper.cart.deleteLineItem(ORDER, '05873470-17dd-4f67-9dbf-79847aff663a');
    expect(calls[0].method).toBe('DELETE');
    expect(pathOf(calls[0])).toBe(del.request.path);
    expect(calls[0].headers.get('Idempotency-Key')).toMatch(UUID);
  });

  it('removeMany envia os ids e erro de validação traz field_path', async () => {
    const ok = fixture('lines_remove');
    const bad = fixture('lines_remove_invalid');
    const { shopper, calls } = make([{ status: 200, body: ok.body }, { status: bad.status, body: bad.body }]);
    await shopper.cart.deleteLineItems(ORDER, ['b159873a-c6e5-487a-969b-46defd71a993']);
    expect(pathOf(calls[0])).toBe(ok.request.path);
    expect(calls[0].body).toEqual(ok.request.body);
    const error = await shopper.cart.deleteLineItems(ORDER, ['12']).catch((e) => e);
    expect(error).toMatchObject({ status: 422, code: bad.body.error.code });
  });

  it('clear e get da linha usam as rotas do backoffice', async () => {
    const { shopper, calls } = make([{ status: 200, body: { success: true, data: { id: 'x' } } }, { status: 200, body: { success: true, data: { id: 'l1' } } }]);
    await shopper.cart.clearLineItems(ORDER);
    expect(await shopper.cart.retrieveLineItem('l1')).toEqual({ id: 'l1' });
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([`DELETE /api/v1/ordering/orders/${ORDER}/items/clear/`, 'GET /api/v1/ordering/items/l1/']);
  });

  it('a falta de Idempotency-Key recusada pela API chega como INVALID_DRAFT com field_path', async () => {
    const cap = fixture('line_delete_without_key');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.cart.deleteLineItem(ORDER, 'x').catch((e) => e);
    expect(error).toMatchObject({ code: 'INVALID_DRAFT', status: 422, fieldPath: 'idempotency_key' });
  });
});
