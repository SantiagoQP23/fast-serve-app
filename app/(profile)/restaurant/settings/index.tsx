import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
} from "react-native";
import Icon from "@/presentation/theme/components/icon";
import { useTranslation } from "@/core/i18n/hooks/useTranslation";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { isAdminLevelRole } from "@/core/auth/models/user.model";
import { useRestaurantSettings } from "@/presentation/restaurant/hooks/useRestaurantSettings";
import {
  DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK,
  DEFAULT_LOW_STOCK_EMAIL_HOUR,
  DEFAULT_ORDER_PREP_TIME,
  DEFAULT_TASKS_DAY_START_HOUR,
} from "@/core/restaurant/models/restaurant-settings.model";
import { ScreenLayout } from "@/presentation/theme/layout/screen-layout";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Button from "@/presentation/theme/components/button";
import Card from "@/presentation/theme/components/card";
import Switch from "@/presentation/theme/components/switch";
import TimeSelector from "@/presentation/theme/components/time-selector";
import HourWheelBottomSheet, {
  HourWheelBottomSheetRef,
} from "@/presentation/theme/components/hour-wheel-bottom-sheet";
import tw from "@/presentation/theme/lib/tailwind";

const MAX_ORDER_PREP_TIME = 600;

const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export default function RestaurantSettingsScreen() {
  const { t } = useTranslation("auth");
  const { user } = useAuthStore();
  const canEdit = isAdminLevelRole(user?.role?.name);
  const { getAllQuery, settings, updateSettings } = useRestaurantSettings();
  const { isLoading, isError, refetch, isRefetching } = getAllQuery;

  const savedPrepTime = settings?.ORDER_PREP_TIME ?? DEFAULT_ORDER_PREP_TIME;
  // null until the user edits the field, so it follows the loaded value
  const [draftPrepTime, setDraftPrepTime] = useState<number | null>(null);
  const prepTime = draftPrepTime ?? savedPrepTime;

  const handleDonePrepTime = async (value: number) => {
    await updateSettings.mutateAsync({ ORDER_PREP_TIME: value });
  };

  const lowStockHourSheetRef = useRef<HourWheelBottomSheetRef>(null);
  // No draft here on purpose: the row must keep showing the saved hour
  // while the sheet is open and only move once the mutation succeeds.
  const lowStockEmailHour =
    settings?.LOW_STOCK_EMAIL_HOUR ?? DEFAULT_LOW_STOCK_EMAIL_HOUR;

  const handleDoneLowStockHour = async (hour: number) => {
    if (hour === lowStockEmailHour) return;
    await updateSettings.mutateAsync({ LOW_STOCK_EMAIL_HOUR: hour });
  };

  const dayStartSheetRef = useRef<HourWheelBottomSheetRef>(null);
  const tasksDayStartHour =
    settings?.TASKS_DAY_START_HOUR ?? DEFAULT_TASKS_DAY_START_HOUR;

  const handleDoneDayStart = async (hour: number) => {
    if (hour === tasksDayStartHour) return;
    await updateSettings.mutateAsync({ TASKS_DAY_START_HOUR: hour });
  };

  // While saving, show the new value so the switch doesn't jump back.
  const pendingAllowOrdersWithoutStock = updateSettings.isPending
    ? updateSettings.variables?.ALLOW_ORDERS_WITHOUT_STOCK
    : undefined;
  const allowOrdersWithoutStock =
    typeof pendingAllowOrdersWithoutStock === "boolean"
      ? pendingAllowOrdersWithoutStock
      : (settings?.ALLOW_ORDERS_WITHOUT_STOCK ??
        DEFAULT_ALLOW_ORDERS_WITHOUT_STOCK);

  const handleToggleAllowOrdersWithoutStock = (value: boolean) => {
    updateSettings.mutate({ ALLOW_ORDERS_WITHOUT_STOCK: value });
  };

  return (
    <KeyboardAvoidingView
      style={tw`flex-1`}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScreenLayout style={tw`px-4 pt-4 flex-1 gap-4`}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={tw`pb-8`}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
          }
        >
          {isLoading && (
            <ThemedView style={tw`items-center py-8 gap-3`}>
              <Icon name="settings" size={48} color={tw.color("gray-400")} />
              <ThemedText type="body1" style={tw`text-gray-500`}>
                {t("restaurantSettings.loading")}
              </ThemedText>
            </ThemedView>
          )}

          {isError && (
            <ThemedView style={tw`items-center py-8 gap-3`}>
              <Icon name="circle-alert" size={48} color={tw.color("red-500")} />
              <ThemedText type="body1" style={tw`text-red-500`}>
                {t("restaurantSettings.loadError")}
              </ThemedText>
              <Button
                label={t("restaurantSettings.retry")}
                onPress={() => refetch()}
                variant="outline"
              />
            </ThemedView>
          )}

          {!isLoading && !isError && (
            <ThemedView style={tw`gap-4`}>
              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("restaurantSettings.ordersGroup")}
              </ThemedText>
              <Card
                style={tw`gap-3 p-4 rounded-3xl flex-row items-center justify-between`}
              >
                <ThemedText type="body1">
                  {t("restaurantSettings.orderPrepTime.title")}
                </ThemedText>
                <TimeSelector
                  pickerTitle={t(
                    "restaurantSettings.orderPrepTime.pickerTitle",
                  )}
                  pickerDescription={t(
                    "restaurantSettings.orderPrepTime.description",
                  )}
                  doneLabel={t("restaurantSettings.orderPrepTime.done")}
                  hoursUnit={t("restaurantSettings.orderPrepTime.hoursUnit")}
                  minutesUnit={t(
                    "restaurantSettings.orderPrepTime.minutesUnit",
                  )}
                  value={prepTime}
                  onChange={setDraftPrepTime}
                  onDone={handleDonePrepTime}
                  maxMinutes={MAX_ORDER_PREP_TIME}
                  editable={canEdit}
                />
              </Card>

              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("restaurantSettings.inventoryGroup")}
              </ThemedText>
              <Card
                style={tw`gap-3 p-4 rounded-3xl flex-row items-center justify-between`}
              >
                <ThemedView style={tw`flex-1 gap-1`}>
                  <ThemedText type="body1">
                    {t("restaurantSettings.lowStockEmailHour.title")}
                  </ThemedText>
                  <ThemedText type="small" style={tw`text-gray-500`}>
                    {t("restaurantSettings.lowStockEmailHour.description")}
                  </ThemedText>
                </ThemedView>
                <Pressable
                  onPress={() => lowStockHourSheetRef.current?.present()}
                  disabled={!canEdit}
                  style={tw`flex-row items-center gap-1`}
                >
                  <ThemedText type="body1">
                    {formatHour(lowStockEmailHour)}
                  </ThemedText>
                  {canEdit && (
                    <Icon
                      name="chevron-down"
                      size={16}
                      color={tw.color("gray-400")}
                    />
                  )}
                </Pressable>
              </Card>
              <Card style={tw`gap-1 p-4 rounded-3xl`}>
                <Switch
                  label={t("restaurantSettings.allowOrdersWithoutStock.title")}
                  value={allowOrdersWithoutStock}
                  onValueChange={handleToggleAllowOrdersWithoutStock}
                  disabled={!canEdit || updateSettings.isPending}
                />
                <ThemedText type="small" style={tw`text-gray-500`}>
                  {t("restaurantSettings.allowOrdersWithoutStock.description")}
                </ThemedText>
              </Card>

              <ThemedText type="small" style={tw`text-gray-500`}>
                {t("tasks:settings.group")}
              </ThemedText>
              <Card
                style={tw`gap-3 p-4 rounded-3xl flex-row items-center justify-between`}
              >
                <ThemedView style={tw`flex-1 gap-1`}>
                  <ThemedText type="body1">
                    {t("tasks:settings.dayStart.title")}
                  </ThemedText>
                  <ThemedText type="small" style={tw`text-gray-500`}>
                    {t("tasks:settings.dayStart.description")}
                  </ThemedText>
                </ThemedView>
                <Pressable
                  onPress={() => dayStartSheetRef.current?.present()}
                  disabled={!canEdit}
                  style={tw`flex-row items-center gap-1`}
                >
                  <ThemedText type="body1">
                    {formatHour(tasksDayStartHour)}
                  </ThemedText>
                  {canEdit && (
                    <Icon
                      name="chevron-down"
                      size={16}
                      color={tw.color("gray-400")}
                    />
                  )}
                </Pressable>
              </Card>
            </ThemedView>
          )}
        </ScrollView>
      </ScreenLayout>

      <HourWheelBottomSheet
        ref={lowStockHourSheetRef}
        title={t("restaurantSettings.lowStockEmailHour.pickerTitle")}
        doneLabel={t("restaurantSettings.lowStockEmailHour.done")}
        value={lowStockEmailHour}
        onDone={handleDoneLowStockHour}
        accessibilityLabel={t("restaurantSettings.lowStockEmailHour.title")}
      />
      <HourWheelBottomSheet
        ref={dayStartSheetRef}
        title={t("tasks:settings.dayStart.pickerTitle")}
        doneLabel={t("tasks:settings.dayStart.done")}
        value={tasksDayStartHour}
        onDone={handleDoneDayStart}
        accessibilityLabel={t("tasks:settings.dayStart.title")}
      />
    </KeyboardAvoidingView>
  );
}
