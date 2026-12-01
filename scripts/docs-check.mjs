import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const guideDir = `${root}docs/guia/`;
const work = `${root}.docs-check/`;

const PREAMBLE = `import type { Storefront as __Storefront, StorefrontSession as __Session, CatalogItem as __Item, LineBatch as __Batch, BatchQuote as __Quote } from '@zeasy-co/sdk';
declare const storefront: __Storefront;
declare const shopper: __Session;
declare const product: __Item;
declare const batch: __Batch;
declare const quote: __Quote;
declare const orderId: string;
declare const cartId: string;
declare const lineId: string;
declare const addressId: number;
declare const email: string;
declare const code: string;
declare const sessionToken: string;
declare const paymentMethodId: string;
declare const tentativaId: string;
declare const outraTentativaId: string;
declare const cartaoSalvoId: string;
`;

rmSync(work, { recursive: true, force: true });
mkdirSync(work);

let blocks = 0;
for (const file of readdirSync(guideDir).filter((f) => f.endsWith('.md'))) {
  const text = readFileSync(guideDir + file, 'utf8');
  let index = 0;
  for (const match of text.matchAll(/```ts\n([\s\S]*?)```/g)) {
    index += 1;
    blocks += 1;
    const body = match[1];
    const name = `${file.replace(/\.md$/, '')}-${index}.ts`;
    if (body.startsWith('// @module')) {
      writeFileSync(work + name, body.replace('// @module\n', ''));
      continue;
    }
    const lines = body.split('\n');
    const imports = lines.filter((l) => /^import /.test(l));
    const rest = lines.filter((l) => !/^import /.test(l));
    writeFileSync(work + name, `${imports.join('\n')}\n${PREAMBLE}\nexport async function snippet() {\n${rest.join('\n')}\n}\n`);
  }
}

writeFileSync(
  work + 'tsconfig.json',
  JSON.stringify({
    extends: '../tsconfig.json',
    compilerOptions: {
      noEmit: true,
      baseUrl: '..',
      paths: { '@zeasy-co/sdk': ['src/index.ts'], '@zeasy-co/sdk/bff': ['src/bff.ts'], '@zeasy-co/sdk/browser': ['src/browser.ts'] },
    },
    include: ['*.ts'],
  }),
);

try {
  execFileSync('npx', ['tsc', '-p', work + 'tsconfig.json'], { cwd: root, stdio: 'inherit' });
  console.log(`docs: ${blocks} trechos compilam contra o SDK`);
} catch {
  console.error('docs: algum trecho não compila (arquivos em .docs-check/)');
  process.exit(1);
}
rmSync(work, { recursive: true, force: true });
