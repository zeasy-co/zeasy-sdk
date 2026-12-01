'use client';

import { useMemo, useState } from 'react';
import { createBrowserStorefront, isZeasyError, type OrderDetail } from '@zeasy-co/sdk/browser';

interface Item {
  id: string;
  name: string;
  price: string | null;
  orderable: boolean;
  skuId: string | null;
}

const readable = (error: unknown) => (isZeasyError(error) ? `${error.message} (${error.code})` : 'Algo deu errado.');

export function Storefront({ items }: { items: Item[] }) {
  const storefront = useMemo(() => createBrowserStorefront({ basePath: '/api/zeasy' }), []);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [stage, setStage] = useState<'anonymous' | 'code' | 'logged'>('anonymous');
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [message, setMessage] = useState('');

  const run = async (action: () => Promise<void>) => {
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(readable(error));
    }
  };

  const sendCode = () =>
    run(async () => {
      await storefront.auth.sendSignupCode({ email }, name || 'Cliente');
      setStage('code');
      setMessage('Código enviado. Confira seu e-mail.');
    });

  const verify = () =>
    run(async () => {
      await storefront.auth.verifySignupCode({ email }, code, name || 'Cliente');
      setStage('logged');
      setOrder((await storefront.cart.retrieve()).cart);
    });

  const add = (item: Item) =>
    run(async () => {
      if (!item.skuId) return;
      const batch = { lines: [{ sku_id: item.skuId, quantity: 1, customizations: [], components: [] }] };
      setOrder((await storefront.cart.retrieve({ batches: [batch] })).cart);
    });

  const checkout = () =>
    run(async () => {
      if (!order) return;
      const id = order.order_id;
      const address = await storefront.cart.createAddress(id, { postal_code: '01419001', street: 'Rua das Camélias', number: '420', neighborhood: 'Jardins', city: 'São Paulo', state: 'SP' });
      const { options } = await storefront.cart.listShippingOptions(id);
      if (options[0]) await storefront.cart.addShippingMethod(id, { id: options[0].id, rule_id: options[0].rule_id });
      const detail = await storefront.order.retrieve(id);
      const cash = detail.payment_methods.find((m) => m.on_delivery);
      if (cash) await storefront.cart.update(id, { payment: cash.id, pay_on_delivery: true });
      const { missing_fields } = await storefront.cart.retrieveRequirements(id, 'confirm_pay_on_delivery');
      if (missing_fields.length) {
        setMessage(`Faltam dados do cadastro: ${missing_fields.join(', ')}. Endereço ${address.address.id} salvo.`);
        return;
      }
      setOrder(await storefront.cart.complete(id));
      setMessage('Pedido enviado.');
    });

  return (
    <>
      {stage === 'anonymous' && (
        <section>
          <h2>Entrar</h2>
          <input placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />{' '}
          <input placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />{' '}
          <button onClick={sendCode}>Receber código</button>
        </section>
      )}
      {stage === 'code' && (
        <section>
          <h2>Código</h2>
          <input placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} /> <button onClick={verify}>Confirmar</button>
        </section>
      )}
      {stage === 'logged' && order && (
        <section>
          <h2>Pedido {order.order_id}</h2>
          <p>
            {order.lines.length} item(ns) · total R$ {order.amount_value} · {order.is_enabled ? 'enviado' : 'aberto'}
          </p>
          {!order.is_enabled && order.lines.length > 0 && <button onClick={checkout}>Fechar pedido (pagar na entrega)</button>}
        </section>
      )}
      {message && <p role="status">{message}</p>}
      <h2>Cardápio</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.name} {item.price ? `· R$ ${item.price}` : ''}{' '}
            {stage === 'logged' && item.orderable && !order?.is_enabled && <button onClick={() => add(item)}>Adicionar</button>}
          </li>
        ))}
      </ul>
    </>
  );
}
