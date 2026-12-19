import type { Transport } from '../transport';
import type { Attribution } from './analytics';
import type {
  AddressInput,
  AvailableCoupon,
  BatchQuote,
  CustomerField,
  CustomerFieldsResult,
  CustomerOperation,
  DeliveryOptions,
  LineBatch,
  LineDraft,
  OrderAddressResult,
  OrderDetail,
  OrderMutation,
  OrderType,
  OrderWarning,
} from '../types';

export interface CartChanges {
  order_type?: OrderType;
  delivery_address_id?: number;
  payment?: string;
  pay_on_delivery?: boolean;
  notes?: string;
  /** Origem da visita e consentimento de marketing: use `analytics.checkoutFields()`. */
  attribution?: Attribution;
  marketing_consent?: boolean;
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

export function cartModule(transport: Transport, businessSlug: string, session?: string) {
  const cartPath = (cartId: string, suffix = '') => `/api/v1/ordering/orders/${encodeURIComponent(cartId)}/${suffix ? `${suffix}/` : ''}`;
  const itemPath = (lineId: string) => `/api/v1/ordering/items/${encodeURIComponent(lineId)}/`;
  const withBusiness = { business_slug: businessSlug };

  return {
    /** A sacola aberta do comprador (cria se não existir). Com `batches`, soma os itens na mesma chamada. */
    async retrieve(options: { batches?: LineBatch[] } & MutationOptions = {}): Promise<{ cart: OrderDetail; warnings: OrderWarning[] }> {
      const batches = options.batches ?? [];
      const response = await transport.request<{ success: true; order: OrderDetail; warnings: OrderWarning[] }>({
        method: 'POST',
        path: '/api/v1/ordering/orders/get-or-create/',
        body: batches.length ? { ...withBusiness, batches } : withBusiness,
        headers: batches.length ? keyHeader(options) : undefined,
        session,
      });
      return { cart: response.order, warnings: response.warnings };
    },

    async update(cartId: string, changes: CartChanges): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'PATCH', path: cartPath(cartId), query: withBusiness, body: changes, session });
      return response.data;
    },

    /** Envia o pedido sem pagamento online (na entrega ou na retirada). */
    async complete(cartId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: cartPath(cartId, 'confirm'), body: {}, session });
      return response.data;
    },

    /** Cota o lote sobre a sacola, sem gravar. */
    async quoteLineItems(cartId: string, batch: LineBatch): Promise<BatchQuote> {
      const response = await transport.request<Data<BatchQuote>>({ method: 'POST', path: cartPath(cartId, 'items/preview'), body: batch, session });
      return response.data;
    },

    /** Grava o lote cotado; as versões esperadas vêm da cotação, e preço mudado volta como `PRICE_CHANGED`. */
    createLineItems(cartId: string, batch: LineBatch, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'POST',
        path: cartPath(cartId, 'items'),
        headers: keyHeader(options),
        body: { ...batch, expected_catalog_configuration_version: quote.observed_catalog_configuration_version, expected_price_version: quote.price_version },
        session,
      });
    },

    /** Linha como está gravada na sacola. Não recebe `cartId`: a rota é pelo id da linha. */
    async retrieveLineItem(lineId: string): Promise<Record<string, unknown>> {
      const response = await transport.request<Data<Record<string, unknown>>>({ method: 'GET', path: itemPath(lineId), session });
      return response.data;
    },

    /** Cota a troca da configuração de uma linha; `observed_line_version` vem na resposta. */
    async quoteLineItemUpdate(cartId: string, lineId: string, draft: LineDraft): Promise<BatchQuote> {
      const response = await transport.request<Data<BatchQuote>>({
        method: 'POST',
        path: cartPath(cartId, `items/${encodeURIComponent(lineId)}/preview`),
        body: draft,
        session,
      });
      return response.data;
    },

    /** Substitui uma linha pela configuração cotada em `quoteLineItemUpdate`. Não recebe `cartId`: a rota é pelo id da linha. */
    updateLineItem(lineId: string, draft: LineDraft, quote: BatchQuote, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({
        method: 'PUT',
        path: itemPath(lineId),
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

    deleteLineItem(cartId: string, lineId: string, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({ method: 'DELETE', path: cartPath(cartId, `items/${encodeURIComponent(lineId)}`), headers: keyHeader(options), session });
    },

    deleteLineItems(cartId: string, lineIds: string[], options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({ method: 'POST', path: cartPath(cartId, 'items/remove'), headers: keyHeader(options), body: { order_line_ids: lineIds }, session });
    },

    clearLineItems(cartId: string, options?: MutationOptions): Promise<OrderMutation> {
      return transport.request<OrderMutation>({ method: 'DELETE', path: cartPath(cartId, 'items/clear'), headers: keyHeader(options), session });
    },

    /** Opções cotadas no servidor para o endereço da sacola; sem endereço, `DELIVERY_OPTIONS_UNAVAILABLE`. */
    async listShippingOptions(cartId: string): Promise<DeliveryOptions> {
      const response = await transport.request<Data<DeliveryOptions>>({ method: 'GET', path: cartPath(cartId, 'delivery-options'), query: withBusiness, session });
      return response.data;
    },

    /** Aplica uma opção devolvida por `listShippingOptions`; o valor do frete é sempre o do servidor. */
    async addShippingMethod(cartId: string, option: { id: string; rule_id?: string }): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: cartPath(cartId, 'delivery'), body: option, session });
      return response.data;
    },

    /** Desfaz a opção aplicada; o frete volta a zero até escolher outra. */
    async deleteShippingMethod(cartId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'DELETE', path: cartPath(cartId, 'delivery'), session });
      return response.data;
    },

    /** Cadastra o endereço de entrega na sacola; `auto_selected` diz se já virou o endereço dela. */
    async createAddress(cartId: string, input: AddressInput): Promise<OrderAddressResult> {
      const response = await transport.request<Data<OrderAddressResult>>({ method: 'POST', path: cartPath(cartId, 'addresses'), body: input, session });
      return response.data;
    },

    /** Cupons do comprador para esta sacola, com elegibilidade e saldo de pontos. */
    async listPromotions(cartId: string): Promise<{ coupons: AvailableCoupon[]; points_balance: number }> {
      const response = await transport.request<Data<{ coupons: AvailableCoupon[]; points_balance: number }>>({
        method: 'GET',
        path: cartPath(cartId, 'coupons'),
        query: withBusiness,
        session,
      });
      return response.data;
    },

    async addPromotion(cartId: string, code: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: cartPath(cartId, 'coupon'), body: { coupon_code: code }, session });
      return response.data;
    },

    async removePromotion(cartId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'DELETE', path: cartPath(cartId, 'coupon'), session });
      return response.data;
    },

    /** Campos do cadastro que faltam para a operação; renderize só os devolvidos. */
    async retrieveRequirements(cartId: string, operation: CustomerOperation): Promise<{ operation: CustomerOperation; missing_fields: CustomerField[] }> {
      const response = await transport.request<Data<{ operation: CustomerOperation; missing_fields: CustomerField[] }>>({
        method: 'GET',
        path: cartPath(cartId, 'requirements'),
        query: { ...withBusiness, operation },
        session,
      });
      return response.data;
    },

    async updateCustomerFields(cartId: string, values: Partial<Record<CustomerField, string>>): Promise<CustomerFieldsResult> {
      const response = await transport.request<Data<CustomerFieldsResult>>({ method: 'PATCH', path: cartPath(cartId, 'customer-fields'), body: values, session });
      return response.data;
    },

    async updateCustomerName(cartId: string, name: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'PATCH', path: cartPath(cartId, 'customer-name'), body: { name }, session });
      return response.data;
    },
  };
}
