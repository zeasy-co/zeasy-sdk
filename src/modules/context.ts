import type { Transport } from '../transport';
import type { ChannelContext } from '../types';

export function contextModule(transport: Transport, businessSlug: string) {
  return {
    /** Marca, dados da loja e estado do canal. Única chamada que responde com o canal pausado. */
    retrieve(): Promise<ChannelContext> {
      return transport.request<ChannelContext>({ method: 'GET', path: '/api/v1/sales-channel/context/', query: { business_slug: businessSlug } });
    },
  };
}
