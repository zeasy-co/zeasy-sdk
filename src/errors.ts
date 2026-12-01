export interface ZeasyErrorInit {
  code: string;
  message: string;
  status: number;
  fieldPath?: string | null;
  context?: Record<string, unknown>;
  requestId?: string | null;
}

export class ZeasyError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldPath: string | null;
  readonly context: Record<string, unknown>;
  readonly requestId: string | null;

  constructor(init: ZeasyErrorInit) {
    super(init.message);
    this.name = 'ZeasyError';
    this.code = init.code;
    this.status = init.status;
    this.fieldPath = init.fieldPath ?? null;
    this.context = init.context ?? {};
    this.requestId = init.requestId ?? null;
  }

  /** Monta o erro a partir da resposta da API, no envelope `{error: {...}, request_id}` ou no formato antigo do DRF. */
  static fromResponse(status: number, body: unknown, headerRequestId?: string | null): ZeasyError {
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const requestId = typeof record.request_id === 'string' ? record.request_id : (headerRequestId ?? null);
    const envelope = record.error;
    if (envelope && typeof envelope === 'object') {
      const e = envelope as Record<string, unknown>;
      return new ZeasyError({
        code: typeof e.code === 'string' ? e.code : 'UNKNOWN_ERROR',
        message: typeof e.message === 'string' ? e.message : `Erro ${status}`,
        status,
        fieldPath: typeof e.field_path === 'string' ? e.field_path : null,
        context: e.context && typeof e.context === 'object' ? (e.context as Record<string, unknown>) : {},
        requestId,
      });
    }
    return new ZeasyError({
      code: typeof record.code === 'string' ? record.code : 'UNKNOWN_ERROR',
      message: typeof record.message === 'string' && record.message ? record.message : `Erro ${status}`,
      status,
      context: record.details && typeof record.details === 'object' ? { details: record.details } : {},
      requestId,
    });
  }

  static network(cause: unknown): ZeasyError {
    const error = new ZeasyError({ code: 'NETWORK_ERROR', message: 'Sem conexão com a Zeasy.', status: 0 });
    error.cause = cause;
    return error;
  }
}

export function isZeasyError(value: unknown): value is ZeasyError {
  return value instanceof ZeasyError;
}
