import { useRef, useState } from "react";
import { Pressable } from "react-native";
import {
  BottomSheetScrollView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";

import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import {
  groupLabel,
  type ActiveGroup,
} from "@/core/menu/models/customization.model";
import type { Product } from "@/core/menu/models/product.model";
import {
  applyToNext,
  canIncrement,
  countPicks,
  fillRest,
  getGroupDefault,
  isUnitShort,
  optionSoldOut,
  optionStockAllows,
  picksIn,
  setPickCount,
  type SplitMode,
  type UnitPicks,
} from "@/core/menu/models/unit-split.model";
import QuantityStepper from "@/presentation/orders/components/quantity-stepper";
import Button from "@/presentation/theme/components/button";
import Card from "@/presentation/theme/components/card";
import Label from "@/presentation/theme/components/label";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import CustomizationPicker, {
  Header,
  signedCurrency,
} from "./customization-picker";

type Props = {
  product: Product;
  variantId?: number | null;
  mode: Exclude<SplitMode, "none">;
  groups: ActiveGroup[];
  units: UnitPicks;
  onChange: (update: (current: UnitPicks) => UnitPicks) => void;
  blocksWithoutStock: boolean;
};

/**
 * The option groups answered per unit (plans/opciones-por-unidad.md): a
 * counter per option when the product has a single "pick one" group, or one
 * row per unit (each opening its own picker) otherwise.
 */
export default function UnitSplitPicker(props: Props) {
  return props.mode === "counts" ? (
    <>
      {props.groups.map((group) => (
        <CountsGroup key={group.linkId} group={group} {...props} />
      ))}
    </>
  ) : (
    <UnitList {...props} />
  );
}

/** "Sabor · 1 por unidad · 2 de 4" with a `− n +` per flavor. */
function CountsGroup({
  group,
  units,
  onChange,
  blocksWithoutStock,
}: Props & { group: ActiveGroup }) {
  const { t } = useTranslation("menu");
  const defaultId = getGroupDefault(group, blocksWithoutStock);
  const { byOption, assigned } = countPicks(units, group);
  const subtitle = t(
    group.min > 0
      ? "menu:customization.perUnitRequired"
      : "menu:customization.perUnitOptional",
    { done: assigned, total: units.length },
  );

  return (
    <ThemedView style={tw`gap-1 bg-transparent`}>
      <Header title={groupLabel(group.group)} subtitle={subtitle} />
      <ThemedView style={tw`bg-transparent`}>
        {group.options.map((option) => {
          const count = byOption.get(option.id) ?? 0;
          const soldOut = optionSoldOut(group, option.id);
          const stockBlocks = (n: number) =>
            blocksWithoutStock && !optionStockAllows(group, option.id, n);
          const incrementDisabled =
            !canIncrement(units, group, option.id, defaultId) ||
            stockBlocks(count + 1);
          const delta = Number(option.priceDelta);
          return (
            <ThemedView
              key={option.id}
              style={tw`flex-row items-center gap-3 min-h-14 bg-transparent`}
            >
              <Pressable
                onPress={() =>
                  onChange((current) => {
                    const filled = fillRest(
                      current,
                      group,
                      option.id,
                      defaultId,
                    );
                    // Never past the option's stock when that blocks.
                    const total =
                      countPicks(filled, group).byOption.get(option.id) ?? 0;
                    return stockBlocks(total) ? current : filled;
                  })
                }
                disabled={incrementDisabled}
                accessibilityRole="button"
                accessibilityLabel={[
                  t("menu:customization.fillRest", { option: option.name }),
                  delta ? signedCurrency(delta) : null,
                  soldOut ? t("menu:customization.soldOut") : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
                style={({ pressed }) => [
                  tw`flex-1 flex-row items-center gap-2 py-2`,
                  pressed && tw`opacity-60`,
                ]}
              >
                <ThemedText
                  style={[
                    tw`shrink`,
                    count > 0 && { fontFamily: typography.bold },
                  ]}
                >
                  {option.name}
                </ThemedText>
                {soldOut && (
                  <Label
                    size="small"
                    color="default"
                    text={t("menu:customization.soldOut")}
                  />
                )}
                {delta !== 0 && (
                  <ThemedText type="body2" style={tw`text-gray-600`}>
                    {signedCurrency(delta)}
                  </ThemedText>
                )}
              </Pressable>
              <QuantityStepper
                size="small"
                value={count}
                min={0}
                max={units.length}
                incrementDisabled={incrementDisabled}
                onChange={(value) =>
                  onChange((current) =>
                    setPickCount(current, group, option.id, value, defaultId),
                  )
                }
              />
            </ThemedView>
          );
        })}
      </ThemedView>
    </ThemedView>
  );
}

/**
 * "Unidad 1 · Camarón, Pulpo, Pescado · Frío", one row per unit; tap to pick
 * for that unit.
 */
function UnitList({
  product,
  variantId,
  groups,
  units,
  onChange,
  blocksWithoutStock,
}: Props) {
  const { t } = useTranslation(["menu", "common"]);
  const sheetRef = useRef<BottomSheetMethods>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const groupIds = new Set(groups.map((group) => group.group.id));
  const ready = units.filter(
    (unit) => !groups.some((group) => isUnitShort(unit, group)),
  ).length;

  const summary = (unit: string[]) => {
    const names = groups
      .map((group) => {
        const ids = new Set(picksIn(unit, group));
        return group.options
          .filter((option) => ids.has(option.id))
          .map((option) => option.name)
          .join(", ");
      })
      .filter(Boolean);
    return names.length ? names.join(" · ") : null;
  };

  const open = (index: number) => {
    setOpenIndex(index);
    sheetRef.current?.present();
  };
  const unit = openIndex !== null ? units[openIndex] : null;

  return (
    <ThemedView style={tw`gap-2 bg-transparent`}>
      <Header
        title={t("menu:customization.byUnitTitle")}
        subtitle={t("menu:customization.byUnitSubtitle", {
          done: ready,
          total: units.length,
        })}
      />
      {units.map((current, index) => {
        const text = summary(current);
        return (
          <Card
            key={index}
            variant="outline"
            onPress={() => open(index)}
            accessibilityRole="button"
            accessibilityLabel={`${t("menu:customization.unit", {
              number: index + 1,
            })}, ${text ?? t("menu:customization.notPicked")}`}
            style={tw`px-4 py-3 min-h-14 flex-row items-center gap-3`}
          >
            <ThemedText style={{ fontFamily: typography.bold }}>
              {t("menu:customization.unit", { number: index + 1 })}
            </ThemedText>
            <ThemedText
              type="body2"
              numberOfLines={1}
              style={tw`flex-1 text-right ${text ? "" : "text-gray-500"}`}
            >
              {text ?? t("menu:customization.notPicked")}
            </ThemedText>
          </Card>
        );
      })}

      <ThemedBottomSheetModal ref={sheetRef} enablePanDownToClose>
        <BottomSheetScrollView contentContainerStyle={tw`px-4 pb-6 pt-2 gap-5`}>
          {openIndex !== null && unit && (
            <>
              <ThemedText type="h4">
                {t("menu:customization.unitOf", {
                  number: openIndex + 1,
                  total: units.length,
                })}
              </ThemedText>
              <CustomizationPicker
                product={product}
                variantId={variantId}
                onlyGroupIds={groupIds}
                hideIngredients
                blocksWithoutStock={blocksWithoutStock}
                selection={{ modifierIds: unit, removedInventoryItemIds: [] }}
                onChange={(update) =>
                  onChange((current) =>
                    current.map((picks, i) =>
                      i === openIndex
                        ? update({
                            modifierIds: picks,
                            removedInventoryItemIds: [],
                          }).modifierIds
                        : picks,
                    ),
                  )
                }
              />
              <ThemedView style={tw`gap-2 bg-transparent`}>
                {openIndex < units.length - 1 && (
                  <Button
                    variant="outline"
                    label={t("menu:customization.applyToNext")}
                    onPress={() => {
                      onChange((current) => applyToNext(current, openIndex));
                      sheetRef.current?.dismiss();
                    }}
                  />
                )}
                <Button
                  label={t("common:actions.done")}
                  onPress={() => sheetRef.current?.dismiss()}
                />
              </ThemedView>
            </>
          )}
        </BottomSheetScrollView>
      </ThemedBottomSheetModal>
    </ThemedView>
  );
}
