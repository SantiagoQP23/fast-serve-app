import type { Product } from "./product.model";
import {
  getActiveGroups,
  getAppliedDefaults,
  getSelectionProblem,
  groupLabel,
  isModifierOutOfStock,
  type ActiveGroup,
  type CustomizationSelection,
} from "./customization.model";

/**
 * Options per unit (plans/opciones-por-unidad.md): with quantity 2 or more,
 * every option group (Sabor, Término, "Mariscos · elige 3", Extras) is
 * answered for each unit, and the line is added as one line per combination
 * ("2 × Mora", "2 × Naranjilla"). Removed ingredients apply to every unit.
 *
 * Units are kept as a list: each entry holds that unit's picks in the split
 * groups only. The list is unordered for the waiter; its order only says
 * which unit was touched last (the last one), so lowering the quantity takes
 * off the last option added to (decision 9).
 */
export type UnitPicks = string[][];

/** How the screen asks for the split groups. */
export type SplitMode = "none" | "counts" | "units";

type VariantId = number | null | undefined;

/** The product's groups on the variant: all of them are split per unit. */
export function getSplitGroups(
  product: Product | null | undefined,
  variantId?: VariantId,
): ActiveGroup[] {
  return getActiveGroups(product, variantId);
}

/**
 * "counts" (a single "pick one" group: a counter per option), "units"
 * (anything else: one row per unit), or "none" (one unit, nothing to split,
 * or a screen that can only save one line).
 */
export function getSplitMode(
  product: Product | null | undefined,
  variantId: VariantId,
  quantity: number,
): SplitMode {
  if (quantity < 2) return "none";
  const groups = getSplitGroups(product, variantId);
  if (groups.length === 0) return "none";
  return groups.length === 1 && groups[0].max === 1 ? "counts" : "units";
}

const optionIdsOf = (group: ActiveGroup) =>
  new Set(group.options.map((option) => option.id));

/** The unit's pick in a "pick one" group, if any. */
export const pickIn = (unit: string[], group: ActiveGroup): string | null => {
  const ids = optionIdsOf(group);
  return unit.find((id) => ids.has(id)) ?? null;
};

/** The unit's picks in the group, in option order. */
export const picksIn = (unit: string[], group: ActiveGroup): string[] => {
  const picked = new Set(unit);
  return group.options
    .filter((option) => picked.has(option.id))
    .map((option) => option.id);
};

/** True when the unit has fewer picks than the group requires. */
export const isUnitShort = (unit: string[], group: ActiveGroup): boolean =>
  picksIn(unit, group).length < group.min;

const withPick = (
  unit: string[],
  group: ActiveGroup,
  optionId: string | null,
): string[] => {
  const ids = optionIdsOf(group);
  const others = unit.filter((id) => !ids.has(id));
  return optionId ? [...others, optionId] : others;
};

/** The defaults a new unit gets in each split group (paused/sold out skipped). */
export function getUnitTemplate(
  groups: ActiveGroup[],
  blocksWithoutStock: boolean,
): string[] {
  return groups.flatMap((group) =>
    getAppliedDefaults(group, blocksWithoutStock),
  );
}

/**
 * Fits each unit to another variant's groups: picks it still offers stay
 * (trimmed to the group's maximum), and a group left with none takes its
 * defaults.
 */
export function fitUnitsToVariant(
  units: UnitPicks,
  groups: ActiveGroup[],
  blocksWithoutStock: boolean,
): UnitPicks {
  return units.map((unit) =>
    groups.flatMap((group) => {
      const kept = picksIn(unit, group);
      if (kept.length === 0)
        return getAppliedDefaults(group, blocksWithoutStock);
      return group.max === null ? kept : kept.slice(0, group.max);
    }),
  );
}

/** The group's default pick for a new unit, if it has one. */
export function getGroupDefault(
  group: ActiveGroup,
  blocksWithoutStock: boolean,
): string | null {
  return getAppliedDefaults(group, blocksWithoutStock)[0] ?? null;
}

/** Only the split groups' picks of a selection. */
export function splitPicksOf(
  selection: CustomizationSelection,
  groups: ActiveGroup[],
): string[] {
  const ids = new Set(groups.flatMap((group) => [...optionIdsOf(group)]));
  return selection.modifierIds.filter((id) => ids.has(id));
}

/** The selection without the split groups' picks: what every unit shares. */
export function sharedSelectionOf(
  selection: CustomizationSelection,
  groups: ActiveGroup[],
): CustomizationSelection {
  const ids = new Set(groups.flatMap((group) => [...optionIdsOf(group)]));
  return {
    ...selection,
    modifierIds: selection.modifierIds.filter((id) => !ids.has(id)),
  };
}

/**
 * Units for a line that starts being split: every unit gets the line's
 * current picks (editing "4 × Mora" opens with Mora on all 4).
 */
export function initUnits(picks: string[], quantity: number): UnitPicks {
  return Array.from({ length: quantity }, () => [...picks]);
}

/**
 * Fits the list to a new quantity. New units get the template (the
 * defaults). Fewer units take off ones missing a required pick first, then
 * the last touched.
 */
export function resizeUnits(
  units: UnitPicks,
  quantity: number,
  template: string[],
  groups: ActiveGroup[],
): UnitPicks {
  if (units.length === quantity) return units;
  if (units.length < quantity)
    return [
      ...units,
      ...Array.from({ length: quantity - units.length }, () => [...template]),
    ];
  const next = [...units];
  while (next.length > quantity) {
    const short = findLastIndex(next, (unit) =>
      groups.some((group) => isUnitShort(unit, group)),
    );
    next.splice(short >= 0 ? short : next.length - 1, 1);
  }
  return next;
}

const findLastIndex = <T>(list: T[], test: (item: T) => boolean) => {
  for (let index = list.length - 1; index >= 0; index -= 1)
    if (test(list[index])) return index;
  return -1;
};

/** Moves the unit to the end: it's now the last one touched. */
const touch = (units: UnitPicks, index: number, unit: string[]): UnitPicks => [
  ...units.slice(0, index),
  ...units.slice(index + 1),
  unit,
];

/** Units on each option of the group, plus the ones with no pick. */
export function countPicks(
  units: UnitPicks,
  group: ActiveGroup,
): { byOption: Map<string, number>; assigned: number } {
  const byOption = new Map<string, number>();
  let assigned = 0;
  for (const unit of units) {
    const id = pickIn(unit, group);
    if (!id) continue;
    assigned += 1;
    byOption.set(id, (byOption.get(id) ?? 0) + 1);
  }
  return { byOption, assigned };
}

/**
 * The unit "+" on the option would take: one with no pick, else (when the
 * group has a default and this isn't it) the last one still on the default
 * (decision 5). -1 when every unit already has another pick.
 */
function unitForIncrement(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  defaultId: string | null,
): number {
  const empty = units.findIndex((unit) => pickIn(unit, group) === null);
  if (empty >= 0) return empty;
  if (!defaultId || defaultId === optionId) return -1;
  return findLastIndex(units, (unit) => pickIn(unit, group) === defaultId);
}

export function canIncrement(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  defaultId: string | null,
): boolean {
  return unitForIncrement(units, group, optionId, defaultId) >= 0;
}

/** One more unit on the option. */
export function incrementPick(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  defaultId: string | null,
): UnitPicks {
  const index = unitForIncrement(units, group, optionId, defaultId);
  if (index < 0) return units;
  return touch(units, index, withPick(units[index], group, optionId));
}

/**
 * One unit less on the option: it goes back to the default, or to no pick
 * when the option is the default or there is none.
 */
export function decrementPick(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  defaultId: string | null,
): UnitPicks {
  const index = findLastIndex(
    units,
    (unit) => pickIn(unit, group) === optionId,
  );
  if (index < 0) return units;
  const next = [...units];
  next[index] = withPick(
    units[index],
    group,
    defaultId && defaultId !== optionId ? defaultId : null,
  );
  return next;
}

/** Sets the option's count by stepping one unit at a time. */
export function setPickCount(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  count: number,
  defaultId: string | null,
): UnitPicks {
  let next = units;
  for (let guard = 0; guard < units.length + 1; guard += 1) {
    const current = countPicks(next, group).byOption.get(optionId) ?? 0;
    if (current === count) break;
    const stepped =
      current < count
        ? incrementPick(next, group, optionId, defaultId)
        : decrementPick(next, group, optionId, defaultId);
    if (stepped === next) break;
    next = stepped;
  }
  return next;
}

/**
 * Tapping the option's name: every unit with no pick (or still on the
 * default) takes it (decision 4). "4 de mora" is one tap.
 */
export function fillRest(
  units: UnitPicks,
  group: ActiveGroup,
  optionId: string,
  defaultId: string | null,
): UnitPicks {
  let next = units;
  for (let guard = 0; guard < units.length; guard += 1) {
    const stepped = incrementPick(next, group, optionId, defaultId);
    if (stepped === next) break;
    next = stepped;
  }
  return next;
}

/** Copies unit `index`'s picks to every unit after it. */
export function applyToNext(units: UnitPicks, index: number): UnitPicks {
  return units.map((unit, i) => (i > index ? [...units[index]] : unit));
}

/** Sets one unit's pick in a group (unit-by-unit mode). */
export function setUnitPick(
  units: UnitPicks,
  index: number,
  group: ActiveGroup,
  optionId: string | null,
): UnitPicks {
  return units.map((unit, i) =>
    i === index ? withPick(unit, group, optionId) : unit,
  );
}

/**
 * Whether one more unit of the option fits its insumo's stock (decision 11).
 * `count` is how many units would be on it.
 */
export function optionStockAllows(
  group: ActiveGroup,
  optionId: string,
  count: number,
): boolean {
  const option = group.options.find((o) => o.id === optionId);
  if (!option?.inventoryItem || !option.inventoryQuantity) return true;
  return (
    Number(option.inventoryItem.quantity) >=
    Number(option.inventoryQuantity) * count
  );
}

/** True when the option has no stock even for one unit. */
export const optionSoldOut = (group: ActiveGroup, optionId: string) => {
  const option = group.options.find((o) => o.id === optionId);
  return !!option && isModifierOutOfStock(option);
};

export interface SplitProblem {
  groupName: string;
  /** Units still without a pick in that required group. */
  missing: number;
}

/** First required split group with units still unanswered. */
export function getSplitProblem(
  units: UnitPicks,
  groups: ActiveGroup[],
): SplitProblem | null {
  for (const group of groups) {
    if (group.min < 1) continue;
    const missing = units.filter((unit) => isUnitShort(unit, group)).length;
    if (missing > 0) return { groupName: groupLabel(group.group), missing };
  }
  return null;
}

export interface SplitLine {
  quantity: number;
  selection: CustomizationSelection;
}

/**
 * The lines to add: one per distinct combination of picks, with the shared
 * picks on each, ordered like the options (Mora before Naranjilla if Mora
 * comes first in the group).
 */
export function buildSplitLines(
  shared: CustomizationSelection,
  units: UnitPicks,
  groups: ActiveGroup[],
): SplitLine[] {
  // Option positions of the unit's picks, group by group ([] for none).
  const rank = (unit: string[]) =>
    groups.flatMap((group) => {
      const ids = picksIn(unit, group);
      return [
        ...ids.map((id) => group.options.findIndex((o) => o.id === id)),
        -1,
      ];
    });
  const byKey = new Map<string, { unit: string[]; quantity: number }>();
  for (const unit of units) {
    const key = groups
      .map((group) => picksIn(unit, group).join(","))
      .join("|");
    const entry = byKey.get(key);
    if (entry) entry.quantity += 1;
    else byKey.set(key, { unit, quantity: 1 });
  }
  return [...byKey.values()]
    .sort((a, b) => {
      const ra = rank(a.unit);
      const rb = rank(b.unit);
      for (let i = 0; i < Math.min(ra.length, rb.length); i += 1)
        if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return ra.length - rb.length;
    })
    .map(({ unit, quantity }) => ({
      quantity,
      selection: {
        ...shared,
        modifierIds: [
          ...shared.modifierIds,
          ...groups.flatMap((group) => picksIn(unit, group)),
        ],
      },
    }));
}

/**
 * What still blocks adding a split line: a unit without its required pick,
 * then the shared groups (checked on the first combination, since all share
 * them).
 */
export function getSplitSelectionProblem(
  product: Product | null | undefined,
  shared: CustomizationSelection,
  units: UnitPicks,
  groups: ActiveGroup[],
  variantId: VariantId,
):
  | { kind: "units"; groupName: string; missing: number }
  | { kind: "shared"; groupName: string; min: number }
  | null {
  const split = getSplitProblem(units, groups);
  if (split) return { kind: "units", ...split };
  const [first] = buildSplitLines(shared, units, groups);
  const problem = first
    ? getSelectionProblem(product, first.selection, variantId)
    : null;
  return problem ? { kind: "shared", ...problem } : null;
}
