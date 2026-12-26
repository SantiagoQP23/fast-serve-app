import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "react-native";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { router, useFocusEffect } from "expo-router";

import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import {
  comboItemLabel,
  getComboRegularPrice,
  type ComboPart,
} from "@/core/menu/models/combo.model";
import type { Product } from "@/core/menu/models/product.model";
import { generateIdempotencyKey } from "@/helpers/idempotency";
import { useComboPickerStore } from "@/presentation/menu-management/store/useComboPickerStore";
import QuantityStepper from "@/presentation/orders/components/quantity-stepper";
import Button from "@/presentation/theme/components/button";
import Checkbox from "@/presentation/theme/components/checkbox";
import {
  DetailCard,
  DetailSectionTitle,
} from "@/presentation/theme/components/detail-card";
import Icon from "@/presentation/theme/components/icon";
import IconButton from "@/presentation/theme/components/icon-button";
import TextInput from "@/presentation/theme/components/text-input";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";

/** One product of a part while it's being edited. */
export interface ComboDraftItem {
  productId: string;
  productOptionId: number;
  priceDelta: number;
  isDefault: boolean;
}

/** One part while it's being edited; `choice` parts ask the waiter. */
export interface ComboDraftPart {
  key: string;
  choice: boolean;
  name: string;
  quantity: number;
  items: ComboDraftItem[];
}

/** The parts a saved combo has, ready to edit. */
export const draftFromParts = (parts: ComboPart[]): ComboDraftPart[] =>
  parts.map((part) => ({
    key: part.id,
    choice: part.items.length > 1 || !!part.name,
    name: part.name ?? "",
    quantity: Number(part.quantity),
    items: part.items.map((item) => ({
      productId: item.productId,
      productOptionId: item.productOptionId,
      priceDelta: Number(item.priceDelta ?? 0),
      isDefault: !!item.isDefault,
    })),
  }));

/** `parts` as PUT /products/:id/combo and POST /products take them. */
export const toSaveComboParts = (parts: ComboDraftPart[]) =>
  parts.map((part) => ({
    name: part.choice ? part.name.trim() : "",
    quantity: part.quantity,
    items: part.items.map((item) => ({
      productOptionId: item.productOptionId,
      priceDelta: part.choice ? item.priceDelta : 0,
      isDefault: part.choice ? item.isDefault : false,
    })),
  }));

/** True when every part has a product and the combo has a part. */
export const isComboDraftValid = (parts: ComboDraftPart[]) =>
  parts.length > 0 && parts.every((part) => part.items.length > 0);

const asComboParts = (parts: ComboDraftPart[]): ComboPart[] =>
  parts.map((part, index) => ({
    id: part.key,
    name: part.name,
    quantity: part.quantity,
    order: index,
    items: part.items.map((item, itemIndex) => ({
      id: `${part.key}:${item.productOptionId}`,
      productId: item.productId,
      productOptionId: item.productOptionId,
      priceDelta: item.priceDelta,
      isDefault: item.isDefault,
      order: itemIndex,
    })),
  }));

const MAX_PART_QUANTITY = 99;

type PickerTarget = { mode: "fixed" } | { mode: "choice"; partKey: string };

/**
 * "Contenido" of a combo (plans/combos.md decision 20): fixed products
 * ("2 × Arroz marinero") and choices ("Elige 3 · Cócteles") with an
 * optional upcharge and a default per product, and what the products cost
 * on their own next to the combo's price.
 */
export default function ComboContentsEditor({
  parts,
  onChange,
  products,
  comboPrice,
}: {
  parts: ComboDraftPart[];
  onChange: (parts: ComboDraftPart[]) => void;
  /** The menu, to pick products from. */
  products: Product[];
  /** The combo's own price, for the savings line. */
  comboPrice: number;
}) {
  const { t } = useTranslation(["menuManagement", "common"]);
  const itemSheetRef = useRef<BottomSheetMethods>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const openPickerScreen = useComboPickerStore((state) => state.open);
  const takePicked = useComboPickerStore((state) => state.take);
  const [editing, setEditing] = useState<{
    partKey: string;
    productOptionId: number;
  } | null>(null);
  const [deltaText, setDeltaText] = useState("");

  const findOption = (productOptionId: number) => {
    for (const product of products) {
      const option = product.options?.find((o) => o.id === productOptionId);
      if (option) return { product, option };
    }
    return null;
  };

  const labelOf = (item: ComboDraftItem) => {
    const found = findOption(item.productOptionId);
    return found
      ? comboItemLabel(found.product, found.option)
      : t("combo.missingProduct");
  };

  const updatePart = (key: string, patch: Partial<ComboDraftPart>) =>
    onChange(
      parts.map((part) => (part.key === key ? { ...part, ...patch } : part)),
    );

  const removePart = (key: string) =>
    onChange(parts.filter((part) => part.key !== key));

  /** `initial`: the products already in the choice being edited. */
  const openPicker = (target: PickerTarget, initial: ComboDraftItem[] = []) => {
    setPickerTarget(target);
    openPickerScreen(target.mode === "choice", initial);
    router.push("/(profile)/menu/products/combo/products");
  };

  const addChoice = () => {
    const key = generateIdempotencyKey();
    onChange([
      ...parts,
      { key, choice: true, name: "", quantity: 1, items: [] },
    ]);
    openPicker({ mode: "choice", partKey: key });
  };

  const onPicked = (picked: ComboDraftItem[]) => {
    if (!pickerTarget) return;
    if (pickerTarget.mode === "fixed") {
      // One fixed part per picked product.
      onChange([
        ...parts,
        ...picked.map((item) => ({
          key: generateIdempotencyKey(),
          choice: false,
          name: "",
          quantity: 1,
          items: [item],
        })),
      ]);
      return;
    }
    const part = parts.find((p) => p.key === pickerTarget.partKey);
    if (!part) return;
    // Keeps the upcharge and default of products that stay.
    updatePart(part.key, {
      items: picked.map(
        (item) =>
          part.items.find((i) => i.productOptionId === item.productOptionId) ??
          item,
      ),
    });
  };

  // Back from the picker screen: take what was picked. Through a ref, so it
  // sees the target and parts of the latest render, not the first one.
  const onPickedRef = useRef(onPicked);
  useEffect(() => {
    onPickedRef.current = onPicked;
  });
  useFocusEffect(
    useCallback(() => {
      const picked = takePicked();
      if (picked) onPickedRef.current(picked);
    }, [takePicked]),
  );

  const editingPart = editing
    ? parts.find((part) => part.key === editing.partKey)
    : undefined;
  const editingItem = editingPart?.items.find(
    (item) => item.productOptionId === editing?.productOptionId,
  );

  const openItem = (part: ComboDraftPart, item: ComboDraftItem) => {
    setEditing({ partKey: part.key, productOptionId: item.productOptionId });
    setDeltaText(item.priceDelta ? String(item.priceDelta) : "");
    itemSheetRef.current?.present();
  };

  const updateItem = (patch: Partial<ComboDraftItem>) => {
    if (!editingPart || !editingItem) return;
    updatePart(editingPart.key, {
      items: editingPart.items.map((item) => {
        if (item.productOptionId === editingItem.productOptionId)
          return { ...item, ...patch };
        // One default per choice.
        return patch.isDefault ? { ...item, isDefault: false } : item;
      }),
    });
  };

  const regular = useMemo(
    () => getComboRegularPrice(asComboParts(parts), products),
    [parts, products],
  );
  const savings = Math.round((regular - comboPrice) * 100) / 100;

  return (
    <ThemedView style={tw`gap-3`}>
      <DetailSectionTitle title={t("combo.contents")} />

      {parts.length === 0 && (
        <>
          <ThemedText type="body2" style={tw`text-gray-500`}>
            {t("combo.empty")}
          </ThemedText>
          {/* Each kind of part, a sample of how it reads, and its add
              button. Cards like the parts they become. */}
          {(["fixed", "choice"] as const).map((type) => (
            <DetailCard key={type} style={tw`py-4 gap-3`}>
              <ThemedView style={tw`gap-0.5 bg-transparent`}>
                <ThemedText style={{ fontFamily: typography.semibold }}>
                  {t(`combo.types.${type}Title`)}
                </ThemedText>
                <ThemedText type="body2" style={tw`text-gray-600`}>
                  {t(`combo.types.${type}Hint`)}
                </ThemedText>
              </ThemedView>
              <ThemedView
                accessible
                style={tw`bg-background rounded-md px-3 py-2.5 gap-0.5`}
              >
                <ThemedText type="small" style={tw`text-gray-500 mb-1`}>
                  {t("combo.types.example")}
                </ThemedText>
                <ThemedText
                  type="body2"
                  style={
                    type === "choice" && { fontFamily: typography.semibold }
                  }
                >
                  {t(`combo.types.${type}Example1`)}
                </ThemedText>
                <ThemedText
                  type="body2"
                  style={type === "choice" && tw`text-gray-600`}
                >
                  {t(`combo.types.${type}Example2`)}
                </ThemedText>
              </ThemedView>
              <Button
                label={t(
                  type === "fixed" ? "combo.addFixed" : "combo.addChoice",
                )}
                leftIcon={type === "fixed" ? "plus" : "list-checks"}
                variant="outline"
                size="small"
                style={tw`self-start`}
                onPress={
                  type === "fixed"
                    ? () => openPicker({ mode: "fixed" })
                    : addChoice
                }
              />
            </DetailCard>
          ))}
        </>
      )}

      {parts.map((part) => (
        <DetailCard key={part.key} style={tw`py-3 gap-3`}>
          {part.choice ? (
            <>
              <ThemedView
                style={tw`flex-row items-center gap-2 bg-transparent`}
              >
                <ThemedText
                  style={[tw`flex-1`, { fontFamily: typography.bold }]}
                >
                  {t("combo.choice")}
                </ThemedText>
                <IconButton
                  icon="trash"
                  variant="text"
                  size={18}
                  accessibilityLabel={t("combo.removePart")}
                  onPress={() => removePart(part.key)}
                />
              </ThemedView>
              <TextInput
                label={t("combo.choiceName")}
                placeholder={t("combo.choiceNamePlaceholder")}
                value={part.name}
                maxLength={60}
                onChangeText={(name: string) => updatePart(part.key, { name })}
              />
              <ThemedView
                style={tw`flex-row items-center justify-between gap-3 bg-transparent`}
              >
                <ThemedText type="body2">{t("combo.howMany")}</ThemedText>
                <QuantityStepper
                  size="small"
                  value={part.quantity}
                  min={1}
                  max={MAX_PART_QUANTITY}
                  onChange={(quantity) => updatePart(part.key, { quantity })}
                />
              </ThemedView>
              {part.items.map((item) => (
                <Pressable
                  key={item.productOptionId}
                  onPress={() => openItem(part, item)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    tw`flex-row items-center gap-2 py-2 border-t border-divider`,
                    pressed && tw`opacity-60`,
                  ]}
                >
                  <Icon
                    name="star"
                    size={16}
                    color={tw.color(item.isDefault ? "on-surface" : "gray-300")}
                  />
                  <ThemedText style={tw`flex-1`} numberOfLines={1}>
                    {labelOf(item)}
                  </ThemedText>
                  {item.priceDelta > 0 && (
                    <ThemedText type="body2" style={tw`text-gray-600`}>
                      {`+${formatCurrency(item.priceDelta)}`}
                    </ThemedText>
                  )}
                  <Icon
                    name="chevron-right"
                    size={16}
                    color={tw.color("gray-400")}
                  />
                </Pressable>
              ))}
              <Button
                label={t("combo.pickProducts")}
                leftIcon="plus"
                variant="outline"
                size="small"
                onPress={() =>
                  openPicker({ mode: "choice", partKey: part.key }, part.items)
                }
              />
            </>
          ) : (
            <ThemedView style={tw`flex-row items-center gap-3 bg-transparent`}>
              <ThemedText style={tw`flex-1`} numberOfLines={2}>
                {part.items[0] ? labelOf(part.items[0]) : ""}
              </ThemedText>
              <QuantityStepper
                size="small"
                value={part.quantity}
                min={1}
                max={MAX_PART_QUANTITY}
                onChange={(quantity) => updatePart(part.key, { quantity })}
              />
              <IconButton
                icon="trash"
                variant="text"
                size={18}
                accessibilityLabel={t("combo.removePart")}
                onPress={() => removePart(part.key)}
              />
            </ThemedView>
          )}
        </DetailCard>
      ))}

      {/* Empty, each type above carries its own add button. */}
      {parts.length > 0 && (
        <ThemedView style={tw`flex-row flex-wrap gap-2`}>
          <Button
            label={t("combo.addFixed")}
            leftIcon="plus"
            variant="outline"
            size="small"
            onPress={() => openPicker({ mode: "fixed" })}
          />
          <Button
            label={t("combo.addChoice")}
            leftIcon="list-checks"
            variant="outline"
            size="small"
            onPress={addChoice}
          />
        </ThemedView>
      )}

      {parts.length > 0 && regular > 0 && (
        <ThemedText type="body2" style={tw`text-gray-600`}>
          {savings > 0
            ? t("combo.regularWithSavings", {
                regular: formatCurrency(regular),
                savings: formatCurrency(savings),
              })
            : t("combo.regular", { regular: formatCurrency(regular) })}
        </ThemedText>
      )}

      <ThemedBottomSheetModal ref={itemSheetRef} enablePanDownToClose>
        <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
          {editingPart && editingItem && (
            <>
              <ThemedText type="h4">{labelOf(editingItem)}</ThemedText>
              <TextInput
                label={t("combo.priceDelta")}
                placeholder="0"
                keyboardType="decimal-pad"
                bottomSheet
                value={deltaText}
                onChangeText={(value: string) => {
                  setDeltaText(value);
                  const parsed = Number(value.replace(",", "."));
                  updateItem({
                    priceDelta:
                      Number.isFinite(parsed) && parsed > 0
                        ? Math.round(parsed * 100) / 100
                        : 0,
                  });
                }}
              />
              <Checkbox
                label={t("combo.isDefault")}
                value={editingItem.isDefault}
                onValueChange={(isDefault: boolean) =>
                  updateItem({ isDefault })
                }
              />
              <ThemedView style={tw`flex-row gap-2 justify-end`}>
                <Button
                  label={t("combo.removeProduct")}
                  variant="text"
                  onPress={() => {
                    updatePart(editingPart.key, {
                      items: editingPart.items.filter(
                        (item) =>
                          item.productOptionId !== editingItem.productOptionId,
                      ),
                    });
                    itemSheetRef.current?.dismiss();
                  }}
                />
                <Button
                  label={t("common:actions.done")}
                  onPress={() => itemSheetRef.current?.dismiss()}
                />
              </ThemedView>
            </>
          )}
        </BottomSheetView>
      </ThemedBottomSheetModal>
    </ThemedView>
  );
}
