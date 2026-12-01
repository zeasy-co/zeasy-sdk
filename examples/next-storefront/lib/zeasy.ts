import { createStorefront } from '@zeasy-co/sdk';

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} (veja .env.example).`);
  return value;
}

export const zeasyConfig = {
  baseUrl: env('ZEASY_API_URL'),
  apiKey: env('ZEASY_API_KEY'),
  businessSlug: env('ZEASY_BUSINESS_SLUG'),
};

/** Cliente de servidor: a credencial fica aqui e nunca chega ao navegador. */
export const storefront = createStorefront(zeasyConfig);
