export interface CreateInventoryPurchaseDto {
  items: {
    inventoryItemId: string;
    quantity: number;
    /** What was paid for the line; owners and admins only. */
    totalCost?: number;
  }[];
  note?: string;
  idempotencyKey?: string;
}
