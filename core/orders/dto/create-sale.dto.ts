import type { LineCustomizationPayload } from "@/core/menu/models/customization.model";
import type { ComboLinePayload } from "@/core/menu/models/combo.model";
export interface CreateSaleDetailDto {
  productId: string;
  quantity: number;
  price: number;
  productOptionId: number;
  /** Picks and removals; the server checks them and sets the price. */
  customization?: LineCustomizationPayload;
  /** Combos: the products picked for one combo (plans/combos.md). */
  combo?: ComboLinePayload;
}

export interface CreateSaleDto {
  idempotencyKey?: string;
  details: CreateSaleDetailDto[];
}
