import type { Transport } from '../transport';
import type { AvailableCoupon, OrderDetail } from '../types';

interface Data<T> {
  success: true;
  data: T;
}

export function couponsModule(transport: Transport, businessSlug: string, session?: string) {
  const path = (orderId: string, suffix: string) => `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/${suffix}/`;

  return {
    /** Cupons do comprador para este pedido, com elegibilidade e saldo de pontos. */
    async list(orderId: string): Promise<{ coupons: AvailableCoupon[]; points_balance: number }> {
      const response = await transport.request<Data<{ coupons: AvailableCoupon[]; points_balance: number }>>({
        method: 'GET',
        path: path(orderId, 'coupons'),
        query: { business_slug: businessSlug },
        session,
      });
      return response.data;
    },

    async apply(orderId: string, code: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'POST', path: path(orderId, 'coupon'), body: { coupon_code: code }, session });
      return response.data;
    },

    async remove(orderId: string): Promise<OrderDetail> {
      const response = await transport.request<Data<OrderDetail>>({ method: 'DELETE', path: path(orderId, 'coupon'), session });
      return response.data;
    },
  };
}
