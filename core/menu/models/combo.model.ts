import { generateIdempotencyKey } from "@/helpers/idempotency";
import { ProductStatus, isComboProduct, type Product } from "./product.model";
import {
  getProductOptionAvailableQuantity,
  type ProductOption,
} from "./product-optionl.model";
import {
  buildModifierRows,
  customizationKey,
  getDefaultSelection,
  getModifiersTotal,
  getSelectionProblem,
  hasCustomization,
  toCustomizationPayload,
  type CustomizationSelection,
  type LineCustomizationPayload,
  type OrderDetailModifier,
  type SelectionProblem,
} from "./customization.model";

/**
 * Combos (plans/combos.md): a product made of other products. Each part
 * gives a number of units: one product is a fixed part ("2 × Arroz
 * marinero"), several are a choice ("Elige 3 · Cócteles", mixing allowed).
 * The price math mirrors the backend's OrderDetailsService.buildCombo.
 */

export interface ComboPartItem {
  id: string;
  productId: string;
  /** The variant the part gives. */
  productOptionId: number;
  /** Added to the combo price per unit of this product. Zero or more. */
  priceDelta: number;
  isDefault: boolean;
  order: number;
}

export interface ComboPart {
  id: string;
  /** "Cócteles"; empty for a fixed part. */
  name: string;
  /** Units of the part in one combo. */
  quantity: number;
  order: number;
  items: ComboPartItem[];
}

/** One product picked for one combo, as the cart keeps it. */
export interface ComboPick {
  /** Id of the product's own order line, set when it's sent. */
  id?: string;
  partId: string;
  productOptionId: number;
  /** Units of the product in one combo. */
  quantity: number;
  /** The product's own options (Sabor, Sin hielo…). */
  customization?: CustomizationSelection;
  modifiers?: OrderDetailModifier[];
  description?: string;
}

/** A pick as the server takes it inside `combo`. */
export interface ComboPickPayload {
  id?: string;
  partId: string;
  productOptionId: number;
  quantity: number;
  customization?: LineCustomizationPayload;
  description?: string;
}

export interface ComboLinePayload {
  picks: ComboPickPayload[];
}

/** Units picked in each part of one combo: part id → variant id → units. */
export type ComboCounts = Record<string, Record<number, number>>;

/** Customization of each picked product: pickKey → selection. */
export type ComboSelections = Record<string, CustomizationSelection>;

export const pickKey = (partId: string, productOptionId: number) =>
  `${partId}:${productOptionId}`;

const round2 = (value: number) => Math.round(value * 100) / 100;

const byOrder = <T extends { order: number }>(a: T, b: T) =>
  (a.order ?? 0) - (b.order ?? 0);

/** The combo's parts in order, each with its items in order. */
export const getComboParts = (
  product: Pick<Product, "comboParts"> | null | undefined,
): ComboPart[] =>
  [...(product?.comboParts ?? [])].sort(byOrder).map((part) => ({
    ...part,
    quantity: Number(part.quantity),
    items: [...(part.items ?? [])].sort(byOrder).map((item) => ({
      ...item,
      priceDelta: Number(item.priceDelta ?? 0),
    })),
  }));

/** One product: nothing to choose. */
export const isFixedPart = (part: ComboPart) => part.items.length === 1;

/** "Mojito" or "Mojito Fresa", like the server's frozen copy. */
export const comboItemLabel = (product: Product, option?: ProductOption) =>
  product.hasVariants && option
    ? `${product.name} ${option.name}`
    : product.name;

export interface ResolvedComboItem {
  item: ComboPartItem;
  product: Product;
  option: ProductOption;
  label: string;
  /** Can be ordered now (active, available, stock when it's enforced). */
  available: boolean;
}

export const isComboOptionAvailable = (
  product: Product,
  option: ProductOption,
  blocksWithoutStock: boolean,
): boolean => {
  if (product.isActive === false || !option.isActive) return false;
  if (product.status && product.status !== ProductStatus.AVAILABLE)
    return false;
  if (!blocksWithoutStock) return true;
  const left = getProductOptionAvailableQuantity(option);
  return left === null || left > 0;
};

/** The part's items with their product and variant from the menu. */
export const resolveComboItems = (
  part: ComboPart,
  products: Product[],
  blocksWithoutStock = false,
): ResolvedComboItem[] =>
  part.items.flatMap((item) => {
    const product = products.find((p) => p.id === item.productId);
    const option = product?.options?.find((o) => o.id === item.productOptionId);
    if (!product || !option) return [];
    return [
      {
        item,
        product,
        option,
        label: comboItemLabel(product, option),
        available: isComboOptionAvailable(product, option, blocksWithoutStock),
      },
    ];
  });

/** Units picked in a part. */
export const countPicked = (counts: ComboCounts, partId: string) =>
  Object.values(counts[partId] ?? {}).reduce((sum, units) => sum + units, 0);

/**
 * What a new combo starts with: fixed parts filled, and each choice part
 * filled with its default product (or its only available one).
 */
export const getDefaultComboCounts = (
  parts: ComboPart[],
  products: Product[],
  blocksWithoutStock: boolean,
): ComboCounts => {
  const counts: ComboCounts = {};
  for (const part of parts) {
    const items = resolveComboItems(part, products, blocksWithoutStock);
    if (isFixedPart(part)) {
      if (items[0]) counts[part.id] = { [items[0].option.id]: part.quantity };
      continue;
    }
    const available = items.filter((entry) => entry.available);
    const start =
      available.find((entry) => entry.item.isDefault) ??
      (available.length === 1 ? available[0] : undefined);
    counts[part.id] = start ? { [start.option.id]: part.quantity } : {};
  }
  return counts;
};

/** Counts that stand for a cart line's picks (to edit it again). */
export const countsFromPicks = (picks: ComboPick[]): ComboCounts => {
  const counts: ComboCounts = {};
  for (const pick of picks) {
    counts[pick.partId] = counts[pick.partId] ?? {};
    counts[pick.partId][pick.productOptionId] =
      (counts[pick.partId][pick.productOptionId] ?? 0) + pick.quantity;
  }
  return counts;
};

export const selectionsFromPicks = (picks: ComboPick[]): ComboSelections =>
  Object.fromEntries(
    picks
      .filter((pick) => pick.customization)
      .map((pick) => [
        pickKey(pick.partId, pick.productOptionId),
        pick.customization as CustomizationSelection,
      ]),
  );

export interface ComboPartProblem {
  part: ComboPart;
  picked: number;
}

/** First part whose units aren't all picked, if any. */
export const getComboPartProblem = (
  parts: ComboPart[],
  counts: ComboCounts,
): ComboPartProblem | null => {
  for (const part of parts) {
    const picked = countPicked(counts, part.id);
    if (picked !== part.quantity) return { part, picked };
  }
  return null;
};

/**
 * The picks the counters stand for, in part and item order, each with the
 * product's own options (the waiter's, else the product's defaults).
 */
export const buildComboPicks = (
  parts: ComboPart[],
  counts: ComboCounts,
  selections: ComboSelections,
  products: Product[],
  blocksWithoutStock: boolean,
): ComboPick[] =>
  parts.flatMap((part) =>
    resolveComboItems(part, products).flatMap(({ product, option }) => {
      const quantity = counts[part.id]?.[option.id] ?? 0;
      if (quantity <= 0) return [];
      if (!hasCustomization(product))
        return [{ partId: part.id, productOptionId: option.id, quantity }];
      const selection =
        selections[pickKey(part.id, option.id)] ??
        getDefaultSelection(product, option.id, blocksWithoutStock);
      return [
        {
          partId: part.id,
          productOptionId: option.id,
          quantity,
          customization: selection,
          modifiers: buildModifierRows(product, selection, option.id),
        },
      ];
    }),
  );

/** A picked product whose required group isn't answered, if any. */
export const getComboPickProblem = (
  picks: ComboPick[],
  products: Product[],
): { pick: ComboPick; product: Product; problem: SelectionProblem } | null => {
  for (const pick of picks) {
    if (!pick.customization) continue;
    const product = products.find((p) =>
      p.options?.some((o) => o.id === pick.productOptionId),
    );
    if (!product) continue;
    const problem = getSelectionProblem(
      product,
      pick.customization,
      pick.productOptionId,
    );
    if (problem) return { pick, product, problem };
  }
  return null;
};

const findItem = (parts: ComboPart[], pick: ComboPick) =>
  parts
    .find((part) => part.id === pick.partId)
    ?.items.find((item) => item.productOptionId === pick.productOptionId);

/**
 * Price of one combo: its own price, plus each pick's upcharge and the paid
 * extras of the product itself (removals never lower it).
 */
export const calculateComboPrice = (
  basePrice: number,
  parts: ComboPart[],
  picks: ComboPick[],
): number =>
  round2(
    picks.reduce(
      (total, pick) =>
        total +
        pick.quantity *
          (Number(findItem(parts, pick)?.priceDelta ?? 0) +
            Math.max(getModifiersTotal(pick.modifiers), 0)),
      Number(basePrice),
    ),
  );

/** The frozen COMBO_ITEM rows of the combo's own line. */
export const buildComboRows = (
  parts: ComboPart[],
  picks: ComboPick[],
  products: Product[],
): OrderDetailModifier[] =>
  picks.map((pick, index) => {
    const part = parts.find((p) => p.id === pick.partId);
    const item = findItem(parts, pick);
    const product = products.find((p) =>
      p.options?.some((o) => o.id === pick.productOptionId),
    );
    const option = product?.options?.find((o) => o.id === pick.productOptionId);
    return {
      kind: "COMBO_ITEM",
      groupName: part?.name ? part.name : null,
      name: product ? comboItemLabel(product, option).slice(0, 60) : "",
      quantity: pick.quantity,
      priceDelta: Number(item?.priceDelta ?? 0),
      order: index,
      groupId: part?.id ?? null,
      modifierId: item?.id ?? null,
      componentId: null,
      inventoryItemId: null,
    };
  });

/** `combo` as the server takes it. */
export const toComboPayload = (
  combo: { picks: ComboPick[] } | undefined,
): ComboLinePayload | undefined =>
  combo
    ? {
        picks: combo.picks.map((pick) => ({
          ...(pick.id && { id: pick.id }),
          partId: pick.partId,
          productOptionId: pick.productOptionId,
          quantity: pick.quantity,
          ...(pick.customization && {
            customization: toCustomizationPayload(
              pick.customization,
              pick.modifiers,
              false,
            ),
          }),
          ...(pick.description && { description: pick.description }),
        })),
      }
    : undefined;

/**
 * The line with an id on each pick, so the phone and the server name the
 * products' order lines the same (offline copies, retries).
 */
export const withComboPickIds = <T extends { combo?: ComboLinePayload }>(
  item: T,
): T =>
  item.combo
    ? {
        ...item,
        combo: {
          picks: item.combo.picks.map((pick) => ({
            ...pick,
            id: pick.id ?? generateIdempotencyKey(),
          })),
        },
      }
    : item;

/** Comparable form of a cart line's picks: same key, same combo. */
export const comboLineKey = (
  combo: { picks: ComboPick[] } | undefined,
): string =>
  (combo?.picks ?? [])
    .map(
      (pick) =>
        `${pick.partId}:${pick.productOptionId}:${pick.quantity}:` +
        `${customizationKey(pick.modifiers)}:${(pick.description ?? "").trim()}`,
    )
    .sort()
    .join("|");

/**
 * Every part can be filled with products that can be ordered now; the menu
 * shows the combo as sold out otherwise (decision 12).
 */
export const isComboAvailable = (
  product: Product,
  products: Product[],
  blocksWithoutStock: boolean,
): boolean => {
  const parts = getComboParts(product);
  if (!parts.length) return false;
  return parts.every((part) =>
    resolveComboItems(part, products, blocksWithoutStock).some(
      (entry) => entry.available,
    ),
  );
};

/**
 * The picks one tap adds: every part filled by its defaults and no product
 * left with a required group to answer. Null when the combo screen is
 * needed (decision 11).
 */
export const getQuickComboPicks = (
  product: Product,
  products: Product[],
  blocksWithoutStock: boolean,
): ComboPick[] | null => {
  if (!isComboProduct(product)) return null;
  const parts = getComboParts(product);
  if (!parts.length) return null;
  const counts = getDefaultComboCounts(parts, products, blocksWithoutStock);
  if (getComboPartProblem(parts, counts)) return null;
  // A fixed product that can't be ordered now needs the screen to say so.
  const allAvailable = parts.every((part) =>
    resolveComboItems(part, products, blocksWithoutStock).every(
      (entry) => !(counts[part.id]?.[entry.option.id] ?? 0) || entry.available,
    ),
  );
  if (!allAvailable) return null;
  const picks = buildComboPicks(
    parts,
    counts,
    {},
    products,
    blocksWithoutStock,
  );
  if (getComboPickProblem(picks, products)) return null;
  return picks;
};

/**
 * What the combo's products cost on their own: each part at its default
 * product (or first one) plus upcharges ("Por separado").
 */
export const getComboRegularPrice = (
  parts: ComboPart[],
  products: Product[],
): number =>
  round2(
    parts.reduce((total, part) => {
      const items = resolveComboItems(part, products);
      const entry = items.find((e) => e.item.isDefault) ?? items[0];
      return entry
        ? total + part.quantity * Number(entry.option.price ?? 0)
        : total;
    }, 0),
  );
