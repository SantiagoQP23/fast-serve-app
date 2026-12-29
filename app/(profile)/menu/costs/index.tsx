import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView } from "react-native";
import { router } from "expo-router";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { typography } from "@/constants/theme";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import Button from "@/presentation/theme/components/button";
import Chip from "@/presentation/theme/components/chip";
import Label from "@/presentation/theme/components/label";
import Skeleton from "@/presentation/theme/components/skeleton";
import TextInput from "@/presentation/theme/components/text-input";
import InventoryScreenHeader from "@/presentation/inventory/components/screen-header";
import {
  useCanSeeCosts,
  useProductCosts,
} from "@/presentation/inventory/hooks/useInventoryCosts";
import {
  costPercent,
  isHighCost,
  type ProductCost,
  type VariantCost,
} from "@/core/inventory/models/inventory-cost.model";

type Filter = "all" | "high" | "missing" | "noRecipe";
const FILTERS: Filter[] = ["all", "high", "missing", "noRecipe"];

interface Row {
  product: ProductCost;
  variant: VariantCost;
  /** "Seco de pollo · Familiar", or just the name with one variant. */
  name: string;
  percent: number | null;
  high: boolean;
}

const matches = (row: Row, filter: Filter) => {
  if (filter === "all") return true;
  if (filter === "noRecipe") return !row.variant.hasRecipe;
  if (filter === "missing")
    return row.variant.hasRecipe && row.variant.missingCostCount > 0;
  return row.high;
};

/**
 * "Costo de platos" (plans/costo-platos.md decision 20): every variant with
 * its price, cost and share of the price, highest share first. Owners and
 * admins only. A row opens the product's recipe.
 */
export default function ProductCostsScreen() {
  const { t } = useTranslation(["inventory", "common"]);
  const canSeeCosts = useCanSeeCosts();
  const costsQuery = useProductCosts();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const rows = useMemo<Row[]>(() => {
    const all: Row[] = [];
    for (const product of costsQuery.data ?? []) {
      // Inactive products and variants are off the menu: not worth pricing
      if (!product.isActive) continue;
      const active = product.variants.filter((variant) => variant.isActive);
      for (const variant of active) {
        const cost = variant.costMax ?? variant.cost;
        all.push({
          product,
          variant,
          name:
            active.length > 1
              ? `${product.productName} · ${variant.name}`
              : product.productName,
          percent: variant.hasRecipe ? costPercent(cost, variant.price) : null,
          high:
            variant.hasRecipe &&
            variant.missingCostCount === 0 &&
            isHighCost(cost, variant.price),
        });
      }
    }
    // Highest share first; no recipe last
    return all.sort(
      (a, b) =>
        (b.percent ?? -1) - (a.percent ?? -1) || a.name.localeCompare(b.name),
    );
  }, [costsQuery.data]);

  const term = search.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      matches(row, filter) && (!term || row.name.toLowerCase().includes(term)),
  );
  const countFor = (key: Filter) =>
    rows.filter((row) => matches(row, key)).length;

  const openRecipe = (row: Row) =>
    router.push(
      row.product.type === "COMBO"
        ? {
            pathname: "/(profile)/menu/products/detail",
            params: { productId: row.product.productId },
          }
        : {
            pathname: "/(profile)/menu/products/recipe",
            params: { productId: row.product.productId },
          },
    );

  const costText = (variant: VariantCost) => {
    const approx = variant.missingCostCount > 0 ? "≈ " : "";
    if (variant.costMax !== null && variant.costMax !== variant.cost)
      return `${approx}${formatCurrency(variant.cost)}–${formatCurrency(variant.costMax)}`;
    return `${approx}${formatCurrency(variant.cost)}`;
  };

  const percentText = (row: Row) => {
    const { variant } = row;
    const approx = variant.missingCostCount > 0 ? "≈ " : "";
    if (variant.costMax !== null && variant.costMax !== variant.cost) {
      const low = costPercent(variant.cost, variant.price);
      return low !== null && row.percent !== null
        ? `${approx}${low}–${row.percent}%`
        : null;
    }
    return row.percent !== null ? `${approx}${row.percent}%` : null;
  };

  return (
    <ScreenLayout style={tw`flex-1 bg-background`}>
      <ThemedView style={tw`px-4 pt-8 gap-4 bg-transparent`}>
        <InventoryScreenHeader title={t("costs.listTitle")} />

        {canSeeCosts && (
          <>
            <TextInput
              placeholder={t("costs.searchPlaceholder")}
              icon="search"
              containerStyle={tw`rounded-full`}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={tw`gap-2 items-center`}
            >
              {FILTERS.map((key) => (
                <Chip
                  key={key}
                  label={
                    key === "all"
                      ? t(`costs.filters.${key}`)
                      : `${t(`costs.filters.${key}`)} (${countFor(key)})`
                  }
                  selected={filter === key}
                  onPress={() => setFilter(key)}
                />
              ))}
            </ScrollView>
          </>
        )}
      </ThemedView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={tw`px-4 pt-2 pb-8`}
        refreshControl={
          <RefreshControl
            refreshing={costsQuery.isRefetching}
            onRefresh={() => costsQuery.refetch()}
            tintColor={tw.color("primary")}
            colors={[tw.color("primary") as string]}
          />
        }
      >
        {!canSeeCosts && (
          <ThemedText type="body1" style={tw`text-gray-500 text-center py-10`}>
            {t("costs.adminsOnly")}
          </ThemedText>
        )}

        {costsQuery.isLoading && (
          <ThemedView style={tw`gap-3 pt-2 bg-transparent`}>
            {[0, 1, 2, 3, 4].map((key) => (
              <Skeleton key={key} style={tw`h-14`} />
            ))}
          </ThemedView>
        )}

        {costsQuery.isError && (
          <ThemedView style={tw`items-center py-8 gap-3`}>
            <Icon name="circle-alert" size={48} color={tw.color("red-500")} />
            <ThemedText type="body1" style={tw`text-red-500`}>
              {t("costs.loadError")}
            </ThemedText>
            <Button
              label={t("retry")}
              onPress={() => costsQuery.refetch()}
              variant="outline"
            />
          </ThemedView>
        )}

        {costsQuery.data && rows.length > 0 && (
          <ThemedText type="small" style={tw`text-gray-500 pb-2`}>
            {t("costs.listHint")}
          </ThemedText>
        )}

        {costsQuery.data && visible.length === 0 && (
          <ThemedText type="body2" style={tw`text-gray-500 text-center py-8`}>
            {rows.length === 0 ? t("costs.listEmpty") : t("noResults")}
          </ThemedText>
        )}

        {visible.map((row) => {
          const percent = percentText(row);
          return (
            <Pressable
              key={row.variant.productOptionId}
              onPress={() => openRecipe(row)}
              accessibilityRole="button"
              style={({ pressed }) =>
                tw.style(
                  "flex-row items-center gap-3 min-h-16 py-3 border-b border-divider",
                  pressed && "opacity-70",
                )
              }
            >
              <ThemedView style={tw`flex-1 gap-1 bg-transparent`}>
                <ThemedText
                  type="body1"
                  numberOfLines={2}
                  style={{ fontFamily: typography.medium }}
                >
                  {row.name}
                </ThemedText>
                <ThemedText
                  type="small"
                  style={[tw`text-gray-500`, { fontVariant: ["tabular-nums"] }]}
                >
                  {row.variant.hasRecipe
                    ? t("costs.rowLine", {
                        price: formatCurrency(row.variant.price),
                        cost: costText(row.variant),
                      })
                    : t("costs.rowNoRecipe", {
                        price: formatCurrency(row.variant.price),
                      })}
                </ThemedText>
                {(row.high || row.variant.missingCostCount > 0) && (
                  <ThemedView
                    style={tw`flex-row flex-wrap gap-1.5 bg-transparent`}
                  >
                    {row.high && (
                      <Label
                        size="small"
                        color="error"
                        text={t("costs.high")}
                      />
                    )}
                    {row.variant.missingCostCount > 0 && (
                      <Label
                        size="small"
                        color="warning"
                        text={t("costs.missing", {
                          count: row.variant.missingCostCount,
                        })}
                      />
                    )}
                  </ThemedView>
                )}
              </ThemedView>
              {percent && (
                <ThemedText
                  style={[
                    { fontFamily: typography.semibold },
                    { fontVariant: ["tabular-nums"] },
                  ]}
                >
                  {percent}
                </ThemedText>
              )}
              <Icon
                name="chevron-right"
                size={20}
                color={tw.color("gray-400")}
              />
            </Pressable>
          );
        })}
      </ScrollView>
    </ScreenLayout>
  );
}
