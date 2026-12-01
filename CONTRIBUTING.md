# Contribuindo

## Fluxo

- `feature/*` entram na `develop` por pull request.
- A versão sai de `release/x.y.z` para a `main`, com a tag `vX.Y.Z`. A tag dispara a publicação no npm.
- Ninguém comita direto na `main` nem na `develop`.
- Toda mudança de comportamento entra em `## [Unreleased]` do `CHANGELOG.md`.

## Verificações

```bash
npm run lint
npm test
npm run build
npm run docs
```

## Documentação

Os guias ficam em `docs/guia`. Eles são a fonte da documentação publicada e do arquivo `docs/sdk-docs-llm.md`.

- `npm run docs:check` compila todo trecho `ts` dos guias contra o SDK. A documentação quebra junto com a API.
- `npm run docs:erros` gera `docs/guia/erros.md` a partir de `errorCodes`.
- `npm run docs:reference` gera a referência com o TypeDoc.
- `npm run docs:llm` gera `docs/sdk-docs-llm.md`. O CI falha se ele estiver desatualizado: rode `npm run docs` e commite.
- `npm run docs:sync` copia os guias para o `docs-app`. Não edite a cópia lá.

## Testes

Os testes de contrato usam as respostas gravadas em `test/contract/`. Mudou uma rota ou um tipo: atualize a fixture e o teste.
