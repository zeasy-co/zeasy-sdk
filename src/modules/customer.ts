import type { Transport } from '../transport';
import type { AddressBookEntry, AddressInput, CustomerProfile, SavedCard } from '../types';

export interface AddressPage {
  pagination: { count: number; page: number; pages: number; page_size: number; next: string | null; previous: string | null };
  results: AddressBookEntry[];
}

export interface ProfileChanges {
  name?: string;
  email?: string;
  wa_id?: string;
  document?: string;
}

export function customerModule(transport: Transport, businessSlug: string, session?: string) {
  return {
    me(): Promise<CustomerProfile> {
      return transport.request<CustomerProfile>({ method: 'GET', path: '/api/v1/store/customers/me/', query: { business_slug: businessSlug }, session });
    },

    async update(changes: ProfileChanges): Promise<CustomerProfile> {
      const response = await transport.request<{ success: true; data: CustomerProfile }>({
        method: 'PATCH',
        path: '/api/v1/store/customers/me/',
        query: { business_slug: businessSlug },
        body: changes,
        session,
      });
      return response.data;
    },

    addresses: {
      list(options: { page?: number; pageSize?: number } = {}): Promise<AddressPage> {
        return transport.request<AddressPage>({
          method: 'GET',
          path: '/api/v1/store/addresses/',
          query: { page: options.page, page_size: options.pageSize ?? 100 },
          session,
        });
      },
      create(input: AddressInput): Promise<AddressBookEntry> {
        return transport.request<AddressBookEntry>({ method: 'POST', path: '/api/v1/store/addresses/', body: input, session });
      },
      async remove(addressId: number): Promise<void> {
        await transport.request<null>({ method: 'DELETE', path: `/api/v1/store/addresses/${addressId}/`, session });
      },
      setDefault(addressId: number): Promise<unknown> {
        return transport.request<unknown>({ method: 'POST', path: `/api/v1/store/addresses/${addressId}/set_default/`, body: {}, session });
      },
    },

    cards: {
      list(): Promise<SavedCard[]> {
        return transport.request<SavedCard[]>({ method: 'GET', path: '/api/v1/store/cards/', session });
      },
      async remove(cardId: string): Promise<void> {
        await transport.request<null>({ method: 'DELETE', path: `/api/v1/store/cards/${encodeURIComponent(cardId)}/`, session });
      },
    },
  };
}
