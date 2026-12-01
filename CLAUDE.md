# @zeasy-co/sdk

SDK Node da Zeasy para vitrines de terceiros: cliente de servidor, BFF e cliente de navegador sobre a API de pedidos da plataforma.

- O SDK não tem regra de negócio: preço, frete, estoque, pagamento e status vêm sempre da API.
- Não adicione dependências de runtime. Node 22 já traz `fetch`, `Headers` e `crypto.randomUUID`.
- Os testes de contrato usam as respostas reais de `test/contract/`. Mudou uma rota ou um tipo: atualize a fixture e o teste.
- A documentação está em `docs/guia`. Todo trecho `ts` é compilado contra o SDK por `npm run docs:check`.
- Comentários explicam o quê, em uma ou duas linhas, nunca o histórico.
- Fluxo: `feature/*` entram na `develop` por pull request; a versão sai de `release/x.y.z` para a `main`, com tag `vX.Y.Z`. Ninguém comita direto em `main` ou `develop`. Detalhes e verificações em `CONTRIBUTING.md`.
- Toda mudança de comportamento entra em `## [Unreleased]` do `CHANGELOG.md`.
- Checagens: `npm run lint`, `npm test`, `npm run build`, `npm run docs`.
