import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { BottomSheetMethods } from "@expo/ui/community/bottom-sheet";
import { toast } from "sonner-native";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import Button from "@/presentation/theme/components/button";
import DialogModal from "@/presentation/theme/components/dialog-modal";
import DetailHeader from "@/presentation/theme/components/detail-header";
import IconButton from "@/presentation/theme/components/icon-button";
import ActionsBottomSheet from "@/presentation/theme/components/actions-bottom-sheet";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import InventoryScreenHeader from "@/presentation/inventory/components/screen-header";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { useProductRecipe } from "@/presentation/inventory/hooks/useProductRecipe";
import RecipeIngredientSheet, {
  type RecipeIngredientSheetRef,
} from "@/presentation/inventory/components/recipe-ingredient-sheet";
import RecipeVariantCards, {
  recipeCardVariants,
} from "@/presentation/inventory/components/recipe-variant-cards";
import {
  needsAmount,
  snapshot,
  useRecipeDraftStore,
  type RecipeIngredientDraft,
} from "@/presentation/inventory/store/recipeDraftStore";
import { parseAmount } from "@/presentation/menu-management/components/modifier-option-sheet";
import { useMenuStore } from "@/presentation/restaurant-menu/store/useMenuStore";
import { useItemCosts } from "@/presentation/inventory/hooks/useInventoryCosts";

/**
 * Edits a product's recipe, every variant on one screen
 * (plans/unificar-receta-incluidos.md): what each variant uses, what the
 * customer can ask to leave out, and which insumos aren't counted. Insumos
 * are added from a tap-to-add picker; their amounts are asked right after.
 * `then` opens the picker or the copy screen right away (from the empty
 * recipe screen).
 */
export default function EditProductRecipeScreen() {
  const { t } = useTranslation(["inventory", "common"]);
  const params = useLocalSearchParams<{
    productId: string;
    then?: "items" | "copy";
  }>();
  const productId = params.productId;
  const { user } = useAuthStore();
  const canSetRemovals = isAdminLevelRole(user?.role?.name);
  // Owners and admins see what each ingredient and variant costs
  const { canSeeCosts, costs, ready: costsReady } = useItemCosts();
  const product = useMenuStore((state) =>
    state.products.find((item) => item.id === productId),
  );
  const { recipeQuery, recipe, saveRecipe } = useProductRecipe(productId);

  const storeProductId = useRecipeDraftStore((state) => state.productId);
  const lines = useRecipeDraftStore((state) => state.lines);
  const saved = useRecipeDraftStore((state) => state.saved);
  const {
    sync,
    setLines,
    addPending,
    applyPendingOrder,
    applyPendingCopy,
    markSaved,
    reset,
  } = useRecipeDraftStore.getState();

  const [leaving, setLeaving] = useState(false);
  const sheetRef = useRef<RecipeIngredientSheetRef>(null);
  const moreSheetRef = useRef<BottomSheetMethods>(null);
  const thenOpened = useRef(false);

  // First load (and a reload with nothing pending) fills the draft.
  useEffect(() => {
    if (recipe) sync(productId, recipe);
  }, [recipe, productId, sync]);

  // The draft lives only while this screen does.
  useEffect(() => reset, [reset]);

  const ready = storeProductId === productId && lines !== null;
  const draft = useMemo(() => (ready ? (lines ?? []) : []), [ready, lines]);
  const dirty = ready && snapshot(draft) !== saved;

  const openPicker = useCallback(
    () =>
      router.push({
        pathname: "/(profile)/menu/products/recipe/items",
        params: { productId },
      }),
    [productId],
  );

  const openCopy = useCallback(
    () =>
      router.push({
        pathname: "/(profile)/menu/products/recipe/copy",
        params: { productId },
      }),
    [productId],
  );

  const openReorder = () =>
    router.push({
      pathname: "/(profile)/menu/products/recipe/reorder",
      params: { productId },
    });

  // Once the draft is there, so the picker/copy screen sees it.
  useEffect(() => {
    if (!ready || !params.then || thenOpened.current) return;
    thenOpened.current = true;
    if (params.then === "items") openPicker();
    else openCopy();
  }, [ready, params.then, openPicker, openCopy]);

  // Back from the reorder screen: take its order. Back from the picker: add
  // what was picked, then ask for each new insumo's amount, one after another.
  useFocusEffect(
    useCallback(() => {
      applyPendingOrder();
      // Back from "Copiar de otro producto": the copy is a draft to review.
      const copied = applyPendingCopy();
      if (copied)
        toast.success(
          t("productRecipe.copy.done", {
            count: copied.count,
            name: copied.sourceName,
          }),
        );
      const added = addPending();
      if (!added.length) return;
      const timer = setTimeout(() => sheetRef.current?.present(added), 350);
      return () => clearTimeout(timer);
    }, [addPending, applyPendingOrder, applyPendingCopy, t]),
  );

  const variants = useMemo(
    () => recipeCardVariants(recipe, draft),
    [recipe, draft],
  );

  const handleSubmit = (ingredient: RecipeIngredientDraft) =>
    setLines((current) =>
      current.map((line) =>
        line.inventoryItemId === ingredient.inventoryItemId ? ingredient : line,
      ),
    );

  const handleChangeAmount = (
    ingredient: RecipeIngredientDraft,
    variantId: number,
    raw: string,
  ) =>
    setLines((current) =>
      current.map((line) =>
        line.inventoryItemId === ingredient.inventoryItemId
          ? { ...line, quantities: { ...line.quantities, [variantId]: raw } }
          : line,
      ),
    );

  const handleRemove = (ingredient: RecipeIngredientDraft) => {
    const index = draft.findIndex(
      (line) => line.inventoryItemId === ingredient.inventoryItemId,
    );
    if (index === -1) return;
    setLines((current) =>
      current.filter(
        (line) => line.inventoryItemId !== ingredient.inventoryItemId,
      ),
    );
    let undone = false;
    const toastId = toast(
      t("productRecipe.removed", { name: ingredient.inventoryItem.name }),
      {
        duration: 8000,
        action: {
          label: t("common:actions.undo"),
          onClick: () => {
            if (undone) return;
            undone = true;
            toast.dismiss(toastId);
            setLines((current) => {
              const next = [...current];
              next.splice(Math.min(index, next.length), 0, ingredient);
              return next;
            });
          },
        },
      },
    );
  };

  const handleSave = async () => {
    // Amounts still missing: go through them instead of failing on save.
    const incomplete = draft.filter(needsAmount);
    if (incomplete.length) {
      sheetRef.current?.present(incomplete);
      return;
    }
    const recipeSaved = await saveRecipe
      .mutateAsync({
        lines: draft.map((line) => ({
          inventoryItemId: line.inventoryItemId,
          removable: line.removable,
          removalPriceDelta:
            line.removable && line.discount !== ""
              ? -Math.abs(parseAmount(line.discount))
              : 0,
          quantities: Object.entries(line.quantities).map(
            ([variantId, raw]) => ({
              productOptionId: Number(variantId),
              quantity: raw.trim() === "" ? null : parseAmount(raw),
            }),
          ),
        })),
      })
      .catch(() => null);
    if (!recipeSaved) return;
    markSaved(recipeSaved);
    toast.success(t("productRecipe.saved"));
    router.back();
  };

  const goBack = () => (dirty ? setLeaving(true) : router.back());

  const productName = recipe?.productName ?? product?.name ?? "";

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout style={tw`flex-1 px-4 pt-8 bg-background`}>
        <ThemedView style={tw`mb-6 bg-transparent`}>
          <InventoryScreenHeader
            onBack={goBack}
            right={
              draft.length > 0 ? (
                <IconButton
                  icon="ellipsis-vertical"
                  variant="text"
                  accessibilityLabel={t("options")}
                  onPress={() => moreSheetRef.current?.present()}
                />
              ) : undefined
            }
          />
        </ThemedView>

        <ScrollView
          contentContainerStyle={tw`gap-4 pb-8`}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <DetailHeader
            title={t("productRecipe.editTitle")}
            subtitle={productName}
          >
            {draft.length > 0 && (
              <ThemedView style={tw`flex-row flex-wrap gap-3`}>
                <Button
                  label={t("productRecipe.addItems")}
                  leftIcon="plus"
                  shape="rounded"
                  size="small"
                  onPress={openPicker}
                />
              </ThemedView>
            )}
          </DetailHeader>

          {recipeQuery.isLoading && (
            <ThemedText type="body1" style={tw`text-gray-500 text-center py-8`}>
              {t("loading")}
            </ThemedText>
          )}

          {recipeQuery.isError && (
            <ThemedView style={tw`items-center py-8 gap-3`}>
              <Icon name="circle-alert" size={48} color={tw.color("red-500")} />
              <ThemedText type="body1" style={tw`text-red-500`}>
                {t("loadError")}
              </ThemedText>
              <Button
                label={t("retry")}
                onPress={() => recipeQuery.refetch()}
                variant="outline"
              />
            </ThemedView>
          )}

          {recipe && ready && draft.length === 0 && (
            <ThemedView style={tw`items-center py-10 gap-4`}>
              <Icon name="chef-hat" size={48} color={tw.color("gray-400")} />
              <ThemedText type="body1" style={{ fontFamily: typography.bold }}>
                {t("productRecipe.empty")}
              </ThemedText>
              <ThemedView style={tw`gap-2 bg-transparent`}>
                <Button
                  label={t("productRecipe.addItems")}
                  leftIcon="plus"
                  onPress={openPicker}
                />
                <Button
                  label={t("productRecipe.copy.button")}
                  leftIcon="copy"
                  variant="surface"
                  onPress={openCopy}
                />
              </ThemedView>
            </ThemedView>
          )}

          <RecipeVariantCards
            recipe={recipe}
            lines={draft}
            options={product?.options}
            costs={canSeeCosts && costsReady ? costs : undefined}
            onPressLine={(line) => sheetRef.current?.present([line])}
            onChangeAmount={handleChangeAmount}
          />
        </ScrollView>

        {dirty && (
          <ThemedView style={tw`pt-2 pb-2 bg-transparent`}>
            <Button
              label={t("save")}
              onPress={handleSave}
              loading={saveRecipe.isPending}
              disabled={saveRecipe.isPending}
            />
          </ThemedView>
        )}

        <RecipeIngredientSheet
          ref={sheetRef}
          variants={variants.map(({ id, name }) => ({ id, name }))}
          canSetRemovals={canSetRemovals}
          onSubmit={handleSubmit}
          onRemove={handleRemove}
        />

        <ThemedBottomSheetModal ref={moreSheetRef} enablePanDownToClose>
          <ActionsBottomSheet
            title={t("options")}
            subtitle={productName}
            items={[
              {
                icon: "copy",
                label: t("productRecipe.copy.button"),
                onPress: () => {
                  moreSheetRef.current?.dismiss();
                  openCopy();
                },
              },
              // Orders the saved recipe, so it needs two saved lines
              ...((recipe?.lines.length ?? 0) > 1
                ? [
                    {
                      icon: "arrow-up-down" as const,
                      label: t("productRecipe.reorder"),
                      onPress: () => {
                        moreSheetRef.current?.dismiss();
                        openReorder();
                      },
                    },
                  ]
                : []),
            ]}
          />
        </ThemedBottomSheetModal>

        <DialogModal
          visible={leaving}
          title={t("productRecipe.discardTitle")}
          message={t("productRecipe.discardMessage")}
          confirmLabel={t("productRecipe.discard")}
          cancelLabel={t("cancel")}
          confirmVariant="destructive"
          onConfirm={() => {
            setLeaving(false);
            router.back();
          }}
          onCancel={() => setLeaving(false)}
        />
      </ScreenLayout>
    </KeyboardAvoidingView>
  );
}
