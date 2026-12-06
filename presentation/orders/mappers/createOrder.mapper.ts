import {
  CreateOrderDetailDto,
  CreateOrderDto,
} from "@/core/orders/dto/create-order.dto";
import { NewOrderState } from "../store/newOrderStore";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import { lineCustomization } from "@/core/menu/models/customization.model";
import { toComboPayload } from "@/core/menu/models/combo.model";

export const mapStoreToCreateOrderDto = (
  state: NewOrderState,
): CreateOrderDto => {
  const order: CreateOrderDto = {
    idempotencyKey: state.idempotencyKey,
    tableId: state.table?.id || "",
    details: state.details.map((detail) => {
      const orderDetail: CreateOrderDetailDto = {
        productId: detail.product.id,
        quantity: detail.quantity,
        description: detail.description,
        price: detail.price ?? detail.productOption.price,
        productOptionId: detail.productOption.id,
        typeOrderDetail: detail.typeOrderDetail || OrderType.IN_PLACE,
        tagIds: detail.tagIds,
        customization: lineCustomization(detail),
        ...(detail.combo && { combo: toComboPayload(detail.combo) }),
      };
      return orderDetail;
    }),
    notes: state.notes,
    people: state.people,
    typeOrder: state.orderType,
  };

  if (state.deliveryTime) order.deliveryTime = state.deliveryTime;
  if (state.orderType === OrderType.TAKE_AWAY) delete order.tableId;

  return order;
};
