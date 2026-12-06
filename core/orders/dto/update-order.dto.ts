import type { ComboLinePayload } from "@/core/menu/models/combo.model";
import type { LineCustomizationPayload } from "@/core/menu/models/customization.model";
import { Ticket } from "@/core/tickets/models/ticket.model";
import { OrderType } from "../enums/order-type.enum";
import { OrderDetailStatus } from "../models/order-detail.model";
import { Order } from "../models/order.model";

export interface UpdateOrderDto {
  id: string;
  tableId?: string;
  clientId?: string;
  userId?: string;
  people?: number;
  status?: string;
  discount?: number;
  typeOrder?: OrderType;
  isPaid?: boolean;
  notes?: string;
  deliveryTime?: Date;
  isClosed?: boolean;
}

export interface UpdateOrderDetailDto {
  id: string;
  quantity?: number;
  qtyDelivered?: number;
  description?: string;
  orderId: string;
  price?: number;
  productOptionId?: number;
  typeOrderDetail?: OrderType;
  tagIds?: string[];
  status?: OrderDetailStatus;
  /** Owner/admin code (REQUIRE_CODE_TO_REMOVE_ITEMS). */
  authorizationCode?: string;
  /** Picks and removals; the server checks them and sets the price. */
  customization?: LineCustomizationPayload;
}

export interface AddOrderDetailToOrderDto {
  orderId: string;
  productId: string;
  quantity: number;
  price: number;
  description?: string;
  productOptionId?: number;
  tagIds?: string[];
  typeOrderDetail?: OrderType;
  /** Picks and removals; the server checks them and sets the price. */
  customization?: LineCustomizationPayload;
  /** Combos: the products picked for one combo. */
  combo?: ComboLinePayload;
}

export interface DeleteOrderDetailDto {
  detailId: string;
  orderId: string;
  /** Owner/admin code (REQUIRE_CODE_TO_REMOVE_ITEMS). */
  authorizationCode?: string;
}

export interface ReplaceOrderDetailDto {
  orderId: string;
  detailId: string;
  newDetail: Omit<AddOrderDetailToOrderDto, "orderId">;
  /** Owner/admin code (REQUIRE_CODE_TO_REMOVE_ITEMS). */
  authorizationCode?: string;
}

export interface MergeOrderDto {
  /** The order whose items, tickets and payments move; it gets closed. */
  sourceOrderId: string;
  /** The order that receives everything. */
  targetOrderId: string;
}

export interface MergeOrderResp {
  order: Order;
  mergedOrder: Order;
}

export interface CloseOrdersDto {
  /** `mine`: the user's paid and delivered orders. `all`: everyone's (admins). */
  scope: "mine" | "all";
}

export interface CloseOrdersResp {
  closedOrderIds: string[];
  tableIds: string[];
}

export interface UpdateOrderResp {
  order?: Order;
  ticket?: Ticket;
}

export interface OrderDetailBatchItemDto {
  productId: string;
  quantity: number;
  price: number;
  description?: string;
  productOptionId?: number;
  tagIds?: string[];
  typeOrderDetail?: OrderType;
  /** Picks and removals; the server checks them and sets the price. */
  customization?: LineCustomizationPayload;
  /** Combos: the products picked for one combo. */
  combo?: ComboLinePayload;
}

export interface AddOrderDetailsDto {
  orderId: string;
  newDetails: OrderDetailBatchItemDto[];
  modifiedDetails?: UpdateOrderDetailDto[];
  removedDetails?: DeleteOrderDetailDto[];
}

export interface UpdateMultipleOrderDetailsStatusDto {
  orderDetails: string[];
  status: OrderDetailStatus;
}

export interface UpdateOrderDetailsDto {
  orderId: string;
  details: {
    id: string;
    status?: OrderDetailStatus;
    qtyDelivered?: number;
    quantity?: number;
    description?: string;
    typeOrderDetail?: OrderType;
  }[];
}

/** delete-order: a plain id still works for older servers' sake. */
export interface DeleteOrderDto {
  id: string;
  /** Owner/admin code (REQUIRE_CODE_TO_REMOVE_ITEMS). */
  authorizationCode?: string;
}
