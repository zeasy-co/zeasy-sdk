import type { Transport } from '../transport';
import { sessionFromSetCookie, type AuthSession } from '../session';
import type { AuthConfig, CustomerProfile } from '../types';

export type Contact = { email: string; phone?: undefined } | { phone: string; email?: undefined };

export interface CodeSent {
  success: true;
  sent: boolean;
  message: string;
}

export type CodeDelivery = 'ok' | 'delivered' | 'failed';

function publicAuth(transport: Transport, businessSlug: string) {
  const base = '/api/v1/store/auth';
  const post = (path: string, body: Record<string, unknown>) => ({ method: 'POST' as const, path: `${base}/${path}/`, body: { business_slug: businessSlug, ...body } });

  return {
    base,
    post,

    /** Como a loja identifica o comprador (e-mail ou telefone) e se aceita cadastro. */
    async retrieveConfig(): Promise<AuthConfig> {
      const response = await transport.request<{ success: true; data: AuthConfig }>({ method: 'GET', path: `${base}/config/`, query: { business_slug: businessSlug } });
      return response.data;
    },

    sendLoginCode(contact: Contact): Promise<CodeSent> {
      return transport.request<CodeSent>(post('login/send-otp', { ...contact }));
    },

    sendSignupCode(contact: Contact, name: string): Promise<CodeSent> {
      return transport.request<CodeSent>(post('signup/send-otp', { ...contact, name }));
    },

    /** Estado da entrega do último código enviado. */
    async retrieveCodeStatus(contact: Contact, purpose: 'login' | 'signup'): Promise<CodeDelivery> {
      const response = await transport.request<{ success: true; delivery: CodeDelivery }>(post('otp-status', { ...contact, purpose }));
      return response.delivery;
    },
  };
}

export function authModule(transport: Transport, businessSlug: string) {
  const { base: _base, post, ...open } = publicAuth(transport, businessSlug);

  const verify = async (path: string, body: Record<string, unknown>): Promise<AuthSession<CustomerProfile>> => {
    const response = await transport.raw<{ success: true; message: string; customer: CustomerProfile }>(post(path, body));
    return { customer: response.body.customer, ...sessionFromSetCookie(response.headers, response.status) };
  };

  return {
    ...open,
    verifyLoginCode: (contact: Contact, code: string) => verify('login/verify-otp', { ...contact, code }),
    verifySignupCode: (contact: Contact, code: string, name: string) => verify('signup/verify-otp', { ...contact, code, name }),
  };
}

/** Autenticação no navegador: a sessão fica no cookie do BFF, que o navegador não deixa o código ler. */
export function browserAuthModule(transport: Transport, businessSlug: string) {
  const { base, post, ...open } = publicAuth(transport, businessSlug);

  const verify = async (path: string, body: Record<string, unknown>): Promise<{ customer: CustomerProfile }> => {
    const response = await transport.request<{ success: true; message: string; customer: CustomerProfile }>(post(path, body));
    return { customer: response.customer };
  };

  return {
    ...open,
    verifyLoginCode: (contact: Contact, code: string) => verify('login/verify-otp', { ...contact, code }),
    verifySignupCode: (contact: Contact, code: string, name: string) => verify('signup/verify-otp', { ...contact, code, name }),
    async logout(): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: `${base}/logout/`, body: {} });
      return { message: response.message };
    },
  };
}

export function sessionAuthModule(transport: Transport, session?: string) {
  return {
    /** Apaga o cookie no navegador pelo `Set-Cookie` devolvido. O token continua válido na API até expirar: descarte-o do lado do servidor. */
    async logout(): Promise<{ message: string; setCookie: string[] }> {
      const response = await transport.raw<{ success: true; message: string }>({ method: 'POST', path: '/api/v1/store/auth/logout/', body: {}, session });
      return { message: response.body.message, setCookie: response.headers.getSetCookie() };
    },
  };
}
