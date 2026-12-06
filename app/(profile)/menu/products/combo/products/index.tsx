import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { router } from "expo-router";

import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { formatCurrency } from "@/core/i18n/utils";
import type { Category } from "@/core/menu/models/category.model";
import { isComboProduct, type Product } from "@/core/menu/models/product.model";
import InventoryScreenHeader from "@/presentation/inventory/components/screen-header";
import type { ComboDraftItem } from "@/presentation/menu-management/components/combo-contents-editor";
import { useComboPickerStore } from "@/presentation/menu-management/store/useComboPickerStore";
import { useMenu } from "@/presentation/restaurant-menu/hooks/useMenu";
import Button from "@/presentation/theme/components/button";
import Checkbox from "@/presentation/theme/components/checkbox";
import IconButton from "@/presentation/theme/components/icon-button";
import Separator from "@/presentation/theme/components/separator";
import TabBar from "@/presentation/theme/components/tab-bar";
import TabPager from "@/presentation/theme/components/tab-pager";
import TextInput from "@/presentation/theme/components/text-input";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";

type Candidate = { product: Product; options: Product["options"] };
type CategoryGroup = {
  id: string;
  name: string;
  candidates: Candidate[];
  optionIds: number[];
};

/**
 * Menu products to put in a combo, by section and category, with search.
 * Fixed products: each picked product becomes its own part. A choice: a
 * category's or a product's checkbox picks all of it (decision 4). Combos
 * can't go inside combos (decision 6). The editor takes what's picked from
 * useComboPickerStore when it's back on screen.
 */
export default function ComboProductsPickerScreen() {
  const { t } = useTranslation(["menuManagement", "common"]);
  const { sections, categories, products } = useMenu();
  const choice = useComboPickerStore((state) => state.choice);
  const initial = useComboPickerStore((state) => state.initial);
  const finish = useComboPickerStore((state) => state.finish);
  const [picked, setPicked] = useState<ComboDraftItem[]>(initial);
  const [search, setSearch] = useState("");
  const [selectedSection, setSection] = useState("");

  const candidatesByCategory = useMemo(() => {
    const byCategory = new Map<string, Candidate[]>();
    products
      .filter((product) => !isComboProduct(product) && product.isActive)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((product) => {
        const options = product.options.filter((option) => option.isActive);
        if (options.length === 0) return;
        const categoryId = product.category?.id ?? "";
        const list = byCategory.get(categoryId) ?? [];
        list.push({ product, options });
        byCategory.set(categoryId, list);
      });
    return byCategory;
  }, [products]);

  const toGroup = useCallback(
    (category: Category, candidates: Candidate[]): CategoryGroup => ({
      id: category.id,
      name: category.name,
      candidates,
      optionIds: candidates.flatMap(({ options }) =>
        options.map((option) => option.id),
      ),
    }),
    [],
  );

  // Sections and their categories that hold a product to pick.
  const groupsBySection = useMemo(() => {
    const bySection = new Map<string, CategoryGroup[]>();
    categories.forEach((category) => {
      const candidates = candidatesByCategory.get(category.id);
      if (!candidates) return;
      const list = bySection.get(category.sectionId) ?? [];
      list.push(toGroup(category, candidates));
      bySection.set(category.sectionId, list);
    });
    return bySection;
  }, [categories, candidatesByCategory, toGroup]);
  const sectionTabs = useMemo(
    () =>
      sections
        .filter((section) => groupsBySection.has(section.id))
        .map((section) => ({ label: section.name, value: section.id })),
    [sections, groupsBySection],
  );
  const section = selectedSection || sectionTabs[0]?.value || "";

  // Search spans every section, still grouped by category.
  const term = search.trim().toLowerCase();
  const searchGroups = useMemo(() => {
    if (!term) return [];
    return categories.flatMap((category) => {
      const candidates = (candidatesByCategory.get(category.id) ?? []).filter(
        ({ product }) => product.name.toLowerCase().includes(term),
      );
      return candidates.length > 0 ? [toGroup(category, candidates)] : [];
    });
  }, [term, categories, candidatesByCategory, toGroup]);

  const findProductId = (optionId: number) =>
    products.find((product) =>
      product.options.some((option) => option.id === optionId),
    )?.id ?? "";

  const isPicked = (optionId: number) =>
    picked.some((item) => item.productOptionId === optionId);

  /** Picks or drops every option in `optionIds`, keeping picked ones as is. */
  const setPickedOptions = (optionIds: number[], value: boolean) =>
    setPicked((current) => {
      const rest = current.filter(
        (item) => !optionIds.includes(item.productOptionId),
      );
      if (!value) return rest;
      return [
        ...rest,
        ...optionIds.map(
          (productOptionId) =>
            current.find((i) => i.productOptionId === productOptionId) ?? {
              productId: findProductId(productOptionId),
              productOptionId,
              priceDelta: 0,
              isDefault: false,
            },
        ),
      ];
    });

  const toggle = (optionId: number) =>
    setPickedOptions([optionId], !isPicked(optionId));

  const toggleAll = (optionIds: number[]) =>
    setPickedOptions(optionIds, !optionIds.every(isPicked));

  const handleDone = () => {
    finish(picked);
    router.back();
  };

  const price = (value: number) => (
    <ThemedText type="body2" style={tw`text-gray-600`}>
      {formatCurrency(value)}
    </ThemedText>
  );

  const renderCandidate = ({ product, options }: Candidate) => {
    if (options.length === 1) {
      const [option] = options;
      return (
        <ThemedView key={product.id} style={tw`py-1 bg-transparent`}>
          <Checkbox
            labelType="body1"
            label={product.name}
            value={isPicked(option.id)}
            onValueChange={() => toggle(option.id)}
            trailing={price(option.price)}
          />
        </ThemedView>
      );
    }

    // In a fixed part each variant is its own product, so only a choice
    // picks them all from the product's name.
    const ids = options.map((option) => option.id);
    return (
      <ThemedView key={product.id} style={tw`bg-transparent`}>
        {choice ? (
          <ThemedView style={tw`py-1 bg-transparent`}>
            <Checkbox
              labelType="body1"
              label={product.name}
              value={ids.every(isPicked)}
              onValueChange={() => toggleAll(ids)}
            />
          </ThemedView>
        ) : (
          <ThemedText type="body1" style={tw`py-3`} numberOfLines={1}>
            {product.name}
          </ThemedText>
        )}
        {options.map((option) => (
          <ThemedView key={option.id} style={tw`py-1 pl-8 bg-transparent`}>
            <Checkbox
              labelType="body1"
              label={option.name}
              value={isPicked(option.id)}
              onValueChange={() => toggle(option.id)}
              trailing={price(option.price)}
            />
          </ThemedView>
        ))}
      </ThemedView>
    );
  };

  const renderGroup = (group: CategoryGroup, index: number) => {
    const all = group.optionIds.every(isPicked);
    return (
      <ThemedView key={group.id} style={tw`bg-transparent`}>
        {index > 0 && <Separator style={tw`my-3`} />}
        {choice ? (
          // Checkbox's own label can't be bigger and semibold, so the title
          // sits next to a bare box and the row is one target.
          <Pressable
            onPress={() => toggleAll(group.optionIds)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: all }}
            accessibilityLabel={group.name}
            style={({ pressed }) => [
              tw`flex-row items-center gap-3 min-h-12`,
              pressed && tw`opacity-80`,
            ]}
          >
            <Checkbox
              value={all}
              onValueChange={() => toggleAll(group.optionIds)}
            />
            <ThemedText type="h4" style={tw`flex-1`} numberOfLines={1}>
              {group.name}
            </ThemedText>
          </Pressable>
        ) : (
          <ThemedText type="h4" style={tw`py-2`} numberOfLines={1}>
            {group.name}
          </ThemedText>
        )}
        {group.candidates.map(renderCandidate)}
      </ThemedView>
    );
  };

  const renderGroups = (groups: CategoryGroup[]) => (
    <ScrollView
      style={tw`flex-1`}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={tw`pb-8`}
    >
      {groups.length > 0 ? (
        groups.map(renderGroup)
      ) : (
        <ThemedText type="body2" style={tw`text-gray-500 text-center py-8`}>
          {t("combo.noProducts")}
        </ThemedText>
      )}
    </ScrollView>
  );

  return (
    <ScreenLayout style={tw`px-4 pt-8 flex-1 gap-4`}>
      <InventoryScreenHeader
        title={choice ? t("combo.pickProducts") : t("combo.addFixed")}
      />
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t("combo.searchProducts")}
        icon="search"
        containerStyle={tw`rounded-full`}
        returnKeyType="search"
        autoCorrect={false}
        trailingIcon={
          search ? (
            <IconButton
              icon="circle-x"
              onPress={() => setSearch("")}
              accessibilityLabel={t("common:actions.clear")}
            />
          ) : undefined
        }
      />
      {term ? (
        renderGroups(searchGroups)
      ) : sectionTabs.length > 0 ? (
        <>
          <TabBar
            scrollable
            textType="h4"
            tabs={sectionTabs}
            activeTab={section}
            onChange={setSection}
          />
          {/* One page per section; only the one on screen and its
              neighbours are rendered. */}
          <TabPager
            tabs={sectionTabs}
            activeTab={section}
            onChange={setSection}
            keepVisited={false}
            renderScene={(sectionId: string) =>
              renderGroups(groupsBySection.get(sectionId) ?? [])
            }
          />
        </>
      ) : (
        renderGroups([])
      )}
      <ThemedView style={tw`pb-2 bg-transparent`}>
        <Button
          label={t("combo.usePicked", { count: picked.length })}
          disabled={picked.length === 0}
          onPress={handleDone}
        />
      </ThemedView>
    </ScreenLayout>
  );
}
