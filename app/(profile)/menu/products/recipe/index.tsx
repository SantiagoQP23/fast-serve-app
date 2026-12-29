import { useMemo, useRef } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { BottomSheetMethods } from "@expo/ui/community/bottom-sheet";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import Button from "@/presentation/theme/components/button";
import DetailHeader from "@/presentation/theme/components/detail-header";
import IconButton from "@/presentation/theme/components/icon-button";
import ActionsBottomSheet from "@/presentation/theme/components/actions-bottom-sheet";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import InventoryScreenHeader from "@/presentation/inventory/components/screen-header";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { canManageInventory } from "@/core/auth/models/user.model";
import { useProductRecipe } from "@/presentation/inventory/hooks/useProductRecipe";
import RecipeVariantCards from "@/presentation/inventory/components/recipe-variant-cards";
import { fromRecipe } from "@/presentation/inventory/store/recipeDraftStore";
import { useMenuStore } from "@/presentation/restaurant-menu/store/useMenuStore";
import { useItemCosts } from "@/presentation/inventory/hooks/useInventoryCosts";

/**
 * A product's recipe, read-only: what each variant uses. Changes happen on
 * the edit screen (recipe/edit).
 */
export default function ProductRecipeScreen() {
  const { t } = useTranslation(["inventory", "common"]);
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { user } = useAuthStore();
  const canEdit = canManageInventory(user?.role?.name);
  // Owners and admins see what each ingredient and variant costs
  const { canSeeCosts, costs, ready: costsReady } = useItemCosts();
  const product = useMenuStore((state) =>
    state.products.find((item) => item.id === productId),
  );
  const { recipeQuery, recipe } = useProductRecipe(productId);
  const moreSheetRef = useRef<BottomSheetMethods>(null);

  const lines = useMemo(() => (recipe ? fromRecipe(recipe) : []), [recipe]);

  const openEdit = (then?: "items" | "copy") =>
    router.push({
      pathname: "/(profile)/menu/products/recipe/edit",
      params: then ? { productId, then } : { productId },
    });

  const productName = recipe?.productName ?? product?.name ?? "";
  const subtitle = recipe
    ? t("productRecipe.headerSubtitle", { count: lines.length })
    : t("productRecipe.title");

  return (
    <ScreenLayout style={tw`flex-1 px-4 pt-8 bg-background`}>
      <ThemedView style={tw`mb-6 bg-transparent`}>
        <InventoryScreenHeader
          right={
            canEdit && lines.length > 0 ? (
              <ThemedView
                style={tw`flex-row items-center gap-1 bg-transparent`}
              >
                <IconButton
                  icon="square-pen"
                  variant="text"
                  accessibilityLabel={t("common:actions.edit")}
                  onPress={() => openEdit()}
                />
                <IconButton
                  icon="ellipsis-vertical"
                  variant="text"
                  accessibilityLabel={t("options")}
                  onPress={() => moreSheetRef.current?.present()}
                />
              </ThemedView>
            ) : undefined
          }
        />
      </ThemedView>

      <ScrollView
        contentContainerStyle={tw`gap-4 pb-8`}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={recipeQuery.isFetching && !recipeQuery.isLoading}
            onRefresh={() => recipeQuery.refetch()}
            tintColor={tw.color("primary")}
            colors={[tw.color("primary") as string]}
          />
        }
      >
        <DetailHeader title={productName} subtitle={subtitle} />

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

        {recipe && lines.length === 0 && (
          <ThemedView style={tw`items-center py-10 gap-4`}>
            <Icon name="chef-hat" size={48} color={tw.color("gray-400")} />
            <ThemedText type="body1" style={{ fontFamily: typography.bold }}>
              {t("productRecipe.empty")}
            </ThemedText>
            {canEdit && (
              <ThemedView style={tw`gap-2 bg-transparent`}>
                <Button
                  label={t("productRecipe.addItems")}
                  leftIcon="plus"
                  onPress={() => openEdit("items")}
                />
                <Button
                  label={t("productRecipe.copy.button")}
                  leftIcon="copy"
                  variant="surface"
                  onPress={() => openEdit("copy")}
                />
              </ThemedView>
            )}
          </ThemedView>
        )}

        <RecipeVariantCards
          recipe={recipe}
          lines={lines}
          options={product?.options}
          costs={canSeeCosts && costsReady ? costs : undefined}
        />
      </ScrollView>

      {canEdit && (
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
                  // The copy is a draft, reviewed and saved on the edit screen
                  openEdit("copy");
                },
              },
            ]}
          />
        </ThemedBottomSheetModal>
      )}
    </ScreenLayout>
  );
}
