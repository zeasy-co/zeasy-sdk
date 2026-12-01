type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const ORDER = 'ordering/orders/[A-Za-z0-9_-]+';
const INT = '[0-9]+';
const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

const ROUTES: [Method, string][] = [
  ['GET', 'sales-channel/context'],
  ['GET', 'ordering/catalog'],
  ['GET', 'ordering/catalog/best-sellers'],
  ['GET', `ordering/products/${UUID}`],
  ['POST', `ordering/products/${UUID}/preview`],
  ['GET', 'store/auth/config'],
  ['POST', 'store/auth/login/send-otp'],
  ['POST', 'store/auth/login/verify-otp'],
  ['POST', 'store/auth/signup/send-otp'],
  ['POST', 'store/auth/signup/verify-otp'],
  ['POST', 'store/auth/otp-status'],
  ['POST', 'store/auth/logout'],
  ['GET', 'store/customers/me'],
  ['PATCH', 'store/customers/me'],
  ['GET', 'store/addresses'],
  ['POST', 'store/addresses'],
  ['DELETE', `store/addresses/${INT}`],
  ['POST', `store/addresses/${INT}/set_default`],
  ['GET', 'store/cards'],
  ['DELETE', `store/cards/${UUID}`],
  ['POST', 'ordering/orders/get-or-create'],
  ['GET', ORDER],
  ['PATCH', ORDER],
  ['POST', `${ORDER}/cancel`],
  ['POST', `${ORDER}/items/preview`],
  ['POST', `${ORDER}/items/${UUID}/preview`],
  ['POST', `${ORDER}/items`],
  ['POST', `${ORDER}/items/remove`],
  ['DELETE', `${ORDER}/items/clear`],
  ['DELETE', `${ORDER}/items/${UUID}`],
  ['GET', `ordering/items/${UUID}`],
  ['PUT', `ordering/items/${UUID}`],
  ['POST', `${ORDER}/addresses`],
  ['GET', `${ORDER}/delivery-options`],
  ['POST', `${ORDER}/delivery`],
  ['DELETE', `${ORDER}/delivery`],
  ['GET', `${ORDER}/coupons`],
  ['POST', `${ORDER}/coupon`],
  ['DELETE', `${ORDER}/coupon`],
  ['GET', `${ORDER}/requirements`],
  ['PATCH', `${ORDER}/customer-fields`],
  ['PATCH', `${ORDER}/customer-name`],
  ['POST', `${ORDER}/pix`],
  ['POST', `${ORDER}/payment`],
  ['GET', `${ORDER}/payment-status`],
  ['POST', `${ORDER}/confirm`],
  ['POST', `${ORDER}/feedback`],
  ['POST', 'ordering/problem-reports'],
];

const COMPILED = ROUTES.map(([method, pattern]) => ({ method, pattern: new RegExp(`^${pattern}$`) }));

/** Rotas que o BFF repassa; `path` sem `api/v1/` e sem barras nas pontas. */
export function isAllowedRoute(method: string, path: string): boolean {
  return COMPILED.some((route) => route.method === method && route.pattern.test(path));
}
