import { storefront } from '../lib/zeasy';
import { Storefront } from './storefront';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [context, products] = await Promise.all([storefront.context.retrieve(), storefront.product.listAll()]);
  const items = products.filter((p) => p.available).map((p) => ({ id: p.id, name: p.name, price: p.price, orderable: p.skus.every((s) => !s.bundle) && p.customization_groups.every((g) => !g.is_required), skuId: p.skus.find((s) => s.available)?.id ?? null }));

  return (
    <main>
      <h1>{context.business.name}</h1>
      <Storefront items={items} />
    </main>
  );
}
