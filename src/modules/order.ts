import type { Transport } from '../transport';
import type { FeedbackReason, FeedbackScore, OrderDetail } from '../types';

interface Data<T> {
  success: true;
  data: T;
}

export function orderModule(transport: Transport, businessSlug: string, session?: string) {
  const path = (orderId: string, suffix = '') => `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/${suffix ? `${suffix}/` : ''}`;

  return {
    /** O pedido como está agora: status, itens, entrega e pagamento. */
    async retrieve(orderId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'GET', path: path(orderId), query: { business_slug: businessSlug }, session });
      return response.data;
    },

    async cancel(orderId: string): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: path(orderId, 'cancel'), body: {}, session });
      return { message: response.message };
    },

    /** Avaliação do pedido: `great` exige `reasons`; `comment` só vale para `poor`. */
    async createFeedback(orderId: string, score: FeedbackScore, extra: { reasons?: FeedbackReason[]; comment?: string } = {}): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: path(orderId, 'feedback'), body: { score, ...extra }, session });
      return { message: response.message };
    },
  };
}
