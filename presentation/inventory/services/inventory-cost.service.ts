import { restaurantApi } from "@/core/api/restaurantApi";
import type {
  InventoryItemCost,
  InventoryItemCostDetail,
  ProductCost,
} from "@/core/inventory/models/inventory-cost.model";

/** Owner/admin endpoints for supply and dish costs (plans/costo-platos.md). */
export class InventoryCostService {
  static async getItemCosts(): Promise<InventoryItemCost[]> {
    const resp =
      await restaurantApi.get<InventoryItemCost[]>("/inventory/costs");
    return resp.data;
  }

  static async getItemCost(itemId: string): Promise<InventoryItemCostDetail> {
    const resp = await restaurantApi.get<InventoryItemCostDetail>(
      `/inventory/items/${itemId}/cost`,
    );
    return resp.data;
  }

  /** `null` clears the cost. */
  static async setItemCost(
    itemId: string,
    unitCost: number | null,
  ): Promise<InventoryItemCostDetail> {
    const resp = await restaurantApi.patch<InventoryItemCostDetail>(
      `/inventory/items/${itemId}/cost`,
      { unitCost },
    );
    return resp.data;
  }

  static async getProductCosts(): Promise<ProductCost[]> {
    const resp = await restaurantApi.get<ProductCost[]>(
      "/inventory/product-costs",
    );
    return resp.data;
  }
}
