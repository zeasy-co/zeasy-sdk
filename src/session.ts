import { ZeasyError } from './errors';

export const SESSION_COOKIE = 'store_token';

export interface AuthSession<TCustomer = unknown> {
  customer: TCustomer;
  /** Token da sessão; passe a `zeasy.withSession(token)`. */
  session: string;
  /** Cabeçalhos `Set-Cookie` da API, para o BFF repassar ao navegador. */
  setCookie: string[];
}

/** Valor do cookie `store_token` num cabeçalho `Cookie` de requisição. */
export function sessionFromCookie(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=') || null;
  }
  return null;
}

/** Extrai o token dos `Set-Cookie` da resposta de login; falha se a API não abriu sessão. */
export function sessionFromSetCookie(headers: Headers, status: number): { session: string; setCookie: string[] } {
  const setCookie = headers.getSetCookie();
  for (const line of setCookie) {
    const [pair] = line.split(';');
    const [name, ...value] = pair.trim().split('=');
    if (name === SESSION_COOKIE && value.join('=')) return { session: value.join('='), setCookie };
  }
  throw new ZeasyError({ code: 'INVALID_RESPONSE', message: 'A Zeasy não abriu a sessão do comprador.', status });
}
