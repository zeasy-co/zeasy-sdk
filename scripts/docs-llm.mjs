import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(root + path, 'utf8');
const labels = { danger: 'Atenção', warning: 'Atenção', tip: 'Dica', note: 'Nota', info: 'Nota' };
const body = (path) =>
  read(path)
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/:::(\w+)(?:\[([^\]]*)\])?\n([\s\S]*?)\n:::/g, (_, kind, title, text) =>
      `> **${title ?? labels[kind] ?? 'Nota'}:** ${text.trim().replace(/\n/g, '\n> ')}`,
    )
    .replace(/\[([^\]]+)\]\(\.\/[a-z-]+\.md\)/g, '$1 (seção correspondente)')
    .trim();

const order = ['inicio', 'catalogo', 'variacoes', 'login', 'sacola', 'entrega', 'cupom', 'pagamento', 'acompanhamento', 'bff', 'erros'];
const version = JSON.parse(read('package.json')).version;

const intro = `# Construir uma vitrine com o @zeasy-co/sdk (v${version})

Este documento é o contexto completo para você, assistente de código, ajudar uma agência a construir o layout de ecommerce de uma loja sobre a plataforma Zeasy.

## Como trabalhar

- Responda em português. Escreva código TypeScript.
- Use somente o que está neste documento. Se uma função, rota ou campo não aparece aqui, ele não existe: não invente. Diga que não existe e pergunte.
- O SDK não calcula preço, frete, desconto, estoque nem status. Mostre o que a API devolve e nunca recalcule no front.
- A chave de app (\`appKey\`) é um segredo de servidor. Ela nunca vai para o navegador, para o HTML, para variável pública (\`NEXT_PUBLIC_*\`) nem para o repositório. O navegador usa o BFF e o cliente de navegador descritos adiante.
- O pedido aberto do comprador é a sacola. Toda alteração de linha exige cotar antes (\`preview\`) e gravar com a cotação.
- Toda cobrança (Pix e cartão) exige \`idempotencyKey\`. Gere uma por tentativa de pagamento e reuse a mesma ao repetir a mesma tentativa.
- Decida erros por \`error.code\`, nunca pelo texto de \`message\`. A tabela de códigos está no fim.
- Número de cartão e CVV passam pelo seu servidor só em trânsito, sem log e sem gravação.

## O que a agência precisa receber da Zeasy

| Informação | Variável sugerida |
|---|---|
| URL da API | \`ZEASY_API_URL\` |
| Chave de app da loja | \`ZEASY_APP_KEY\` |
| Slug da loja | \`ZEASY_BUSINESS_SLUG\` |

## Instalação

\`\`\`bash
npm install @zeasy-co/sdk
\`\`\`

Requer Node 22 ou superior. O pacote tem três entradas: \`@zeasy-co/sdk\` (servidor), \`@zeasy-co/sdk/bff\` (rota que repassa as chamadas do navegador) e \`@zeasy-co/sdk/browser\` (cliente do navegador).

## Fluxo geral

catálogo → login → sacola → entrega → cupom → pagamento → acompanhamento. Cada seção abaixo traz o código desse passo. Nos trechos, \`storefront\` é o cliente de servidor (\`createStorefront\`) e \`shopper\` é o cliente preso à sessão do comprador (\`storefront.withSession(token)\`). No navegador, \`createBrowserStorefront()\` tem a mesma forma, sem \`withSession\`.
`;

const guides = order.map((name) => body(`docs/guia/${name}.md`)).join('\n\n---\n\n');

const declarations = readdirSync(root + 'dist')
  .filter((file) => file.endsWith('.d.ts'))
  .sort((a, b) => Number(b.startsWith('index')) - Number(a.startsWith('index')) || a.localeCompare(b));
const types = declarations
  .map((file) => `### ${file.replace(/-[\w]{8}\.d\.ts$/, '.d.ts')}\n\n\`\`\`ts\n${read(`dist/${file}`).trim()}\n\`\`\``)
  .join('\n\n');

const out = `${intro}\n---\n\n${guides}\n\n---\n\n# Tipos do SDK\n\nAssinaturas exatas de tudo que o pacote exporta. Os nomes de tipo abreviados (por exemplo \`v as PixCharge\`) são resolvidos pelas definições do arquivo \`payment.d.ts\`.\n\n${types}\n`;
writeFileSync(root + 'docs/sdk-docs-llm.md', out);
console.log(`sdk-docs-llm.md: ${out.length} caracteres`);
