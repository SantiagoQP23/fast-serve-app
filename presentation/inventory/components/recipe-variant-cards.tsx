import { Pressable } from "react-native";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import Label from "@/presentation/theme/components/label";
import TextInput from "@/presentation/theme/components/text-input";
import Card from "@/presentation/theme/components/card";
import { DetailSectionTitle } from "@/presentation/theme/components/detail-card";
import type { ProductRecipe } from "@/presentation/inventory/services/product-recipe.service";
import type { RecipeIngredientDraft } from "@/presentation/inventory/store/recipeDraftStore";
import { parseAmount } from "@/presentation/menu-management/components/modifier-option-sheet";
import {
  getProductOptionAvailableQuantity,
  type ProductOption,
} from "@/core/menu/models/product-optionl.model";
import { getInventoryStockStatus } from "@/core/inventory/models/inventory-item.model";

/**
 * The variants that get a card: inactive ones keep their recipe but only
 * show while they use something.
 */
export const recipeCardVariants = (
  recipe: ProductRecipe | undefined,
  lines: RecipeIngredientDraft[],
) =>
  (recipe?.variants ?? []).filter(
    (variant) =>
      variant.isActive ||
      lines.some((line) => line.quantities[variant.id] !== undefined),
  );

/** One ingredient; tappable only when `onPress` is given. */
function IngredientRow({
  line,
  variantId,
  amounts,
  isLast,
  onPress,
  onChangeAmount,
}: {
  line: RecipeIngredientDraft;
  /** The card's variant: whose amount the row shows and edits. */
  variantId: number;
  /**
   * "150 g" for the card's variant; empty for an unlimited insumo without
   * an amount; null while the amount is missing.
   */
  amounts: string | null;
  isLast: boolean;
  onPress?: () => void;
  /** Turns the amount into an input. */
  onChangeAmount?: (raw: string) => void;
}) {
  const { t } = useTranslation("inventory");
  const discount = parseAmount(line.discount);
  const status = getInventoryStockStatus(line.inventoryItem);
  const raw = line.quantities[variantId] ?? "";

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${line.inventoryItem.name}, ${
        amounts ?? t("productRecipe.missingAmount")
      }`}
      style={({ pressed }) =>
        tw.style(
          "flex-row items-center gap-3 py-3 min-h-16",
          !isLast && "border-b border-divider",
          pressed && "opacity-70",
        )
      }
    >
      {/* Labels go under the amount and the name, not just the name */}
      <ThemedView style={tw`flex-1 gap-1 bg-transparent`}>
        <ThemedView style={tw`flex-row items-start gap-3 bg-transparent`}>
          {!onChangeAmount && amounts ? (
            <ThemedText
              // Keeps short amounts in a column so the names line up
              style={[tw`min-w-12`, { fontFamily: typography.bold }]}
            >
              {amounts}
            </ThemedText>
          ) : null}
          <ThemedText
            style={[tw`flex-1`, { fontFamily: typography.medium }]}
            numberOfLines={2}
          >
            {line.inventoryItem.name}
          </ThemedText>
        </ThemedView>
        {!onChangeAmount && amounts === null && (
          <ThemedText type="small" style={{ fontFamily: typography.bold }}>
            {t("productRecipe.missingAmount")}
          </ThemedText>
        )}
        {(line.removable ||
          line.inventoryItem.isUnlimited ||
          status === "critical" ||
          status === "low") && (
          <ThemedView style={tw`flex-row flex-wrap gap-1.5 bg-transparent`}>
            {line.removable && (
              <Label
                size="small"
                color="default"
                text={
                  discount > 0
                    ? `${t("productRecipe.removable")} · −${formatCurrency(discount)}`
                    : t("productRecipe.removable")
                }
              />
            )}
            {line.inventoryItem.isUnlimited && (
              <Label size="small" color="default" text={t("unlimited.label")} />
            )}
            {status === "critical" && (
              <Label size="small" color="error" text={t("productRecipe.out")} />
            )}
            {status === "low" && (
              <Label
                size="small"
                color="warning"
                text={t("productRecipe.low")}
              />
            )}
          </ThemedView>
        )}
      </ThemedView>
      {onChangeAmount ? (
        <TextInput
          value={raw}
          onChangeText={(text) =>
            // Digits and one decimal separator
            onChangeAmount(text.replace(",", ".").replace(/[^0-9.]/g, ""))
          }
          placeholder="0"
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel={`${line.inventoryItem.name}, ${t("productRecipe.amountPerServing")}`}
          containerStyle={tw`w-32`}
          style={tw`text-right`}
          trailingIcon={
            <ThemedText type="small" style={tw`text-gray-500`}>
              {t(`units.${line.inventoryItem.unit}`, {
                count: parseAmount(raw) || 0,
              })}
            </ThemedText>
          }
        />
      ) : null}
    </Pressable>
  );
}

/**
 * A recipe's ingredients, one card per variant listing only what it uses
 * (a single "Ingredientes" card without variants). Read-only unless
 * `onPressLine` / `onChangeAmount` are given.
 */
export default function RecipeVariantCards({
  recipe,
  lines,
  options,
  onPressLine,
  onChangeAmount,
}: {
  recipe: ProductRecipe | undefined;
  lines: RecipeIngredientDraft[];
  /** The product's variants, for how many servings the stock covers. */
  options?: ProductOption[];
  onPressLine?: (line: RecipeIngredientDraft) => void;
  /** Edits the line's amount for one variant inline. */
  onChangeAmount?: (
    line: RecipeIngredientDraft,
    variantId: number,
    raw: string,
  ) => void;
}) {
  const { t } = useTranslation("inventory");
  if (!lines.length) return null;

  const variants = recipeCardVariants(recipe, lines);
  const multiVariant = variants.length > 1;

  /** The line's amount for one variant (see IngredientRow's `amounts`). */
  const amountFor = (line: RecipeIngredientDraft, variantId: number) => {
    const raw = line.quantities[variantId]?.trim() ?? "";
    // An unlimited insumo with no amount: its Label says enough.
    if (raw === "") return line.inventoryItem.isUnlimited ? "" : null;
    const amount = parseAmount(raw);
    return `${amount} ${t(`units.${line.inventoryItem.unit}`, { count: amount })}`;
  };

  /** How many servings the stock covers; null when it isn't counted. */
  const availableFor = (variantId: number) => {
    const option = options?.find((item) => item.id === variantId);
    return option ? getProductOptionAvailableQuantity(option) : null;
  };

  const singleCount =
    !multiVariant && variants[0] ? availableFor(variants[0].id) : null;

  return (
    <>
      {singleCount !== null && (
        <ThemedText
          type="small"
          style={[tw`text-gray-500`, { fontFamily: typography.medium }]}
        >
          {t("productRecipe.enoughFor", { list: String(singleCount) })}
        </ThemedText>
      )}

      {(multiVariant ? variants : variants.slice(0, 1)).map((variant) => {
        const variantLines = multiVariant
          ? lines.filter((line) => line.quantities[variant.id] !== undefined)
          : lines;
        const count = availableFor(variant.id);
        return (
          <ThemedView key={variant.id} style={tw`gap-2 bg-transparent`}>
            <DetailSectionTitle
              title={
                multiVariant ? variant.name : t("productRecipe.sectionTitle")
              }
              action={
                multiVariant ? (
                  !variant.isActive ? (
                    <Label text={t("status.inactive")} size="small" />
                  ) : count !== null ? (
                    <ThemedText
                      type="small"
                      style={[
                        tw`text-gray-500`,
                        { fontFamily: typography.medium },
                      ]}
                    >
                      {t("productRecipe.enoughFor", { list: count })}
                    </ThemedText>
                  ) : undefined
                ) : undefined
              }
            />
            <Card variant="outline" style={tw`px-5 py-1`}>
              {variantLines.length === 0 ? (
                <ThemedText type="small" style={tw`text-gray-500 py-3`}>
                  {t("productRecipe.rowEmpty")}
                </ThemedText>
              ) : (
                variantLines.map((line, index) => (
                  <IngredientRow
                    key={line.inventoryItemId}
                    line={line}
                    variantId={variant.id}
                    amounts={amountFor(line, variant.id)}
                    isLast={index === variantLines.length - 1}
                    onPress={onPressLine ? () => onPressLine(line) : undefined}
                    onChangeAmount={
                      onChangeAmount
                        ? (raw) => onChangeAmount(line, variant.id, raw)
                        : undefined
                    }
                  />
                ))
              )}
            </Card>
          </ThemedView>
        );
      })}
    </>
  );
}
