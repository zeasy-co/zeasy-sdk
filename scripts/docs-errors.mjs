import { writeFileSync } from 'node:fs';
import { errorCodes } from '../dist/index.js';

const cell = (text) => text.replace(/\|/g, '\\|');
const rows = Object.entries(errorCodes).map(([code, info]) => `| \`${code}\` | ${cell(info.meaning)} | ${cell(info.action)} |`);

const page = `---
id: erros
title: Erros
sidebar_position: 11
---

# Erros

Toda falha chega como \`ZeasyError\`. Decida pelo \`code\`, nunca pelo texto da \`message\`:

\`\`\`ts
import { isZeasyError } from '@zeasy-co/sdk';

try {
  await shopper.cart.createLineItems(cartId, batch, quote);
} catch (error) {
  if (!isZeasyError(error)) throw error;
  console.error(error.code, error.status, error.fieldPath, error.context, error.requestId);
}
\`\`\`

| Campo | O que é |
|---|---|
| \`code\` | identifica a falha; é o que o seu código deve tratar |
| \`message\` | texto em português, próprio para mostrar ao comprador |
| \`status\` | status HTTP; \`0\` quando não houve resposta (\`NETWORK_ERROR\`) |
| \`fieldPath\` | campo da requisição que causou a falha, quando há um (por exemplo \`document\`) |
| \`context\` | detalhes da falha (campos que faltam, opção que não vale mais) |
| \`requestId\` | identificador da chamada; informe-o ao suporte da Zeasy |

A API pode devolver códigos que não estão na lista. Trate o desconhecido como erro genérico: mostre \`message\` e registre o \`requestId\`.

## Códigos

Os mesmos códigos estão no objeto \`errorCodes\` do SDK, para você usar no código.

| Código | O que aconteceu | O que fazer |
|---|---|---|
${rows.join('\n')}
`;

writeFileSync(new URL('../docs/guia/erros.md', import.meta.url), page);
console.log(`erros.md: ${rows.length} códigos`);
