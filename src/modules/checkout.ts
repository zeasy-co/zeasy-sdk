import type { Transport } from '../transport';
import type { CustomerField, CustomerFieldsResult, CustomerOperation, OrderDetail } from '../types';

interface Data<T> {
  success: true;
  data: T;
}

export function checkoutModule(transport: Transport, businessSlug: string, session?: string) {
  const path = (orderId: string, suffix: string) => `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/${suffix}/`;

  return {
    /** Campos do cadastro que faltam para a operação; renderize só os devolvidos. */
    async requirements(orderId: string, operation: CustomerOperation): Promise<{ operation: CustomerOperation; missing_fields: CustomerField[] }> {
      const response = await transport.request<Data<{ operation: CustomerOperation; missing_fields: CustomerField[] }>>({
        method: 'GET',
        path: path(orderId, 'requirements'),
        query: { business_slug: businessSlug, operation },
        session,
      });
      return response.data;
    },

    async fillCustomerFields(orderId: string, values: Partial<Record<CustomerField, string>>): Promise<CustomerFieldsResult> {
      const response = await transport.request<Data<CustomerFieldsResult>>({ method: 'PATCH', path: path(orderId, 'customer-fields'), body: values, session });
      return response.data;
    },

    async setCustomerName(orderId: string, name: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'PATCH', path: path(orderId, 'customer-name'), body: { name }, session });
      return response.data;
    },

    /** Envia o pedido sem pagamento online (na entrega ou na retirada). */
    async confirm(orderId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: path(orderId, 'confirm'), body: {}, session });
      return response.data;
    },
  };
}
