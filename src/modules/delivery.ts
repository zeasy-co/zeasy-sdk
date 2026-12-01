import type { Transport } from '../transport';
import type { AddressInput, DeliveryOptions, OrderAddressResult, OrderDetail } from '../types';

interface Data<T> {
  success: true;
  data: T;
}

export function deliveryModule(transport: Transport, businessSlug: string, session?: string) {
  const path = (orderId: string, suffix: string) => `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/${suffix}/`;

  return {
    /** Opções cotadas no servidor para o endereço do pedido; sem endereço, `DELIVERY_OPTIONS_UNAVAILABLE`. */
    async options(orderId: string): Promise<DeliveryOptions> {
      const response = await transport.request<Data<DeliveryOptions>>({ method: 'GET', path: path(orderId, 'delivery-options'), query: { business_slug: businessSlug }, session });
      return response.data;
    },

    /** Aplica uma opção devolvida por `options`; o valor do frete é sempre o do servidor. */
    async apply(orderId: string, option: { id: string; rule_id?: string }): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: path(orderId, 'delivery'), body: option, session });
      return response.data;
    },

    /** Desfaz a opção aplicada; o frete volta a zero até escolher outra. */
    async discard(orderId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'DELETE', path: path(orderId, 'delivery'), session });
      return response.data;
    },

    /** Cadastra o endereço de entrega no pedido; `auto_selected` diz se já virou o endereço do pedido. */
    async addAddress(orderId: string, input: AddressInput): Promise<OrderAddressResult> {
      const response = await transport.request<Data<OrderAddressResult>>({ method: 'POST', path: path(orderId, 'addresses'), body: input, session });
      return response.data;
    },
  };
}
