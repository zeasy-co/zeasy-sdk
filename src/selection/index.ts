import type { BundleSlot, CatalogItem, CustomizationGroup, LineInput, OrderLine, Sku, VariantAxis } from '../types';

export interface Selection {
  values: Record<string, string>;
  axisUnits: Record<string, number>;
  quantity: number;
  choiceUnits: Record<string, number>;
  componentQuantities: Record<string, number>;
}

/** Opção que o comprador distribui em quantidades por valor (2 Abacaxi + 3 Morango); vira uma linha por valor. */
export function distributingAxis(product: CatalogItem): VariantAxis | undefined {
  return product.axes.find((axis) => axis.selection.mode === 'quantity');
}

function fixedAxes(product: CatalogItem): VariantAxis[] {
  const spread = distributingAxis(product);
  return product.axes.filter((axis) => axis !== spread);
}

export function isSellable(sku: Sku): boolean {
  return sku.available && !sku.price_unavailable;
}

export function sellableSkus(product: CatalogItem): Sku[] {
  return product.skus.filter(isSellable);
}

/** Menor quantidade que a política aceita: mínimo, caixa fechada ou 1. */
export function minQuantity(product: CatalogItem): number {
  const policy = product.sales_policy;
  return Math.max(1, policy?.min_total ?? 1, policy?.case_pack ?? 1);
}

/** Passo do +/-: caixa fechada, senão "de N em N", senão 1. */
export function quantityStep(product: CatalogItem): number {
  const policy = product.sales_policy;
  return Math.max(1, policy?.case_pack || policy?.increment || 1);
}

/** Próxima quantidade do +/-; abaixo do mínimo devolve 0 (tirar o item) e `atMax` avisa que bateu no teto. */
export function nextQuantity(product: CatalogItem, sku: Sku | undefined, current: number, delta: 1 | -1): { quantity: number; atMax: boolean } {
  const next = current + delta * quantityStep(product);
  if (delta < 0 && next < minQuantity(product)) return { quantity: 0, atMax: false };
  const target = Math.max(next, minQuantity(product));
  const max = maxQuantityFor(product, sku);
  if (max !== null && target > max) return { quantity: current, atMax: true };
  return { quantity: target, atMax: false };
}

/** Texto do primeiro limite de quantidade (mínimo, máximo, incremento, caixa fechada) que `quantity` não cumpre. */
export function quantityProblem(product: CatalogItem, quantity: number, label = 'Quantidade'): string | null {
  const policy = product.sales_policy;
  if (!policy) return null;
  const { min_total, max_total, increment, case_pack } = policy;
  if (min_total !== null && quantity < min_total) return `${label}: mínimo ${min_total}`;
  if (max_total !== null && quantity > max_total) return `${label}: máximo ${max_total}`;
  if (increment !== null && (quantity - (min_total ?? 0)) % increment !== 0) return `${label}: de ${increment} em ${increment}`;
  if (case_pack !== null && quantity % case_pack !== 0) return `${label}: múltiplos de ${case_pack}`;
  return null;
}

type PriceTier = Sku['price_tiers'][number];

/** Faixa de preço por quantidade que vale para `quantity` (a de maior `min_quantity` atingida); a API faz o cálculo final. */
export function activeTier(sku: Sku, quantity: number): PriceTier | null {
  return [...sku.price_tiers].sort((a, b) => b.min_quantity - a.min_quantity).find((tier) => tier.min_quantity <= quantity) ?? null;
}

/** Próxima faixa de preço ainda não atingida, para avisar "leve N e pague menos". */
export function nextTier(sku: Sku, quantity: number): PriceTier | null {
  return [...sku.price_tiers].sort((a, b) => a.min_quantity - b.min_quantity).find((tier) => tier.min_quantity > quantity) ?? null;
}

/** Teto de unidades de uma linha: o menor entre o estoque do SKU e o máximo da política de venda. */
export function maxQuantityFor(product: CatalogItem, sku: Sku | undefined): number | null {
  const caps = [sku?.available_quantity ?? null, product.sales_policy?.max_total ?? null].filter((cap): cap is number => cap !== null);
  return caps.length ? Math.min(...caps) : null;
}

export function clampQuantity(product: CatalogItem, value: number, sku: Sku | undefined): number {
  const max = maxQuantityFor(product, sku);
  return Math.max(minQuantity(product), max === null ? value : Math.min(value, max));
}

/** A política vale pela soma das unidades do produto (mistura de SKUs) ou por linha. */
function policyMixesSkus(product: CatalogItem): boolean {
  const policy = product.sales_policy;
  return policy?.target === 'product' && policy.allow_sku_mix;
}

function valuesOf(product: CatalogItem, sku: Sku, axes: VariantAxis[] = product.axes): Record<string, string> {
  return Object.fromEntries(
    axes.flatMap((axis) => {
      const valueId = sku.values.find((id) => axis.values.some((value) => value.id === id));
      return valueId ? [[axis.id, valueId]] : [];
    }),
  );
}

/** Valores padrão de cada eixo quando a combinação é vendável; sem padrão, só pré-seleciona havendo um único SKU vendável. */
function defaultOrSingleValues(product: CatalogItem, sellable: Sku[]): Record<string, string> {
  const axes = fixedAxes(product);
  if (axes.length === 0) return {};
  const defaultValues = Object.fromEntries(
    axes.flatMap((axis) => {
      const def = axis.values.find((value) => value.is_default);
      return def ? [[axis.id, def.id]] : [];
    }),
  );
  if (Object.keys(defaultValues).length === axes.length) {
    const defaultSku = sellable.find((sku) => axes.every((axis) => sku.values.includes(defaultValues[axis.id])));
    if (defaultSku) return defaultValues;
  }
  return sellable.length === 1 ? valuesOf(product, sellable[0], axes) : {};
}

export function initialSelection(product: CatalogItem): Selection {
  const values = defaultOrSingleValues(product, sellableSkus(product));
  return { values, axisUnits: {}, quantity: minQuantity(product), choiceUnits: {}, componentQuantities: {} };
}

/** Recompõe a ficha inteira a partir das linhas de uma configuração (irmãs no eixo distribuído). */
export function selectionFromLines(product: CatalogItem, lines: LineInput[]): Selection {
  const first = lines[0];
  const spread = distributingAxis(product);
  const sku = first ? product.skus.find((candidate) => candidate.id === first.sku_id) : undefined;
  const axisUnits: Record<string, number> = {};
  if (spread) {
    for (const line of lines) {
      const lineSku = product.skus.find((candidate) => candidate.id === line.sku_id);
      const valueId = lineSku?.values.find((id) => spread.values.some((value) => value.id === id));
      if (valueId) axisUnits[valueId] = (axisUnits[valueId] || 0) + line.quantity;
    }
  }
  return {
    values: sku ? valuesOf(product, sku, fixedAxes(product)) : {},
    axisUnits,
    quantity: first?.quantity ?? minQuantity(product),
    choiceUnits: Object.fromEntries((first?.customizations ?? []).map((row) => [row.choice_id, row.units])),
    componentQuantities: Object.fromEntries((first?.components ?? []).map((row) => [row.bundle_choice_id, row.quantity])),
  };
}

/** SKU da combinação escolhida; produto sem variação tem um SKU só. Com eixo distribuído, o SKU do primeiro valor alocado. */
export function resolveSku(product: CatalogItem, values: Record<string, string>, axisUnits: Record<string, number> = {}): Sku | undefined {
  if (product.axes.length === 0) return product.skus[0];
  const spread = distributingAxis(product);
  if (spread) {
    const valueId = spread.values.find((value) => (axisUnits[value.id] || 0) > 0)?.id;
    return valueId ? resolveSkuForValue(product, values, valueId) : undefined;
  }
  if (product.axes.some((axis) => !values[axis.id])) return undefined;
  return product.skus.find((sku) => product.axes.every((axis) => sku.values.includes(values[axis.id])));
}

/** Opções fixas (fora do eixo distribuído) que ainda não têm valor escolhido. */
export function pendingFixedAxes(product: CatalogItem, values: Record<string, string>): VariantAxis[] {
  return fixedAxes(product).filter((axis) => !values[axis.id]);
}

/** SKU que junta um valor do eixo distribuído com os valores já escolhidos nos demais eixos. */
export function resolveSkuForValue(product: CatalogItem, values: Record<string, string>, valueId: string): Sku | undefined {
  const axes = fixedAxes(product);
  if (axes.some((axis) => !values[axis.id])) return undefined;
  return product.skus.find((sku) => sku.values.includes(valueId) && axes.every((axis) => sku.values.includes(values[axis.id])));
}

/** Valor escolhível quando existe SKU vendável com ele e com as demais escolhas já feitas. */
export function isValueSelectable(product: CatalogItem, values: Record<string, string>, axisId: string, valueId: string): boolean {
  return product.skus.some(
    (sku) =>
      isSellable(sku) &&
      sku.values.includes(valueId) &&
      product.axes.every((axis) => axis.id === axisId || !values[axis.id] || sku.values.includes(values[axis.id])),
  );
}

export function selectValue(product: CatalogItem, selection: Selection, axisId: string, valueId: string): Selection {
  const values = { ...selection.values, [axisId]: valueId };
  for (const axis of product.axes) {
    if (axis.id !== axisId && values[axis.id] && !isValueSelectable(product, values, axis.id, values[axis.id])) delete values[axis.id];
  }
  const before = resolveSku(product, selection.values, selection.axisUnits);
  const after = resolveSku(product, values, selection.axisUnits);
  const componentQuantities = before?.id === after?.id ? selection.componentQuantities : {};
  const quantity = after ? clampQuantity(product, selection.quantity, after) : selection.quantity;
  const axisUnits = Object.fromEntries(
    Object.entries(selection.axisUnits).flatMap(([id, units]) => {
      const sku = resolveSkuForValue(product, values, id);
      if (!sku || !isSellable(sku)) return [];
      const capped = sku.available_quantity === null ? units : Math.min(units, sku.available_quantity);
      return capped > 0 ? [[id, capped]] : [];
    }),
  );
  return { ...selection, values, componentQuantities, quantity, axisUnits };
}

function isSellableValue(product: CatalogItem, values: Record<string, string>, valueId: string): boolean {
  const sku = resolveSkuForValue(product, values, valueId);
  return Boolean(sku && isSellable(sku));
}

export function axisTotal(axis: VariantAxis, selection: Selection): number {
  return axis.values.reduce((sum, value) => sum + (selection.axisUnits[value.id] || 0), 0);
}

export function axisDistinct(axis: VariantAxis, selection: Selection): number {
  return axis.values.filter((value) => (selection.axisUnits[value.id] || 0) > 0).length;
}

export function canIncrementAxisValue(product: CatalogItem, selection: Selection, valueId: string): boolean {
  const axis = distributingAxis(product);
  if (!axis || !isSellableValue(product, selection.values, valueId)) return false;
  const { max_distinct, max_units, max_units_per_value } = axis.selection;
  const current = selection.axisUnits[valueId] || 0;
  if (max_units !== null && axisTotal(axis, selection) >= max_units) return false;
  if (max_units_per_value !== null && current >= max_units_per_value) return false;
  if (current === 0 && max_distinct !== null && axisDistinct(axis, selection) >= max_distinct) return false;
  const policyMax = product.sales_policy?.max_total ?? null;
  if (policyMax !== null && (policyMixesSkus(product) ? axisTotal(axis, selection) : current) >= policyMax) return false;
  const sku = resolveSkuForValue(product, selection.values, valueId);
  return sku === undefined || sku.available_quantity === null || current < sku.available_quantity;
}

export function changeAxisUnits(product: CatalogItem, selection: Selection, valueId: string, delta: number): Selection {
  if (delta > 0 && !canIncrementAxisValue(product, selection, valueId)) return selection;
  const units = Math.max(0, (selection.axisUnits[valueId] || 0) + delta);
  const axisUnits = { ...selection.axisUnits };
  if (units === 0) delete axisUnits[valueId];
  else axisUnits[valueId] = units;
  return { ...selection, axisUnits };
}

/** Primeiro limite do eixo distribuído ainda não atendido, com a mensagem pro comprador. */
export function axisProblem(product: CatalogItem, selection: Selection): string | null {
  const axis = distributingAxis(product);
  if (!axis) return null;
  const { min_distinct, max_distinct, min_units, max_units, max_units_per_value } = axis.selection;
  const total = axisTotal(axis, selection);
  const distinct = axisDistinct(axis, selection);
  if (total === 0) return `${axis.name}: escolha ao menos ${Math.max(1, min_units)} unidade(s)`;
  if (distinct < min_distinct) return `${axis.name}: escolha ao menos ${min_distinct} opção(ões) diferente(s)`;
  if (max_distinct !== null && distinct > max_distinct) return `${axis.name}: no máximo ${max_distinct} opção(ões) diferente(s)`;
  if (total < min_units) return `${axis.name}: mínimo ${min_units} unidades`;
  if (max_units !== null && total > max_units) return `${axis.name}: máximo ${max_units} unidades`;
  const minTotal = product.sales_policy?.min_total ?? null;
  const maxTotal = product.sales_policy?.max_total ?? null;
  if (minTotal !== null || maxTotal !== null) {
    const mixed = policyMixesSkus(product);
    const amounts = mixed ? [total] : axis.values.map((value) => selection.axisUnits[value.id] || 0).filter((units) => units > 0);
    const scope = mixed ? 'no total' : 'de cada opção escolhida';
    if (minTotal !== null && amounts.some((units) => units < minTotal)) return `${axis.name}: mínimo ${minTotal} unidades ${scope}`;
    if (maxTotal !== null && amounts.some((units) => units > maxTotal)) return `${axis.name}: máximo ${maxTotal} unidades ${scope}`;
  }
  if (max_units_per_value !== null && axis.values.some((value) => (selection.axisUnits[value.id] || 0) > max_units_per_value)) {
    return `${axis.name}: no máximo ${max_units_per_value} unidades de cada valor`;
  }
  const { increment, case_pack, min_total } = product.sales_policy ?? { increment: null, case_pack: null, min_total: null };
  const perValue = axis.values.map((value) => selection.axisUnits[value.id] || 0).filter((units) => units > 0);
  if (case_pack !== null && perValue.some((units) => units % case_pack !== 0)) return `${axis.name}: múltiplos de ${case_pack} em cada opção`;
  if (increment !== null) {
    const amounts = policyMixesSkus(product) ? [total] : perValue;
    if (amounts.some((units) => (units - (min_total ?? 0)) % increment !== 0)) return `${axis.name}: de ${increment} em ${increment}`;
  }
  return null;
}

export function axisHint(axis: VariantAxis): string {
  if (axis.selection.mode !== 'quantity') return 'Escolha 1 opção';
  const { min_units, max_units } = axis.selection;
  if (max_units !== null && max_units === min_units) return `Escolha ${max_units} unidades`;
  const cap = max_units !== null ? `até ${max_units}` : '';
  if (min_units > 0) return `Pelo menos ${min_units}${cap ? `, ${cap}` : ''}`;
  return cap ? `Opcional, ${cap}` : 'Monte como quiser';
}

export function groupDistinct(group: CustomizationGroup, selection: Selection): number {
  return group.choices.filter((choice) => (selection.choiceUnits[choice.id] || 0) > 0).length;
}

export function groupUnits(group: CustomizationGroup, selection: Selection): number {
  return group.choices.reduce((sum, choice) => sum + (selection.choiceUnits[choice.id] || 0), 0);
}

export function isGroupRequired(group: CustomizationGroup): boolean {
  return group.min_choices > 0 || (group.input_mode === 'quantity' && group.min_units > 0);
}

export function isPriceTierGroup(group: CustomizationGroup): boolean {
  if (group.input_mode !== 'single' || !isGroupRequired(group) || group.choices.length < 2) return false;
  const prices = group.choices.map((choice) => Number(choice.price ?? 0));
  return new Set(prices).size === prices.length;
}

export function toggleChoice(selection: Selection, group: CustomizationGroup, choiceId: string): Selection {
  const current = selection.choiceUnits[choiceId] || 0;
  const next = { ...selection.choiceUnits };
  if (group.input_mode === 'single') {
    group.choices.forEach((choice) => delete next[choice.id]);
    if (current === 0 || group.min_choices > 0) next[choiceId] = 1;
    return { ...selection, choiceUnits: next };
  }
  if (current > 0) {
    delete next[choiceId];
    return { ...selection, choiceUnits: next };
  }
  if (group.max_choices !== null && groupDistinct(group, selection) >= group.max_choices) return selection;
  next[choiceId] = 1;
  return { ...selection, choiceUnits: next };
}

export function canIncrementChoice(selection: Selection, group: CustomizationGroup, choiceId: string): boolean {
  const current = selection.choiceUnits[choiceId] || 0;
  if (current === 0 && group.max_choices !== null && groupDistinct(group, selection) >= group.max_choices) return false;
  if (group.max_units_per_choice !== null && current >= group.max_units_per_choice) return false;
  return group.max_units === null || groupUnits(group, selection) < group.max_units;
}

export function changeChoiceUnits(selection: Selection, group: CustomizationGroup, choiceId: string, delta: number): Selection {
  if (delta > 0 && !canIncrementChoice(selection, group, choiceId)) return selection;
  const units = Math.max(0, (selection.choiceUnits[choiceId] || 0) + delta);
  const next = { ...selection.choiceUnits };
  if (units === 0) delete next[choiceId];
  else next[choiceId] = units;
  return { ...selection, choiceUnits: next };
}

export function isGroupFull(group: CustomizationGroup, selection: Selection): boolean {
  if (group.input_mode === 'quantity') return group.max_units !== null && groupUnits(group, selection) >= group.max_units;
  return group.max_choices !== null && groupDistinct(group, selection) >= group.max_choices;
}

export function slotCount(slot: BundleSlot, selection: Selection): number {
  return slot.choices.reduce((sum, choice) => sum + (selection.componentQuantities[choice.id] || 0), 0);
}

export function changeComponent(selection: Selection, slot: BundleSlot, choiceId: string, delta: number): Selection {
  const next = { ...selection.componentQuantities };
  const current = next[choiceId] || 0;
  if (slot.max_choices === 1 && delta > 0) {
    slot.choices.forEach((choice) => delete next[choice.id]);
    if (current === 0 || slot.min_choices > 0) next[choiceId] = 1;
    return { ...selection, componentQuantities: next };
  }
  if (delta > 0 && slotCount(slot, selection) >= slot.max_choices) return selection;
  const quantity = Math.max(0, current + delta);
  if (quantity === 0) delete next[choiceId];
  else next[choiceId] = quantity;
  return { ...selection, componentQuantities: next };
}

export function groupHint(group: CustomizationGroup): string {
  if (group.input_mode === 'single') return group.min_choices > 0 ? 'Escolha 1 opção' : 'Opcional, escolha 1';
  if (group.input_mode === 'multiple') {
    const max = group.max_choices ?? group.choices.length;
    if (group.min_choices === 0) return `Opcional, até ${max}`;
    return group.min_choices === max ? `Escolha ${max}` : `Escolha de ${group.min_choices} a ${max}`;
  }
  const cap = group.max_units !== null ? `até ${group.max_units}` : '';
  if (group.min_units > 0) return `Pelo menos ${group.min_units}${cap ? `, ${cap}` : ''}`;
  return cap ? `Opcional, ${cap}` : 'Opcional';
}

export function slotHint(slot: BundleSlot): string {
  if (slot.max_choices === 1) return slot.min_choices > 0 ? 'Escolha 1 opção' : 'Opcional, escolha 1';
  if (slot.min_choices === 0) return `Opcional, até ${slot.max_choices}`;
  return slot.min_choices === slot.max_choices ? `Escolha ${slot.max_choices}` : `Escolha de ${slot.min_choices} a ${slot.max_choices}`;
}

export const axisSection = (axisId: string) => `axis-${axisId}`;
export const slotSection = (slotId: string) => `slot-${slotId}`;
export const groupSection = (groupId: string) => `group-${groupId}`;

export type OptionEntry = { kind: 'slot'; slot: BundleSlot } | { kind: 'group'; group: CustomizationGroup };

/** Partes do combo e personalizações numa lista só, por `position`; empate: parte do combo antes; sem `position`, no fim na ordem original. */
export function orderedOptions(slots: BundleSlot[], groups: CustomizationGroup[]): OptionEntry[] {
  const entries: OptionEntry[] = [
    ...slots.map((slot): OptionEntry => ({ kind: 'slot', slot })),
    ...groups.map((group): OptionEntry => ({ kind: 'group', group })),
  ];
  const keyOf = (entry: OptionEntry) => {
    const position = entry.kind === 'slot' ? entry.slot.position : entry.group.position;
    return typeof position === 'number' ? position : Number.POSITIVE_INFINITY;
  };
  return entries
    .map((entry, index) => ({ entry, index, key: keyOf(entry) }))
    .sort((a, b) => {
      if (a.key !== b.key) return a.key < b.key ? -1 : 1;
      if (a.entry.kind !== b.entry.kind) return a.entry.kind === 'slot' ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ entry }) => entry);
}

const entrySection = (entry: OptionEntry) => (entry.kind === 'slot' ? slotSection(entry.slot.id) : groupSection(entry.group.id));

/** Seções na ordem da ficha: variações, partes do combo e personalizações. */
export function sectionIds(product: CatalogItem, selection: Selection): string[] {
  const sku = resolveSku(product, selection.values, selection.axisUnits);
  return [
    ...product.axes.map((axis) => axisSection(axis.id)),
    ...orderedOptions(sku?.bundle?.slots ?? [], product.customization_groups).map(entrySection),
  ];
}

/** Seções que ainda impedem a compra, na ordem da ficha. */
export function missingSections(product: CatalogItem, selection: Selection): string[] {
  const sku = resolveSku(product, selection.values, selection.axisUnits);
  const spread = distributingAxis(product);
  const fixed = fixedAxes(product);
  const axes = fixed.filter((axis) => !selection.values[axis.id]).map((axis) => axisSection(axis.id));
  if (spread && axes.length === 0 && axisProblem(product, selection)) axes.push(axisSection(spread.id));
  if (!spread && product.axes.length > 0 && axes.length === 0 && (!sku || !isSellable(sku))) axes.push(axisSection(product.axes[product.axes.length - 1].id));
  return [
    ...axes,
    ...orderedOptions(sku?.bundle?.slots ?? [], product.customization_groups)
      .filter((entry) =>
        entry.kind === 'slot'
          ? slotCount(entry.slot, selection) < entry.slot.min_choices
          : groupDistinct(entry.group, selection) < entry.group.min_choices || (entry.group.input_mode === 'quantity' && groupUnits(entry.group, selection) < entry.group.min_units),
      )
      .map(entrySection),
  ];
}

function lineFor(product: CatalogItem, selection: Selection, sku: Sku, quantity: number, observation: string): LineInput {
  const note = observation.trim();
  return {
    sku_id: sku.id,
    quantity,
    customizations: product.customization_groups.flatMap((group) =>
      group.choices.filter((choice) => (selection.choiceUnits[choice.id] || 0) > 0).map((choice) => ({ choice_id: choice.id, units: selection.choiceUnits[choice.id] })),
    ),
    components: (sku.bundle?.slots ?? []).flatMap((slot) =>
      slot.choices
        .filter((choice) => (selection.componentQuantities[choice.id] || 0) > 0)
        .map((choice) => ({ slot_id: slot.id, bundle_choice_id: choice.id, quantity: selection.componentQuantities[choice.id] })),
    ),
    ...(note ? { observation: note } : {}),
  };
}

export function toLine(product: CatalogItem, selection: Selection, observation = ''): LineInput | null {
  return toLines(product, selection, observation)[0] ?? null;
}

/** Uma linha por valor alocado no eixo distribuído (personalização repetida em cada uma); sem ele, uma linha só. */
export function toLines(product: CatalogItem, selection: Selection, observation = ''): LineInput[] {
  const spread = distributingAxis(product);
  if (!spread) {
    const sku = resolveSku(product, selection.values);
    return sku ? [lineFor(product, selection, sku, selection.quantity, observation)] : [];
  }
  return spread.values.flatMap((value) => {
    const units = selection.axisUnits[value.id] || 0;
    const sku = units > 0 ? resolveSkuForValue(product, selection.values, value.id) : undefined;
    return sku ? [lineFor(product, selection, sku, units, observation)] : [];
  });
}

/** Produto que precisa abrir a ficha antes de ir para a sacola. */
export function requiresConfiguration(product: CatalogItem): boolean {
  if (distributingAxis(product)) return true;
  if (product.axes.length > 0 && sellableSkus(product).length !== 1) return true;
  if (product.customization_groups.some(isGroupRequired)) return true;
  return product.skus.some((sku) => (sku.bundle?.slots ?? []).some((slot) => slot.min_choices > 0));
}

export function hasOptions(product: CatalogItem): boolean {
  return product.axes.length > 0 || product.customization_groups.length > 0 || product.skus.some((sku) => Boolean(sku.bundle?.slots.length));
}

/** Linha de um toque para produto que não pede escolha. */
export function quickLine(product: CatalogItem): LineInput | null {
  const sku = sellableSkus(product)[0];
  if (!sku) return null;
  return { sku_id: sku.id, quantity: minQuantity(product), customizations: [], components: [] };
}

export function lineFromOrderLine(line: OrderLine): LineInput {
  return {
    sku_id: line.sku_id,
    quantity: line.quantity,
    customizations: line.customizations.flatMap((row) => (row.choice_id ? [{ choice_id: row.choice_id, units: row.units }] : [])),
    components: line.components.flatMap((row) => (row.slot_id && row.bundle_choice_id ? [{ slot_id: row.slot_id, bundle_choice_id: row.bundle_choice_id, quantity: row.quantity }] : [])),
    ...(line.observation ? { observation: line.observation } : {}),
  };
}

/** Mesma configuração (SKU, personalização, combo e observação), quantidade à parte. */
export function sameConfiguration(a: LineInput, b: LineInput): boolean {
  const key = (line: LineInput) =>
    JSON.stringify([
      line.sku_id,
      [...line.customizations].sort((x, y) => x.choice_id.localeCompare(y.choice_id)),
      [...line.components].sort((x, y) => x.bundle_choice_id.localeCompare(y.bundle_choice_id)),
      (line.observation ?? '').trim(),
    ]);
  return key(a) === key(b);
}

const withCount = (name: string, count: number) => (count > 1 ? `${count}x ${name}` : name);

function grouped(rows: { group: string; label: string }[]): string[] {
  const byGroup = new Map<string, string[]>();
  for (const row of rows) byGroup.set(row.group, [...(byGroup.get(row.group) ?? []), row.label]);
  return Array.from(byGroup.entries()).map(([group, labels]) => `${group}: ${labels.join(', ')}`);
}

/** Texto da configuração de uma linha ainda na sacola, com os nomes do cardápio. */
export function describeLine(product: CatalogItem, line: LineInput): string[] {
  const sku = product.skus.find((candidate) => candidate.id === line.sku_id);
  const variant = sku ? product.axes.flatMap((axis) => axis.values.filter((value) => sku.values.includes(value.id)).map((value) => value.name)) : [];
  const slots = sku?.bundle?.slots ?? [];
  return [
    ...(variant.length ? [variant.join(' / ')] : []),
    ...grouped(
      line.components.flatMap((row) => {
        const slot = slots.find((candidate) => candidate.id === row.slot_id);
        const choice = slot?.choices.find((candidate) => candidate.id === row.bundle_choice_id);
        return slot && choice ? [{ group: slot.name, label: withCount(choice.name, row.quantity) }] : [];
      }),
    ),
    ...grouped(
      line.customizations.flatMap((row) => {
        const group = product.customization_groups.find((candidate) => candidate.choices.some((choice) => choice.id === row.choice_id));
        const choice = group?.choices.find((candidate) => candidate.id === row.choice_id);
        return group && choice ? [{ group: group.name, label: withCount(choice.name, row.units) }] : [];
      }),
    ),
  ];
}

/** Texto de uma configuração inteira na sacola: eixo distribuído vira "Sabor: 2x Abacaxi, 3x Morango". */
export function describeLines(product: CatalogItem, lines: LineInput[]): string[] {
  const spread = distributingAxis(product);
  if (!spread || lines.length === 0) return lines[0] ? describeLine(product, lines[0]) : [];
  const skuOf = (line: LineInput) => product.skus.find((candidate) => candidate.id === line.sku_id);
  const spreadRows = lines.flatMap((line) => {
    const value = spread.values.find((candidate) => skuOf(line)?.values.includes(candidate.id));
    return value ? [{ group: spread.name, label: withCount(value.name, line.quantity) }] : [];
  });
  const fixed = fixedAxes(product).flatMap((axis) => axis.values.filter((value) => skuOf(lines[0])?.values.includes(value.id)).map((value) => value.name));
  const rest = describeLine(product, lines[0]).slice(fixed.length > 0 || spreadRows.length > 0 ? 1 : 0);
  return [...(fixed.length ? [fixed.join(' / ')] : []), ...grouped(spreadRows), ...rest];
}

/** Texto da configuração de uma linha gravada no pedido. */
export function describeOrderLine(line: OrderLine): string[] {
  return [
    ...(line.variant_values.length ? [line.variant_values.map((row) => row.value).join(' / ')] : []),
    ...grouped(line.components.map((row) => ({ group: row.slot_name, label: withCount(row.product_name, row.quantity) }))),
    ...grouped(line.customizations.map((row) => ({ group: row.group_name, label: withCount(row.choice_name, row.units) }))),
  ];
}

/** Tudo que ainda impede a compra, em frases para o comprador; vazio quando a seleção pode ir para a sacola. */
export function selectionProblems(product: CatalogItem, selection: Selection): string[] {
  const problems: string[] = [];
  const spread = distributingAxis(product);
  const pending = pendingFixedAxes(product, selection.values);
  if (pending.length > 0) {
    problems.push(...pending.map((axis) => `Escolha ${axis.name}`));
  } else if (spread) {
    const axisIssue = axisProblem(product, selection);
    if (axisIssue) problems.push(axisIssue);
    const blocked = spread.values.find((value) => (selection.axisUnits[value.id] || 0) > 0 && !isSellableValue(product, selection.values, value.id));
    if (blocked) problems.push(`"${blocked.name}" está indisponível nessa combinação`);
  } else {
    const single = resolveSku(product, selection.values);
    if (!single || !isSellable(single)) problems.push('Essa combinação está indisponível no momento');
    else {
      const issue = quantityProblem(product, selection.quantity);
      if (issue) problems.push(issue);
    }
  }
  const sku = resolveSku(product, selection.values, selection.axisUnits);
  for (const entry of orderedOptions(sku?.bundle?.slots ?? [], product.customization_groups)) {
    if (entry.kind === 'slot') {
      if (slotCount(entry.slot, selection) < entry.slot.min_choices) problems.push(`${entry.slot.name}: ${slotHint(entry.slot).toLowerCase()}`);
    } else if (groupDistinct(entry.group, selection) < entry.group.min_choices || (entry.group.input_mode === 'quantity' && groupUnits(entry.group, selection) < entry.group.min_units)) {
      problems.push(`${entry.group.name}: ${groupHint(entry.group).toLowerCase()}`);
    }
  }
  return problems;
}

/** Unidades que a seleção vai pedir: soma do eixo distribuído ou a quantidade da linha. */
export function selectedQuantity(product: CatalogItem, selection: Selection): number {
  const spread = distributingAxis(product);
  return spread ? axisTotal(spread, selection) : selection.quantity;
}
