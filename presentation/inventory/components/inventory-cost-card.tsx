import { useEffect, useRef, useState } from "react";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import Button from "@/presentation/theme/components/button";
import TextInput from "@/presentation/theme/components/text-input";
import Skeleton from "@/presentation/theme/components/skeleton";
import {
  DetailCard,
  DetailCardRow,
  DetailSectionTitle,
} from "@/presentation/theme/components/detail-card";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency, formatDate } from "@/core/i18n/utils";
import { formatUnitCost } from "@/core/inventory/models/inventory-cost.model";
import type { InventoryItem } from "@/core/inventory/models/inventory-item.model";
import {
  useCanSeeCosts,
  useItemCost,
  useSetItemCost,
} from "@/presentation/inventory/hooks/useInventoryCosts";

/** Digits and one decimal separator, "," read as "." */
export const sanitizeMoney = (text: string) => {
  const clean = text.replace(",", ".").replace(/[^0-9.]/g, "");
  const [whole, ...rest] = clean.split(".");
  return rest.length ? `${whole}.${rest.join("")}` : whole;
};

/**
 * "Costo" on an insumo (plans/costo-platos.md decision 17): its cost per
 * unit and the last purchase that set it. Owners and admins only; renders
 * nothing for other roles.
 */
export function InventoryCostCard({ item }: { item: InventoryItem }) {
  const { t } = useTranslation("inventory");
  const canSeeCosts = useCanSeeCosts();
  const costQuery = useItemCost(canSeeCosts ? item.id : undefined);
  const sheetRef = useRef<BottomSheetMethods>(null);

  if (!canSeeCosts) return null;

  const detail = costQuery.data;
  const unitName = t(`units.${item.unit}`, { count: 1 });
  const lastPurchase = detail?.lastPurchase;

  return (
    <ThemedView style={tw`gap-3 mt-4`}>
      <DetailSectionTitle title={t("costs.title")} />
      <DetailCard style={tw`py-2`}>
        {costQuery.isLoading ? (
          <Skeleton style={tw`h-10 my-2`} />
        ) : (
          <DetailCardRow
            label={t("costs.perUnit", { unit: unitName })}
            trailing={
              <Button
                label={
                  detail?.unitCost != null ? t("costs.change") : t("costs.add")
                }
                variant="text"
                size="extra-small"
                style={tw`-mr-3`}
                onPress={() => sheetRef.current?.present()}
              />
            }
          >
            <ThemedText
              style={[
                { fontFamily: typography.semibold },
                { fontVariant: ["tabular-nums"] },
              ]}
            >
              {detail?.unitCost != null
                ? formatUnitCost(detail.unitCost)
                : t("costs.none")}
            </ThemedText>
          </DetailCardRow>
        )}
        {lastPurchase && (
          <ThemedText type="small" style={tw`text-gray-500 pb-3`}>
            {t("costs.lastPurchase", {
              total: formatCurrency(lastPurchase.totalCost),
              quantity: lastPurchase.quantity,
              unit: t(`units.${item.unit}`, { count: lastPurchase.quantity }),
              date: formatDate(lastPurchase.date),
            })}
            {detail?.unitCostSource === "MANUAL"
              ? ` · ${t("costs.typedByHand")}`
              : ""}
          </ThemedText>
        )}
      </DetailCard>

      <InventoryCostSheet
        sheetRef={sheetRef}
        item={item}
        unitCost={detail?.unitCost ?? null}
      />
    </ThemedView>
  );
}

/** Types an insumo's cost per unit by hand, or clears it. */
function InventoryCostSheet({
  sheetRef,
  item,
  unitCost,
}: {
  sheetRef: React.RefObject<BottomSheetMethods | null>;
  item: InventoryItem;
  unitCost: number | null;
}) {
  const { t } = useTranslation("inventory");
  const setItemCost = useSetItemCost();
  const [value, setValue] = useState("");
  const unitName = t(`units.${item.unit}`, { count: 1 });

  useEffect(() => {
    setValue(unitCost != null ? String(unitCost) : "");
  }, [unitCost]);

  const parsed = value.trim() === "" ? null : Number(value);
  const valid = parsed === null || (Number.isFinite(parsed) && parsed >= 0);

  const save = (next: number | null) =>
    setItemCost.mutate(
      { itemId: item.id, unitCost: next },
      { onSuccess: () => sheetRef.current?.dismiss() },
    );

  return (
    <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
      <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
        <ThemedView style={tw`gap-1`}>
          <ThemedText type="h3">{item.name}</ThemedText>
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("costs.sheetHint", { unit: unitName })}
          </ThemedText>
        </ThemedView>
        <TextInput
          bottomSheet
          variant="outlined"
          label={t("costs.perUnit", { unit: unitName })}
          value={value}
          onChangeText={(text) => setValue(sanitizeMoney(text))}
          inputMode="decimal"
          placeholder="0.00"
          icon="banknote"
          error={valid ? undefined : t("costs.invalid")}
        />
        <ThemedView style={tw`flex-row gap-2`}>
          {unitCost != null && (
            <Button
              label={t("costs.clear")}
              variant="text"
              style={tw`flex-1`}
              disabled={setItemCost.isPending}
              onPress={() => save(null)}
            />
          )}
          <Button
            label={t("save")}
            style={tw`flex-1`}
            loading={setItemCost.isPending}
            disabled={!valid || parsed === null || setItemCost.isPending}
            onPress={() => save(parsed)}
          />
        </ThemedView>
      </BottomSheetView>
    </ThemedBottomSheetModal>
  );
}
