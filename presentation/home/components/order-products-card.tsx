import { OrderType } from "@/core/orders/enums/order-type.enum";
import { Order } from "@/core/orders/models/order.model";
import Card from "@/presentation/theme/components/card";
import { ThemedText } from "@/presentation/theme/components/themed-text";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import tw from "@/presentation/theme/lib/tailwind";
import { router } from "expo-router";
import React, { useCallback } from "react";
import { useOrdersStore } from "@/presentation/orders/store/useOrdersStore";
import { useOrderStatus } from "@/presentation/orders/hooks/useOrderStatus";
import { useTranslation } from "react-i18next";
import { getRelativeTime } from "@/core/i18n/utils";
import Label from "@/presentation/theme/components/label";
import OrderDetailCard from "@/presentation/orders/components/order-detail-card";
import OrderDeliveryTimeLabel from "@/presentation/orders/components/order-delivery-time-label";
import { useOrderPaymentStatus } from "@/presentation/orders/hooks/useOrderPaymentStatus";
import { OrderPaymentStatus } from "@/core/orders/enums/order-payment-status.enum";
import { OrderDetailStatus } from "@/core/orders/models/order-detail.model";
import Icon from "@/presentation/theme/components/icon";
import { getUserDisplayName } from "@/core/auth/utils/get-user-display-name";
import Checkbox from "@/presentation/theme/components/checkbox";
import { useMarkOrderDelivered } from "@/presentation/orders/hooks/useMarkOrderDelivered";
import { typography } from "@/constants/theme";
import { useIsOrderPaneActive } from "@/presentation/orders/context/order-pane.context";
import { OrderStatus } from "@/core/orders/enums/order-status.enum";

interface OrderProductsCardProps {
  order: Order;
}

export default function OrderProductsCard({ order }: OrderProductsCardProps) {
  const { t } = useTranslation(["common", "orders"]);
  const setActiveOrder = useOrdersStore((state) => state.setActiveOrder);
  const setActiveOrderDetail = useOrdersStore(
    (state) => state.setActiveOrderDetail,
  );
  const { statusText, statusIcon, labelColor } = useOrderStatus(order.status);
  const { paymentStatus } = useOrderPaymentStatus(order.paymentStatus);
  const { markDelivered } = useMarkOrderDelivered();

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

  const deliverableDetails = hasDetails
    ? order.details.filter(
        (detail) =>
          detail.status !== OrderDetailStatus.DELIVERED &&
          detail.status !== OrderDetailStatus.CANCELLED,
      )
    : [];
  const allDelivered = hasDetails && deliverableDetails.length === 0;
  const pendingDetails = hasDetails
    ? countedDetails.filter(
        (detail) =>
          detail.quantity !== detail.qtyDelivered &&
          detail.status !== OrderDetailStatus.CANCELLED,
      )
    : [];

  const comboChildrenOf = (detailId: string) => {
    const children = (order.details ?? []).filter(
      (detail) => detail.parentDetailId === detailId,
    );
    return children.length ? children : undefined;
  };

  const handleMarkAllDelivered = () => {
    if (deliverableDetails.length === 0) return;
    markDelivered(order, deliverableDetails);
  };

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

  const handleEditOrderDetail = useCallback(
    (orderNum: number, orderId: string, detail: any) => {
      if (order) {
        setActiveOrder(order);
        setActiveOrderDetail(detail);
        router.push(`/(order)/${orderNum}/edit-order-detail`);
      }
    },
    [setActiveOrder, setActiveOrderDetail, router],
  );

  return (
    <ThemedView style={tw`mb-8  `}>
      <Card
        style={isSelected ? tw`bg-secondary` : tw``}
        onPress={() => openOrder()}
        variant="outline"
      >
        <ThemedView style={tw`mb-6 `}>
          <ThemedView style={tw`flex-row justify-between items-center`}>
            <ThemedView style={tw`flex-row items-center bg-transparent gap-2`}>
              {order.status !== OrderStatus.DELIVERED && (
                <Checkbox
                  value={allDelivered}
                  disabled={allDelivered}
                  onValueChange={handleMarkAllDelivered}
                />
              )}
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
            </ThemedView>
          </ThemedView>
          <ThemedView
            style={tw`flex-row items-center justify-between bg-transparent mt-4 gap-4`}
          >
            <ThemedView style={tw` gap-2`}>
              <ThemedText type="h4" style={{ fontFamily: typography.semibold }}>
                {order.type === OrderType.IN_PLACE
                  ? `${t("common:labels.table")} ${order.table?.name}`
                  : t("common:labels.takeAway")}{" "}
              </ThemedText>

              <ThemedText type="small" style={tw`text-gray-500 `}>
                {getUserDisplayName(order.user, t("common:labels.deletedUser"))}
              </ThemedText>
            </ThemedView>
            <OrderDeliveryTimeLabel deliveryTime={order.deliveryTime} />
          </ThemedView>
        </ThemedView>
        {pendingDetails.length > 0 && (
          <ThemedView style={tw`gap-6 mb-6`}>
            {pendingDetails.map((detail) => (
              <OrderDetailCard
                key={detail.id}
                detail={detail}
                comboChildren={comboChildrenOf(detail.id)}
                orderId={order.id}
                orderUserId={order.user?.id || ""}
                orderType={order.type}
                showAmount={false}
                onPress={() =>
                  handleEditOrderDetail(order.num, order.id, detail)
                }
              />
            ))}
          </ThemedView>
        )}

        <ThemedView style={tw`flex-row items-center justify-between`}>
          <ThemedText type="body2" style={tw`text-gray-600`}>
            <Icon name="users" size={18} color={tw.color("gray-600")} />{" "}
            {order.people}
          </ThemedText>
          <ThemedView style={tw`flex-row items-center gap-2 `}>
            <ThemedText type="h4">${order.total}</ThemedText>
          </ThemedView>
        </ThemedView>
      </Card>
    </ThemedView>
  );
}
