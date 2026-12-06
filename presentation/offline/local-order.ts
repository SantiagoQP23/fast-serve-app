import type { TFunction } from "@/core/i18n/hooks/useTranslation";
import { User } from "@/core/auth/models/user.model";
import { Product } from "@/core/menu/models/product.model";
import { ProductOption } from "@/core/menu/models/product-optionl.model";
import { Table } from "@/core/tables/models/table.model";
import { Order } from "@/core/orders/models/order.model";
import {
  OrderDetail,
  OrderDetailStatus,
} from "@/core/orders/models/order-detail.model";
import { OrderStatus } from "@/core/orders/enums/order-status.enum";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import { OrderPaymentStatus } from "@/core/orders/enums/order-payment-status.enum";
import {
  UpdateOrderDetailDto,
  UpdateOrderDetailsDto,
  UpdateOrderDto,
} from "@/core/orders/dto/update-order.dto";
import type { OrderDetailModifier } from "@/core/menu/models/customization.model";
import { rowsFromPayload } from "@/core/menu/models/customization.model";

/**
 * Builds and edits orders on the phone while their actions wait in the
 * outbox. The server's version replaces them once the actions are sent and
 * the app syncs, so this only needs to look right, not match the server's
 * rules exactly.
 */

/** Orders created offline have no number until the server assigns one. */
export const isOrderNumberPending = (order: Pick<Order, "num">) => !order.num;

/** "Pedido N° 12", or "Pedido (sin número)" while the order isn't synced. */
export const orderNumberText = (order: Pick<Order, "num">, t: TFunction) =>
  isOrderNumberPending(order)
    ? t("orders:details.orderNumberPending")
    : t("orders:details.orderNumber", { num: order.num });

export interface LocalDetailInput {
  id: string;
  product: Product;
  productOption?: ProductOption;
  quantity: number;
  price?: number;
  description?: string;
  tagIds?: string[];
  typeOrderDetail?: OrderType;
  modifiers?: OrderDetailModifier[];
  /** Products inside a combo: the combo's line. */
  parentDetailId?: string;
}

export const buildLocalDetail = (
  input: LocalDetailInput,
  user?: User,
): OrderDetail => {
  const price = input.price ?? input.productOption?.price ?? 0;
  const now = new Date().toISOString();

  return {
    id: input.id,
    quantity: input.quantity,
    qtyDelivered: 0,
    readyQuantity: 0,
    qtyPaid: 0,
    status: OrderDetailStatus.PENDING,
    amount: price * input.quantity,
    price,
    description: input.description ?? "",
    createdAt: now,
    updatedAt: now,
    product: input.product,
    productOption: input.productOption,
    isActive: true,
    tags: (input.product.tags ?? []).filter((tag) =>
      input.tagIds?.includes(tag.id),
    ),
    createdBy: user,
    typeOrderDetail: input.typeOrderDetail ?? OrderType.IN_PLACE,
    modifiers: input.modifiers ?? [],
    ...(input.parentDetailId && { parentDetailId: input.parentDetailId }),
  };
};

const STATUS_RANK: Record<OrderDetailStatus, number> = {
  [OrderDetailStatus.PENDING]: 0,
  [OrderDetailStatus.IN_PROGRESS]: 1,
  [OrderDetailStatus.READY]: 2,
  [OrderDetailStatus.DELIVERED]: 3,
  [OrderDetailStatus.CANCELLED]: 4,
};

/**
 * A combo line's status and delivered count follow its products, like the
 * server's syncComboParents (plans/combos.md decision 14).
 */
const syncComboParents = (details: OrderDetail[]): OrderDetail[] => {
  const childrenOf = new Map<string, OrderDetail[]>();
  for (const detail of details) {
    if (!detail.parentDetailId || detail.status === OrderDetailStatus.CANCELLED)
      continue;
    const list = childrenOf.get(detail.parentDetailId) ?? [];
    list.push(detail);
    childrenOf.set(detail.parentDetailId, list);
  }
  if (!childrenOf.size) return details;
  return details.map((detail) => {
    const own = childrenOf.get(detail.id);
    if (!own?.length || detail.status === OrderDetailStatus.CANCELLED)
      return detail;
    const ranks = own.map((child) => STATUS_RANK[child.status] ?? 0);
    const lowest = Math.min(...ranks);
    const status =
      lowest >= STATUS_RANK[OrderDetailStatus.DELIVERED]
        ? OrderDetailStatus.DELIVERED
        : lowest >= STATUS_RANK[OrderDetailStatus.READY]
          ? OrderDetailStatus.READY
          : ranks.some((rank) => rank > 0)
            ? OrderDetailStatus.IN_PROGRESS
            : OrderDetailStatus.PENDING;
    const whole = (count: (child: OrderDetail) => number) =>
      Math.min(
        detail.quantity,
        ...own.map((child) =>
          Math.floor((count(child) * detail.quantity) / child.quantity + 1e-9),
        ),
      );
    const qtyDelivered = whole((child) => child.qtyDelivered);
    const readyQuantity = whole((child) =>
      Math.max(child.readyQuantity ?? 0, child.qtyDelivered),
    );
    if (
      status === detail.status &&
      qtyDelivered === detail.qtyDelivered &&
      readyQuantity === detail.readyQuantity
    )
      return detail;
    return { ...detail, status, qtyDelivered, readyQuantity };
  });
};

const isCounted = (detail: OrderDetail) =>
  detail.isActive !== false && detail.status !== OrderDetailStatus.CANCELLED;

/** Recomputes the total and a plausible status after the items changed. */
export const withDetails = (order: Order, items: OrderDetail[]): Order => {
  const details = syncComboParents(items);
  const counted = details.filter(isCounted);
  const total = counted.reduce((acc, d) => acc + Number(d.amount), 0);
  const allDelivered =
    counted.length > 0 &&
    counted.every((d) => d.status === OrderDetailStatus.DELIVERED);

  let status = order.status;
  if (allDelivered) status = OrderStatus.DELIVERED;
  else if (order.status === OrderStatus.DELIVERED) status = OrderStatus.PENDING;

  return { ...order, details, total, status, updatedAt: new Date() };
};

export const buildLocalOrder = (input: {
  id: string;
  type: OrderType;
  people: number;
  table?: Table;
  notes?: string;
  deliveryTime?: Date;
  details: OrderDetail[];
  user?: User;
}): Order => {
  const now = new Date();

  return withDetails(
    {
      id: input.id,
      num: 0,
      notes: input.notes ?? "",
      deliveryTime:
        input.deliveryTime ?? new Date(now.getTime() + 15 * 60 * 1000),
      isScheduled: !!input.deliveryTime,
      createdAt: now,
      updatedAt: now,
      details: [],
      isPaid: false,
      people: input.people,
      status: OrderStatus.PENDING,
      table: input.type === OrderType.IN_PLACE ? input.table : undefined,
      total: 0,
      type: input.type,
      user: input.user,
      isClosed: false,
      paymentStatus: OrderPaymentStatus.UNPAID,
      bills: [],
      tickets: [],
    },
    input.details,
  );
};

/** Adds lines, skipping any the order already has (same id). */
export const addLocalDetails = (order: Order, details: OrderDetail[]) => {
  const existing = new Set(order.details.map((detail) => detail.id));
  const added = details.filter((detail) => !existing.has(detail.id));
  return added.length
    ? withDetails(order, [...order.details, ...added])
    : order;
};

export const applyLocalDetailUpdate = (
  order: Order,
  dto: UpdateOrderDetailDto | UpdateOrderDetailsDto["details"][number],
): Order => {
  const parent = order.details.find((detail) => detail.id === dto.id);
  const hasChildren =
    !!parent &&
    order.details.some((detail) => detail.parentDetailId === parent.id);
  const updated = updateDetailsLocally(order, dto);
  if (!parent || !hasChildren) return updated;
  return cascadeToComboChildren(updated, parent, dto);
};

/**
 * A change to a combo line reaches the products inside it: quantity and
 * delivered units in proportion, the order type and a cancel as they are
 * (the server's applyComboUpdate).
 */
const cascadeToComboChildren = (
  order: Order,
  before: OrderDetail,
  dto: UpdateOrderDetailDto | UpdateOrderDetailsDto["details"][number],
): Order =>
  withDetails(
    order,
    order.details.map((child) => {
      if (child.parentDetailId !== before.id) return child;
      if (child.status === OrderDetailStatus.CANCELLED) return child;
      const perCombo = before.quantity ? child.quantity / before.quantity : 1;
      const next: OrderDetail = { ...child };
      if (dto.quantity !== undefined)
        next.quantity = Math.round(perCombo * dto.quantity);
      if (dto.qtyDelivered !== undefined)
        next.qtyDelivered = Math.min(
          Math.round(perCombo * dto.qtyDelivered),
          next.quantity,
        );
      if ("typeOrderDetail" in dto && dto.typeOrderDetail)
        next.typeOrderDetail = dto.typeOrderDetail;
      if (dto.status !== undefined) next.status = dto.status;
      else if (next.qtyDelivered >= next.quantity)
        next.status = OrderDetailStatus.DELIVERED;
      else if (child.status === OrderDetailStatus.DELIVERED)
        next.status = OrderDetailStatus.PENDING;
      next.updatedAt = new Date().toISOString();
      return next;
    }),
  );

const updateDetailsLocally = (
  order: Order,
  dto: UpdateOrderDetailDto | UpdateOrderDetailsDto["details"][number],
): Order =>
  withDetails(
    order,
    order.details.map((detail) => {
      if (detail.id !== dto.id) return detail;

      const next: OrderDetail = { ...detail };
      if (dto.quantity !== undefined) next.quantity = dto.quantity;
      if (dto.qtyDelivered !== undefined) next.qtyDelivered = dto.qtyDelivered;
      if (dto.description !== undefined) next.description = dto.description;
      if (dto.status !== undefined) next.status = dto.status;

      if ("price" in dto && dto.price !== undefined) next.price = dto.price;
      if ("typeOrderDetail" in dto && dto.typeOrderDetail)
        next.typeOrderDetail = dto.typeOrderDetail;
      if ("productOptionId" in dto && dto.productOptionId !== undefined) {
        next.productOption =
          detail.product.options?.find((o) => o.id === dto.productOptionId) ??
          detail.productOption;
      }
      if ("tagIds" in dto && dto.tagIds) {
        next.tags = (detail.product.tags ?? []).filter((tag) =>
          dto.tagIds!.includes(tag.id),
        );
      }
      if ("customization" in dto && dto.customization)
        next.modifiers = rowsFromPayload(dto.customization);

      // Same rules the server applies to the item's status.
      if (dto.status === undefined) {
        if (next.qtyDelivered >= next.quantity)
          next.status = OrderDetailStatus.DELIVERED;
        else if (
          next.qtyDelivered < next.quantity &&
          detail.status === OrderDetailStatus.DELIVERED
        )
          next.status = OrderDetailStatus.PENDING;
      }

      next.amount = Number(next.price) * next.quantity;
      next.updatedAt = new Date().toISOString();
      return next;
    }),
  );

/** Cancels the line, and the products inside it when it's a combo. */
export const applyLocalDetailRemoval = (order: Order, detailId: string) =>
  withDetails(
    order,
    order.details.map((detail) =>
      detail.id === detailId || detail.parentDetailId === detailId
        ? { ...detail, status: OrderDetailStatus.CANCELLED }
        : detail,
    ),
  );

export const applyLocalOrderUpdate = (
  order: Order,
  dto: UpdateOrderDto,
  tables: Table[],
): Order => {
  const next: Order = { ...order, updatedAt: new Date() };

  if (dto.people !== undefined) next.people = dto.people;
  if (dto.notes !== undefined) next.notes = dto.notes;
  if (dto.deliveryTime !== undefined)
    next.deliveryTime = new Date(dto.deliveryTime);
  if (dto.typeOrder !== undefined) {
    next.type = dto.typeOrder;
    if (dto.typeOrder === OrderType.TAKE_AWAY) next.table = undefined;
  }
  if (dto.tableId) {
    next.table = tables.find((table) => table.id === dto.tableId) ?? next.table;
  }

  return next;
};
