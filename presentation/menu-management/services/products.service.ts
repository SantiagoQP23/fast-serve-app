import { restaurantApi } from "@/core/api/restaurantApi";
import type { Product } from "@/core/menu/models/product.model";
import type { CreateProductDto } from "../interfaces/dto/create-product.dto";
import type { UpdateProductDto } from "../interfaces/dto/update-product.dto";
import type { SaveComboPartDto } from "../interfaces/dto/create-product.dto";
import type { ComboPart } from "@/core/menu/models/combo.model";

export class ProductsService {
  static async create(data: CreateProductDto): Promise<Product> {
    const resp = await restaurantApi.post<Product>("/products", data);
    return resp.data;
  }

  static async update(data: UpdateProductDto): Promise<Product> {
    const { id, ...updateData } = data;
    const resp = await restaurantApi.patch<Product>(
      `/products/${id}`,
      updateData,
    );
    return resp.data;
  }

  static async remove(id: string): Promise<void> {
    await restaurantApi.delete(`/products/${id}`);
  }

  static async duplicate(id: string): Promise<Product> {
    const resp = await restaurantApi.post<Product>(`/products/${id}/duplicate`);
    return resp.data;
  }

  /** Replaces what the combo is made of (plans/combos.md). */
  static async saveCombo(
    productId: string,
    parts: SaveComboPartDto[],
  ): Promise<{ productId: string; parts: ComboPart[] }> {
    const resp = await restaurantApi.put<{
      productId: string;
      parts: ComboPart[];
    }>(`/products/${productId}/combo`, { parts });
    return resp.data;
  }

  static async setDefaultVariant(
    productId: string,
    variantId: number,
  ): Promise<Product> {
    const resp = await restaurantApi.patch<Product>(
      `/products/${productId}/default-variant`,
      { variantId },
    );
    return resp.data;
  }
}
