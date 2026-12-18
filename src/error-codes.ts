export interface ErrorCodeInfo {
  /** O que aconteceu, em linguagem de produto. */
  meaning: string;
  /** O que o código da vitrine deve fazer. */
  action: string;
}

const define = <T extends Record<string, ErrorCodeInfo>>(codes: T): T => codes;

/** Códigos de `ZeasyError.code` que a vitrine deve tratar. A API pode devolver outros: trate o desconhecido como erro genérico e mostre `message`. */
export const errorCodes = define({
  APP_IDENTITY_REQUIRED: { meaning: 'A API não recebeu uma credencial.', action: 'Confira `ZEASY_API_KEY`. É erro de configuração, não de comprador.' },
  API_KEY_INVALID: { meaning: 'A credencial da API de Integração não existe ou foi revogada.', action: 'Gere outra no painel (Sistema, API) e atualize `ZEASY_API_KEY`. É erro de configuração.' },
  API_SCOPE_DENIED: { meaning: 'A credencial não tem o escopo que esta chamada exige.', action: 'No painel, gere uma credencial com o escopo que a chamada exige: `catalog:read`, `customers:write`, `orders:create` ou `payments:write`.' },
  API_BUSINESS_MISMATCH: { meaning: 'A credencial pertence a outra loja.', action: 'Use a credencial gerada na loja de `businessSlug`.' },
  API_JSON_REQUIRED: { meaning: 'A chamada de escrita não veio como `application/json`.', action: 'Envie o corpo em JSON. O SDK já faz isso; só acontece ao chamar a API sem ele.' },
  CHANNEL_NOT_FOUND: { meaning: 'A loja não tem canal de venda ativo para esta chave.', action: 'Confira o slug e se o canal foi ativado. Mostre "loja indisponível".' },
  CHANNEL_UNAVAILABLE: { meaning: 'A loja está pausada ou em manutenção.', action: 'Mostre `channel.maintenance_message` de `context.get()`; não ofereça compra.' },
  CUSTOMER_AUTH_REQUIRED: { meaning: 'Não há sessão de comprador válida.', action: 'Leve o comprador ao login e repita a chamada depois.' },
  CUSTOMER_NOT_FOUND: { meaning: 'Não existe conta com esse contato.', action: 'Ofereça o cadastro (`sendSignupCode`) se `auth.config().signup_allowed`.' },
  CUSTOMER_NOT_REGISTERED: { meaning: 'A loja só aceita clientes já cadastrados.', action: 'Informe que o acesso é restrito; não ofereça cadastro.' },
  CUSTOMER_SIGNUP_DISABLED: { meaning: 'A loja não aceita cadastro novo.', action: 'Esconda o cadastro quando `auth.config().signup_allowed` for falso.' },
  OTP_INVALID: { meaning: 'O código digitado está errado.', action: 'Peça para digitar de novo.' },
  OTP_EXPIRED: { meaning: 'O código expirou.', action: 'Envie um código novo.' },
  OTP_TOO_MANY_ATTEMPTS: { meaning: 'Muitas tentativas erradas com este código.', action: 'Envie um código novo.' },
  OTP_RATE_LIMITED: { meaning: 'Códigos pedidos demais para este contato.', action: 'Peça para aguardar alguns minutos antes de pedir outro.' },
  CUSTOMER_PHONE_TAKEN: { meaning: 'O telefone já pertence a outra conta.', action: 'Peça outro telefone ou leve o comprador a entrar na conta dele.' },
  CUSTOMER_FIELD_INVALID: { meaning: 'Um campo do cadastro é inválido (`fieldPath` diz qual).', action: 'Mostre `message` junto ao campo.' },
  CUSTOMER_FIELD_NOT_EDITABLE: { meaning: 'Este campo não pode ser alterado nesta sessão.', action: 'Não ofereça a edição deste campo.' },
  CUSTOMER_FIELDS_REQUIRED: { meaning: 'Faltam dados do cadastro para a operação (`context.missing_fields`).', action: 'Peça só os campos devolvidos, grave com `cart.updateCustomerFields` e repita.' },
  SESSION_BUSINESS_MISMATCH: { meaning: 'A sessão é de outra loja.', action: 'Descarte a sessão e leve ao login.' },
  SESSION_SCOPE_FORBIDDEN: { meaning: 'A sessão só vale para um pedido e não permite esta ação.', action: 'Leve o comprador ao login completo.' },
  SESSION_CONFLICT: { meaning: 'O navegador já tem a sessão de outro cliente.', action: 'Peça para encerrar a sessão atual antes de continuar.' },
  ORDER_NOT_FOUND: { meaning: 'O pedido não existe ou não é deste comprador.', action: 'Busque a sacola aberta com `cart.retrieve()`.' },
  ORDER_ACCESS_DENIED: { meaning: 'O comprador não tem acesso a este pedido.', action: 'Busque a sacola aberta com `cart.retrieve()`.' },
  ORDER_ALREADY_PAID: { meaning: 'O pedido já foi pago.', action: 'Vá para o acompanhamento; não cobre de novo.' },
  PRICE_CHANGED: { meaning: 'O preço mudou entre a cotação e a gravação.', action: 'Cote de novo, mostre o valor novo e peça confirmação antes de gravar.' },
  CONCURRENT_MODIFICATION: { meaning: 'A linha foi alterada em outra aba ou aparelho.', action: 'Recarregue o pedido e refaça a alteração.' },
  CONFIGURATION_ALREADY_EXISTS: { meaning: 'Esta configuração do produto já está no pedido.', action: 'Altere a quantidade da linha existente em vez de adicionar outra.' },
  INVALID_DRAFT: { meaning: 'A requisição de linha está incompleta (por exemplo, sem `Idempotency-Key`).', action: 'É erro de integração; corrija o código.' },
  BUNDLE_SLOT_MIN_NOT_MET: { meaning: 'Faltam escolhas obrigatórias no combo.', action: 'Mostre `message` e exija a escolha do grupo indicado em `context.slot_id`.' },
  CUSTOMIZATION_MIN_NOT_MET: { meaning: 'Faltam opções obrigatórias do produto.', action: 'Mostre `message` e exija a escolha do grupo indicado.' },
  DELIVERY_OPTIONS_UNAVAILABLE: { meaning: 'Não há opções de entrega para este pedido (por exemplo, sem endereço).', action: 'Peça o endereço de entrega antes de listar as opções.' },
  DELIVERY_NOT_APPLICABLE: { meaning: 'O pedido não é de entrega.', action: 'Ajuste `order_type` com `cart.update` antes de aplicar frete.' },
  DELIVERY_OPTION_REJECTED: { meaning: 'A opção de entrega escolhida não vale mais.', action: 'Liste as opções de novo e peça uma nova escolha.' },
  COUPON_INVALID: { meaning: 'O cupom não existe ou não vale para este pedido.', action: 'Mostre `message` e mantenha o campo aberto.' },
  PIX_UNAVAILABLE: { meaning: 'A loja não consegue gerar Pix agora.', action: 'Ofereça outra forma de pagamento.' },
  PAYMENT_UNAVAILABLE: { meaning: 'A loja não consegue cobrar online agora.', action: 'Ofereça pagamento na entrega, se a loja aceitar.' },
  PAYMENT_METHOD_UNSUPPORTED: { meaning: 'A forma de pagamento não é aceita neste canal.', action: 'Liste as formas em `order.payment_methods`.' },
  CARD_NOT_FOUND: { meaning: 'O cartão salvo não existe mais.', action: 'Atualize a lista com `customer.cards.list()`.' },
  FEEDBACK_INVALID: { meaning: 'A avaliação não pôde ser registrada.', action: 'Mostre `message`.' },
  IDEMPOTENCY_KEY_REUSED: { meaning: 'A `Idempotency-Key` já foi usada com outro conteúdo.', action: 'Gere uma chave nova para a nova operação.' },
  VALIDATION_ERROR: { meaning: 'A API recusou os dados enviados (`context.details` traz o motivo por campo).', action: 'Mostre o detalhe junto aos campos.' },
  THROTTLED: { meaning: 'Chamadas demais em pouco tempo.', action: 'Aguarde e tente de novo; evite repetir em laço.' },
  NETWORK_ERROR: { meaning: 'O SDK não conseguiu falar com a Zeasy (sem rede ou tempo esgotado).', action: 'Ofereça tentar de novo. Em cobrança, repita com a mesma `idempotencyKey`.' },
  INVALID_RESPONSE: { meaning: 'A resposta da Zeasy veio vazia ou inválida.', action: 'Trate como falha temporária e registre o `requestId`.' },
  UNKNOWN_ERROR: { meaning: 'A API devolveu um erro sem código.', action: 'Mostre `message` e registre o `requestId`.' },
  ROUTE_NOT_FOUND: { meaning: 'O BFF não repassa esta rota.', action: 'Use só os métodos do SDK; é erro de integração.' },
  PAYLOAD_TOO_LARGE: { meaning: 'O corpo da requisição passou do limite do BFF.', action: 'Reduza o corpo (`maxBodyBytes` do `createBff`).' },
  BACKEND_UNAVAILABLE: { meaning: 'O BFF não conseguiu falar com a Zeasy.', action: 'Ofereça tentar de novo.' },
  INVALID_REQUEST: { meaning: 'O BFF não conseguiu ler a requisição.', action: 'Confira o corpo enviado.' },
});

export type ZeasyErrorCode = keyof typeof errorCodes;
