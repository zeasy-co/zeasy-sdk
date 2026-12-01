import { describe, expect, it } from 'vitest';
import { createStorefront } from '../src';
import { BASE, fakeFetch, fixture } from './helpers';

const make = (responses: Parameters<typeof fakeFetch>[0]) => {
  const { impl, calls } = fakeFetch(responses);
  return { shopper: createStorefront({ baseUrl: BASE, appKey: 'k', businessSlug: 'zeasy-burger', fetch: impl }).withSession('tok'), calls };
};
const pathOf = (call: { url: URL }) => `${call.url.pathname}${call.url.search}`;
const ORDER = 'ZEA000003';

describe('delivery', () => {
  it('options chama a rota do contrato', async () => {
    const cap = fixture('delivery_options');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const result = await shopper.cart.listShippingOptions(ORDER);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(result.options[0].id).toBe(cap.body.data.options[0].id);
    expect(result.distance_km).toBe(cap.body.data.distance_km);
  });

  it('options sem endereço vira DELIVERY_OPTIONS_UNAVAILABLE', async () => {
    const cap = fixture('delivery_options_without_address');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.cart.listShippingOptions(ORDER).catch((e) => e);
    expect(error).toMatchObject({ code: 'DELIVERY_OPTIONS_UNAVAILABLE', status: 400 });
  });

  it('apply envia só a opção escolhida, sem frete do cliente', async () => {
    const cap = fixture('delivery_apply');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const order = await shopper.cart.addShippingMethod(ORDER, { id: 'opt-1', rule_id: 'rule-1' });
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/orders/ZEA000003/delivery/');
    expect(calls[0].body).toEqual({ id: 'opt-1', rule_id: 'rule-1' });
    expect(order.order_id).toBe(ORDER);
  });

  it('deleteShippingMethod usa DELETE na mesma rota', async () => {
    const cap = fixture('delivery_apply');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    await shopper.cart.deleteShippingMethod(ORDER);
    expect(`${calls[0].method} ${calls[0].url.pathname}`).toBe('DELETE /api/v1/ordering/orders/ZEA000003/delivery/');
  });

  it('addAddress envia o corpo do contrato e devolve endereço e pedido', async () => {
    const cap = fixture('order_new_address');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const result = await shopper.cart.createAddress(ORDER, cap.request.body as never);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(calls[0].body).toEqual(cap.request.body);
    expect(result.auto_selected).toBe(true);
    expect(result.address.id).toBe(cap.body.data.address.id);
    expect(result.order?.order_id).toBe(ORDER);
  });
});

describe('coupons', () => {
  it('list devolve cupons e saldo de pontos', async () => {
    const cap = fixture('coupons');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const result = await shopper.cart.listPromotions(ORDER);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(result.coupons[0].code).toBe('ZEASY10');
    expect(result.points_balance).toBe(0);
  });

  it('apply envia coupon_code e remove usa DELETE', async () => {
    const apply = fixture('coupon_apply');
    const remove = fixture('coupon_remove');
    const { shopper, calls } = make([{ status: 200, body: apply.body }, { status: 200, body: remove.body }]);
    await shopper.cart.addPromotion(ORDER, 'ZEASY10');
    await shopper.cart.removePromotion(ORDER);
    expect(calls[0].body).toEqual(apply.request.body);
    expect(pathOf(calls[0])).toBe(apply.request.path);
    expect(`${calls[1].method} ${calls[1].url.pathname}`).toBe('DELETE /api/v1/ordering/orders/ZEA000003/coupon/');
  });

  it('cupom inexistente vira COUPON_INVALID', async () => {
    const cap = fixture('coupon_invalid');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.cart.addPromotion(ORDER, 'NAOEXISTE').catch((e) => e);
    expect(error).toMatchObject({ code: 'COUPON_INVALID', status: 400 });
  });
});

describe('checkout', () => {
  it('requirements envia a operação e devolve os campos que faltam', async () => {
    const cap = fixture('requirements_online');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const result = await shopper.cart.retrieveRequirements(ORDER, 'start_online_payment');
    expect(pathOf(calls[0])).toBe(cap.request.path.replace('operation=start_online_payment&business_slug=zeasy-burger', 'business_slug=zeasy-burger&operation=start_online_payment'));
    expect(result.missing_fields).toEqual(['phone', 'document']);
  });

  it('updateCustomerFields envia os campos e documento inválido traz field_path', async () => {
    const ok = fixture('customer_fields');
    const bad = fixture('customer_fields_invalid');
    const { shopper, calls } = make([{ status: 200, body: ok.body }, { status: bad.status, body: bad.body }]);
    const saved = await shopper.cart.updateCustomerFields(ORDER, { phone: '11900000001', document: '52998224725' });
    expect(calls[0].method).toBe('PATCH');
    expect(calls[0].body).toEqual(ok.request.body);
    expect(saved.document).toBe('52998224725');
    const error = await shopper.cart.updateCustomerFields(ORDER, { document: '123' }).catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_FIELD_INVALID', fieldPath: 'document' });
  });

  it('updateCustomerName e complete usam as rotas do contrato', async () => {
    const cap = fixture('confirm');
    const { shopper, calls } = make([{ status: 200, body: cap.body }, { status: 200, body: cap.body }]);
    await shopper.cart.updateCustomerName(ORDER, 'Mariana');
    const order = await shopper.cart.complete(ORDER);
    expect(`${calls[0].method} ${calls[0].url.pathname}`).toBe('PATCH /api/v1/ordering/orders/ZEA000003/customer-name/');
    expect(calls[0].body).toEqual({ name: 'Mariana' });
    expect(pathOf(calls[1])).toBe(fixture('confirm').request.path);
    expect(order.is_enabled).toBe(true);
  });
});

describe('payment', () => {
  const pix = { success: true, transaction_id: 't1', status: 'pending', qr_code_data: '000201', qr_code_image_url: null, amount: '10.00', expires_at: null, request_id: 'r' };

  it('pix envia a Idempotency-Key informada', async () => {
    const { shopper, calls } = make([{ status: 200, body: pix }]);
    const charge = await shopper.payment.createPix(ORDER, { idempotencyKey: 'tentativa-1' });
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/orders/ZEA000003/pix/');
    expect(calls[0].headers.get('Idempotency-Key')).toBe('tentativa-1');
    expect(charge.qr_code_data).toBe('000201');
  });

  it('cobrança sem Idempotency-Key é recusada antes de ir à rede', () => {
    const { shopper, calls } = make([{ status: 200, body: pix }]);
    expect(() => shopper.payment.createPix(ORDER, {} as never)).toThrow('idempotencyKey');
    expect(() => shopper.payment.createCard(ORDER, { installments: 1, card_id: 'c1' }, { idempotencyKey: '' })).toThrow('idempotencyKey');
    expect(calls).toHaveLength(0);
  });

  it('pix com cadastro incompleto vira CUSTOMER_FIELDS_REQUIRED com os campos', async () => {
    const cap = fixture('pix_missing_fields');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.payment.createPix(ORDER, { idempotencyKey: 'k' }).catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_FIELDS_REQUIRED', status: 422 });
    expect(error.context).toEqual({ operation: 'start_online_payment', missing_fields: ['phone', 'document'] });
  });

  it('pix sem provedor vira PIX_UNAVAILABLE', async () => {
    const cap = fixture('pix_without_provider');
    const { shopper } = make([{ status: cap.status, body: cap.body }]);
    const error = await shopper.payment.createPix(ORDER, { idempotencyKey: 'k' }).catch((e) => e);
    expect(error).toMatchObject({ code: 'PIX_UNAVAILABLE', status: 422 });
    expect(error.context).toEqual({ manual_fallback: true });
  });

  it('card envia o corpo e a chave; cartão salvo usa card_id', async () => {
    const { shopper, calls } = make([{ status: 200, body: { success: true, status: 'succeeded', transaction_id: 't', message: null, request_id: 'r' } }]);
    const result = await shopper.payment.createCard(ORDER, { installments: 2, card_id: 'c1' }, { idempotencyKey: 'k1' });
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/orders/ZEA000003/payment/');
    expect(calls[0].body).toEqual({ installments: 2, card_id: 'c1' });
    expect(calls[0].headers.get('Idempotency-Key')).toBe('k1');
    expect(result.status).toBe('succeeded');
  });

  it('status chama a rota do contrato', async () => {
    const cap = fixture('payment_status_pending');
    const { shopper, calls } = make([{ status: 200, body: cap.body }]);
    const status = await shopper.payment.retrieveStatus(ORDER);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(status.payment_status).toBe('pending');
  });
});

describe('feedback', () => {
  it('rate envia score e motivos e erro de validação traz o detalhe', async () => {
    const cap = fixture('feedback_invalid');
    const { shopper, calls } = make([{ status: cap.status, body: cap.body }, { status: 201, body: { success: true, message: 'Feedback registrado com sucesso.' } }]);
    const error = await shopper.order.createFeedback(ORDER, 'great').catch((e) => e);
    expect(error).toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(error.context.details.reasons).toBeTruthy();
    const ok = await shopper.order.createFeedback(ORDER, 'great', { reasons: ['fast_and_practical'] });
    expect(calls[1].body).toEqual({ score: 'great', reasons: ['fast_and_practical'] });
    expect(ok.message).toBe('Feedback registrado com sucesso.');
  });

  it('problemReport.create envia categoria e mensagem', async () => {
    const { shopper, calls } = make([{ status: 201, body: { success: true, message: 'Recebemos seu relato.' } }]);
    const result = await shopper.problemReport.create({ category: 'payment', message: 'O Pix não apareceu na tela.', screen: 'checkout' });
    expect(calls[0].url.pathname).toBe('/api/v1/ordering/problem-reports/');
    expect(calls[0].body).toEqual({ category: 'payment', message: 'O Pix não apareceu na tela.', screen: 'checkout' });
    expect(result.message).toBe('Recebemos seu relato.');
  });
});
