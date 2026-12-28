import { OrderStatus } from "@/core/orders/enums/order-status.enum";
import { Order } from "@/core/orders/models/order.model";
import { OrderDetailStatus } from "@/core/orders/models/order-detail.model";
import { getUserDisplayName } from "@/core/auth/utils/get-user-display-name";
import { formatCurrency } from "@/core/i18n/utils";
import Card from "@/presentation/theme/components/card";
import Label, { labelSolidStyles } from "@/presentation/theme/components/label";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import Icon from "@/presentation/theme/components/icon";
import tw from "@/presentation/theme/lib/tailwind";
import { router } from "expo-router";
import { Text } from "react-native";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { typography } from "@/constants/theme";
import { useOrdersStore } from "@/presentation/orders/store/useOrdersStore";
import { useOrderStatus } from "@/presentation/orders/hooks/useOrderStatus";
import { useOrderPaymentStatus } from "@/presentation/orders/hooks/useOrderPaymentStatus";
import {
  ElapsedTimeColor,
  useOrderElapsedTime,
} from "@/presentation/orders/hooks/useOrderElapsedTime";
import { useIsOrderPaneActive } from "@/presentation/orders/context/order-pane.context";
import { useOrderSyncState } from "@/presentation/offline/hooks/useOrderSyncState";

// Keeps the card a predictable height on Home: the rest is summarized.
const MAX_VISIBLE_ITEMS = 4;

const elapsedTextColors: Record<ElapsedTimeColor, string> = {
  success: "text-emerald-700",
  warning: "text-orange-700",
  error: "text-red-700",
};

// Ticks on its own so only the countdown re-renders, not the whole card.
function Countdown({ deliveryTime }: { deliveryTime: Date | string }) {
  const { elapsedLabel, elapsedColor, isStale } =
    useOrderElapsedTime(deliveryTime);

  if (isStale) return null;

  return (
    <ThemedText
      type="small"
      numberOfLines={1}
      style={[
        tw`${elapsedTextColors[elapsedColor]}`,
        { fontFamily: typography.semibold },
      ]}
    >
      {elapsedLabel}
    </ThemedText>
  );
}

interface TakeAwayOrderCardProps {
  order: Order;
}

/**
 * Take-away tile for Home's two-column grid: the order number to call out at pickup,
 * time left, what is still pending, how much is ready, and whether it's paid.
 */
export default function TakeAwayOrderCard({ order }: TakeAwayOrderCardProps) {
  const { t } = useTranslation(["common", "orders"]);
  const setActiveOrder = useOrdersStore((state) => state.setActiveOrder);
  const { statusText, labelColor } = useOrderStatus(order.status);
  const { paymentStatus } = useOrderPaymentStatus(order.paymentStatus);
  const syncState = useOrderSyncState(order.id);

  const isPaneActive = useIsOrderPaneActive();
  const isSelected = useOrdersStore(
    (state) => isPaneActive && state.activeOrder?.id === order.id,
  );

  const activeDetails = (order.details ?? []).filter(
    (detail) => detail.status !== OrderDetailStatus.CANCELLED,
  );

  const pendingItems = activeDetails
    .map((detail) => ({
      detail,
      remaining: detail.quantity - detail.qtyDelivered,
    }))
    .filter(({ remaining }) => remaining > 0);
  const visibleItems = pendingItems.slice(0, MAX_VISIBLE_ITEMS);
  const hiddenCount = pendingItems.length - visibleItems.length;

  // A combo counts once, through its own line (its products have parents).
  // readyQuantity already includes what was handed out.
  const countedDetails = activeDetails.filter(
    (detail) => !detail.parentDetailId,
  );
  const totalUnits = countedDetails.reduce(
    (sum, detail) => sum + detail.quantity,
    0,
  );
  const readyUnits = countedDetails.reduce(
    (sum, detail) =>
      sum +
      Math.min(
        detail.quantity,
        Math.max(detail.readyQuantity ?? 0, detail.qtyDelivered),
      ),
    0,
  );

  const isActive =
    order.status !== OrderStatus.DELIVERED &&
    order.status !== OrderStatus.CANCELLED;

  const waiterName = getUserDisplayName(
    order.user,
    t("common:labels.deletedUser"),
  );
  const notes = order.notes?.trim();

  const openOrder = () => {
    setActiveOrder(order);
    // Tablet: the order opens in the detail pane next to the list
    if (isPaneActive) return;
    router.push(`/(order)/${order.num}`);
  };

  return (
    <Card
      onPress={openOrder}
      variant="outline"
      // `grow` (not `flex-1`): content sets the height, and a shorter card
      // stretches to its row neighbour. A zero flex-basis collapsed the card.
      containerStyle={tw`grow rounded-2xl`}
      style={[
        tw`grow p-4 rounded-2xl`,
        isSelected ? tw`bg-secondary` : undefined,
      ]}
    >
      {/* Order number + due time. The section header already says take away. */}
      <ThemedView style={tw`flex-row items-center gap-2 bg-transparent`}>
        <ThemedText
          type="h4"
          numberOfLines={1}
          style={[tw`flex-1`, { fontFamily: typography.semibold }]}
        >
          #{order.num}
        </ThemedText>
        {syncState && (
          <Icon
            accessibilityLabel={
              syncState === "failed"
                ? t("orders:offline.syncFailed")
                : t("orders:offline.notSynced")
            }
            name={syncState === "failed" ? "circle-alert" : "cloud-upload"}
            size={16}
            color={tw.color(syncState === "failed" ? "red-500" : "orange-500")}
          />
        )}
        <ThemedView style={tw`flex-row items-center gap-1 bg-transparent`}>
          <Icon name="clock" size={14} color={tw.color("gray-500")} />
          <ThemedText type="body2" style={{ fontFamily: typography.medium }}>
            {dayjs(order.deliveryTime).format("HH:mm")}
          </ThemedText>
        </ThemedView>
      </ThemedView>

      {/* Status + countdown */}
      <ThemedView style={tw`flex-row gap-2 mt-2 bg-transparent`}>
        <ThemedView
          style={tw`w-[3px] rounded-full ${labelSolidStyles[labelColor ?? "default"].dot}`}
        />
        <ThemedView style={tw`flex-1 bg-transparent`}>
          <ThemedText
            type="body2"
            numberOfLines={1}
            style={{ fontFamily: typography.medium }}
          >
            {statusText}
          </ThemedText>
          {isActive && <Countdown deliveryTime={order.deliveryTime} />}
        </ThemedView>
      </ThemedView>

      {/* Waiter · notes */}
      <ThemedText type="small" numberOfLines={1} style={tw`mt-2`}>
        {waiterName}
        {notes ? ` · ${notes}` : ""}
      </ThemedText>

      {visibleItems.length > 0 && (
        <ThemedView style={tw`gap-2 mt-3 bg-transparent`}>
          {visibleItems.map(({ detail, remaining }) => {
            const isReady = detail.status === OrderDetailStatus.READY;
            const optionName =
              detail.product.options?.length > 1
                ? detail.productOption?.name
                : undefined;

            return (
              <ThemedView
                key={detail.id}
                style={tw`flex-row gap-2 bg-transparent`}
              >
                <Icon
                  name={isReady ? "circle-check" : "circle"}
                  size={16}
                  color={tw.color(isReady ? "emerald-600" : "gray-500")}
                  style={tw`mt-[2px]`}
                />
                <ThemedText
                  type="body2"
                  numberOfLines={1}
                  style={[tw`flex-1`, { fontFamily: typography.medium }]}
                >
                  {remaining > 1 && (
                    <Text style={tw`text-gray-500`}>{remaining}× </Text>
                  )}
                  {detail.product.name}
                  {optionName ? ` ${optionName}` : ""}
                </ThemedText>
              </ThemedView>
            );
          })}
          {hiddenCount > 0 && (
            <ThemedText type="small" style={tw`pl-6`}>
              {t("orders:list.moreItems", { count: hiddenCount })}
            </ThemedText>
          )}
        </ThemedView>
      )}

      {/* Payment, then ready progress · total. Pinned to the bottom so the
          footers of a row line up. */}
      <ThemedView style={tw`mt-auto pt-4 gap-2 bg-transparent`}>
        <ThemedView style={tw`flex-row bg-transparent`}>
          <Label
            text={paymentStatus.text}
            color={paymentStatus.color}
            leftIcon={paymentStatus.icon}
            size="small"
          />
        </ThemedView>
        <ThemedView
          style={tw`flex-row items-center justify-between gap-2 bg-transparent`}
        >
          <ThemedText type="small" numberOfLines={1} style={tw`flex-shrink`}>
            {totalUnits > 0
              ? t("orders:list.readyOfTotal", {
                  ready: readyUnits,
                  total: totalUnits,
                })
              : ""}
          </ThemedText>
          <ThemedText type="h4" style={{ fontFamily: typography.semibold }}>
            {formatCurrency(Number(order.total))}
          </ThemedText>
        </ThemedView>
      </ThemedView>
    </Card>
  );
}
