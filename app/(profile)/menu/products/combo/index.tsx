import { useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import {
  getProductDefaultOption,
  type Product,
} from "@/core/menu/models/product.model";
import { getComboParts } from "@/core/menu/models/combo.model";
import ComboContentsEditor, {
  draftFromParts,
  isComboDraftValid,
  toSaveComboParts,
  type ComboDraftPart,
} from "@/presentation/menu-management/components/combo-contents-editor";
import { useMenuManagement } from "@/presentation/menu-management/hooks/useMenuManagement";
import { useMenu } from "@/presentation/restaurant-menu/hooks/useMenu";
import Button from "@/presentation/theme/components/button";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";

/** Edits what a combo is made of; saved as a whole (PUT /products/:id/combo). */
export default function ComboContentsScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { products } = useMenu();
  const product = products.find((p) => p.id === productId);
  if (!product) return null;
  return <ComboContentsForm product={product} products={products} />;
}

function ComboContentsForm({
  product,
  products,
}: {
  product: Product;
  products: Product[];
}) {
  const { t } = useTranslation(["menuManagement", "common"]);
  const { saveCombo } = useMenuManagement();
  const [parts, setParts] = useState<ComboDraftPart[]>(() =>
    draftFromParts(getComboParts(product)),
  );

  const onSave = async () => {
    await saveCombo.mutateAsync({
      productId: product.id,
      parts: toSaveComboParts(parts),
    });
    router.back();
  };

  return (
    <ScreenLayout style={tw`px-4 pt-8 flex-1`}>
      <ThemedView style={tw`flex-row items-center justify-between gap-2 mb-6`}>
        <ThemedView style={tw`flex-row items-center gap-4 flex-1`}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t("common:actions.goBack")}
            hitSlop={12}
            style={({ pressed }) => tw.style(pressed && "opacity-70")}
          >
            <Icon name="arrow-left" color={tw.color("on-surface")} size={24} />
          </Pressable>
          <ThemedText type="h3" numberOfLines={1} style={tw`flex-1`}>
            {product.name}
          </ThemedText>
        </ThemedView>
        <Button
          label={t("products.save")}
          size="small"
          onPress={() => void onSave().catch(() => {})}
          loading={saveCombo.isPending}
          disabled={saveCombo.isPending || !isComboDraftValid(parts)}
        />
      </ThemedView>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={tw`pb-12`}
        keyboardShouldPersistTaps="handled"
      >
        <ComboContentsEditor
          parts={parts}
          onChange={setParts}
          products={products}
          comboPrice={Number(getProductDefaultOption(product)?.price ?? 0)}
        />
      </ScrollView>
    </ScreenLayout>
  );
}
