import { describe, expect, it } from 'vitest';
import type { BundleSlot, CatalogItem, CustomizationGroup, OrderLine, Sku, VariantAxis } from '../src/types';
import {
  isPriceTierGroup,
  axisProblem,
  canIncrementAxisValue,
  clampQuantity,
  maxQuantityFor,
  pendingFixedAxes,
  canIncrementChoice,
  changeAxisUnits,
  describeLines,
  changeChoiceUnits,
  changeComponent,
  describeLine,
  describeOrderLine,
  groupHint,
  initialSelection,
  isGroupRequired,
  activeTier,
  minQuantity,
  nextQuantity,
  nextTier,
  quantityProblem,
  quantityStep,
  selectedQuantity,
  selectionProblems,
  isValueSelectable,
  lineFromOrderLine,
  missingSections,
  orderedOptions,
  sectionIds,
  quickLine,
  requiresConfiguration,
  sameConfiguration,
  selectValue,
  selectionFromLines,
  toggleChoice,
  toLine,
  toLines,
} from '../src/selection';

function axis(id: string, values: string[], selection: Partial<VariantAxis['selection']> = {}, defaults: string[] = []): VariantAxis {
  return {
    id,
    name: id[0].toUpperCase() + id.slice(1),
    selection: { mode: 'single', min_distinct: 0, max_distinct: 1, min_units: 0, max_units: null, max_units_per_value: null, scope: 'configuration', ...selection },
    values: values.map((value) => ({ id: value, name: value[0].toUpperCase() + value.slice(1), image: null, is_default: defaults.includes(value) })),
  };
}

function sku(id: string, overrides: Partial<Sku> = {}): Sku {
  return {
    id,
    code: id.toUpperCase(),
    values: [],
    variant_values: {},
    price: '10.00',
    compare_at_price: null,
    price_tiers: [],
    price_unavailable: false,
    available: true,
    available_quantity: null,
    image: null,
    bundle: null,
    ...overrides,
  };
}

function group(id: string, overrides: Partial<CustomizationGroup> = {}): CustomizationGroup {
  return {
    id,
    name: id,
    input_mode: 'single',
    min_choices: 0,
    max_choices: 1,
    min_units: 0,
    max_units: null,
    max_units_per_choice: null,
    is_required: false,
    choices: [
      { id: `${id}-a`, name: `${id} A`, description: '', price: '0.00' },
      { id: `${id}-b`, name: `${id} B`, description: '', price: '2.00' },
    ],
    ...overrides,
  };
}

function product(overrides: Partial<CatalogItem> = {}): CatalogItem {
  return {
    id: 'p',
    name: 'Produto',
    description: null,
    slug: 'produto',
    brand: null,
    category: null,
    is_highlight: false,
    availability: 'in_stock',
    catalog_configuration_version: 3,
    image: null,
    images: [],
    available: true,
    price: '10.00',
    compare_at_price: null,
    is_from_price: false,
    axes: [],
    skus: [sku('s')],
    customization_groups: [],
    sales_policy: null,
    ...overrides,
  };
}

const refrigerante = product({
  axes: [{ ...axis('sabor', ['coca', 'zero', 'guarana']), values: [{ id: 'coca', name: 'Coca-Cola', image: null, is_default: false }, { id: 'zero', name: 'Coca Zero', image: null, is_default: false }, { id: 'guarana', name: 'Guaraná', image: null, is_default: false }] }],
  skus: [sku('s-coca', { values: ['coca'] }), sku('s-zero', { values: ['zero'] }), sku('s-guarana', { values: ['guarana'], available: false })],
});

const combo = product({
  skus: [
    sku('combo', {
      bundle: {
        inventory_policy: 'components_only',
        slots: [
          {
            id: 'bebida',
            name: 'Bebida',
            min_choices: 1,
            max_choices: 1,
            is_required: true,
            choices: [
              { id: 'bc-coca', component_sku_id: 's-coca', name: 'Refrigerante Coca-Cola', quantity_per_bundle_unit: 1, price: '0.00', available: true },
              { id: 'bc-zero', component_sku_id: 's-zero', name: 'Refrigerante Coca Zero', quantity_per_bundle_unit: 1, price: '2.00', available: true },
            ],
          },
        ],
      },
    }),
  ],
  customization_groups: [group('molho', { input_mode: 'quantity', max_choices: null, max_units: 3, max_units_per_choice: 2 })],
});

describe('variação', () => {
  it('só deixa escolher valor com SKU vendável', () => {
    expect(isValueSelectable(refrigerante, {}, 'sabor', 'zero')).toBe(true);
    expect(isValueSelectable(refrigerante, {}, 'sabor', 'guarana')).toBe(false);
  });

  it('pede a variação antes de montar a linha', () => {
    const empty = initialSelection(refrigerante);
    expect(missingSections(refrigerante, empty)).toEqual(['axis-sabor']);
    expect(toLine(refrigerante, selectValue(refrigerante, empty, 'sabor', 'zero'))?.sku_id).toBe('s-zero');
  });

  it('abre a ficha quando há mais de uma variação vendável', () => {
    expect(requiresConfiguration(refrigerante)).toBe(true);
    expect(requiresConfiguration(product())).toBe(false);
    expect(quickLine(product())).toEqual({ sku_id: 's', quantity: 1, customizations: [], components: [] });
  });

  it('pré-seleciona o valor padrão do eixo quando a combinação é vendável', () => {
    const comDefault = product({
      axes: [axis('sabor', ['coca', 'zero'], {}, ['zero'])],
      skus: [sku('s-coca', { values: ['coca'] }), sku('s-zero', { values: ['zero'] })],
    });
    expect(initialSelection(comDefault).values).toEqual({ sabor: 'zero' });
  });

  it('padrão indisponível com mais de um sku vendável não pré-seleciona nada — não chuta outra combinação', () => {
    const defaultIndisponivel = product({
      axes: [axis('sabor', ['coca', 'guarana', 'zero'], {}, ['zero'])],
      skus: [sku('s-coca', { values: ['coca'] }), sku('s-guarana', { values: ['guarana'] }), sku('s-zero', { values: ['zero'], available: false })],
    });
    expect(initialSelection(defaultIndisponivel).values).toEqual({});
  });
});

describe('personalização', () => {
  it('quantidade com mínimo zero nunca aparece como obrigatória', () => {
    const molho = combo.customization_groups[0];
    expect(isGroupRequired(molho)).toBe(false);
    expect(groupHint(molho)).toBe('Opcional, até 3');
  });

  it('respeita limite por escolha e total de unidades no −/+', () => {
    const molho = combo.customization_groups[0];
    let selection = initialSelection(combo);
    selection = changeChoiceUnits(selection, molho, 'molho-a', 1);
    selection = changeChoiceUnits(selection, molho, 'molho-a', 1);
    expect(canIncrementChoice(selection, molho, 'molho-a')).toBe(false);
    selection = changeChoiceUnits(selection, molho, 'molho-a', 1);
    expect(selection.choiceUnits['molho-a']).toBe(2);
    selection = changeChoiceUnits(selection, molho, 'molho-b', 1);
    expect(canIncrementChoice(selection, molho, 'molho-b')).toBe(false);
    selection = changeChoiceUnits(selection, molho, 'molho-a', -2);
    expect(selection.choiceUnits).toEqual({ 'molho-b': 1 });
  });

  it('escolha única obrigatória não desmarca e múltipla para no máximo', () => {
    const ponto = group('ponto', { min_choices: 1, is_required: true });
    const adicionais = group('adicionais', { input_mode: 'multiple', max_choices: 1 });
    let selection = toggleChoice(initialSelection(product()), ponto, 'ponto-a');
    selection = toggleChoice(selection, ponto, 'ponto-a');
    expect(selection.choiceUnits).toEqual({ 'ponto-a': 1 });
    selection = toggleChoice(selection, adicionais, 'adicionais-a');
    expect(toggleChoice(selection, adicionais, 'adicionais-b')).toBe(selection);
  });
});

describe('combo', () => {
  it('exige a bebida e manda componente e unidades na linha', () => {
    const slot = combo.skus[0].bundle!.slots[0];
    let selection = initialSelection(combo);
    expect(missingSections(combo, selection)).toEqual(['slot-bebida']);
    selection = changeComponent(selection, slot, 'bc-coca', 1);
    selection = changeComponent(selection, slot, 'bc-zero', 1);
    selection = changeChoiceUnits(selection, combo.customization_groups[0], 'molho-b', 1);
    expect(toLine(combo, selection, '  sem gelo ')).toEqual({
      sku_id: 'combo',
      quantity: 1,
      customizations: [{ choice_id: 'molho-b', units: 1 }],
      components: [{ slot_id: 'bebida', bundle_choice_id: 'bc-zero', quantity: 1 }],
      observation: 'sem gelo',
    });
  });

  it('descreve a sacola com os nomes do cardápio e a linha gravada com o snapshot', () => {
    const line = { sku_id: 'combo', quantity: 1, customizations: [{ choice_id: 'molho-a', units: 2 }], components: [{ slot_id: 'bebida', bundle_choice_id: 'bc-zero', quantity: 1 }] };
    expect(describeLine(combo, line)).toEqual(['Bebida: Refrigerante Coca Zero', 'molho: 2x molho A']);
    const saved: OrderLine = {
      id: 'l1',
      configuration_id: 'c1',
      sku_id: 'combo',
      product_id: 'p',
      quantity: 1,
      version: 1,
      status: 'active',
      observation: '',
      product_name: 'Combo',
      sku_code: 'COMBO',
      variant_values: [],
      image: null,
      sku_unit_price: '10.00',
      unit_price: '14.00',
      compare_at_price: null,
      line_total: '14.00',
      price_breakdown: [],
      customizations: [{ choice_id: 'molho-a', group_name: 'molho', choice_name: 'molho A', units: 2, unit_price: '1.00' }],
      components: [{ slot_id: 'bebida', bundle_choice_id: 'bc-zero', slot_name: 'Bebida', product_name: 'Refrigerante Coca Zero', sku_code: 'S-ZERO', quantity: 1, unit_price: '2.00' }],
    };
    expect(describeOrderLine(saved)).toEqual(describeLine(combo, line));
    expect(sameConfiguration(lineFromOrderLine(saved), line)).toBe(true);
  });
});

const acai = product({
  axes: [
    axis('tamanho', ['10l', '5l'], {}, ['10l']),
    axis('sabor', ['abacaxi', 'morango', 'uva'], { mode: 'quantity', max_distinct: null, min_units: 5, max_units: 12, max_units_per_value: 4 }),
  ],
  skus: [
    sku('s-abacaxi-10', { values: ['10l', 'abacaxi'] }),
    sku('s-morango-10', { values: ['10l', 'morango'] }),
    sku('s-uva-10', { values: ['10l', 'uva'], available: false }),
    sku('s-abacaxi-5', { values: ['5l', 'abacaxi'] }),
    sku('s-morango-5', { values: ['5l', 'morango'] }),
  ],
});

describe('opção distribuída por quantidade', () => {
  it('abre com o tamanho padrão e sem unidade alocada; sempre pede a ficha', () => {
    const selection = initialSelection(acai);
    expect(selection.values).toEqual({ tamanho: '10l' });
    expect(selection.axisUnits).toEqual({});
    expect(requiresConfiguration(acai)).toBe(true);
    expect(missingSections(acai, selection)).toEqual(['axis-sabor']);
  });

  it('2 Abacaxi + 3 Morango vira duas linhas com o tamanho comum e a personalização repetida', () => {
    let selection = initialSelection(acai);
    selection = changeAxisUnits(acai, selection, 'abacaxi', 2);
    selection = changeAxisUnits(acai, selection, 'morango', 3);
    expect(axisProblem(acai, selection)).toBeNull();
    expect(missingSections(acai, selection)).toEqual([]);
    expect(toLines(acai, selection, ' sem granola ')).toEqual([
      { sku_id: 's-abacaxi-10', quantity: 2, customizations: [], components: [], observation: 'sem granola' },
      { sku_id: 's-morango-10', quantity: 3, customizations: [], components: [], observation: 'sem granola' },
    ]);
  });

  it('4 unidades fica abaixo do mínimo e a seção continua pendente', () => {
    let selection = changeAxisUnits(acai, initialSelection(acai), 'abacaxi', 4);
    expect(axisProblem(acai, selection)).toBe('Sabor: mínimo 5 unidades');
    expect(missingSections(acai, selection)).toEqual(['axis-sabor']);
    selection = changeAxisUnits(acai, selection, 'morango', 1);
    expect(axisProblem(acai, selection)).toBeNull();
  });

  it('respeita o teto por valor, o teto total e não aloca valor sem SKU vendável', () => {
    let selection = changeAxisUnits(acai, initialSelection(acai), 'abacaxi', 4);
    expect(canIncrementAxisValue(acai, selection, 'abacaxi')).toBe(false);
    expect(changeAxisUnits(acai, selection, 'abacaxi', 1).axisUnits.abacaxi).toBe(4);
    expect(canIncrementAxisValue(acai, selection, 'uva')).toBe(false);
    selection = changeAxisUnits(acai, selection, 'morango', 4);
    selection = changeAxisUnits(acai, selection, 'uva', 4);
    expect(selection.axisUnits).toEqual({ abacaxi: 4, morango: 4 });
    const cheio = product({ ...acai, axes: [acai.axes[0], axis('sabor', ['abacaxi', 'morango'], { mode: 'quantity', max_distinct: null, min_units: 0, max_units: 2 })] });
    let s2 = changeAxisUnits(cheio, initialSelection(cheio), 'abacaxi', 2);
    expect(canIncrementAxisValue(cheio, s2, 'morango')).toBe(false);
    s2 = changeAxisUnits(cheio, s2, 'morango', 1);
    expect(s2.axisUnits).toEqual({ abacaxi: 2 });
  });

  it('trocar o tamanho mantém só as alocações que continuam vendáveis', () => {
    let selection = changeAxisUnits(acai, initialSelection(acai), 'abacaxi', 2);
    selection = changeAxisUnits(acai, selection, 'morango', 3);
    selection = selectValue(acai, selection, 'tamanho', '5l');
    expect(selection.axisUnits).toEqual({ abacaxi: 2, morango: 3 });
    expect(toLines(acai, selection).map((line) => line.sku_id)).toEqual(['s-abacaxi-5', 's-morango-5']);
  });

  it('sem eixo distribuído continua uma linha só', () => {
    const selection = selectValue(refrigerante, initialSelection(refrigerante), 'sabor', 'zero');
    expect(toLines(refrigerante, selection)).toHaveLength(1);
    expect(toLines(refrigerante, selection)[0]).toEqual(toLine(refrigerante, selection));
  });

  it('recompõe a ficha a partir das linhas irmãs e descreve o grupo', () => {
    const lines = [
      { sku_id: 's-abacaxi-10', quantity: 2, customizations: [], components: [] },
      { sku_id: 's-morango-10', quantity: 3, customizations: [], components: [] },
    ];
    const selection = selectionFromLines(acai, lines);
    expect(selection.values).toEqual({ tamanho: '10l' });
    expect(selection.axisUnits).toEqual({ abacaxi: 2, morango: 3 });
    expect(toLines(acai, selection)).toEqual(lines);
    expect(describeLines(acai, lines)).toEqual(['10l', 'Sabor: 2x Abacaxi, 3x Morango']);
  });
});

const policy = (overrides: Partial<NonNullable<CatalogItem['sales_policy']>> = {}): NonNullable<CatalogItem['sales_policy']> => ({
  id: 'pol',
  target: 'product',
  min_total: null,
  max_total: null,
  increment: null,
  case_pack: null,
  allow_sku_mix: false,
  ...overrides,
});

describe('política de venda no eixo distribuído', () => {
  const base = product({ ...acai, axes: [acai.axes[0], axis('sabor', ['abacaxi', 'morango'], { mode: 'quantity', max_distinct: null })] });

  it('com mistura de SKUs o mínimo vale pela soma das unidades', () => {
    const misturado = product({ ...base, sales_policy: policy({ min_total: 5, allow_sku_mix: true }) });
    let selection = changeAxisUnits(misturado, initialSelection(misturado), 'abacaxi', 2);
    selection = changeAxisUnits(misturado, selection, 'morango', 2);
    expect(axisProblem(misturado, selection)).toBe('Sabor: mínimo 5 unidades no total');
    selection = changeAxisUnits(misturado, selection, 'morango', 1);
    expect(axisProblem(misturado, selection)).toBeNull();
  });

  it('sem mistura de SKUs o mínimo vale para cada opção escolhida', () => {
    const separado = product({ ...base, sales_policy: policy({ min_total: 3 }) });
    let selection = changeAxisUnits(separado, initialSelection(separado), 'abacaxi', 3);
    selection = changeAxisUnits(separado, selection, 'morango', 2);
    expect(axisProblem(separado, selection)).toBe('Sabor: mínimo 3 unidades de cada opção escolhida');
    expect(missingSections(separado, selection)).toEqual(['axis-sabor']);
    selection = changeAxisUnits(separado, selection, 'morango', 1);
    expect(axisProblem(separado, selection)).toBeNull();
  });

  it('o máximo da política trava o + e reprova o excesso', () => {
    const limitado = product({ ...base, sales_policy: policy({ max_total: 4, allow_sku_mix: true }) });
    let selection = changeAxisUnits(limitado, initialSelection(limitado), 'abacaxi', 3);
    selection = changeAxisUnits(limitado, selection, 'morango', 1);
    expect(canIncrementAxisValue(limitado, selection, 'abacaxi')).toBe(false);
    expect(axisProblem(limitado, { ...selection, axisUnits: { abacaxi: 3, morango: 2 } })).toBe('Sabor: máximo 4 unidades no total');
  });

  it('sem política nada muda', () => {
    const selection = changeAxisUnits(base, initialSelection(base), 'abacaxi', 1);
    expect(axisProblem(base, selection)).toBeNull();
  });
});

describe('quantidade ao trocar de variação', () => {
  const camiseta = product({
    axes: [axis('tamanho', ['p', 'g'])],
    skus: [sku('s-p', { values: ['p'], available_quantity: 10 }), sku('s-g', { values: ['g'], available_quantity: 2 })],
    sales_policy: policy({ min_total: 1, max_total: 8 }),
  });

  it('recorta ao estoque do novo SKU e ao máximo da política', () => {
    let selection = selectValue(camiseta, initialSelection(camiseta), 'tamanho', 'p');
    selection = { ...selection, quantity: 8 };
    expect(maxQuantityFor(camiseta, camiseta.skus[0])).toBe(8);
    expect(maxQuantityFor(camiseta, camiseta.skus[1])).toBe(2);
    expect(selectValue(camiseta, selection, 'tamanho', 'g').quantity).toBe(2);
    expect(clampQuantity(camiseta, 20, camiseta.skus[0])).toBe(8);
    expect(clampQuantity(camiseta, 0, camiseta.skus[0])).toBe(1);
  });

  it('sem SKU resolvido mantém a quantidade', () => {
    const selection = { ...initialSelection(camiseta), quantity: 5 };
    expect(selectValue(camiseta, selection, 'tamanho', 'p').quantity).toBe(5);
  });

  it('recorta as unidades por sabor ao estoque do novo tamanho', () => {
    const suco = product({
      axes: [axis('tamanho', ['m', 'l']), axis('sabor', ['uva', 'lima'], { mode: 'quantity', max_distinct: null })],
      skus: [
        sku('s-uva-m', { values: ['m', 'uva'], available_quantity: 9 }),
        sku('s-lima-m', { values: ['m', 'lima'], available_quantity: 9 }),
        sku('s-uva-l', { values: ['l', 'uva'], available_quantity: 2 }),
        sku('s-lima-l', { values: ['l', 'lima'], available_quantity: 0 }),
      ],
    });
    let selection = selectValue(suco, initialSelection(suco), 'tamanho', 'm');
    selection = changeAxisUnits(suco, selection, 'uva', 5);
    selection = changeAxisUnits(suco, selection, 'lima', 3);
    expect(selectValue(suco, selection, 'tamanho', 'l').axisUnits).toEqual({ uva: 2 });
  });
});

describe('opção fixa pendente ao lado da distribuída', () => {
  const kit = product({
    axes: [axis('tamanho', ['10l', '5l']), axis('sabor', ['abacaxi', 'morango'], { mode: 'quantity', max_distinct: null })],
    skus: [
      sku('a10', { values: ['10l', 'abacaxi'] }),
      sku('m10', { values: ['10l', 'morango'] }),
      sku('a5', { values: ['5l', 'abacaxi'] }),
      sku('m5', { values: ['5l', 'morango'] }),
    ],
  });

  it('lista o tamanho como pendente até ser escolhido', () => {
    const selection = initialSelection(kit);
    expect(pendingFixedAxes(kit, selection.values).map((item) => item.id)).toEqual(['tamanho']);
    expect(missingSections(kit, selection)).toEqual(['axis-tamanho']);
    const chosen = selectValue(kit, selection, 'tamanho', '5l');
    expect(pendingFixedAxes(kit, chosen.values)).toEqual([]);
  });

  it('sem eixo distribuído toda opção sem valor escolhido conta como pendente', () => {
    expect(pendingFixedAxes(refrigerante, {}).map((item) => item.id)).toEqual(['sabor']);
  });
});

describe('isPriceTierGroup', () => {
  const choices = (prices: Array<string | null>) =>
    prices.map((price, index) => ({ id: `c${index}`, name: `Opção ${index}`, description: '', price }));

  it('tamanho obrigatório com um valor diferente por opção é faixa de preço', () => {
    expect(isPriceTierGroup(group('tamanho', { min_choices: 1, choices: choices([null, '4.00', '9.00']) }))).toBe(true);
  });

  it('a primeira opção sem custo conta como valor zero', () => {
    expect(isPriceTierGroup(group('tamanho', { min_choices: 1, choices: choices(['0.00', '4.00']) }))).toBe(true);
  });

  it('molho obrigatório com várias opções sem custo e uma com acréscimo não é faixa de preço', () => {
    expect(isPriceTierGroup(group('molho', { min_choices: 1, choices: choices([null, '0.00', '0.00', '4.99']) }))).toBe(false);
  });

  it('grupo opcional não é faixa de preço', () => {
    expect(isPriceTierGroup(group('extra', { min_choices: 0, choices: choices([null, '4.00', '9.00']) }))).toBe(false);
  });

  it('escolha múltipla ou quantidade nunca é faixa de preço', () => {
    expect(isPriceTierGroup(group('m', { input_mode: 'multiple', min_choices: 1, choices: choices([null, '4.00']) }))).toBe(false);
    expect(isPriceTierGroup(group('q', { input_mode: 'quantity', min_units: 1, choices: choices([null, '4.00']) }))).toBe(false);
  });

  it('com uma opção só não há o que comparar', () => {
    expect(isPriceTierGroup(group('u', { min_choices: 1, choices: choices(['5.00']) }))).toBe(false);
  });

  it('opções obrigatórias todas sem custo não são faixa de preço', () => {
    expect(isPriceTierGroup(group('bebida', { min_choices: 1, choices: choices([null, '0.00']) }))).toBe(false);
  });
});

describe('ordem unificada de partes do combo e personalizações', () => {
  const slot = (id: string, position?: number): BundleSlot => ({
    id,
    name: id,
    ...(position === undefined ? {} : { position }),
    min_choices: 1,
    max_choices: 1,
    is_required: true,
    choices: [{ id: `${id}-c`, component_sku_id: `${id}-s`, name: id, quantity_per_bundle_unit: 1, price: '0.00', available: true }],
  });
  const names = (entries: ReturnType<typeof orderedOptions>) => entries.map((entry) => (entry.kind === 'slot' ? entry.slot.id : entry.group.id));
  const comboWith = (slots: BundleSlot[], groups: CustomizationGroup[]) =>
    product({ skus: [sku('c', { bundle: { inventory_policy: 'components_only', slots } })], customization_groups: groups });

  it('intercala por position', () => {
    const entries = orderedOptions([slot('molho', 0)], [group('opcionais', { position: 2 }), group('bebida', { position: 1 })]);
    expect(names(entries)).toEqual(['molho', 'bebida', 'opcionais']);
  });

  it('empate: parte do combo antes do grupo', () => {
    expect(names(orderedOptions([slot('molho', 1)], [group('bebida', { position: 1 })]))).toEqual(['molho', 'bebida']);
  });

  it('sem position vai ao fim, mantendo a ordem original', () => {
    const entries = orderedOptions([slot('s1'), slot('s2', 5)], [group('g1'), group('g2', { position: 0 })]);
    expect(names(entries)).toEqual(['g2', 's2', 's1', 'g1']);
  });

  it('sectionIds e missingSections seguem a lista unificada', () => {
    const p = comboWith([slot('molho', 0)], [group('bebida', { position: 1, min_choices: 1 }), group('extra', { position: 2 })]);
    const unordered = comboWith([slot('molho', 2)], [group('bebida', { position: 0, min_choices: 1 })]);
    expect(sectionIds(p, initialSelection(p))).toEqual(['slot-molho', 'group-bebida', 'group-extra']);
    expect(missingSections(p, initialSelection(p))).toEqual(['slot-molho', 'group-bebida']);
    expect(missingSections(unordered, initialSelection(unordered))).toEqual(['group-bebida', 'slot-molho']);
  });
});

describe('regras de quantidade (B2B)', () => {
  const caixa = product({ sales_policy: { id: 'pol', target: 'sku', min_total: 12, max_total: 120, increment: null, case_pack: 12, allow_sku_mix: false } });
  const passo = product({ sales_policy: { id: 'pol', target: 'sku', min_total: 10, max_total: 50, increment: 5, case_pack: null, allow_sku_mix: false } });

  it('mínimo e passo seguem caixa fechada, incremento ou 1', () => {
    expect(minQuantity(caixa)).toBe(12);
    expect(quantityStep(caixa)).toBe(12);
    expect(quantityStep(passo)).toBe(5);
    expect(quantityStep(product())).toBe(1);
  });

  it('o +/- anda de passo em passo, remove abaixo do mínimo e para no teto', () => {
    const s = caixa.skus[0];
    expect(nextQuantity(caixa, s, 12, 1)).toEqual({ quantity: 24, atMax: false });
    expect(nextQuantity(caixa, s, 12, -1)).toEqual({ quantity: 0, atMax: false });
    expect(nextQuantity(caixa, s, 120, 1)).toEqual({ quantity: 120, atMax: true });
  });

  it('quantityProblem explica mínimo, máximo, incremento e caixa', () => {
    expect(quantityProblem(passo, 5)).toMatch(/mínimo 10/);
    expect(quantityProblem(passo, 60)).toMatch(/máximo 50/);
    expect(quantityProblem(passo, 12)).toMatch(/de 5 em 5/);
    expect(quantityProblem(passo, 15)).toBeNull();
    expect(quantityProblem(caixa, 18)).toMatch(/múltiplos de 12/);
  });

  it('eixo distribuído respeita caixa fechada em cada opção', () => {
    const base = axis('sabor', ['a', 'b'], { mode: 'quantity' });
    const p = product({
      axes: [base],
      skus: [sku('sa', { values: ['a'] }), sku('sb', { values: ['b'] })],
      sales_policy: { id: 'pol', target: 'product', min_total: null, max_total: null, increment: null, case_pack: 6, allow_sku_mix: true },
    });
    const ruim = changeAxisUnits(p, initialSelection(p), 'a', 1);
    expect(axisProblem(p, ruim)).toMatch(/múltiplos de 6/);
    expect(selectionProblems(p, ruim).length).toBeGreaterThan(0);
  });

  it('faixas de preço: ativa e próxima', () => {
    const s = sku('s', { price_tiers: [{ min_quantity: 1, unit_price: '10.00' }, { min_quantity: 10, unit_price: '9.00' }, { min_quantity: 50, unit_price: '8.00' }] });
    expect(activeTier(s, 12)?.unit_price).toBe('9.00');
    expect(nextTier(s, 12)?.min_quantity).toBe(50);
    expect(nextTier(s, 60)).toBeNull();
  });
});

describe('selectionProblems / selectedQuantity', () => {
  it('lista pendências de variação e grupos obrigatórios; vazio quando completo', () => {
    const p = product({
      axes: [axis('tam', ['p', 'g'])],
      skus: [sku('sp', { values: ['p'] }), sku('sg', { values: ['g'] })],
      customization_groups: [group('molho', { min_choices: 1, is_required: true })],
    });
    expect(selectionProblems(p, initialSelection(p))).toEqual(['Escolha Tam', expect.stringContaining('molho')]);
    let s = selectValue(p, initialSelection(p), 'tam', 'p');
    s = toggleChoice(s, p.customization_groups[0], 'molho-a');
    expect(selectionProblems(p, s)).toEqual([]);
    expect(selectedQuantity(p, s)).toBe(1);
  });
});
