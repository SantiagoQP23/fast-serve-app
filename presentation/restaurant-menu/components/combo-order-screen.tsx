import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView } from "react-native";
import { router } from "expo-router";
import {
  BottomSheetScrollView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";

import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import { ProductStatus, type Product } from "@/core/menu/models/product.model";
import {
  buildComboPicks,
  buildComboRows,
  calculateComboPrice,
  countPicked,
  countsFromPicks,
  getComboPartProblem,
  getComboParts,
  getComboPickProblem,
  getDefaultComboCounts,
  isFixedPart,
  pickKey,
  resolveComboItems,
  selectionsFromPicks,
  toComboPayload,
  type ComboCounts,
  type ComboPart,
  type ComboSelections,
  type ResolvedComboItem,
} from "@/core/menu/models/combo.model";
import {
  formatModifierLines,
  getDefaultSelection,
  getSelectionProblem,
  hasCustomization,
} from "@/core/menu/models/customization.model";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import { DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK } from "@/core/restaurant/models/restaurant-settings.model";
import NoteBottomSheet from "@/presentation/orders/components/note-bottom-sheet";
import QuantityStepper from "@/presentation/orders/components/quantity-stepper";
import { useOrders } from "@/presentation/orders/hooks/useOrders";
import { useEditOrderCartStore } from "@/presentation/orders/store/editOrderCartStore";
import { useNewOrderStore } from "@/presentation/orders/store/newOrderStore";
import { useRestaurantSettings } from "@/presentation/restaurant/hooks/useRestaurantSettings";
import { useMenuCart } from "@/presentation/restaurant-menu/hooks/useMenuCart";
import { useMenuStore } from "@/presentation/restaurant-menu/store/useMenuStore";
import Button from "@/presentation/theme/components/button";
import ButtonGroup from "@/presentation/theme/components/button-group";
import Icon from "@/presentation/theme/components/icon";
import Label from "@/presentation/theme/components/label";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import CustomizationPicker, {
  Header,
  signedCurrency,
} from "./customization-picker";

const MAX_QUANTITY = 20;

/**
 * A combo picked from the menu (plans/combos.md decision 8): one section per
 * part, fixed parts as a line and choices with a `− n +` per product, the
 * products' own options, then quantity, note and type. Also edits a combo
 * line already in the cart.
 */
export default function ComboOrderScreen({ product }: { product: Product }) {
  const { t } = useTranslation(["menu", "orders", "common"]);
  const noteSheetRef = useRef<BottomSheetMethods>(null);
  const pickSheetRef = useRef<BottomSheetMethods>(null);
  // Read once: the store clears it when the screen closes.
  const [activeDetail] = useState(
    () => useNewOrderStore.getState().activeDetail,
  );
  const cartOrderType = useNewOrderStore((state) => state.orderType);
  const setActiveProduct = useMenuStore((state) => state.setActiveProduct);
  const setActiveDetail = useNewOrderStore((state) => state.setActiveDetail);
  const updateDetail = useNewOrderStore((state) => state.updateDetail);
  const updateEditItem = useEditOrderCartStore((state) => state.updateNewItem);
  const menuProducts = useMenuStore((state) => state.products);
  const cart = useMenuCart();
  const { order } = cart;
  const { mutate: addOrderDetailToOrder } = useOrders().addOrderDetailToOrder;

  const { settings } = useRestaurantSettings();
  const blocksWithoutStock =
    (settings?.ALLOW_ORDERS_WITHOUT_STOCK ??
      DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK) === false;

  const parts = useMemo(() => getComboParts(product), [product]);
  const option =
    product.options.find((o) => o.isActive && o.isDefault) ??
    product.options.find((o) => o.isActive) ??
    product.options[0];

  const [counts, setCounts] = useState<ComboCounts>(() =>
    activeDetail?.combo
      ? countsFromPicks(activeDetail.combo.picks)
      : getDefaultComboCounts(parts, menuProducts, blocksWithoutStock),
  );
  const [selections, setSelections] = useState<ComboSelections>(() =>
    activeDetail?.combo ? selectionsFromPicks(activeDetail.combo.picks) : {},
  );
  const [quantity, setQuantity] = useState(activeDetail?.quantity ?? 1);
  const [notes, setNotes] = useState(activeDetail?.description ?? "");
  const [typeOrderDetail, setTypeOrderDetail] = useState<OrderType>(
    activeDetail?.typeOrderDetail ?? (order ? order.type : cartOrderType),
  );
  const [openPick, setOpenPick] = useState<{
    partId: string;
    product: Product;
    optionId: number;
  } | null>(null);

  // However the screen closes, the combo and the cart line stop being active.
  useEffect(
    () => () => {
      setActiveProduct(null);
      setActiveDetail(null);
    },
    [setActiveProduct, setActiveDetail],
  );

  const picks = buildComboPicks(
    parts,
    counts,
    selections,
    menuProducts,
    blocksWithoutStock,
  );
  const partProblem = getComboPartProblem(parts, counts);
  const pickProblem = getComboPickProblem(picks, menuProducts);
  const unavailablePick = parts.some((part) =>
    resolveComboItems(part, menuProducts, blocksWithoutStock).some(
      (entry) =>
        !entry.available && (counts[part.id]?.[entry.option.id] ?? 0) > 0,
    ),
  );
  const isUnavailable =
    product.status !== ProductStatus.AVAILABLE || !option || !parts.length;
  const price = option ? calculateComboPrice(option.price, parts, picks) : 0;

  const setCount = (part: ComboPart, optionId: number, value: number) =>
    setCounts((current) => ({
      ...current,
      [part.id]: { ...(current[part.id] ?? {}), [optionId]: value },
    }));

  /** Tapping a product's name gives it every unit still missing. */
  const fillRest = (part: ComboPart, optionId: number) => {
    const missing = part.quantity - countPicked(counts, part.id);
    if (missing <= 0) return;
    setCount(part, optionId, (counts[part.id]?.[optionId] ?? 0) + missing);
  };

  const openCustomization = (part: ComboPart, entry: ResolvedComboItem) => {
    setOpenPick({
      partId: part.id,
      product: entry.product,
      optionId: entry.option.id,
    });
    pickSheetRef.current?.present();
  };

  const selectionOf = (partId: string, item: Product, optionId: number) =>
    selections[pickKey(partId, optionId)] ??
    getDefaultSelection(item, optionId, blocksWithoutStock);

  const onAdd = () => {
    if (!option) return;
    const line = {
      product,
      productOption: option,
      quantity,
      price,
      description: notes.trim(),
      tagIds: [],
      typeOrderDetail,
      modifiers: buildComboRows(parts, picks, menuProducts),
      combo: { picks },
    };
    if (activeDetail?.id && cart.mode === "edit") {
      updateEditItem(activeDetail.id, line);
    } else if (activeDetail?.id && cart.mode === "cart") {
      updateDetail({ ...line, id: activeDetail.id });
    } else if (cart.mode === "order") {
      if (!order) return;
      addOrderDetailToOrder(
        {
          orderId: order.id,
          productId: product.id,
          productOptionId: option.id,
          quantity,
          price,
          description: line.description,
          tagIds: [],
          typeOrderDetail,
          combo: toComboPayload(line.combo),
        },
        {},
      );
    } else {
      cart.addLine(line);
    }
    router.back();
  };

  const problemText = partProblem
    ? t("menu:combo.completePart", {
        part: partProblem.part.name || t("menu:combo.includes"),
        picked: partProblem.picked,
        total: partProblem.part.quantity,
      })
    : pickProblem
      ? t("menu:combo.customizeToContinue", {
          product: pickProblem.product.name,
          group: pickProblem.problem.groupName,
        })
      : unavailablePick
        ? t("menu:combo.unavailablePick")
        : null;

  const fixedParts = parts.filter(isFixedPart);
  const choiceParts = parts.filter((part) => !isFixedPart(part));
  const addLabel = activeDetail?.id
    ? t("common:actions.update")
    : t("common:actions.add");
  const hasNote = notes.trim() !== "";

  const pickSummary = (partId: string, entry: ResolvedComboItem) => {
    const pick = picks.find(
      (p) => p.partId === partId && p.productOptionId === entry.option.id,
    );
    if (!pick?.modifiers?.length) return null;
    return formatModifierLines(pick.modifiers, {
      without: t("menu:customization.without"),
    }).join(" · ");
  };

  const customizeLink = (part: ComboPart, entry: ResolvedComboItem) => {
    if (!hasCustomization(entry.product)) return null;
    const summary = pickSummary(part.id, entry);
    const missing = getSelectionProblem(
      entry.product,
      selectionOf(part.id, entry.product, entry.option.id),
      entry.option.id,
    );
    return (
      <Pressable
        onPress={() => openCustomization(part, entry)}
        accessibilityRole="button"
        accessibilityLabel={`${t("menu:combo.customize")}: ${entry.label}`}
        style={({ pressed }) => [
          tw`flex-row items-center gap-1.5 py-1`,
          pressed && tw`opacity-60`,
        ]}
      >
        <Icon
          name={missing ? "circle-alert" : "sliders-horizontal"}
          size={14}
          color={tw.color("gray-600")}
        />
        <ThemedText
          type="small"
          numberOfLines={2}
          style={[
            tw`shrink text-gray-600`,
            !!missing && { fontFamily: typography.bold },
          ]}
        >
          {missing
            ? t("menu:customization.pickToContinue", {
                count: missing.min,
                group: missing.groupName,
              })
            : (summary ?? t("menu:combo.customize"))}
        </ThemedText>
      </Pressable>
    );
  };

  const renderChoicePart = (part: ComboPart) => {
    const items = resolveComboItems(part, menuProducts, blocksWithoutStock);
    const picked = countPicked(counts, part.id);
    return (
      <ThemedView key={part.id} style={tw`gap-1 bg-transparent`}>
        <Header
          title={t("menu:combo.choiceTitle", {
            part: part.name || t("menu:combo.choice"),
            count: part.quantity,
          })}
          subtitle={t("menu:combo.pickedOf", {
            picked,
            total: part.quantity,
          })}
        />
        {items.map((entry) => {
          const count = counts[part.id]?.[entry.option.id] ?? 0;
          const delta = Number(entry.item.priceDelta);
          const incrementDisabled = picked >= part.quantity || !entry.available;
          return (
            <ThemedView key={entry.item.id} style={tw`bg-transparent`}>
              <ThemedView
                style={tw`flex-row items-center gap-3 min-h-14 bg-transparent`}
              >
                <Pressable
                  onPress={() => fillRest(part, entry.option.id)}
                  disabled={incrementDisabled}
                  accessibilityRole="button"
                  accessibilityLabel={[
                    entry.label,
                    delta ? signedCurrency(delta) : null,
                    entry.available ? null : t("menu:customization.soldOut"),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  style={({ pressed }) => [
                    tw`flex-1 flex-row items-center gap-2 flex-wrap py-2`,
                    pressed && tw`opacity-60`,
                  ]}
                >
                  <ThemedText
                    style={[
                      tw`shrink`,
                      count > 0 && { fontFamily: typography.bold },
                      !entry.available && tw`text-gray-500`,
                    ]}
                  >
                    {entry.label}
                  </ThemedText>
                  {!entry.available && (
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
                  max={part.quantity}
                  incrementDisabled={incrementDisabled}
                  onChange={(value) => setCount(part, entry.option.id, value)}
                />
              </ThemedView>
              {count > 0 && customizeLink(part, entry)}
            </ThemedView>
          );
        })}
      </ThemedView>
    );
  };

  const renderFixedParts = () =>
    fixedParts.length > 0 && (
      <ThemedView style={tw`gap-1 bg-transparent`}>
        <Header title={t("menu:combo.includes")} />
        {fixedParts.map((part) => {
          const [entry] = resolveComboItems(
            part,
            menuProducts,
            blocksWithoutStock,
          );
          if (!entry)
            return (
              <ThemedText
                key={part.id}
                type="body2"
                style={tw`text-gray-500 py-2`}
              >
                {t("menu:combo.missingProduct")}
              </ThemedText>
            );
          return (
            <ThemedView key={part.id} style={tw`bg-transparent py-1.5`}>
              <ThemedView
                style={tw`flex-row items-center gap-2 min-h-10 bg-transparent`}
              >
                <ThemedText style={tw`shrink`}>
                  {`${part.quantity} × ${entry.label}`}
                </ThemedText>
                {!entry.available && (
                  <Label
                    size="small"
                    color="default"
                    text={t("menu:customization.soldOut")}
                  />
                )}
              </ThemedView>
              {customizeLink(part, entry)}
            </ThemedView>
          );
        })}
      </ThemedView>
    );

  const sheetSelection = openPick
    ? selectionOf(openPick.partId, openPick.product, openPick.optionId)
    : null;

  return (
    <>
      <KeyboardAvoidingView style={tw`flex-1`} behavior="padding">
        <ScreenLayout>
          <ScrollView
            contentContainerStyle={tw`px-4 pt-2 pb-4 gap-6`}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <ThemedView style={tw`gap-1 pt-1 bg-transparent`}>
              <ThemedText type="h3" accessibilityRole="header">
                {product.name}
              </ThemedText>
              <ThemedView
                style={tw`flex-row items-center gap-2 bg-transparent`}
              >
                <ThemedText type="body2" style={tw`text-gray-500`}>
                  {formatCurrency(price)}
                </ThemedText>
                <Label
                  size="small"
                  color="default"
                  text={t("menu:combo.label")}
                />
              </ThemedView>
              <Pressable
                onPress={() => noteSheetRef.current?.present()}
                accessibilityRole="button"
                accessibilityLabel={
                  hasNote
                    ? `${t("menu:product.editNote")}: ${notes}`
                    : t("orders:newOrder.addNote")
                }
                style={({ pressed }) => [
                  tw`self-start py-3 min-h-12 justify-center`,
                  hasNote && tw`self-stretch`,
                  pressed && tw`opacity-60`,
                ]}
              >
                <ThemedText
                  type="body2"
                  numberOfLines={hasNote ? 3 : 1}
                  style={!hasNote && tw`text-gray-500`}
                >
                  {hasNote ? notes : `${t("orders:newOrder.addNote")}...`}
                </ThemedText>
              </Pressable>
              {/* A direct sale has no order type. */}
              {cart.mode !== "sale" && (
                <ThemedView style={tw`flex-row bg-transparent`}>
                  <ButtonGroup
                    options={[
                      {
                        label: t("common:orderType.inPlace"),
                        value: OrderType.IN_PLACE,
                        icon: "utensils",
                      },
                      {
                        label: t("common:orderType.takeAway"),
                        value: OrderType.TAKE_AWAY,
                        icon: "shopping-bag",
                      },
                    ]}
                    size="small"
                    selected={typeOrderDetail}
                    onChange={(value: OrderType) => setTypeOrderDetail(value)}
                  />
                </ThemedView>
              )}
            </ThemedView>

            {product.description ? (
              <ThemedText type="body2" style={tw`text-gray-600`}>
                {product.description}
              </ThemedText>
            ) : null}

            {product.status !== ProductStatus.AVAILABLE && (
              <ThemedView style={tw`flex-row`}>
                <Label text={t(`menu:product.status.${product.status}`)} />
              </ThemedView>
            )}

            {choiceParts.map(renderChoicePart)}
            {renderFixedParts()}

            {activeDetail?.id && quantity > 1 && (
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("menu:combo.samePicksForAll", { count: quantity })}
              </ThemedText>
            )}
          </ScrollView>

          <ThemedView style={tw`px-4 pt-2 pb-4 gap-3`}>
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              min={1}
              max={MAX_QUANTITY}
            />
            <Button
              label={`${addLabel} · ${formatCurrency(price * quantity)}`}
              onPress={onAdd}
              disabled={isUnavailable || !!problemText}
            />
            {problemText && (
              <ThemedText type="small" style={tw`text-gray-600`}>
                {problemText}
              </ThemedText>
            )}
          </ThemedView>
        </ScreenLayout>
      </KeyboardAvoidingView>

      <ThemedBottomSheetModal ref={pickSheetRef} enablePanDownToClose>
        <BottomSheetScrollView contentContainerStyle={tw`px-4 pb-6 pt-2 gap-5`}>
          {openPick && sheetSelection && (
            <>
              <ThemedText type="h4">
                {
                  resolveComboItems(
                    parts.find((p) => p.id === openPick.partId)!,
                    menuProducts,
                  ).find((entry) => entry.option.id === openPick.optionId)
                    ?.label
                }
              </ThemedText>
              <CustomizationPicker
                product={openPick.product}
                variantId={openPick.optionId}
                selection={sheetSelection}
                blocksWithoutStock={blocksWithoutStock}
                sharedNote={
                  (counts[openPick.partId]?.[openPick.optionId] ?? 0) > 1
                    ? t("menu:customization.forAllUnits", {
                        count: counts[openPick.partId]?.[openPick.optionId],
                      })
                    : undefined
                }
                onChange={(update) =>
                  setSelections((current) => {
                    const key = pickKey(openPick.partId, openPick.optionId);
                    const base =
                      current[key] ??
                      getDefaultSelection(
                        openPick.product,
                        openPick.optionId,
                        blocksWithoutStock,
                      );
                    return { ...current, [key]: update(base) };
                  })
                }
              />
              <Button
                label={t("common:actions.done")}
                onPress={() => pickSheetRef.current?.dismiss()}
              />
            </>
          )}
        </BottomSheetScrollView>
      </ThemedBottomSheetModal>

      <NoteBottomSheet
        ref={noteSheetRef}
        initialValue={notes}
        onSave={(note) => {
          setNotes(note.trim());
          noteSheetRef.current?.dismiss();
        }}
        placeholder={t("orders:newOrder.addNote")}
      />
    </>
  );
}
