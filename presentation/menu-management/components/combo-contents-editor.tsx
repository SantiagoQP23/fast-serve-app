import { useMemo, useRef, useState } from "react";
import { Pressable } from "react-native";
import {
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";

import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import {
  comboItemLabel,
  getComboRegularPrice,
  type ComboPart,
} from "@/core/menu/models/combo.model";
import { isComboProduct, type Product } from "@/core/menu/models/product.model";
import { generateIdempotencyKey } from "@/helpers/idempotency";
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
  const pickerRef = useRef<BottomSheetMethods>(null);
  const itemSheetRef = useRef<BottomSheetMethods>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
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

  const openPicker = (target: PickerTarget) => {
    setPickerTarget(target);
    pickerRef.current?.present();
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
    pickerRef.current?.dismiss();
    if (!pickerTarget) return;
    if (pickerTarget.mode === "fixed") {
      const [item] = picked;
      if (!item) return;
      onChange([
        ...parts,
        {
          key: generateIdempotencyKey(),
          choice: false,
          name: "",
          quantity: 1,
          items: [item],
        },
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

  const pickerSelected =
    pickerTarget?.mode === "choice"
      ? (parts.find((part) => part.key === pickerTarget.partKey)?.items ?? [])
      : [];

  return (
    <ThemedView style={tw`gap-3`}>
      <DetailSectionTitle title={t("combo.contents")} />

      {parts.length === 0 && (
        <ThemedText type="body2" style={tw`text-gray-500`}>
          {t("combo.empty")}
        </ThemedText>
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
                  openPicker({ mode: "choice", partKey: part.key })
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

      <ThemedBottomSheetModal ref={pickerRef} enablePanDownToClose>
        {pickerTarget && (
          <ComboProductPicker
            key={
              pickerTarget.mode === "choice" ? pickerTarget.partKey : "fixed"
            }
            products={products}
            multiple={pickerTarget.mode === "choice"}
            initial={pickerSelected}
            onDone={onPicked}
          />
        )}
      </ThemedBottomSheetModal>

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

/**
 * Menu products to put in a combo, with search. One pick for a fixed part;
 * several for a choice, where a product's name picks all its variants
 * (decision 4). Combos can't go inside combos (decision 6).
 */
function ComboProductPicker({
  products,
  multiple,
  initial,
  onDone,
}: {
  products: Product[];
  multiple: boolean;
  initial: ComboDraftItem[];
  onDone: (items: ComboDraftItem[]) => void;
}) {
  const { t } = useTranslation(["menuManagement", "common"]);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<ComboDraftItem[]>(initial);

  const candidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products
      .filter((product) => !isComboProduct(product) && product.isActive)
      .filter((product) => !term || product.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((product) => ({
        product,
        options: product.options.filter((option) => option.isActive),
      }))
      .filter((entry) => entry.options.length > 0);
  }, [products, search]);

  const isPicked = (optionId: number) =>
    picked.some((item) => item.productOptionId === optionId);

  const toggle = (product: Product, optionId: number) => {
    if (!multiple) {
      onDone([
        {
          productId: product.id,
          productOptionId: optionId,
          priceDelta: 0,
          isDefault: false,
        },
      ]);
      return;
    }
    setPicked((current) =>
      current.some((item) => item.productOptionId === optionId)
        ? current.filter((item) => item.productOptionId !== optionId)
        : [
            ...current,
            {
              productId: product.id,
              productOptionId: optionId,
              priceDelta: 0,
              isDefault: false,
            },
          ],
    );
  };

  const toggleProduct = (product: Product, optionIds: number[]) => {
    const all = optionIds.every(isPicked);
    setPicked((current) => {
      const rest = current.filter(
        (item) => !optionIds.includes(item.productOptionId),
      );
      return all
        ? rest
        : [
            ...rest,
            ...optionIds.map((productOptionId) => ({
              ...(current.find(
                (i) => i.productOptionId === productOptionId,
              ) ?? {
                productId: product.id,
                productOptionId,
                priceDelta: 0,
                isDefault: false,
              }),
            })),
          ];
    });
  };

  return (
    <BottomSheetScrollView contentContainerStyle={tw`px-4 pb-6 pt-2 gap-3`}>
      <ThemedText type="h4">
        {multiple ? t("combo.pickProducts") : t("combo.addFixed")}
      </ThemedText>
      <TextInput
        icon="search"
        placeholder={t("combo.searchProducts")}
        value={search}
        onChangeText={setSearch}
        bottomSheet
      />
      {candidates.length === 0 && (
        <ThemedText type="body2" style={tw`text-gray-500 py-4 text-center`}>
          {t("combo.noProducts")}
        </ThemedText>
      )}
      {candidates.map(({ product, options }) => {
        const several = options.length > 1;
        if (!several) {
          const [option] = options;
          return (
            <Pressable
              key={product.id}
              onPress={() => toggle(product, option.id)}
              accessibilityRole={multiple ? "checkbox" : "button"}
              accessibilityState={
                multiple ? { checked: isPicked(option.id) } : undefined
              }
              style={({ pressed }) => [
                tw`flex-row items-center gap-3 py-2 min-h-12`,
                pressed && tw`opacity-60`,
              ]}
            >
              {multiple && (
                <Icon
                  name={isPicked(option.id) ? "square-check" : "square"}
                  size={20}
                  color={tw.color(
                    isPicked(option.id) ? "on-surface" : "gray-400",
                  )}
                />
              )}
              <ThemedText style={tw`flex-1`}>{product.name}</ThemedText>
              <ThemedText type="body2" style={tw`text-gray-600`}>
                {formatCurrency(option.price)}
              </ThemedText>
            </Pressable>
          );
        }
        const ids = options.map((option) => option.id);
        return (
          <ThemedView key={product.id} style={tw`bg-transparent`}>
            <Pressable
              onPress={multiple ? () => toggleProduct(product, ids) : undefined}
              disabled={!multiple}
              accessibilityRole={multiple ? "checkbox" : undefined}
              accessibilityState={
                multiple ? { checked: ids.every(isPicked) } : undefined
              }
              style={({ pressed }) => [
                tw`flex-row items-center gap-3 py-2 min-h-12`,
                pressed && tw`opacity-60`,
              ]}
            >
              {multiple && (
                <Icon
                  name={ids.every(isPicked) ? "square-check" : "square"}
                  size={20}
                  color={tw.color(
                    ids.some(isPicked) ? "on-surface" : "gray-400",
                  )}
                />
              )}
              <ThemedText style={[tw`flex-1`, { fontFamily: typography.bold }]}>
                {product.name}
              </ThemedText>
            </Pressable>
            {options.map((option) => (
              <Pressable
                key={option.id}
                onPress={() => toggle(product, option.id)}
                accessibilityRole={multiple ? "checkbox" : "button"}
                accessibilityState={
                  multiple ? { checked: isPicked(option.id) } : undefined
                }
                style={({ pressed }) => [
                  tw`flex-row items-center gap-3 py-2 pl-8 min-h-11`,
                  pressed && tw`opacity-60`,
                ]}
              >
                {multiple && (
                  <Icon
                    name={isPicked(option.id) ? "square-check" : "square"}
                    size={18}
                    color={tw.color(
                      isPicked(option.id) ? "on-surface" : "gray-400",
                    )}
                  />
                )}
                <ThemedText style={tw`flex-1`}>{option.name}</ThemedText>
                <ThemedText type="body2" style={tw`text-gray-600`}>
                  {formatCurrency(option.price)}
                </ThemedText>
              </Pressable>
            ))}
          </ThemedView>
        );
      })}
      {multiple && (
        <Button
          label={t("combo.usePicked", { count: picked.length })}
          disabled={picked.length === 0}
          onPress={() => onDone(picked)}
        />
      )}
    </BottomSheetScrollView>
  );
}
