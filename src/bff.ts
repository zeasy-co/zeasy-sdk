/**
 * BFF: handler que repassa as chamadas do navegador à API com a chave de app, no servidor da agência.
 *
 * @module @zeasy-co/sdk/bff
 */
import { isAllowedRoute } from './bff-routes';
import { trustedClientIp } from './client-ip';
import { SESSION_COOKIE } from './session';

export interface BffConfig {
  /** Endereço do backoffice da Zeasy. */
  baseUrl: string;
  /** Credencial da API de Integração (`zk_...`) com os escopos de vitrine; só existe aqui, nunca no navegador. */
  apiKey?: string;
  /** Chave de app do canal, só para os apps da própria Zeasy. Use `apiKey`. */
  appKey?: string;
  /** Loja única atendida por este BFF; o que o navegador mandar é substituído por ela. */
  businessSlug: string;
  /** Onde o handler está montado; o navegador chama `{basePath}/api/v1/...`. Padrão `/api/zeasy`. */
  basePath?: string;
  /** `Path` do cookie de sessão no navegador. Padrão `/`. */
  cookiePath?: string;
  /** Proxies confiáveis à frente do BFF, para achar o IP do comprador no `X-Forwarded-For`. Padrão 1. */
  trustedProxyHops?: number;
  /** Padrão 256 KiB. */
  maxBodyBytes?: number;
  /** Padrão 20 segundos. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export type BffHandler = (request: Request) => Promise<Response>;

const SESSION_TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const BODYLESS_STATUS = new Set([204, 205, 304]);
const FORWARDED_REQUEST_HEADERS = ['idempotency-key', 'accept-language', 'user-agent'];

function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message, field_path: null, context: {} }, request_id: null }, { status, headers: { 'cache-control': 'no-store' } });
}

function readSessionToken(cookieHeader: string | null): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(separator + 1).trim();
    return SESSION_TOKEN.test(value) ? value : null;
  }
  return null;
}

function scopeCookie(cookie: string, path: string): string {
  const parts = cookie
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && !/^domain=/i.test(part) && !/^path=/i.test(part));
  parts.push(`Path=${path}`);
  return parts.join('; ');
}

async function readBodyWithinLimit(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return await new Blob(chunks as BlobPart[]).text();
}

function bindBodyToStore(raw: string, slug: string): string {
  if (!raw) return raw;
  try {
    const body = JSON.parse(raw);
    if (body && typeof body === 'object' && !Array.isArray(body) && 'business_slug' in body) return JSON.stringify({ ...body, business_slug: slug });
  } catch {
    return raw;
  }
  return raw;
}

function bindAttributionToClient(raw: string, clientIp: string | null, userAgent: string | null): string {
  if (!raw) return raw;
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body) || !body.attribution || typeof body.attribution !== 'object') return raw;
    const { client_ip: _ip, client_user_agent: _agent, ...attribution } = body.attribution;
    if (clientIp) attribution.client_ip = clientIp;
    if (userAgent) attribution.client_user_agent = userAgent;
    return JSON.stringify({ ...body, attribution });
  } catch {
    return raw;
  }
}

/** Handler (`Request` → `Response`) que repassa as chamadas do navegador à API com a chave de app, presas à loja configurada. */
export function createBff(config: BffConfig): BffHandler {
  if (!config.baseUrl) throw new Error('createBff: baseUrl é obrigatório.');
  if (!config.apiKey && !config.appKey) throw new Error('createBff: apiKey (ou appKey) é obrigatório; appKey vazio não vale.');
  if (!SLUG.test(config.businessSlug ?? '')) throw new Error('createBff: businessSlug inválido.');

  const base = config.baseUrl.replace(/\/+$/, '');
  const prefix = `${(config.basePath ?? '/api/zeasy').replace(/\/+$/, '')}/api/v1/`;
  const cookiePath = config.cookiePath ?? '/';
  const hops = config.trustedProxyHops ?? 1;
  const maxBody = config.maxBodyBytes ?? 256 * 1024;
  const timeoutMs = config.timeoutMs ?? 20_000;
  const doFetch = config.fetch ?? globalThis.fetch;
  const slug = config.businessSlug;
  let warnedWithoutClientIp = false;

  return async function handle(request: Request): Promise<Response> {
    const incoming = new URL(request.url);
    if (!incoming.pathname.startsWith(prefix)) return apiError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.');
    const path = incoming.pathname.slice(prefix.length).replace(/\/+$/, '');
    if (!isAllowedRoute(request.method, path)) return apiError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.');

    const query = new URLSearchParams(incoming.search);
    query.set('business_slug', slug);

    const headers = new Headers({ Accept: 'application/json' });
    if (config.apiKey) headers.set('Authorization', `Bearer ${config.apiKey}`);
    else if (config.appKey) headers.set('X-Zeasy-App-Key', config.appKey);
    for (const name of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const token = readSessionToken(request.headers.get('cookie'));
    if (token) headers.set('Cookie', `${SESSION_COOKIE}=${token}`);
    headers.set('X-Forwarded-Host', request.headers.get('host') ?? incoming.host);
    const proto = request.headers.get('x-forwarded-proto') ?? incoming.protocol.replace(':', '');
    if (proto === 'http' || proto === 'https') headers.set('X-Forwarded-Proto', proto);
    const clientIp = trustedClientIp(request.headers.get('x-forwarded-for'), hops);
    if (clientIp) {
      headers.set('X-Forwarded-For', clientIp);
    } else if (process.env.NODE_ENV === 'production' && !warnedWithoutClientIp) {
      warnedWithoutClientIp = true;
      console.warn(`BFF Zeasy: X-Forwarded-For sem IP confiável (trustedProxyHops=${hops}); os compradores sem IP compartilham o limite por IP da API.`);
    }

    let body: string | undefined;
    if (request.method !== 'GET' && request.method !== 'DELETE') {
      let raw: string | null;
      try {
        raw = await readBodyWithinLimit(request, maxBody);
      } catch {
        return apiError(400, 'INVALID_REQUEST', 'Não foi possível ler a requisição.');
      }
      if (raw === null) return apiError(413, 'PAYLOAD_TOO_LARGE', 'Requisição grande demais.');
      body = bindAttributionToClient(bindBodyToStore(raw, slug), clientIp, request.headers.get('user-agent'));
      headers.set('Content-Type', 'application/json');
    }

    let backend: Response;
    let payload: ArrayBuffer | null;
    try {
      backend = await doFetch(`${base}/api/v1/${path}/?${query.toString()}`, {
        method: request.method,
        headers,
        body: body || undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      payload = BODYLESS_STATUS.has(backend.status) ? null : await backend.arrayBuffer();
    } catch {
      return apiError(502, 'BACKEND_UNAVAILABLE', 'Não foi possível falar com a loja agora. Tente de novo.');
    }

    const responseHeaders = new Headers({ 'cache-control': 'no-store' });
    const contentType = backend.headers.get('content-type');
    if (contentType) responseHeaders.set('content-type', contentType);
    const requestId = backend.headers.get('x-request-id');
    if (requestId) responseHeaders.set('x-request-id', requestId);
    for (const cookie of backend.headers.getSetCookie()) responseHeaders.append('set-cookie', scopeCookie(cookie, cookiePath));
    return new Response(payload, { status: backend.status, headers: responseHeaders });
  };
}
