import { ProductOption } from "@/core/menu/models/product-optionl.model";
import { Product } from "@/core/menu/models/product.model";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import type { ComboPick } from "@/core/menu/models/combo.model";
import type {
  CustomizationSelection,
  OrderDetailModifier,
} from "@/core/menu/models/customization.model";

export interface NewOrderDetail {
  id?: string;
  quantity: number;
  product: Product;
  description?: string;
  price?: number;
  tagIds?: string[];
  productOption: ProductOption;
  typeOrderDetail: OrderType;
  /** What was picked; absent for products without customization. */
  customization?: CustomizationSelection;
  /** Frozen rows for the selection (shown, printed, sent offline). */
  modifiers?: OrderDetailModifier[];
  /** `price` was typed by hand: the server keeps it. */
  customPrice?: boolean;
  /** Combos: the products picked for one combo (plans/combos.md). */
  combo?: { picks: ComboPick[] };
}
