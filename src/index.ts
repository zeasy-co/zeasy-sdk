/**
 * Cliente de servidor: catálogo, conta, pedido, entrega, cupom, pagamento e acompanhamento.
 *
 * @module @zeasy-co/sdk
 */
export { createZeasy } from './client';
export type { Zeasy, ZeasyConfig, ZeasySession } from './client';
export { ZeasyError, isZeasyError } from './errors';
export type { ZeasyErrorInit } from './errors';
export { errorCodes } from './error-codes';
export type { ErrorCodeInfo, ZeasyErrorCode } from './error-codes';
export { sessionFromCookie, SESSION_COOKIE } from './session';
export type { AuthSession } from './session';
export type { CatalogListOptions } from './modules/catalog';
export type { CodeDelivery, CodeSent, Contact } from './modules/auth';
export type { AddressPage, ProfileChanges } from './modules/customer';
export type { MutationOptions, OrderChanges } from './modules/orders';
export type { ChargeOptions } from './modules/payment';
export type * from './types';
