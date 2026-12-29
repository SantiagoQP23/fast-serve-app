import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Platform,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Icon from "@/presentation/theme/components/icon";
import { BottomSheetMethods } from "@expo/ui/community/bottom-sheet";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import TextInput from "@/presentation/theme/components/text-input";
import Select from "@/presentation/theme/components/select";
import InfoTooltip from "@/presentation/theme/components/info-tooltip";
import ActionsBottomSheet from "@/presentation/theme/components/actions-bottom-sheet";
import Switch from "@/presentation/theme/components/switch";
import { ThemedBottomSheetModal } from "@/presentation/theme/components/themed-bottom-sheet-modal";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useInventoryItems } from "@/presentation/inventory/hooks/useInventoryItems";
import { useInventoryItemCategories } from "@/presentation/inventory/hooks/useInventoryItemCategories";
import { InventoryUnit } from "@/core/inventory/models/inventory-item.model";
import { useItemCosts } from "@/presentation/inventory/hooks/useInventoryCosts";
import { formatUnitCost } from "@/core/inventory/models/inventory-cost.model";

const buildItemSchema = (t: (key: string) => string) =>
  z.object({
    name: z.string().min(2, t("validations.nameMinLength")),
    unit: z.nativeEnum(InventoryUnit),
    quantity: z.string().optional(),
    minimumQuantity: z.string().optional(),
    isActive: z.boolean(),
    isUnlimited: z.boolean(),
    categoryId: z.string().optional(),
  });

type ItemFormData = z.infer<ReturnType<typeof buildItemSchema>>;

export default function MenuInventoryItemFormScreen() {
  const { t } = useTranslation("inventory");
  const params = useLocalSearchParams<{
    itemId?: string;
    name?: string;
    unit?: string;
    minimumQuantity?: string;
    isActive?: string;
    isUnlimited?: string;
    isProductStock?: string;
    categoryId?: string;
  }>();

  const isEditing = !!params.itemId;
  const { createItem, updateItem } = useInventoryItems();
  const { categories } = useInventoryItemCategories();
  const linkProductSheetRef = useRef<BottomSheetMethods>(null);
  const [createdItem, setCreatedItem] = useState<{
    id: string;
    name: string;
    unit: InventoryUnit;
  } | null>(null);

  const schema = buildItemSchema(t);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ItemFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: params.name || "",
      unit: (params.unit as InventoryUnit) || InventoryUnit.UNIT,
      quantity: "",
      minimumQuantity: params.minimumQuantity || "",
      isActive: params.isActive !== "false",
      isUnlimited: params.isUnlimited === "true",
      categoryId: params.categoryId || "",
    },
  });

  // An unlimited insumo is never counted. Turning "Ilimitado" off on a saved
  // one asks for its stock once (plans/unificar-receta-incluidos.md).
  const isUnlimited = useWatch({ control, name: "isUnlimited" });
  const wasUnlimited = isEditing && params.isUnlimited === "true";
  const startsCounting = wasUnlimited && !isUnlimited;
  const asksForStock = !isUnlimited && (!isEditing || startsCounting);

  // "$1.20 por kg" is wrong once it means grams: the server clears the cost
  // when the unit changes (plans/costo-platos.md decision 5).
  const { costs } = useItemCosts();
  const unit = useWatch({ control, name: "unit" });
  const savedCost = isEditing ? costs.get(params.itemId!) : undefined;
  const clearsCost =
    isEditing && savedCost != null && !!params.unit && unit !== params.unit;

  const unitOptions = Object.values(InventoryUnit).map((unit) => ({
    label: t(`units.${unit}`),
    value: unit,
  }));

  const categoryOptions = categories.map((category) => ({
    label: category.name,
    value: category.id,
  }));

  const onSubmit = async (data: ItemFormData) => {
    const payload = {
      name: data.name.trim(),
      unit: data.unit,
      minimumQuantity:
        data.minimumQuantity && !data.isUnlimited
          ? Number(data.minimumQuantity)
          : undefined,
      isActive: data.isActive,
      isUnlimited: data.isUnlimited,
      categoryId: data.categoryId ? data.categoryId : null,
    };

    try {
      if (isEditing) {
        // No quantity here: stock only changes through Restock/Decrease or
        // a count, so saving can't revert sales made while this was open.
        // Except once: an unlimited item that starts being counted.
        await updateItem.mutateAsync({
          ...payload,
          id: params.itemId!,
          ...(wasUnlimited &&
            !data.isUnlimited && {
              quantity: data.quantity ? Number(data.quantity) : 0,
            }),
        });
        router.back();
        return;
      }

      const created = await createItem.mutateAsync({
        ...payload,
        quantity:
          data.quantity && !data.isUnlimited
            ? Number(data.quantity)
            : undefined,
      });
      setCreatedItem({
        id: created.id,
        name: created.name,
        unit: created.unit,
      });
      linkProductSheetRef.current?.present();
    } catch {
      // The mutation already shows the error; the form stays open to retry.
    }
  };

  const handleLinkCreatedItem = () => {
    if (!createdItem) return;
    linkProductSheetRef.current?.dismiss();
    router.replace({
      pathname: "/(profile)/inventory/items/new-product",
      params: {
        inventoryItemId: createdItem.id,
        itemName: createdItem.name,
        unit: createdItem.unit,
      },
    });
  };

  const handleSkipLinkCreatedItem = () => {
    linkProductSheetRef.current?.dismiss();
    router.back();
  };

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout style={tw`px-4 pt-8 flex-1 gap-4`}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={tw`pb-8`}
        >
          <ThemedView style={tw`items-center gap-2 flex-row justify-between`}>
            <ThemedView style={tw`items-center gap-4 flex-row flex-1`}>
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel={t("common:actions.goBack")}
                style={({ pressed }) => tw.style(pressed && "opacity-70")}
              >
                <Icon
                  name="arrow-left"
                  color={tw.color("on-surface")}
                  size={24}
                />
              </Pressable>
              <ThemedView style={tw`flex-1`}>
                <ThemedText
                  type="h3"
                  style={{ fontFamily: typography.regular }}
                  numberOfLines={1}
                >
                  {isEditing ? t("editItem") : t("createItem")}
                </ThemedText>
              </ThemedView>
            </ThemedView>
            <Button
              label={isEditing ? t("save") : t("create")}
              size="small"
              onPress={handleSubmit(onSubmit)}
              loading={
                isSubmitting || createItem.isPending || updateItem.isPending
              }
              disabled={
                isSubmitting || createItem.isPending || updateItem.isPending
              }
            />
          </ThemedView>

          <ThemedView style={tw`my-6`} />

          <ThemedView style={tw`gap-4`}>
            <ThemedView style={tw`flex-row gap-3`}>
              <ThemedView style={{ flex: 0.6 }}>
                <Controller
                  control={control}
                  name="name"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      label={t("fields.name")}
                      icon="package"
                      placeholder={t("placeholders.name")}
                      onBlur={onBlur}
                      value={value}
                      onChangeText={onChange}
                      error={errors.name?.message}
                    />
                  )}
                />
              </ThemedView>
              <ThemedView style={{ flex: 0.4 }}>
                <Controller
                  control={control}
                  name="unit"
                  render={({ field: { value, onChange } }) => (
                    <Select
                      label={t("fields.unit")}
                      options={unitOptions}
                      value={value}
                      onChange={(v) => onChange(v as InventoryUnit)}
                      placeholder={t("placeholders.unit")}
                    />
                  )}
                />
              </ThemedView>
            </ThemedView>
            {clearsCost && (
              <ThemedText type="small" style={tw`text-gray-500 -mt-2 ml-2`}>
                {t("costs.unitChangeClears", {
                  cost: formatUnitCost(savedCost!),
                  unit: t(`units.${params.unit}`, { count: 1 }),
                })}
              </ThemedText>
            )}

            <ThemedView style={tw`gap-2`}>
              <Controller
                control={control}
                name="categoryId"
                render={({ field: { value, onChange } }) => (
                  <Select
                    label={t("fields.category")}
                    options={categoryOptions}
                    value={value || ""}
                    onChange={(v) => onChange(String(v))}
                  />
                )}
              />
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/(profile)/inventory/categories",
                  })
                }
                style={({ pressed }) => tw.style(pressed && "opacity-70")}
              >
                <ThemedText type="small" style={tw`text-primary ml-2`}>
                  {t("categories.manageCategories")}
                </ThemedText>
              </Pressable>
            </ThemedView>

            {params.isProductStock !== "true" && (
              <ThemedView style={tw`gap-1`}>
                <Controller
                  control={control}
                  name="isUnlimited"
                  render={({ field: { value, onChange } }) => (
                    <Switch
                      label={t("unlimited.label")}
                      value={value}
                      onValueChange={onChange}
                    />
                  )}
                />
                <ThemedText type="small" style={tw`text-gray-500`}>
                  {startsCounting
                    ? t("unlimited.currentStockHint")
                    : t("unlimited.hint")}
                </ThemedText>
              </ThemedView>
            )}

            {!isUnlimited && (
              <ThemedView style={tw`flex-row gap-3`}>
                {/* Starting stock is set once, on create (or when an unlimited
                  item starts being counted). After that it only changes
                  through Restock/Decrease or a count. */}
                {asksForStock && (
                  <ThemedView style={tw`flex-1`}>
                    <Controller
                      control={control}
                      name="quantity"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <TextInput
                          label={
                            startsCounting
                              ? t("unlimited.currentStock")
                              : t("wholeProduct.fields.currentQuantity")
                          }
                          placeholder={t("placeholders.quantity")}
                          onBlur={onBlur}
                          value={value}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                        />
                      )}
                    />
                  </ThemedView>
                )}
                <ThemedView style={tw`flex-1`}>
                  <Controller
                    control={control}
                    name="minimumQuantity"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        label={t("fields.minimumQuantity")}
                        placeholder={t("placeholders.minimumQuantity")}
                        onBlur={onBlur}
                        value={value}
                        onChangeText={onChange}
                        keyboardType="decimal-pad"
                        trailingIcon={
                          <InfoTooltip
                            text={t("wholeProduct.fields.minimumQuantityInfo")}
                          />
                        }
                      />
                    )}
                  />
                </ThemedView>
              </ThemedView>
            )}
          </ThemedView>
        </ScrollView>
      </ScreenLayout>

      <ThemedBottomSheetModal ref={linkProductSheetRef} enablePanDownToClose>
        <ActionsBottomSheet
          title={t("linkedItem.belongsToProductTitle")}
          subtitle={t("linkedItem.belongsToProductMessage")}
          items={[
            {
              icon: "hamburger",
              label: t("linkedItem.belongsToProductYes"),
              onPress: handleLinkCreatedItem,
            },
            {
              icon: "package",
              label: t("linkedItem.belongsToProductNo"),
              onPress: handleSkipLinkCreatedItem,
            },
          ]}
        />
      </ThemedBottomSheetModal>
    </KeyboardAvoidingView>
  );
}
