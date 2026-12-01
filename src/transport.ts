import { ZeasyError } from './errors';

export interface TransportConfig {
  baseUrl: string;
  /** Ausente no cliente de navegador: quem injeta a chave é o BFF. */
  appKey?: string;
  /** Credencial da API de Integração (`pk_...`), enviada como `Authorization: PartnerKey`. */
  apiKey?: string;
  credentials?: RequestCredentials;
  /** Padrão `true`: a API da Zeasy exige a barra final. O cliente de navegador desliga, porque o BFF a acrescenta. */
  trailingSlash?: boolean;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  /** Token da sessão do comprador, enviado em `X-Store-Token`. */
  session?: string;
}

export interface RawResponse<T> {
  body: T;
  status: number;
  headers: Headers;
}

export interface Transport {
  request<T>(options: RequestOptions): Promise<T>;
  raw<T>(options: RequestOptions): Promise<RawResponse<T>>;
}

const DEFAULT_TIMEOUT_MS = 30_000;

export function createTransport(config: TransportConfig): Transport {
  const base = config.baseUrl.replace(/\/+$/, '');
  const doFetch = config.fetch ?? globalThis.fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function raw<T>({ method, path, query, body, headers, session }: RequestOptions): Promise<RawResponse<T>> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined) params.set(key, String(value));
    const qs = params.toString();
    const finalPath = config.trailingSlash === false ? path.replace(/\/+$/, '') : path;
  const url = `${base}${finalPath}${qs ? `?${qs}` : ''}`;

    const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };
    if (config.apiKey) finalHeaders.Authorization = `PartnerKey ${config.apiKey}`;
    else if (config.appKey) finalHeaders['X-Zeasy-App-Key'] = config.appKey;
    if (session) finalHeaders['X-Store-Token'] = session;
    if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await doFetch(url, {
        method,
        headers: finalHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
        ...(config.credentials ? { credentials: config.credentials } : {}),
      });
    } catch (cause) {
      throw ZeasyError.network(cause);
    }

    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) throw ZeasyError.fromResponse(response.status, parsed, response.headers.get('X-Request-ID'));
    if (parsed === null && response.status !== 204) {
      throw new ZeasyError({ code: 'INVALID_RESPONSE', message: 'Resposta inválida da Zeasy.', status: response.status });
    }
    return { body: parsed as T, status: response.status, headers: response.headers };
}

  return {
    raw,
    async request<T>(options: RequestOptions): Promise<T> {
      return (await raw<T>(options)).body;
    },
  };
}
