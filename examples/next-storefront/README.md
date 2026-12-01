# Loja exemplo (Next.js + @zeasy-co/sdk)

Vitrine mínima: o catálogo é renderizado no servidor com `@zeasy-co/sdk`; login por código, sacola e fechamento rodam no navegador com `@zeasy-co/sdk/browser`, falando só com o BFF desta aplicação (`app/api/zeasy/[...path]/route.ts`).

```bash
# na raiz do sdk
npm install && npm run build

cd examples/next-storefront
cp .env.example .env.local   # URL da API, credencial da API de Integração e slug da loja
npm install
npm run dev                  # http://localhost:3100
```

A credencial existe só em `lib/zeasy.ts` e na rota do BFF (código de servidor). A sessão do comprador fica num cookie `HttpOnly` que o JavaScript do navegador não lê.
