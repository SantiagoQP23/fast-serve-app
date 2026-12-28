import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import Button from "@/presentation/theme/components/button";
import Counter from "@/presentation/theme/components/counter";
import TextInput from "@/presentation/theme/components/text-input";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import {
  InventoryUnit,
  type InventoryItem,
} from "@/core/inventory/models/inventory-item.model";
import {
  formatUnitCost,
  unitCostOf,
} from "@/core/inventory/models/inventory-cost.model";
import { useCanSeeCosts } from "@/presentation/inventory/hooks/useInventoryCosts";
import { sanitizeMoney } from "./inventory-cost-card";

export interface PurchaseQuantityTarget {
  item: InventoryItem;
  /** Quantity the counter starts at (0 when adding a new line). */
  quantity: number;
  /** Stock the item would have without this line — the preview adds to it. */
  baseStock: number;
  /** What was paid for the line, when known (owners and admins). */
  totalCost?: number | null;
}

interface PurchaseQuantityModalProps {
  target: PurchaseQuantityTarget | null;
  loading?: boolean;
  /**
   * `totalCost` is what was paid for the line: null when left empty,
   * undefined for roles that don't see prices (keep whatever is there).
   */
  onConfirm: (
    quantity: number,
    totalCost?: number | null,
  ) => void | Promise<void>;
  onClose: () => void;
}

/** Bottom sheet to pick how much of an item was received. */
export default function PurchaseQuantityModal({
  target,
  loading = false,
  onConfirm,
  onClose,
}: PurchaseQuantityModalProps) {
  const bottomSheetRef = useRef<BottomSheetMethods>(null);
  const visible = !!target;

  useEffect(() => {
    if (visible) {
      bottomSheetRef.current?.present();
    } else {
      bottomSheetRef.current?.dismiss();
    }
  }, [visible]);

  return (
    <ThemedBottomSheetModal
      ref={bottomSheetRef}
      enablePanDownToClose
      onDismiss={onClose}
    >
      <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
        {target && (
          <PurchaseQuantityForm
            key={target.item.id}
            target={target}
            loading={loading}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        )}
      </BottomSheetView>
    </ThemedBottomSheetModal>
  );
}

function PurchaseQuantityForm({
  target,
  loading,
  onConfirm,
  onClose,
}: Required<Omit<PurchaseQuantityModalProps, "target">> & {
  target: PurchaseQuantityTarget;
}) {
  const { t } = useTranslation("inventory");
  const { item, baseStock } = target;
  const canSeeCosts = useCanSeeCosts();
  const [quantity, setQuantity] = useState(target.quantity);
  const [total, setTotal] = useState(
    target.totalCost != null ? String(target.totalCost) : "",
  );
  const totalCost = total.trim() === "" ? null : Number(total);
  const totalValid =
    totalCost === null || (Number.isFinite(totalCost) && totalCost >= 0);
  const perUnit =
    totalCost !== null && totalValid ? unitCostOf(totalCost, quantity) : null;
  const step = item.unit === InventoryUnit.UNIT ? 1 : 0.1;
  const unitFor = (count: number) => t(`units.${item.unit}`, { count });
  const newStock = Number((baseStock + quantity).toFixed(3));

  return (
    <>
      <View style={tw`gap-1`}>
        <ThemedText type="h3" style={{ fontFamily: typography.medium }}>
          {item.name}
        </ThemedText>
        <ThemedText type="body2" style={tw`text-gray-500`}>
          {t("purchases.quantityReceived")}
        </ThemedText>
      </View>

      <View style={tw`gap-2`}>
        <Counter
          value={quantity}
          onChangeValue={setQuantity}
          step={step}
          min={0}
          unit={unitFor(quantity)}
        />
        <ThemedText type="body2" style={tw`text-gray-500 text-center`}>
          {/* Buying an unlimited insumo records the cost only */}
          {item.isUnlimited
            ? t("purchases.unlimitedNoStock")
            : t("purchases.stockChange", {
                before: Number(baseStock.toFixed(3)),
                after: newStock,
                unit: unitFor(newStock),
              })}
        </ThemedText>
      </View>

      {/* Optional, and only for owners and admins (plans/costo-platos.md) */}
      {canSeeCosts && (
        <View style={tw`gap-1`}>
          <TextInput
            bottomSheet
            variant="outlined"
            label={t("purchases.totalPaid")}
            value={total}
            onChangeText={(text) => setTotal(sanitizeMoney(text))}
            inputMode="decimal"
            placeholder={t("purchases.totalPaidPlaceholder")}
            icon="banknote"
            error={totalValid ? undefined : t("costs.invalid")}
          />
          {perUnit !== null && (
            <ThemedText type="body2" style={tw`text-gray-500 ml-2`}>
              {t("costs.perUnitValue", {
                cost: formatUnitCost(perUnit),
                unit: t(`units.${item.unit}`, { count: 1 }),
              })}
            </ThemedText>
          )}
        </View>
      )}

      <View style={tw`flex-row justify-center gap-2`}>
        <Button
          label={t("cancel")}
          onPress={onClose}
          variant="text"
          disabled={loading}
          style={tw`flex-1`}
        />
        <Button
          label={t("confirm")}
          onPress={() =>
            onConfirm(quantity, canSeeCosts ? totalCost : undefined)
          }
          loading={loading}
          disabled={quantity <= 0 || !totalValid}
          style={tw`flex-1`}
        />
      </View>
    </>
  );
}
