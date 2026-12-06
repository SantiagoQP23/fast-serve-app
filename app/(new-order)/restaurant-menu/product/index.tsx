import { ThemedText } from "@/presentation/theme/components/themed-text";
import { toast } from "sonner-native";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { router, useNavigation } from "expo-router";
import TextInput from "@/presentation/theme/components/text-input";
import Button from "@/presentation/theme/components/button";
import IconButton from "@/presentation/theme/components/icon-button";
import Label from "@/presentation/theme/components/label";
import { useCounter } from "@/presentation/shared/hooks/useCounter";
import { useMenuStore } from "@/presentation/restaurant-menu/store/useMenuStore";
import { useMenuCart } from "@/presentation/restaurant-menu/hooks/useMenuCart";
import { useNewOrderStore } from "@/presentation/orders/store/newOrderStore";
import { useEditOrderCartStore } from "@/presentation/orders/store/editOrderCartStore";
import {
  emitterAction,
  useRemovalAuthorization,
} from "@/presentation/orders/authorization/useRemovalAuthorization";
import { useReplaceOrderDetailStore } from "@/presentation/orders/store/replaceOrderDetailStore";
import { useEditSaleStore } from "@/presentation/orders/store/editSaleStore";
import { useOrders } from "@/presentation/orders/hooks/useOrders";
import { useRestaurantSettings } from "@/presentation/restaurant/hooks/useRestaurantSettings";
import { DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK } from "@/core/restaurant/models/restaurant-settings.model";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import {
  getProductDefaultOption,
  isComboProduct,
  ProductStatus,
} from "@/core/menu/models/product.model";
import ComboOrderScreen from "@/presentation/restaurant-menu/components/combo-order-screen";
import {
  ProductOption,
  ProductOptionStockLevel,
  getProductOptionAvailableQuantity,
  getProductOptionStockLevel,
} from "@/core/menu/models/product-optionl.model";
import Icon from "@/presentation/theme/components/icon";
import {
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import { KeyboardAvoidingView, Pressable, ScrollView } from "react-native";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import NoteBottomSheet from "@/presentation/orders/components/note-bottom-sheet";
import QuantityStepper from "@/presentation/orders/components/quantity-stepper";
import ButtonGroup from "@/presentation/theme/components/button-group";
import Card from "@/presentation/theme/components/card";
import { typography } from "@/constants/theme";
import {
  buildModifierRows,
  calculateUnitPrice,
  fitSelectionToVariant,
  addMissingDefaults,
  getDefaultSelection,
  getActiveGroups,
  hasCustomization,
  getUntouchedGroupIds,
  getSelectionProblem,
  selectionFromRows,
  toCustomizationPayload,
  type CustomizationSelection,
} from "@/core/menu/models/customization.model";
import CustomizationPicker from "@/presentation/restaurant-menu/components/customization-picker";
import UnitSplitPicker from "@/presentation/restaurant-menu/components/unit-split-picker";
import {
  buildSplitLines,
  getSplitGroups,
  getSplitMode,
  getSplitSelectionProblem,
  getUnitTemplate,
  initUnits,
  resizeUnits,
  sharedSelectionOf,
  splitPicksOf,
  type UnitPicks,
} from "@/core/menu/models/unit-split.model";

const MIN_QUANTITY = 1;
const MAX_QUANTITY = 20;

const STOCK_TEXT_COLOR: Record<ProductOptionStockLevel, string> = {
  ok: "text-gray-500",
  low: "text-gray-700",
  out: "text-gray-700",
};

/**
 * The value, or the last non-null one it had. The store clears the active
 * product and line when this route unmounts; if that cleanup runs while the
 * route stays mounted (Fast Refresh), the screen keeps its product rather
 * than going blank.
 */
function useLastNonNull<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ThemedView style={tw`gap-3`}>
      <ThemedText
        accessibilityRole="header"
        style={{ fontFamily: typography.bold }}
      >
        {title}
      </ThemedText>
      {children}
    </ThemedView>
  );
}

/**
 * Product picked from the menu, on its own screen: choose the variant,
 * extras, quantity and note, then add it. Also edits a line already in the
 * cart, and confirms the new product when replacing an order line.
 */
export default function ProductRoute() {
  // Combos have their own screen (plans/combos.md decision 8). Decided once:
  // the store clears the product when the screen closes.
  const [combo] = useState(() => {
    const product = useMenuStore.getState().activeProduct;
    return product && isComboProduct(product) ? product : null;
  });
  return combo ? <ComboOrderScreen product={combo} /> : <ProductScreen />;
}

function ProductScreen() {
  const { t } = useTranslation(["menu", "orders", "common", "bills"]);
  const customPriceSheetRef = useRef<BottomSheetMethods>(null);
  const noteSheetRef = useRef<BottomSheetMethods>(null);
  const activeOrderDetail = useLastNonNull(
    useNewOrderStore((state) => state.activeDetail),
  );
  const orderType = useNewOrderStore((state) => state.orderType);

  const cart = useMenuCart();
  const { order } = cart;
  // While a direct sale is being edited, products go to that sale, never to
  // an order or the cart, whatever order is still marked active.
  const isSaleEditMode = cart.mode === "sale";
  const isReplaceMode = cart.mode === "replace";
  const isEditMode = cart.mode === "edit";
  const saleLines = useEditSaleStore((state) => state.lines);
  const replacingDetail = useReplaceOrderDetailStore((state) => state.detail);
  const resetReplace = useReplaceOrderDetailStore((state) => state.reset);
  const { counter, setCounter } = useCounter(
    activeOrderDetail?.quantity ??
      (isReplaceMode ? replacingDetail?.quantity : undefined),
    1,
    MAX_QUANTITY,
    MIN_QUANTITY,
  );
  const activeProduct = useLastNonNull(
    useMenuStore((state) => state.activeProduct),
  );
  const [notes, setNotes] = useState(activeOrderDetail?.description || "");
  const [selectedTagIds] = useState<string[]>(activeOrderDetail?.tagIds ?? []);

  const activeOptions = useMemo(
    () => activeProduct?.options.filter((option) => option.isActive) ?? [],
    [activeProduct],
  );

  const setActiveProduct = useMenuStore((state) => state.setActiveProduct);
  const setActiveDetail = useNewOrderStore((state) => state.setActiveDetail);
  const updateDetail = useNewOrderStore((state) => state.updateDetail);
  const updateEditItem = useEditOrderCartStore((state) => state.updateNewItem);
  const cartDetails = useNewOrderStore((state) => state.details);
  const editNewItems = useEditOrderCartStore((state) => state.newItems);

  // Units of each option already sitting in the cart (excluding the line
  // being edited), so the stock shown is what's actually left to sell.
  const quantityInCartByOption = useMemo(() => {
    const lines = isSaleEditMode
      ? saleLines.filter((line) => !line.billDetailId)
      : isEditMode
        ? editNewItems
        : order
          ? []
          : cartDetails;
    const totals = new Map<number, number>();
    for (const line of lines) {
      if (!line.productOption) continue;
      if (
        activeOrderDetail?.id &&
        "id" in line &&
        line.id === activeOrderDetail.id
      )
        continue;
      const id = line.productOption.id;
      totals.set(id, (totals.get(id) ?? 0) + line.quantity);
    }
    return totals;
  }, [
    isSaleEditMode,
    saleLines,
    isEditMode,
    editNewItems,
    order,
    cartDetails,
    activeOrderDetail,
  ]);

  // Replacing a line gives its units back before taking the new ones.
  const quantityReturnedByOption = (option: ProductOption) =>
    isReplaceMode && replacingDetail?.productOption?.id === option.id
      ? replacingDetail.quantity
      : 0;

  const getOptionStock = (option: ProductOption) => {
    const available = getProductOptionAvailableQuantity(option);
    if (available === null) return null;
    const remaining = Math.max(
      available -
        (quantityInCartByOption.get(option.id) ?? 0) +
        quantityReturnedByOption(option),
      0,
    );
    return {
      remaining,
      level: getProductOptionStockLevel(option, remaining)!,
    };
  };

  // Open on a variant that can actually be sold: the default one if it has
  // stock left, otherwise the first one that does.
  const [selectedOption, setSelectedOption] = useState<ProductOption | null>(
    () => {
      if (activeOrderDetail) return activeOrderDetail.productOption;
      const hasStock = (option: ProductOption) => {
        const stock = getOptionStock(option);
        return !stock || stock.remaining > 0;
      };
      const defaultOption = activeOptions.find((option) => option.isDefault);
      if (defaultOption && hasStock(defaultOption)) return defaultOption;
      return (
        activeOptions.find(hasStock) ??
        defaultOption ??
        activeOptions[0] ??
        null
      );
    },
  );

  const { settings } = useRestaurantSettings();
  // With the setting off, the server rejects anything beyond the stock left,
  // so don't let the waiter ask for it.
  const blocksWithoutStock =
    (settings?.ALLOW_ORDERS_WITHOUT_STOCK ??
      DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK) === false;

  // What the waiter picked: options of the product's groups and the
  // included items taken off. Editing a cart line starts from its picks; a
  // new line starts with the groups' default options.
  const [selection, setSelection] = useState<CustomizationSelection>(
    () =>
      activeOrderDetail?.customization ??
      (activeOrderDetail?.modifiers
        ? selectionFromRows(activeOrderDetail.modifiers)
        : getDefaultSelection(
            activeProduct,
            selectedOption?.id,
            blocksWithoutStock,
          )),
  );

  // Picks of the "pick one" groups for each unit, used when the quantity
  // is 2 or more (plans/opciones-por-unidad.md). Editing "4 × Mora" starts
  // with Mora on all 4.
  const [units, setUnits] = useState<UnitPicks>(() =>
    initUnits(
      splitPicksOf(
        selection,
        getSplitGroups(activeProduct, selectedOption?.id),
      ),
      Math.max(counter, 1),
    ),
  );

  const [price, setPrice] = useState(
    String(activeOrderDetail ? activeOrderDetail.price : selectedOption?.price),
  );
  // Only a price typed by hand replaces the calculated one.
  const [priceTyped, setPriceTyped] = useState(() => {
    if (!activeOrderDetail) return false;
    if (activeOrderDetail.customPrice !== undefined)
      return activeOrderDetail.customPrice;
    return (
      activeOrderDetail.price !== undefined &&
      !!activeOrderDetail.productOption &&
      Number(activeOrderDetail.price) !==
        calculateUnitPrice(
          activeOrderDetail.productOption.price,
          activeOrderDetail.modifiers,
        )
    );
  });

  const navigation = useNavigation();
  const { user } = useAuthStore();
  const isAdmin = isAdminLevelRole(user?.role?.name);

  const [typeOrderDetail, setTypeOrderDetail] = useState<OrderType>(
    activeOrderDetail
      ? activeOrderDetail.typeOrderDetail
      : isReplaceMode && replacingDetail
        ? replacingDetail.typeOrderDetail
        : order
          ? order.type
          : orderType,
  );

  const { mutate: addOrderDetailToOrder } = useOrders().addOrderDetailToOrder;
  const { mutate: addOrderDetailsToOrder } = useOrders().addOrderDetails;
  const { isLoading: isReplacing, mutate: replaceOrderDetail } =
    useOrders().replaceOrderDetail;
  const { authorize } = useRemovalAuthorization();

  // However the screen closes (button, header back, system back), the
  // product and the line being edited stop being active.
  useEffect(
    () => () => {
      setActiveProduct(null);
      setActiveDetail(null);
    },
    [setActiveProduct, setActiveDetail],
  );

  // Arriving with no product (a restored or stale route), leave at once.
  useEffect(() => {
    if (!activeProduct) router.back();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToMenu = () => router.back();

  if (!activeProduct) {
    return null;
  }

  const isUnavailable = activeProduct.status !== ProductStatus.AVAILABLE;

  const statusLabelColor =
    activeProduct.status === ProductStatus.OUT_OF_STOCK ? "default" : "warning";

  const selectedStock = selectedOption ? getOptionStock(selectedOption) : null;
  const exceedsStock = !!selectedStock && counter > selectedStock.remaining;
  const blockedByStock = blocksWithoutStock && exceedsStock;
  const atStockLimit =
    blocksWithoutStock && !!selectedStock && counter >= selectedStock.remaining;

  // Products with groups or removable ingredients always send their
  // selection, so the server prices it and spends the right insumos.
  const isCustomizable = hasCustomization(activeProduct);
  // The selected variant's own rules apply (plans/limites-por-variante.md).
  const variantId = selectedOption?.id;
  // Quantity 2+ with a "pick one" group: each unit gets its own pick and the
  // line is added as one line per combination. Replacing an order line
  // saves a single line, so it keeps one pick for all.
  const splitGroups = isCustomizable
    ? getSplitGroups(activeProduct, variantId)
    : [];
  const splitMode = isReplaceMode
    ? "none"
    : getSplitMode(activeProduct, variantId, counter);
  const isSplit = isCustomizable && splitMode !== "none";
  const sharedSelection = sharedSelectionOf(selection, splitGroups);
  const unitTemplate = getUnitTemplate(splitGroups, blocksWithoutStock);
  const modifierRows = isCustomizable
    ? buildModifierRows(activeProduct, selection, variantId)
    : [];
  const splitProblem = isSplit
    ? getSplitSelectionProblem(
        activeProduct,
        sharedSelection,
        units,
        splitGroups,
        variantId,
      )
    : null;
  const selectionProblem = isSplit
    ? splitProblem
    : isCustomizable
      ? getSelectionProblem(activeProduct, selection, variantId)
      : null;

  const basePrice =
    selectedOption?.price ?? getProductDefaultOption(activeProduct)?.price ?? 0;
  const parsedCustomPrice = parseFloat(price);
  const effectivePrice =
    priceTyped && Number.isFinite(parsedCustomPrice)
      ? parsedCustomPrice
      : calculateUnitPrice(basePrice, modifierRows);
  const customPrice = priceTyped && Number.isFinite(parsedCustomPrice);

  const lineCustomization = isCustomizable
    ? {
        customization: selection,
        modifiers: modifierRows,
        customPrice,
      }
    : {};
  const customizationPayload = isCustomizable
    ? toCustomizationPayload(selection, modifierRows, customPrice)
    : undefined;

  // The lines a split adds, each priced with its own picks.
  const splitLines = isSplit
    ? buildSplitLines(sharedSelection, units, splitGroups).map((line) => {
        const rows = buildModifierRows(
          activeProduct,
          line.selection,
          variantId,
        );
        return {
          quantity: line.quantity,
          selection: line.selection,
          rows,
          price: customPrice
            ? parsedCustomPrice
            : calculateUnitPrice(basePrice, rows),
        };
      })
    : [];
  const lineTotal = isSplit
    ? splitLines.reduce((sum, line) => sum + line.quantity * line.price, 0)
    : counter * effectivePrice;

  const splitCartLines = () =>
    splitLines.map((line) => ({
      quantity: line.quantity,
      product: activeProduct,
      description: notes,
      price: line.price,
      tagIds: selectedTagIds,
      productOption: selectedOption!,
      typeOrderDetail: typeOrderDetail || order?.type || orderType,
      customization: line.selection,
      modifiers: line.rows,
      customPrice,
    }));

  /** Adds the split lines wherever this screen adds. */
  const addSplitLines = () => {
    const lines = splitCartLines();
    if (cart.mode === "order") {
      if (!order) return;
      // One event: the lines arrive and print together.
      addOrderDetailsToOrder(
        {
          orderId: order.id,
          newDetails: lines.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            price: line.price,
            description: line.description,
            productOptionId: line.productOption.id,
            typeOrderDetail: line.typeOrderDetail,
            tagIds: line.tagIds,
            customization: toCustomizationPayload(
              line.customization,
              line.modifiers,
              customPrice,
            ),
          })),
        },
        {},
      );
      return;
    }
    // Editing a cart line: it's replaced by the split lines, which merge
    // with identical lines already there.
    if (activeOrderDetail?.id && isEditMode) {
      const store = useEditOrderCartStore.getState();
      store.removeNewItem(activeOrderDetail.id);
      lines.forEach((line) => store.addNewItem(line));
      return;
    }
    if (activeOrderDetail?.id && cart.mode === "cart") {
      const store = useNewOrderStore.getState();
      const current = store.details.find(
        (detail) => detail.id === activeOrderDetail.id,
      );
      if (current) store.removeDetail(current);
      lines.forEach((line) => store.addDetail(line));
      return;
    }
    lines.forEach((line) => cart.addLine(line));
  };

  /**
   * Quantity changes keep the units in step: going from 1 to more starts
   * from the current picks, new units get the defaults, and back to 1 the
   * remaining unit's picks become the line's.
   */
  const changeCounter = (value: number) => {
    const base = counter < 2 ? [splitPicksOf(selection, splitGroups)] : units;
    const next = resizeUnits(
      base,
      Math.max(value, 1),
      unitTemplate,
      splitGroups,
    );
    setUnits(next);
    if (value < 2 && counter >= 2 && splitGroups.length)
      setSelection((current) => {
        const shared = sharedSelectionOf(current, splitGroups);
        return {
          ...shared,
          modifierIds: [...shared.modifierIds, ...(next[0] ?? [])],
        };
      });
    setCounter(value);
  };

  const newLine = () => ({
    quantity: counter,
    product: activeProduct,
    description: notes,
    price: effectivePrice,
    tagIds: selectedTagIds,
    productOption: selectedOption!,
    typeOrderDetail: typeOrderDetail || order?.type || orderType,
    ...lineCustomization,
  });

  const addProductToOrder = () => {
    if (!order) return;
    addOrderDetailToOrder(
      {
        productId: activeProduct.id,
        quantity: counter,
        price: effectivePrice,
        description: notes,
        orderId: order.id,
        tagIds: selectedTagIds,
        productOptionId: selectedOption!.id,
        typeOrderDetail: typeOrderDetail || order.type,
        ...(customizationPayload && { customization: customizationPayload }),
      },
      {},
    );
  };

  const requiresOptionSelection =
    isReplaceMode && activeOptions.length > 0 && !selectedOption;

  const replaceProductInOrder = () => {
    if (!order || !replacingDetail || requiresOptionSelection) return;

    const payload = {
      orderId: order.id,
      detailId: replacingDetail.id,
      newDetail: {
        productId: activeProduct.id,
        quantity: counter,
        price: effectivePrice,
        description: notes,
        tagIds: selectedTagIds,
        productOptionId: selectedOption?.id,
        typeOrderDetail: typeOrderDetail || order.type,
        ...(customizationPayload && { customization: customizationPayload }),
      },
    };

    // Taking the old item off may need an owner/admin code.
    void authorize(
      t("orders:authorization.summaryReplace", {
        from: replacingDetail.product.name,
        to: activeProduct.name,
      }),
      emitterAction(
        replaceOrderDetail,
        (code) => ({ ...payload, ...(code && { authorizationCode: code }) }),
        () => {
          resetReplace();
          // Close the whole menu flow and land back on the order.
          navigation.getParent()?.goBack();
        },
      ),
    );
  };

  const onAddProduct = () => {
    if (isReplaceMode) {
      replaceProductInOrder();
      return;
    }

    if (isSplit) {
      addSplitLines();
      goToMenu();
      return;
    }

    if (activeOrderDetail?.id && isEditMode) {
      updateEditItem(activeOrderDetail.id, newLine());
    } else if (activeOrderDetail?.id && cart.mode === "cart") {
      updateDetail({ ...newLine(), id: activeOrderDetail.id });
    } else if (cart.mode === "order") {
      addProductToOrder();
    } else {
      cart.addLine(newLine());
    }
    goToMenu();
  };

  const onChangeSelectedOption = (option: ProductOption) => {
    setSelectedOption(option);
    setPrice(String(option.price));
    setPriceTyped(false);
    // Groups the waiter left on the previous variant's defaults take the
    // new variant's defaults (plans/predeterminada-por-producto.md).
    const untouched = getUntouchedGroupIds(
      activeProduct,
      selection,
      selectedOption?.id,
      blocksWithoutStock,
    );
    const untouchedIds = new Set(
      getActiveGroups(activeProduct)
        .filter((group) => untouched.has(group.group.id))
        .flatMap((group) => group.options.map((o) => o.id)),
    );
    // Picks carry over as far as the new variant's rules allow.
    const fitted = fitSelectionToVariant(
      activeProduct,
      {
        ...selection,
        modifierIds: selection.modifierIds.filter(
          (id) => !untouchedIds.has(id),
        ),
      },
      option.id,
    );
    // Groups the previous variant didn't offer, or left untouched, start
    // with their defaults.
    const seen = new Set(
      getActiveGroups(activeProduct, selectedOption?.id)
        .map((group) => group.group.id)
        .filter((id) => !untouched.has(id)),
    );
    setSelection(
      addMissingDefaults(
        activeProduct,
        fitted.selection,
        option.id,
        blocksWithoutStock,
        seen,
      ),
    );
    // Units keep the picks the new variant still offers; groups left
    // without one take its default.
    const nextGroups = getSplitGroups(activeProduct, option.id);
    const nextIds = new Set(
      nextGroups.flatMap((group) => group.options.map((o) => o.id)),
    );
    const nextTemplate = getUnitTemplate(nextGroups, blocksWithoutStock);
    setUnits((current) =>
      current.map((unit) => {
        const kept = unit.filter((id) => nextIds.has(id));
        const missing = nextTemplate.filter(
          (id) =>
            !nextGroups.some(
              (group) =>
                group.options.some((o) => o.id === id) &&
                group.options.some((o) => kept.includes(o.id)),
            ),
        );
        return [...kept, ...missing];
      }),
    );
    if (fitted.dropped.length)
      toast(
        t("menu:customization.droppedForVariant", {
          names: fitted.dropped.join(", "),
          variant: option.name,
        }),
      );
  };

  const addLabel = isReplaceMode
    ? t("orders:replaceItem.confirm")
    : activeOrderDetail?.id
      ? t("common:actions.update")
      : t("common:actions.add");

  const hasNote = notes.trim() !== "";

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
              <ThemedView style={tw`flex-row items-start gap-2 bg-transparent`}>
                <ThemedView style={tw`flex-1 gap-1 bg-transparent`}>
                  <ThemedText type="h3" accessibilityRole="header">
                    {activeProduct.name}
                  </ThemedText>
                  {activeOptions.length === 1 && selectedOption && (
                    <ThemedView
                      style={tw`flex-row items-center gap-3 flex-wrap bg-transparent`}
                    >
                      <ThemedText type="body2" style={tw`text-gray-500`}>
                        {formatCurrency(
                          // Split per unit: the price before the per-unit picks.
                          isSplit && !customPrice
                            ? calculateUnitPrice(
                                basePrice,
                                buildModifierRows(
                                  activeProduct,
                                  sharedSelection,
                                  variantId,
                                ),
                              )
                            : effectivePrice,
                        )}
                      </ThemedText>
                      {/* Products with variants show stock on each variant instead. */}
                      {selectedStock && (
                        <Label
                          size="small"
                          leftIcon="package"
                          color="default"
                          text={
                            selectedStock.level === "out"
                              ? t("menu:product.stock.out")
                              : t("menu:product.stock.left", {
                                  count: selectedStock.remaining,
                                })
                          }
                        />
                      )}
                    </ThemedView>
                  )}
                </ThemedView>
                {isAdmin && (
                  <IconButton
                    icon="pencil"
                    variant="surface"
                    size={20}
                    onPress={() => customPriceSheetRef.current?.present()}
                    accessibilityLabel={t("orders:detailActions.customPrice")}
                  />
                )}
              </ThemedView>
              {/* The note itself, or "Add note" when there is none: tap to edit. */}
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
              {/* Hugs its content; the order type is a quick toggle. */}
              {!isSaleEditMode && (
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

            {activeProduct.description ? (
              <ThemedText type="body2" style={tw`text-gray-600`}>
                {activeProduct.description}
              </ThemedText>
            ) : null}

            {isUnavailable && (
              <ThemedView style={tw`flex-row`}>
                <Label
                  text={t(`menu:product.status.${activeProduct.status}`)}
                  color={statusLabelColor}
                />
              </ThemedView>
            )}

            {activeOptions.length > 1 && (
              <Section title={t("menu:variants")}>
                <ThemedView
                  accessibilityRole="radiogroup"
                  style={[
                    tw`flex-row flex-wrap justify-between`,
                    { rowGap: 8 },
                  ]}
                >
                  {activeOptions.map((option) => {
                    const isSelected = selectedOption?.id === option.id;
                    const optionStock = getOptionStock(option);
                    const stockText = optionStock
                      ? optionStock.level === "out"
                        ? t("menu:product.stock.out")
                        : t("menu:product.stock.left", {
                            count: optionStock.remaining,
                          })
                      : null;
                    return (
                      <Card
                        key={option.id}
                        variant="outline"
                        onPress={() => onChangeSelectedOption(option)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                        accessibilityLabel={[
                          option.name,
                          formatCurrency(option.price),
                          stockText,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        containerStyle={[
                          { width: "48.5%" },
                          isSelected && tw`bg-secondary`,
                        ]}
                        style={tw`px-4 py-3 gap-1 min-h-16 justify-center`}
                      >
                        <ThemedView
                          style={tw`flex-row items-center gap-2 bg-transparent`}
                        >
                          <ThemedText
                            style={tw`flex-1 ${isSelected ? "text-on-secondary" : ""}`}
                          >
                            {option.name}
                          </ThemedText>
                        </ThemedView>
                        <ThemedView
                          style={tw`flex-row items-center justify-between gap-2 bg-transparent`}
                        >
                          <ThemedText
                            type="body2"
                            style={tw`${isSelected ? "text-on-secondary" : ""}`}
                          >
                            {formatCurrency(option.price)}
                          </ThemedText>
                          {optionStock && (
                            <ThemedText
                              type="small"
                              style={[
                                tw`${STOCK_TEXT_COLOR[optionStock.level]}`,
                                // Low and out of stock read by weight, not by color.
                                optionStock.level !== "ok" && {
                                  fontFamily: typography.bold,
                                },
                              ]}
                            >
                              {stockText}
                            </ThemedText>
                          )}
                        </ThemedView>
                      </Card>
                    );
                  })}
                </ThemedView>
              </Section>
            )}

            {isSplit && (
              <UnitSplitPicker
                product={activeProduct}
                variantId={variantId}
                mode={splitMode}
                groups={splitGroups}
                units={units}
                onChange={setUnits}
                blocksWithoutStock={blocksWithoutStock}
              />
            )}

            {isCustomizable && (
              <CustomizationPicker
                product={activeProduct}
                variantId={variantId}
                selection={selection}
                onChange={setSelection}
                blocksWithoutStock={blocksWithoutStock}
                excludeGroupIds={
                  isSplit
                    ? new Set(splitGroups.map((group) => group.group.id))
                    : undefined
                }
                sharedNote={
                  isSplit
                    ? t("menu:customization.forAllUnits", { count: counter })
                    : undefined
                }
              />
            )}
          </ScrollView>

          <ThemedView style={tw`px-4 pt-2 pb-4 gap-3`}>
            <QuantityStepper
              value={counter}
              onChange={changeCounter}
              min={MIN_QUANTITY}
              max={MAX_QUANTITY}
              incrementDisabled={atStockLimit}
            />

            <Button
              label={`${addLabel} · ${formatCurrency(lineTotal)}`}
              onPress={onAddProduct}
              loading={isReplacing}
              disabled={
                isUnavailable ||
                blockedByStock ||
                isReplacing ||
                requiresOptionSelection ||
                !!selectionProblem ||
                (!selectedOption && !isReplaceMode)
              }
            />

            {selectionProblem && (
              <ThemedText type="small" style={tw`text-gray-600`}>
                {"missing" in selectionProblem
                  ? t("menu:customization.pickPerUnitToContinue", {
                      count: selectionProblem.missing,
                      group: selectionProblem.groupName,
                    })
                  : t("menu:customization.pickToContinue", {
                      count: selectionProblem.min,
                      group: selectionProblem.groupName,
                    })}
              </ThemedText>
            )}

            {!selectionProblem && splitLines.length > 1 && (
              <ThemedText type="small" style={tw`text-gray-600`}>
                {t("menu:customization.splitInto", {
                  count: splitLines.length,
                })}
              </ThemedText>
            )}

            {exceedsStock && (
              <ThemedView style={tw`flex-row items-center gap-1.5`}>
                <Icon
                  name="circle-alert"
                  size={16}
                  color={tw.color("orange-700")}
                />
                <ThemedText type="small" style={tw`text-orange-700`}>
                  {selectedStock!.remaining === 0
                    ? t("menu:product.stock.noneLeft")
                    : t("menu:product.stock.exceeds", {
                        count: selectedStock!.remaining,
                      })}
                </ThemedText>
              </ThemedView>
            )}
          </ThemedView>
        </ScreenLayout>
      </KeyboardAvoidingView>

      <ThemedBottomSheetModal ref={customPriceSheetRef} enablePanDownToClose>
        <BottomSheetView style={tw`px-4 pb-6 pt-2 gap-4`}>
          <ThemedText type="h4">{t("orders:newOrder.customPrice")}</ThemedText>
          <TextInput
            label={t("menu:product.price")}
            value={price}
            onChangeText={(value) => {
              setPrice(value);
              setPriceTyped(true);
            }}
            keyboardType="decimal-pad"
            bottomSheet
          />

          <Button
            label={t("common:actions.done")}
            onPress={() => customPriceSheetRef.current?.dismiss()}
          />
        </BottomSheetView>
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
