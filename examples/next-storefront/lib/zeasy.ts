import { createZeasy } from '@zeasy-co/sdk';

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} (veja .env.example).`);
  return value;
}

export const zeasyConfig = {
  baseUrl: env('ZEASY_API_URL'),
  appKey: env('ZEASY_APP_KEY'),
  businessSlug: env('ZEASY_BUSINESS_SLUG'),
};

/** Cliente de servidor: a chave de app fica aqui e nunca chega ao navegador. */
export const zeasy = createZeasy(zeasyConfig);
