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
import {
  costPercent,
  formatUnitCost,
  isHighCost,
  recipeCost,
  roundMoney,
} from "@/core/inventory/models/inventory-cost.model";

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
  cost,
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
  /**
   * What this line costs in one serving (owners and admins): a number,
   * null when the insumo has no cost yet, undefined to show nothing.
   */
  cost?: number | null;
  onPress?: () => void;
  /** Turns the amount into an input. */
  onChangeAmount?: (raw: string) => void;
}) {
  const { t } = useTranslation("inventory");
  const discount = parseAmount(line.discount);
  const costText =
    cost === undefined
      ? null
      : cost === null
        ? t("costs.none")
        : formatUnitCost(roundMoney(cost) || cost);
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
        {/* While editing, the amount input takes the right side */}
        {onChangeAmount && costText && (
          <ThemedText type="small" style={tw`text-gray-500`}>
            {costText}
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
      {!onChangeAmount && costText ? (
        <ThemedText
          type="small"
          style={[tw`text-gray-500`, { fontVariant: ["tabular-nums"] }]}
        >
          {costText}
        </ThemedText>
      ) : null}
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
  costs,
  onPressLine,
  onChangeAmount,
}: {
  recipe: ProductRecipe | undefined;
  lines: RecipeIngredientDraft[];
  /** The product's variants, for how many servings the stock covers. */
  options?: ProductOption[];
  /**
   * Insumo costs by id (owners and admins): each row shows its cost and
   * each variant its total against the price (plans/costo-platos.md).
   */
  costs?: Map<string, number | null>;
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

  /** One serving of the line on a variant; see IngredientRow's `cost`. */
  const lineCost = (line: RecipeIngredientDraft, variantId: number) => {
    if (!costs) return undefined;
    const raw = line.quantities[variantId]?.trim() ?? "";
    const unitCost = costs.get(line.inventoryItemId);
    if (raw === "") return undefined;
    if (unitCost === null || unitCost === undefined)
      return line.inventoryItem.isUnlimited ? undefined : null;
    return parseAmount(raw) * unitCost;
  };

  const variantCost = (variantId: number, variantLines: typeof lines) =>
    recipeCost(
      variantLines.map((line) => {
        const raw = line.quantities[variantId]?.trim() ?? "";
        return {
          inventoryItemId: line.inventoryItemId,
          isUnlimited: line.inventoryItem.isUnlimited,
          quantity: raw === "" ? null : parseAmount(raw),
        };
      }),
      costs!,
    );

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
                    cost={lineCost(line, variant.id)}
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
            {costs && variantLines.length > 0 && (
              <VariantCostSummary
                {...variantCost(variant.id, variantLines)}
                price={options?.find((item) => item.id === variant.id)?.price}
              />
            )}
          </ThemedView>
        );
      })}
    </>
  );
}

/**
 * "Costo $2.40 · 30% del precio · Ganancia $5.60" under a variant's
 * ingredients (plans/costo-platos.md decision 19).
 */
function VariantCostSummary({
  cost,
  missingCostCount,
  price,
}: {
  cost: number;
  missingCostCount: number;
  price?: number;
}) {
  const { t } = useTranslation("inventory");
  const partial = missingCostCount > 0;
  const percent = price !== undefined ? costPercent(cost, price) : null;
  // Until every insumo has a cost the figures are a floor: "≈"
  const approx = partial ? "≈ " : "";
  const high = price !== undefined && !partial && isHighCost(cost, price);

  return (
    <Card variant="outline" style={tw`px-5 py-3 gap-2`}>
      <ThemedView style={tw`flex-row items-center gap-3 bg-transparent`}>
        <ThemedText
          style={[tw`flex-1`, { fontFamily: typography.semibold }]}
          accessibilityLabel={t("costs.dishCostA11y", {
            cost: formatCurrency(cost),
          })}
        >
          {t("costs.dishCost", { cost: `${approx}${formatCurrency(cost)}` })}
        </ThemedText>
        {high && <Label size="small" color="error" text={t("costs.high")} />}
      </ThemedView>
      {price !== undefined && percent !== null && (
        <ThemedText type="small" style={tw`text-gray-500`}>
          {t("costs.marginLine", {
            percent: `${approx}${percent}`,
            profit: `${approx}${formatCurrency(roundMoney(price - cost))}`,
          })}
        </ThemedText>
      )}
      {partial && (
        <ThemedView style={tw`flex-row bg-transparent`}>
          <Label
            size="small"
            color="warning"
            text={t("costs.missing", { count: missingCostCount })}
          />
        </ThemedView>
      )}
    </Card>
  );
}
