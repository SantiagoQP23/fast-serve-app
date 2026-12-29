import { useRef } from "react";
import { ScrollView } from "react-native";
import type { BottomSheetMethods } from "@expo/ui/community/bottom-sheet";

import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import Icon, { type IconName } from "@/presentation/theme/components/icon";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { router } from "expo-router";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import Button from "@/presentation/theme/components/button";
import { typography } from "@/constants/theme";
import SubscriptionStatusLabel from "@/presentation/subscriptions/components/subscription-status-label";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import IconButton from "@/presentation/theme/components/icon-button";
import { GroupedList } from "@/presentation/theme/components/grouped-list";
import Avatar from "@/presentation/theme/components/avatar";
import UserInfoBottomSheet from "@/presentation/auth/components/user-info-bottom-sheet";
import OnboardingChecklistCard from "@/presentation/onboarding/components/onboarding-checklist-card";

interface ManageOption {
  key: string;
  icon: IconName;
  label: string;
  /** One line on what's inside, so the label's jargon explains itself. */
  description: string;
  onPress: () => void;
}

export default function ManageScreen() {
  const { t } = useTranslation("auth");
  const { user, currentRestaurant } = useAuthStore();
  const userInfoSheetRef = useRef<BottomSheetMethods>(null);

  const isAdmin = isAdminLevelRole(user?.role?.name);
  const subscription = currentRestaurant?.subscription;

  // Not linked from here (routes still registered): the menu, sections,
  // categories, products, tags and option groups live in the Productos tab
  // (Menú page); inventory is hidden for now.

  /** People and the work they do. */
  const teamOptions: ManageOption[] = [
    {
      key: "tasks",
      icon: "list-checks",
      label: isAdmin ? t("tasks:manageTitle") : t("tasks:title"),
      description: isAdmin
        ? t("manage.descriptions.tasksAdmin")
        : t("manage.descriptions.tasks"),
      onPress: () => router.push(isAdmin ? "/tasks/lists" : "/tasks"),
    },
    ...(isAdmin
      ? [
          {
            key: "staff",
            icon: "users" as const,
            label: t("manage.staff"),
            description: t("manage.descriptions.staff"),
            onPress: () => router.push("/staff"),
          },
          {
            key: "authorizationCodes",
            icon: "key-round" as const,
            label: t("manage.authorizationCodes"),
            description: t("manage.descriptions.authorizationCodes"),
            onPress: () =>
              router.push("/(profile)/restaurant/authorization-codes"),
          },
        ]
      : []),
  ];

  /** How the place is set up. */
  const placeOptions: ManageOption[] = [
    {
      key: "tables",
      icon: "layout-grid",
      label: t("manage.tables"),
      description: t("manage.descriptions.tables"),
      onPress: () => router.push("/(profile)/tables"),
    },
    {
      key: "productionAreas",
      icon: "package",
      label: t("manage.productionAreas"),
      description: t("manage.descriptions.productionAreas"),
      onPress: () => router.push("/(profile)/production/areas"),
    },
    {
      key: "paymentMethods",
      icon: "credit-card",
      label: t("manage.paymentMethods"),
      description: t("manage.descriptions.paymentMethods"),
      onPress: () => router.push("/(profile)/payment-methods"),
    },
    {
      key: "restaurantSettings",
      icon: "sliders-horizontal",
      label: t("manage.restaurantSettings"),
      description: t("manage.descriptions.restaurantSettings"),
      onPress: () => router.push("/(profile)/restaurant/settings"),
    },
  ];

  /** Money: what each dish costs to make (owners and admins). */
  const businessOptions: ManageOption[] = isAdmin
    ? [
        {
          key: "productCosts",
          icon: "calculator",
          label: t("inventory:costs.listTitle"),
          description: t("manage.descriptions.productCosts"),
          onPress: () => router.push("/(profile)/menu/costs"),
        },
      ]
    : [];

  const groups = [
    { key: "team", title: t("manage.team"), options: teamOptions },
    { key: "place", title: t("manage.place"), options: placeOptions },
    {
      key: "business",
      title: t("manage.business"),
      options: businessOptions,
    },
  ].filter((group) => group.options.length);

  const renderManageOption = (option: ManageOption) => (
    <ThemedView style={tw`flex-row items-center gap-4`}>
      <Icon name={option.icon} color={tw.color("on-surface")} size={22} />
      <ThemedView style={tw`flex-1 gap-0.5`}>
        <ThemedText style={{ fontFamily: typography.medium }}>
          {option.label}
        </ThemedText>
        <ThemedText type="small" style={tw`text-gray-500`}>
          {option.description}
        </ThemedText>
      </ThemedView>
      <Icon name="chevron-right" size={20} color={tw.color("primary")} />
    </ThemedView>
  );

  return (
    <ScreenLayout style={tw`px-4 pt-8 flex-1 gap-4`}>
      <ThemedView style={tw`items-center gap-2 flex-row justify-between`}>
        <ThemedText type="h3">Teikio</ThemedText>
        <ThemedView style={tw`items-center gap-3 flex-row`}>
          <Avatar
            name={user?.person?.firstName}
            variant="surface"
            size={36}
            onPress={() => userInfoSheetRef.current?.present()}
          />
          <IconButton
            onPress={() => router.push("/(profile)/account/settings")}
            icon="settings"
            size={22}
          ></IconButton>
        </ThemedView>
      </ThemedView>

      <ScrollView showsVerticalScrollIndicator={false}>
        <ThemedView style={tw`my-4`} />

        {/* Restaurant summary */}
        <ThemedView style={tw` gap-2`}>
          <ThemedText type="h1">{currentRestaurant?.name}</ThemedText>
          {currentRestaurant?.parentRestaurant && (
            <ThemedText type="body2" style={tw`text-gray-500`}>
              {t("createBranch.branchOf", {
                name: currentRestaurant.parentRestaurant.name,
              })}
            </ThemedText>
          )}
          {subscription?.plan && (
            <ThemedView style={tw`flex-row items-center gap-2`}>
              <ThemedText
                type="body2"
                style={[{ fontFamily: typography.medium }]}
              >
                {t("manage.subscription.plan")}: {subscription.plan.name}
              </ThemedText>
              <SubscriptionStatusLabel status={subscription.status} />
            </ThemedView>
          )}
        </ThemedView>
        <ThemedView style={tw`flex-row mb-8 gap-2`}>
          <Button
            label={t("manage.manageRestaurant")}
            onPress={() => router.push("/(profile)/restaurant/info")}
            variant="outline"
            leftIcon="store"
            size="extra-small"
            style={tw`mt-4`}
          />
          {/* Switch, add a new restaurant or a branch, join with QR. */}
          <Button
            label={t("manage.myRestaurants")}
            onPress={() => router.push("/(profile)/restaurant/list")}
            variant="outline"
            leftIcon="arrow-left-right"
            size="extra-small"
            style={tw`mt-4`}
          />
        </ThemedView>

        <OnboardingChecklistCard />

        <ThemedView style={tw`my-6 gap-8`}>
          {groups.map((group) => (
            <ThemedView key={group.key} style={tw`gap-1`}>
              <ThemedText
                type="body2"
                style={tw`text-on-surface`}
                accessibilityRole="header"
              >
                {group.title}
              </ThemedText>
              <GroupedList
                data={group.options}
                keyExtractor={(option) => option.key}
                onItemPress={(option) => option.onPress()}
                renderItem={renderManageOption}
              />
            </ThemedView>
          ))}
        </ThemedView>
      </ScrollView>

      <UserInfoBottomSheet ref={userInfoSheetRef} user={user} />
    </ScreenLayout>
  );
}
