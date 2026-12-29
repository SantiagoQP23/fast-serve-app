import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner-native";
import { queryClient } from "@/app/_layout";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import type { InventoryItem } from "@/core/inventory/models/inventory-item.model";
import type { ProductOptionInventoryItem } from "@/core/inventory/models/inventory-recipe.model";
import { InventoryService } from "../services/inventory.service";
import type { CreateInventoryItemDto } from "../interfaces/dto/create-inventory-item.dto";
import type { UpdateInventoryItemDto } from "../interfaces/dto/update-inventory-item.dto";
import type { AdjustInventoryDto } from "../interfaces/dto/adjust-inventory.dto";
import type { LinkProductOptionsDto } from "../interfaces/dto/link-product-option.dto";
import { getErrorMessage } from "@/core/api/get-error-message";
import {
  requestSync,
  SELF_CHECK_DELAY_MS,
} from "@/presentation/sync/request-sync";
import { invalidateCosts } from "./useInventoryCosts";

export const inventoryItemsQueryKey = ["inventory-items"];

// Pickers (recipe lines) and the stock summary need the whole catalog, not
// just one page — restaurant inventories are small enough that fetching
// them in one shot is cheaper than reconciling a paginated subset.
const ALL_ITEMS_LIMIT = 1000;

export const useInventoryItems = () => {
  const { t } = useTranslation("inventory");

  const itemsQuery = useQuery({
    queryKey: [...inventoryItemsQueryKey, "all"],
    queryFn: () => InventoryService.getAll({ limit: ALL_ITEMS_LIMIT }),
  });

  // The menu's copy of the products changes too: check it got there.
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: inventoryItemsQueryKey });
    requestSync(SELF_CHECK_DELAY_MS);
  };

  const createItem = useMutation<
    InventoryItem,
    Error,
    CreateInventoryItemDto & { silent?: boolean }
  >({
    mutationFn: ({ silent, ...data }) => InventoryService.create(data),
    onSuccess: () => {
      invalidate();
    },
    onError: (error, variables) => {
      if (!variables.silent)
        toast.error(getErrorMessage(error, { fallback: t("createError") }));
    },
  });

  const updateItem = useMutation<InventoryItem, Error, UpdateInventoryItemDto>({
    mutationFn: (data) => InventoryService.update(data),
    onSuccess: () => {
      invalidate();
      // A new unit clears the insumo's cost on the server
      invalidateCosts();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("updateError") }));
    },
  });

  const deleteItem = useMutation<void, Error, string>({
    mutationFn: (id) => InventoryService.remove(id),
    onSuccess: () => {
      toast.success(t("deleteSuccess"));
      invalidate();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("deleteError") }));
    },
  });

  const bulkDeleteItems = useMutation<void, Error, string[]>({
    mutationFn: (ids) => InventoryService.bulkRemove(ids),
    onSuccess: () => {
      toast.success(t("bulkDeleteSuccess"));
      invalidate();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("bulkDeleteError") }));
    },
  });

  const bulkMoveItemsToCategory = useMutation<
    void,
    Error,
    { ids: string[]; categoryId: string | null }
  >({
    mutationFn: ({ ids, categoryId }) =>
      InventoryService.bulkMoveCategory(ids, categoryId),
    onSuccess: () => {
      toast.success(t("bulkMoveSuccess"));
      invalidate();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("bulkMoveError") }));
    },
  });

  const linkProductOptions = useMutation<
    ProductOptionInventoryItem[],
    Error,
    { itemId: string; data: LinkProductOptionsDto }
  >({
    mutationFn: ({ itemId, data }) =>
      InventoryService.linkProductOptions(itemId, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["inventory-items", variables.itemId],
      });
      requestSync(SELF_CHECK_DELAY_MS);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("linkProductError") }));
    },
  });

  const adjustStock = useMutation<void, Error, AdjustInventoryDto>({
    mutationFn: async (data) => {
      await InventoryService.adjust(data);
    },
    onSuccess: (_data, variables) => {
      invalidate();
      queryClient.invalidateQueries({
        queryKey: ["inventory-movements", variables.inventoryItemId],
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("adjustError") }));
    },
  });

  return {
    itemsQuery,
    items: itemsQuery.data?.items ?? [],
    createItem,
    updateItem,
    deleteItem,
    bulkDeleteItems,
    bulkMoveItemsToCategory,
    linkProductOptions,
    adjustStock,
  };
};
