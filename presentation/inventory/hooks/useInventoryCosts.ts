import { useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner-native";
import { queryClient } from "@/app/_layout";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { getErrorMessage } from "@/core/api/get-error-message";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import type { InventoryItemCostDetail } from "@/core/inventory/models/inventory-cost.model";
import { InventoryCostService } from "../services/inventory-cost.service";

export const inventoryCostsQueryKey = ["inventory-costs"];

/** Only owners and admins see costs (plans/costo-platos.md decision 13). */
export const useCanSeeCosts = () => {
  const role = useAuthStore((state) => state.user?.role?.name);
  return isAdminLevelRole(role);
};

/** Every insumo's cost per unit, by id; empty for other roles. */
export const useItemCosts = () => {
  const canSeeCosts = useCanSeeCosts();
  const query = useQuery({
    queryKey: [...inventoryCostsQueryKey, "items"],
    queryFn: () => InventoryCostService.getItemCosts(),
    enabled: canSeeCosts,
  });
  const costs = useMemo(
    () =>
      new Map(
        (query.data ?? []).map((cost) => [cost.inventoryItemId, cost.unitCost]),
      ),
    [query.data],
  );
  return { canSeeCosts, costs, costsQuery: query, ready: !!query.data };
};

/** One insumo's cost with its last priced purchase. */
export const useItemCost = (itemId?: string) => {
  const canSeeCosts = useCanSeeCosts();
  return useQuery({
    queryKey: [...inventoryCostsQueryKey, "item", itemId],
    queryFn: () => InventoryCostService.getItemCost(itemId!),
    enabled: canSeeCosts && !!itemId,
  });
};

/** Purchases and unit changes move costs: refetch everything cost-related. */
export const invalidateCosts = () =>
  queryClient.invalidateQueries({ queryKey: inventoryCostsQueryKey });

export const useSetItemCost = () => {
  const { t } = useTranslation("inventory");
  return useMutation<
    InventoryItemCostDetail,
    Error,
    { itemId: string; unitCost: number | null }
  >({
    mutationFn: ({ itemId, unitCost }) =>
      InventoryCostService.setItemCost(itemId, unitCost),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        [...inventoryCostsQueryKey, "item", detail.inventoryItemId],
        detail,
      );
      invalidateCosts();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, { fallback: t("costs.saveError") }));
    },
  });
};

/** The "Costo de platos" list. */
export const useProductCosts = () => {
  const canSeeCosts = useCanSeeCosts();
  return useQuery({
    queryKey: [...inventoryCostsQueryKey, "products"],
    queryFn: () => InventoryCostService.getProductCosts(),
    enabled: canSeeCosts,
  });
};
