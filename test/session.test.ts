import { describe, expect, it } from 'vitest';
import { createStorefront, isZeasyError, sessionFromCookie } from '../src';
import { BASE, fakeFetch, fixture } from './helpers';

const COOKIE = 'store_token=tok.abc-123; expires=Fri, 25 Sep 2026 19:30:24 GMT; HttpOnly; Max-Age=604800; SameSite=Lax; Path=/zeasy-burger';
const CLEARED = 'store_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax; Path=/zeasy-burger';

const make = (responses: Parameters<typeof fakeFetch>[0]) => {
  const { impl, calls } = fakeFetch(responses);
  return { storefront: createStorefront({ baseUrl: BASE, appKey: 'k', businessSlug: 'zeasy-burger', fetch: impl }), calls };
};
const pathOf = (call: { url: URL }) => `${call.url.pathname}${call.url.search}`;
const EMAIL = { email: 'cliente@loja-exemplo.test' };

describe('auth', () => {
  it('config chama a rota do contrato', async () => {
    const cap = fixture('auth_config');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    expect(await storefront.auth.retrieveConfig()).toEqual(cap.body.data);
    expect(pathOf(calls[0])).toBe(cap.request.path);
  });

  it('sendLoginCode envia o corpo do contrato', async () => {
    const cap = fixture('login_send_otp');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    const sent = await storefront.auth.sendLoginCode(EMAIL);
    expect(calls[0].url.pathname).toBe('/api/v1/store/auth/login/send-otp/');
    expect(calls[0].body).toEqual(cap.request.body);
    expect(sent.message).toBe(cap.body.message);
  });

  it('login de contato desconhecido vira CUSTOMER_NOT_FOUND', async () => {
    const cap = fixture('login_send_otp_unknown');
    const { storefront } = make([{ status: cap.status, body: cap.body }]);
    const error = await storefront.auth.sendLoginCode(EMAIL).catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_NOT_FOUND', status: 404 });
  });

  it('verifyLoginCode devolve o cliente, o token e os Set-Cookie', async () => {
    const cap = fixture('login_verify_otp');
    const { storefront, calls } = make([{ status: 200, body: cap.body, setCookie: [COOKIE] }]);
    const result = await storefront.auth.verifyLoginCode(EMAIL, '630088');
    expect(calls[0].body).toEqual(cap.request.body);
    expect(result.session).toBe('tok.abc-123');
    expect(result.setCookie).toEqual([COOKIE]);
    expect(result.customer.id).toBe(cap.body.customer.id);
  });

  it('verifySignupCode envia nome e devolve a sessão', async () => {
    const cap = fixture('signup_verify_otp');
    const { storefront, calls } = make([{ status: 200, body: cap.body, setCookie: [COOKIE] }]);
    const result = await storefront.auth.verifySignupCode(EMAIL, '831722', 'Mariana Souza');
    expect(calls[0].url.pathname).toBe('/api/v1/store/auth/signup/verify-otp/');
    expect(calls[0].body).toEqual(cap.request.body);
    expect(result.session).toBe('tok.abc-123');
  });

  it('sendSignupCode envia nome e contato', async () => {
    const cap = fixture('signup_send_otp');
    const { storefront, calls } = make([{ status: 200, body: cap.body }]);
    await storefront.auth.sendSignupCode(EMAIL, 'Mariana Souza');
    expect(calls[0].body).toEqual(cap.request.body);
  });

  it('código errado vira OTP_INVALID com field_path', async () => {
    const cap = fixture('signup_verify_otp_wrong');
    const { storefront } = make([{ status: cap.status, body: cap.body, setCookie: [COOKIE] }]);
    const error = await storefront.auth.verifySignupCode(EMAIL, '000000', 'Mariana Souza').catch((e) => e);
    expect(error).toMatchObject({ code: 'OTP_INVALID', status: 400, fieldPath: 'code' });
  });

  it('falha se a API aceitar o código mas não abrir sessão', async () => {
    const cap = fixture('login_verify_otp');
    const { storefront } = make([{ status: 200, body: cap.body }]);
    const error = await storefront.auth.verifyLoginCode(EMAIL, '1').catch((e) => e);
    expect(isZeasyError(error) && error.code).toBe('INVALID_RESPONSE');
  });

  it('codeStatus devolve o estado da entrega', async () => {
    const { storefront, calls } = make([{ status: 200, body: { success: true, delivery: 'delivered' } }]);
    expect(await storefront.auth.retrieveCodeStatus(EMAIL, 'login')).toBe('delivered');
    expect(calls[0].body).toEqual({ business_slug: 'zeasy-burger', ...EMAIL, purpose: 'login' });
  });

  it('logout envia a sessão e devolve o Set-Cookie que limpa o cookie', async () => {
    const cap = fixture('logout');
    const { storefront, calls } = make([{ status: 200, body: cap.body, setCookie: [CLEARED] }]);
    const result = await storefront.withSession('tok').auth.logout();
    expect(calls[0].headers.get('X-Store-Token')).toBe('tok');
    expect(result.setCookie).toEqual([CLEARED]);
  });
});

describe('sessão', () => {
  it('sessionFromCookie lê o token do cabeçalho Cookie', () => {
    expect(sessionFromCookie('a=1; store_token=abc=def; b=2')).toBe('abc=def');
    expect(sessionFromCookie('a=1')).toBeNull();
    expect(sessionFromCookie(null)).toBeNull();
  });

  it('withSession exige token', () => {
    const { storefront } = make([{ status: 200, body: {} }]);
    expect(() => storefront.withSession('')).toThrow('session');
  });

  it('chamada de comprador sem sessão válida vira CUSTOMER_AUTH_REQUIRED', async () => {
    const cap = fixture('me_logged_out');
    const { storefront } = make([{ status: cap.status, body: cap.body }]);
    const error = await storefront.withSession('velho').customer.retrieve().catch((e) => e);
    expect(error).toMatchObject({ code: 'CUSTOMER_AUTH_REQUIRED', status: 401 });
  });
});

describe('customer', () => {
  const session = (responses: Parameters<typeof fakeFetch>[0]) => {
    const { storefront, calls } = make(responses);
    return { shopper: storefront.withSession('tok'), calls };
  };

  it('me chama a rota do contrato com a sessão', async () => {
    const cap = fixture('me');
    const { shopper, calls } = session([{ status: 200, body: cap.body }]);
    expect((await shopper.customer.retrieve()).id).toBe(cap.body.id);
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(calls[0].headers.get('X-Store-Token')).toBe('tok');
  });

  it('update envia PATCH e desembrulha data', async () => {
    const cap = fixture('customer_profile_patch');
    const { shopper, calls } = session([{ status: 200, body: cap.body }]);
    const profile = await shopper.customer.update({ name: 'Mariana Souza' });
    expect(calls[0].method).toBe('PATCH');
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(calls[0].body).toEqual(cap.request.body);
    expect(profile.name).toBe('Mariana Souza');
  });

  it('addresses.list usa page_size 100 e devolve a página', async () => {
    const cap = fixture('addresses');
    const { shopper, calls } = session([{ status: 200, body: cap.body }]);
    const page = await shopper.customer.listAddress();
    expect(pathOf(calls[0])).toBe(cap.request.path);
    expect(page.results).toEqual(cap.body.results);
  });

  it('addresses.create envia o corpo do contrato', async () => {
    const cap = fixture('address_create');
    const { shopper, calls } = session([{ status: 201, body: cap.body }]);
    const created = await shopper.customer.createAddress(cap.request.body as never);
    expect(calls[0].url.pathname).toBe('/api/v1/store/addresses/');
    expect(calls[0].body).toEqual(cap.request.body);
    expect(created.id).toBe(cap.body.id);
  });

  it('addresses.remove, setDefault e cards usam as rotas do contrato', async () => {
    const { shopper, calls } = session([{ status: 204, body: null }, { status: 200, body: {} }, { status: 200, body: [] }, { status: 204, body: null }]);
    await shopper.customer.deleteAddress(4);
    await shopper.customer.setDefaultAddress(4);
    await shopper.customer.listCard();
    await shopper.customer.deleteCard('card-1');
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      'DELETE /api/v1/store/addresses/4/',
      'POST /api/v1/store/addresses/4/set_default/',
      'GET /api/v1/store/cards/',
      'DELETE /api/v1/store/cards/card-1/',
    ]);
  });
});
