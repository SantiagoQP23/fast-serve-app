import type { ProductType } from "@/core/menu/models/product.model";

export interface CreateProductOptionDto {
  name: string;
  price: number;
  cost?: number;
  trackStock: boolean;
  quantity?: number;
  isDefault?: boolean;
}

export interface CreateProductDto {
  name: string;
  price: number;
  categoryId: string;
  description?: string;
  productionAreaId?: number;
  hasVariants?: boolean;
  quantity?: number;
  trackStock?: boolean;
  productOptions: CreateProductOptionDto[];
  /** COMBO: made of other products (plans/combos.md). */
  type?: ProductType;
  /** Combos: what they're made of. */
  comboParts?: SaveComboPartDto[];
}

export interface SaveComboPartDto {
  name: string;
  quantity: number;
  items: { productOptionId: number; priceDelta: number; isDefault: boolean }[];
}
