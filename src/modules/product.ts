import type { Transport } from '../transport';
import type { BatchQuote, CatalogItem, CatalogPage, LineInput } from '../types';

export interface ProductListOptions {
  search?: string;
  isHighlight?: boolean;
  page?: number;
  /** Máximo de 100 por página. */
  pageSize?: number;
}

const MAX_PAGE_SIZE = 100;

interface Data<T> {
  success: true;
  data: T;
}

export function productModule(transport: Transport, businessSlug: string) {
  const list = async (options: ProductListOptions = {}): Promise<CatalogPage> => {
    const response = await transport.request<Data<CatalogPage>>({
      method: 'GET',
      path: '/api/v1/ordering/catalog/',
      query: {
        business_slug: businessSlug,
        search: options.search || undefined,
        is_highlight: options.isHighlight ? true : undefined,
        page: options.page,
        page_size: options.pageSize,
      },
    });
    return response.data;
  };

  async function* iterate(options: Omit<ProductListOptions, 'page'> = {}): AsyncGenerator<CatalogItem> {
    let page = 1;
    for (;;) {
      const current = await list({ ...options, pageSize: options.pageSize ?? MAX_PAGE_SIZE, page });
      yield* current.results;
      if (!current.next) return;
      page += 1;
    }
  }

  return {
    list,
    iterate,

    /** Todos os produtos, percorrendo as páginas. */
    async listAll(options: Omit<ProductListOptions, 'page'> = {}): Promise<CatalogItem[]> {
      const items: CatalogItem[] = [];
      for await (const item of iterate(options)) items.push(item);
      return items;
    },

    /** Destacados pelo lojista primeiro, depois os mais vendidos; `limit` de 1 a 20 (padrão 5). */
    async listBestSellers(options: { limit?: number } = {}): Promise<CatalogItem[]> {
      const response = await transport.request<Data<CatalogItem[]>>({
        method: 'GET',
        path: '/api/v1/ordering/catalog/best-sellers/',
        query: { business_slug: businessSlug, limit: options.limit },
      });
      return response.data;
    },

    async retrieve(productId: string): Promise<CatalogItem> {
      const response = await transport.request<Data<CatalogItem>>({
        method: 'GET',
        path: `/api/v1/ordering/products/${encodeURIComponent(productId)}/`,
        query: { business_slug: businessSlug },
      });
      return response.data;
    },

    /** Cota as linhas sem gravar; o preço devolvido é o do canal e do momento. */
    async quote(productId: string, lines: LineInput[], options: { catalogVersion?: number } = {}): Promise<BatchQuote> {
      const response = await transport.request<Data<BatchQuote>>({
        method: 'POST',
        path: `/api/v1/ordering/products/${encodeURIComponent(productId)}/preview/`,
        body: {
          business_slug: businessSlug,
          lines,
          ...(options.catalogVersion === undefined ? {} : { expected_catalog_configuration_version: options.catalogVersion }),
        },
      });
      return response.data;
    },
  };
}
