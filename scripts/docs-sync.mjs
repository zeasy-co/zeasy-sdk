import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = resolve(root, process.argv[2] ?? '../docs-app/docs/vitrine');

if (!existsSync(`${root}docs/guia/erros.md`) || !existsSync(`${root}docs/guia/referencia`)) {
  console.error('Rode `npm run docs:erros` e `npm run docs:reference` antes do sync.');
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
cpSync(`${root}docs/guia`, target, { recursive: true });
writeFileSync(`${target}/referencia/_category_.json`, JSON.stringify({ label: 'Referência', position: 12 }));
writeFileSync(`${target}/LEIAME-GERADO.txt`, 'Gerado por `npm run docs:sync` no repositório do SDK. Não edite aqui: edite sdk/docs/guia e rode o sync.\n');
console.log(`docs sincronizadas em ${target}`);
