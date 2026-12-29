import { useMemo, useState } from "react";
import { FlatList } from "react-native";
import { router } from "expo-router";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import Button from "@/presentation/theme/components/button";
import TextInput from "@/presentation/theme/components/text-input";
import InventoryScreenHeader from "@/presentation/inventory/components/screen-header";
import InventoryDetailTitle from "@/presentation/inventory/components/inventory-detail-title";
import InventorySectionHeader from "@/presentation/inventory/components/inventory-section-header";
import PurchaseLineCard from "@/presentation/inventory/components/purchase-line-card";
import PurchaseQuantityModal, {
  type PurchaseQuantityTarget,
} from "@/presentation/inventory/components/purchase-quantity-modal";
import { useInventoryItems } from "@/presentation/inventory/hooks/useInventoryItems";
import { useCreateInventoryPurchase } from "@/presentation/inventory/hooks/useInventoryPurchases";
import {
  usePurchaseCartStore,
  usePurchaseDraft,
} from "@/presentation/inventory/store/purchaseCartStore";
import type { InventoryItem } from "@/core/inventory/models/inventory-item.model";
import { roundMoney } from "@/core/inventory/models/inventory-cost.model";
import { formatCurrency } from "@/core/i18n/utils";
import { typography } from "@/constants/theme";
import { useCanSeeCosts } from "@/presentation/inventory/hooks/useInventoryCosts";

interface PurchaseCartPanelProps {
  /** Draft purchase shown and edited by the panel. */
  draftId: string;
  /**
   * Rendered as a side pane next to the item picker (tablet) instead of as
   * its own screen: no back button and no "add product" button.
   */
  embedded?: boolean;
}

export default function PurchaseCartPanel({
  draftId,
  embedded = false,
}: PurchaseCartPanelProps) {
  const { t } = useTranslation("inventory");
  const Container = embedded ? ThemedView : ScreenLayout;
  const { draft, lines, note } = usePurchaseDraft(draftId);
  const setLine = usePurchaseCartStore((state) => state.setLine);
  const removeLine = usePurchaseCartStore((state) => state.removeLine);
  const setNote = usePurchaseCartStore((state) => state.setNote);
  const discard = usePurchaseCartStore((state) => state.discard);
  const createPurchase = useCreateInventoryPurchase();
  const { items: catalogItems } = useInventoryItems();
  const [target, setTarget] = useState<PurchaseQuantityTarget | null>(null);
  const canSeeCosts = useCanSeeCosts();
  // Sum of the lines with a price; null while none has one
  const priced = lines.filter((line) => line.totalCost != null);
  const pricedTotal =
    canSeeCosts && priced.length
      ? roundMoney(priced.reduce((sum, line) => sum + line.totalCost!, 0))
      : null;

  // The cart keeps a snapshot of each item; prefer the catalog's current
  // stock so the before → after preview reflects sales made meanwhile.
  const currentItems = useMemo(
    () => new Map(catalogItems.map((item) => [item.id, item])),
    [catalogItems],
  );
  const currentItem = (item: InventoryItem) =>
    currentItems.get(item.id) ?? item;

  const handleConfirmQuantity = (
    quantity: number,
    totalCost?: number | null,
  ) => {
    if (target) setLine(draftId, target.item, quantity, totalCost);
    setTarget(null);
  };

  const handleAddProduct = () => {
    if (router.canGoBack()) router.back();
    else
      router.push({
        pathname: "/(profile)/inventory/purchases/items",
        params: { draftId },
      });
  };

  const handleRegister = () => {
    if (!draft) return;
    createPurchase.mutate(
      {
        items: lines.map((line) => ({
          inventoryItemId: line.item.id,
          quantity: line.quantity,
          // Prices only go out from owners and admins
          ...(canSeeCosts &&
            line.totalCost != null && { totalCost: line.totalCost }),
        })),
        note: note.trim() || undefined,
        idempotencyKey: draft.idempotencyKey,
      },
      {
        onSuccess: (purchase) => {
          discard(draftId);
          // Drops the item picker under this screen too, so going back from
          // the new purchase lands where the flow started. Embedded, the
          // picker is the current screen and replace alone does that.
          if (!embedded) router.dismiss();
          router.replace({
            pathname: "/(profile)/inventory/purchases/detail",
            params: { purchaseId: purchase.id },
          });
        },
      },
    );
  };

  return (
    <Container style={tw`flex-1 px-4 pt-8 gap-4 bg-background`}>
      {!embedded && <InventoryScreenHeader />}

      <FlatList
        style={tw`flex-1`}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={tw`gap-2 pb-4`}
        data={lines}
        keyExtractor={(line) => line.item.id}
        ListHeaderComponent={
          <ThemedView style={tw`gap-6 pb-2 bg-transparent`}>
            <InventoryDetailTitle
              icon="shopping-cart"
              title={t("purchases.summaryTitle")}
            />
            {lines.length > 0 && (
              <InventorySectionHeader
                title={t("purchases.products")}
                count={lines.length}
              />
            )}
          </ThemedView>
        }
        renderItem={({ item: line }) => {
          const item = currentItem(line.item);
          return (
            <PurchaseLineCard
              item={item}
              quantity={line.quantity}
              totalCost={canSeeCosts ? line.totalCost : undefined}
              stockPreview={{
                before: item.quantity,
                after: item.quantity + line.quantity,
              }}
              onPress={() =>
                setTarget({
                  item,
                  quantity: line.quantity,
                  baseStock: item.quantity,
                  totalCost: line.totalCost,
                })
              }
              onRemove={() => removeLine(draftId, line.item.id)}
            />
          );
        }}
        ListEmptyComponent={
          <ThemedView style={tw`items-center py-12`}>
            <Icon name="shopping-cart" size={48} color={tw.color("gray-400")} />
            <ThemedText type="body1" style={tw`text-gray-500 mt-4 text-center`}>
              {t("purchases.emptyCart")}
            </ThemedText>
          </ThemedView>
        }
        ListFooterComponent={
          <ThemedView style={tw`gap-4 pt-2 bg-transparent`}>
            {!embedded && (
              <Button
                leftIcon="plus"
                label={t("purchases.addProduct")}
                variant="text"
                onPress={handleAddProduct}
              />
            )}
            <TextInput
              label={t("purchases.noteOptional")}
              placeholder={t("purchases.notePlaceholder")}
              value={note}
              onChangeText={(text) => setNote(draftId, text)}
              maxLength={255}
            />
          </ThemedView>
        }
      />

      <ThemedView style={tw`pb-2 gap-3 bg-transparent`}>
        {pricedTotal !== null && (
          <ThemedView style={tw`flex-row justify-between bg-transparent`}>
            <ThemedText type="body1" style={tw`text-gray-500`}>
              {t("purchases.totalPaid")}
            </ThemedText>
            <ThemedText
              type="body1"
              style={{ fontFamily: typography.semibold }}
            >
              {formatCurrency(pricedTotal)}
            </ThemedText>
          </ThemedView>
        )}
        <Button
          leftIcon="check"
          label={t("purchases.confirm")}
          onPress={handleRegister}
          loading={createPurchase.isPending}
          disabled={lines.length === 0 || createPurchase.isPending}
        />
      </ThemedView>

      <PurchaseQuantityModal
        target={target}
        onConfirm={handleConfirmQuantity}
        onClose={() => setTarget(null)}
      />
    </Container>
  );
}
