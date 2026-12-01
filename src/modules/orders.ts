import type { Transport } from '../transport';
import type { BatchQuote, LineBatch, LineDraft, OrderDetail, OrderMutation, OrderType, OrderWarning } from '../types';

export interface OrderChanges {
  order_type?: OrderType;
  delivery_address_id?: number;
  payment?: string;
  pay_on_delivery?: boolean;
  notes?: string;
}

export interface MutationOptions {
  /** Padrão: UUID novo. Reenvie a mesma chave para repetir a chamada sem duplicar. */
  idempotencyKey?: string;
}

interface Data<T> {
  success: true;
  data: T;
}

const newKey = () => globalThis.crypto.randomUUID();
const keyHeader = (options?: MutationOptions) => ({ 'Idempotency-Key': options?.idempotencyKey ?? newKey() });

export function ordersModule(transport: Transport, businessSlug: string, session?: string) {
  const orderPath = (orderId: string, suffix = '') => `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/${suffix ? `${suffix}/` : ''}`;
  const withBusiness = { business_slug: businessSlug };

  const lines = {
    /** Cota o lote sobre o pedido, sem gravar. */
    async preview(orderId: string, batch: LineBatch): Promise<BatchQuote> {
      const response = await transport.request<Data<BatchQuote>>({ method: 'POST', path: orderPath(orderId, 'items/preview'), body: batch, session });
      return response.data;
    },

    /** Grava o lote cotado; as versões esperadas vêm da cotação, e preço mudado volta como `PRICE_CHANGED`. */
    add(orderId: string, batch: LineBatch, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'POST',
        path: orderPath(orderId, 'items'),
        headers: keyHeader(options),
        body: { ...batch, expected_catalog_configuration_version: quote.observed_catalog_configuration_version, expected_price_version: quote.price_version },
        session,
      });
    },

    /** Linha como está gravada no pedido. */
    async get(lineId: string): Promise<Record<string, unknown>> {
      const response = await transport.request<Data<Record<string, unknown>>>({ method: 'GET', path: `/api/v1/ordering/items/${encodeURIComponent(lineId)}/`, session });
      return response.data;
    },

    /** Cota a troca da configuração de uma linha; `observed_line_version` vem na resposta. */
    async previewEdit(orderId: string, lineId: string, draft: LineDraft): Promise<BatchQuote> {
      const response = await transport.request<Data<BatchQuote>>({
        method: 'POST',
        path: orderPath(orderId, `items/${encodeURIComponent(lineId)}/preview`),
        body: draft,
        session,
      });
      return response.data;
    },

    /** Substitui uma linha pela configuração cotada em `previewEdit`. */
    update(lineId: string, draft: LineDraft, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'PUT',
        path: `/api/v1/ordering/items/${encodeURIComponent(lineId)}/`,
        headers: keyHeader(options),
        body: {
          ...draft,
          expected_line_version: quote.observed_line_version,
          expected_catalog_configuration_version: quote.observed_catalog_configuration_version,
          expected_price_version: quote.price_version,
        },
        session,
      });
    },

    remove(orderId: string, lineId: string, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'DELETE',
        path: orderPath(orderId, `items/${encodeURIComponent(lineId)}`),
        headers: keyHeader(options),
        session,
      });
    },

    removeMany(orderId: string, lineIds: string[], options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'POST',
        path: orderPath(orderId, 'items/remove'),
        headers: keyHeader(options),
        body: { order_line_ids: lineIds },
        session,
      });
    },

    clear(orderId: string, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({ method: 'DELETE', path: orderPath(orderId, 'items/clear'), headers: keyHeader(options), session });
    },
  };

  return {
    /** O pedido aberto do comprador (cria se não existir). Com `batches`, soma os itens na mesma chamada. */
    async getOrCreate(options: { batches?: LineBatch[] } & MutationOptions = {}): Promise<{ order: OrderDetail; warnings: OrderWarning[] }> {
      const batches = options.batches ?? [];
      const response = await transport.request<{ success: true; order: OrderDetail; warnings: OrderWarning[] }>({
        method: 'POST',
        path: '/api/v1/ordering/orders/get-or-create/',
        body: batches.length ? { ...withBusiness, batches } : withBusiness,
        headers: batches.length ? keyHeader(options) : undefined,
        session,
      });
      return { order: response.order, warnings: response.warnings };
    },

    async get(orderId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'GET', path: orderPath(orderId), query: withBusiness, session });
      return response.data;
    },

    async update(orderId: string, changes: OrderChanges): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'PATCH', path: orderPath(orderId), query: withBusiness, body: changes, session });
      return response.data;
    },

    async cancel(orderId: string): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: orderPath(orderId, 'cancel'), body: {}, session });
      return { message: response.message };
    },

    lines,
  };
}
