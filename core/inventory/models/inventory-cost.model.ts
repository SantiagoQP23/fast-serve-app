import { formatCurrency } from "@/core/i18n/utils";

/**
 * Supply and dish costs (plans/costo-platos.md). Only owners and admins
 * get them from the server.
 */
export type InventoryCostSource = "MANUAL" | "PURCHASE";

export interface InventoryItemCost {
  inventoryItemId: string;
  /** Cost of one unit (kg, litro, unidad...) in the restaurant's currency. */
  unitCost: number | null;
  unitCostUpdatedAt: string | null;
  unitCostSource: InventoryCostSource | null;
}

export interface InventoryItemCostDetail extends InventoryItemCost {
  name: string;
  unit: string;
  /** The newest purchase line with a price ("Última compra"). */
  lastPurchase: {
    purchaseId: string;
    quantity: number;
    totalCost: number;
    date: string;
  } | null;
}

export interface VariantCost {
  productOptionId: number;
  name: string;
  price: number;
  isActive: boolean;
  /** Partial while `missingCostCount` > 0; the cheapest picks for a combo. */
  cost: number;
  /** Combos only: the most expensive picks. */
  costMax: number | null;
  missingCostCount: number;
  hasRecipe: boolean;
}

export interface ProductCost {
  productId: string;
  productName: string;
  categoryName: string | null;
  type: "PRODUCT" | "COMBO";
  isActive: boolean;
  variants: VariantCost[];
}

/** Above this share of the price a dish is "Costo alto" (decision 15). */
export const HIGH_COST_PERCENT = 35;

/**
 * "$1.20", and up to 4 decimals below 1 so a cost per gram still reads
 * ("$0.0012").
 */
export const formatUnitCost = (value: number): string => {
  if (Math.abs(value) >= 1 || value === 0) return formatCurrency(value);
  const fixed = Number(value.toFixed(4)).toString();
  const decimals = fixed.split(".")[1] ?? "";
  return decimals.length <= 2 ? formatCurrency(value) : `$${fixed}`;
};

/** Share of the price the cost takes, rounded; null without a price. */
export const costPercent = (cost: number, price: number): number | null =>
  price > 0 ? Math.round((cost / price) * 100) : null;

export const isHighCost = (cost: number, price: number) => {
  const percent = costPercent(cost, price);
  return percent !== null && percent > HIGH_COST_PERCENT;
};

/** Money keeps cents. */
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Per-unit cost a purchase line implies ("$30 por 25 kg" → 1.2). */
export const unitCostOf = (totalCost: number, quantity: number) =>
  quantity > 0 ? Math.round((totalCost / quantity) * 10000) / 10000 : null;

/**
 * Cost of one variant from its ingredients and the insumo costs. Same rules
 * as the server: unlimited insumos count only with an amount and a cost,
 * insumos with an amount but no cost are missing.
 */
export function recipeCost(
  lines: {
    inventoryItemId: string;
    isUnlimited?: boolean;
    quantity: number | null;
  }[],
  costs: Map<string, number | null>,
): { cost: number; missingCostCount: number } {
  let cost = 0;
  let missingCostCount = 0;
  for (const line of lines) {
    if (line.quantity === null || !Number.isFinite(line.quantity)) continue;
    const unitCost = costs.get(line.inventoryItemId);
    if (unitCost === null || unitCost === undefined) {
      if (!line.isUnlimited) missingCostCount++;
      continue;
    }
    cost += line.quantity * unitCost;
  }
  return { cost: roundMoney(cost), missingCostCount };
}
