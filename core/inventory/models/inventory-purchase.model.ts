import type { InventoryItem } from "./inventory-item.model";

export interface InventoryPurchaseItem {
  id: string;
  /** Amount received, in the inventory item's own unit. */
  quantity: number;
  inventoryItem: InventoryItem;
  /** What was paid for the line. Only sent to owners and admins. */
  totalCost?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryPurchase {
  id: string;
  note: string | null;
  createdAt: string;
  updatedAt?: string;
  createdBy?: {
    id: string;
    username?: string;
    person?: { firstName?: string; lastName?: string } | null;
  } | null;
  /** Only present on the detail endpoint. */
  items?: InventoryPurchaseItem[];
  /** Only present on the list endpoint. */
  itemsCount?: number;
  /**
   * Sum of the priced lines (null when none has a price). Only sent to
   * owners and admins.
   */
  totalCost?: number | null;
  /** List endpoint only: the first few lines, by item name. */
  previewItems?: InventoryPurchasePreviewItem[];
}

/** A purchase line as the list endpoint sends it, for the history card. */
export interface InventoryPurchasePreviewItem {
  id: string;
  quantity: number;
  inventoryItem: Pick<InventoryItem, "id" | "name" | "unit">;
}

export function getPurchaseCreatorName(
  purchase: InventoryPurchase,
): string | null {
  const person = purchase.createdBy?.person;
  const fullName = [person?.firstName, person?.lastName]
    .filter(Boolean)
    .join(" ");
  return fullName || purchase.createdBy?.username || null;
}
