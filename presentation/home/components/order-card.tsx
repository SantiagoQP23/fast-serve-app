import { OrderType } from "@/core/orders/enums/order-type.enum";
import { Order } from "@/core/orders/models/order.model";
import Card from "@/presentation/theme/components/card";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { router } from "expo-router";
import React from "react";
import { useOrdersStore } from "@/presentation/orders/store/useOrdersStore";
import { useOrderStatus } from "@/presentation/orders/hooks/useOrderStatus";
import { useTranslation } from "react-i18next";
import ProgressBar from "@/presentation/theme/components/progress-bar";
import { getRelativeTime } from "@/core/i18n/utils";
import Label from "@/presentation/theme/components/label";
import { OrderStatus } from "@/core/orders/enums/order-status.enum";
import Icon from "@/presentation/theme/components/icon";
import dayjs from "dayjs";
import { useOrderPaymentStatus } from "@/presentation/orders/hooks/useOrderPaymentStatus";
import { OrderPaymentStatus } from "@/core/orders/enums/order-payment-status.enum";
import OrderSyncLabel from "@/presentation/offline/components/order-sync-label";
import { getUserDisplayName } from "@/core/auth/utils/get-user-display-name";
import { typography } from "@/constants/theme";
import { useIsOrderPaneActive } from "@/presentation/orders/context/order-pane.context";

interface OrderCardProps {
  order: Order;
}

export default function OrderCard({ order }: OrderCardProps) {
  const { t } = useTranslation(["common", "orders"]);
  const setActiveOrder = useOrdersStore((state) => state.setActiveOrder);
  const { statusText, statusIcon, labelColor } = useOrderStatus(order.status);
  const { paymentStatus } = useOrderPaymentStatus(order.paymentStatus);

  // Calculate delivery progress - handle missing details
  const hasDetails = order.details && order.details.length > 0;
  // A combo counts once, through its own line (its products have parents).
  const countedDetails = hasDetails
    ? order.details.filter((detail) => !detail.parentDetailId)
    : [];
  const totalItems = countedDetails.reduce(
    (sum, detail) => sum + detail.quantity,
    0,
  );
  const deliveredItems = countedDetails.reduce(
    (sum, detail) => sum + detail.qtyDelivered,
    0,
  );
  const deliveryProgress = totalItems > 0 ? deliveredItems / totalItems : 0;

  // Get relative time
  const relativeTime = getRelativeTime(order.deliveryTime);

  const isPaneActive = useIsOrderPaneActive();
  const isSelected = useOrdersStore(
    (state) => isPaneActive && state.activeOrder?.id === order.id,
  );

  const openOrder = () => {
    setActiveOrder(order);
    // Tablet: the order opens in the detail pane next to the list
    if (isPaneActive) return;
    router.push(`/(order)/${order.num}`);
    // router.replace("/(new-order)/order-confirmation", { withAnchor: true });
  };

  return (
    <ThemedView style={tw`mb-8    `}>
      <Card
        onPress={openOrder}
        style={isSelected ? tw`bg-secondary` : tw` `}
        variant="outline"
      >
        <ThemedView style={tw`gap-4 `}>
          {/* Header Section - Table Name */}
          <ThemedView style={tw`flex-row justify-between items-center`}>
            <ThemedView style={tw`flex-row items-center  gap-2`}>
              <Label
                text={statusText}
                color={labelColor}
                leftIcon={statusIcon}
                size="small"
              />
              {order.paymentStatus !== OrderPaymentStatus.UNPAID && (
                <Label
                  text={paymentStatus.text}
                  color={paymentStatus.color}
                  size="small"
                />
              )}
              <OrderSyncLabel orderId={order.id} />
            </ThemedView>
            <Label
              leftIcon="clock"
              text={dayjs(order.deliveryTime).format("HH:mm")}
              color="default"
              size="small"
            />
            {/* <ThemedView style={tw`flex-row items-center  gap-1`}> */}
            {/*   <Icon name="time" size={14} color={tw.color("gray-500")} /> */}
            {/*   <ThemedText type="small"> */}
            {/*     {dayjs(order.deliveryTime).format("HH:mm")} */}
            {/*   </ThemedText> */}
            {/* </ThemedView> */}
          </ThemedView>
          <ThemedView style={tw`gap-2 bg-transparent`}>
            <ThemedView
              style={tw`flex-row items-center bg-transparent justify-between`}
            >
              <ThemedText type="h4" style={{ fontFamily: typography.semibold }}>
                {order.type === OrderType.IN_PLACE
                  ? `${t("common:labels.table")} ${order.table?.name}`
                  : t("common:labels.takeAway")}{" "}
              </ThemedText>
            </ThemedView>

            {/* Meta Info Row - Time and Waiter */}
            <ThemedView
              style={tw`flex-row items-center bg-transparent gap-1 font-bold`}
            >
              {/* <ThemedText type="small" style={tw`text-gray-500 font-bold`}> */}
              {/*   {dayjs(order.createdAt).format("HH:mm")} */}
              {/* </ThemedText> */}
              {/* <ThemedText type="small" style={tw`text-gray-500`}> */}
              {/*   •{" "} */}
              {/* </ThemedText> */}
              <ThemedText type="small" style={tw`text-gray-500 `}>
                {getUserDisplayName(order.user, t("common:labels.deletedUser"))}
              </ThemedText>
            </ThemedView>
          </ThemedView>

          {/* Progress Indicator */}
          {hasDetails &&
            (order.status === OrderStatus.IN_PROGRESS ||
              order.status === OrderStatus.PENDING) && (
              <ThemedView style={tw`gap-2 bg-transparent`}>
                <ThemedView
                  style={tw`flex-row items-center bg-transparent justify-between`}
                >
                  <ThemedText type="caption" style={tw`text-gray-500`}>
                    {t("common:status.delivered")}: {deliveredItems}/
                    {totalItems}
                  </ThemedText>
                  <ThemedText type="caption" style={tw`text-gray-500`}>
                    {Math.round(deliveryProgress * 100)}%
                  </ThemedText>
                </ThemedView>
                <ProgressBar progress={deliveryProgress} height={1.5} />
              </ThemedView>
            )}

          {/* Separator */}
          {/* <ThemedView style={tw`h-px bg-gray-200`} /> */}

          {/* Bottom Metrics Row */}
          <ThemedView
            style={tw`flex-row items-center bg-transparent justify-between`}
          >
            <ThemedView style={tw`flex-row items-center bg-transparent gap-3`}>
              {/* {hasDetails && ( */}
              {/*   <> */}
              {/*     <ThemedText type="body2" style={tw`text-gray-600`}> */}
              {/*       • */}
              {/*     </ThemedText> */}
              {/*     <ThemedText type="body2" style={tw`text-gray-600`}> */}
              {/*       <Icon */}
              {/*         name="cart-outline" */}
              {/*         size={18} */}
              {/*         color={tw.color("gray-600")} */}
              {/*       />{" "} */}
              {/*       {order.details.length} */}
              {/*     </ThemedText> */}
              {/*   </> */}
              {/* )} */}
              {/* <ThemedText type="body2" style={tw`text-gray-600`}> */}
              {/*   {t("orders:details.orderNumber", { num: order.num })} */}
              {/* </ThemedText> */}
              {/* <ThemedText type="body2" style={tw`text-gray-600`}> */}
              {/*   • */}
              {/* </ThemedText> */}

              <ThemedText type="body2" style={tw`text-gray-600`}>
                <Icon
                  name="users"
                  size={18}
                  color={tw.color("gray-600")}
                />{" "}
                {order.people}
              </ThemedText>
            </ThemedView>
            <ThemedText type="h4">${order.total}</ThemedText>
          </ThemedView>
        </ThemedView>
      </Card>
    </ThemedView>
  );
}
