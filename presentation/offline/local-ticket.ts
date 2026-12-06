import { generateIdempotencyKey } from "@/helpers/idempotency";
import { Order } from "@/core/orders/models/order.model";
import { OrderDetail } from "@/core/orders/models/order-detail.model";
import { Ticket } from "@/core/tickets/models/ticket.model";
import { TicketItem } from "@/core/tickets/models/ticket-item.model";
import { TicketType } from "@/core/tickets/enums/ticket-type.enum";
import { TicketItemAction } from "@/core/tickets/enums/ticket-item-action.enum";
import {
  customizationKey,
  sortedRows,
} from "@/core/menu/models/customization.model";
import { isComboProduct } from "@/core/menu/models/product.model";

/**
 * Builds on the phone the comanda the server would create for an action, so
 * it can be printed while offline. Mirrors the backend's TicketsService
 * (buildTicketItem) and planTicketForUpdate.
 */

const buildItem = (
  detail: OrderDetail,
  action: TicketItemAction,
  quantity = detail.quantity,
  comboName: string | null = null,
): TicketItem => ({
  id: generateIdempotencyKey(),
  quantity,
  action,
  createdAt: new Date(),
  productName: detail.product?.name || "Unknown",
  productOptionName: detail.productOption?.name || null,
  tagsSnapshot: detail.tags?.length
    ? detail.tags.map((tag) => tag.name).join(", ")
    : null,
  description: detail.description || null,
  modifiersSnapshot: detail.modifiers?.length
    ? sortedRows(detail.modifiers)
    : null,
  price: Number(detail.price),
  productionAreaId: detail.product?.productionArea?.id || null,
  productionAreaName: detail.product?.productionArea?.name || null,
  orderDetailId: detail.id,
  comboName,
});

/**
 * Combo lines never print: the products inside them do, each on its area
 * with the combo's name above (plans/combos.md decision 13).
 */
const isComboLine = (order: Order, detail: OrderDetail) =>
  isComboProduct(detail.product) ||
  order.details.some((other) => other.parentDetailId === detail.id);

const comboNameOf = (order: Order, detail: OrderDetail) =>
  detail.parentDetailId
    ? (order.details.find((other) => other.id === detail.parentDetailId)
        ?.product?.name ?? null)
    : null;

const kitchenItems = (
  order: Order,
  details: OrderDetail[],
  action: TicketItemAction,
) =>
  details
    .filter((detail) => !isComboLine(order, detail))
    .map((detail) =>
      buildItem(detail, action, detail.quantity, comboNameOf(order, detail)),
    );

const childrenOf = (order: Order, detail: OrderDetail) =>
  order.details.filter((other) => other.parentDetailId === detail.id);

const buildTicket = (
  order: Order,
  type: TicketType,
  items: TicketItem[],
): Ticket => ({
  id: generateIdempotencyKey(),
  type,
  printed: false,
  createdAt: new Date(),
  orderId: order.id,
  items,
});

export const buildLocalNewTicket = (order: Order) =>
  buildTicket(
    order,
    TicketType.NEW,
    kitchenItems(order, order.details, TicketItemAction.ADD),
  );

export const buildLocalAddTicket = (order: Order, details: OrderDetail[]) =>
  buildTicket(
    order,
    TicketType.ADD,
    kitchenItems(order, details, TicketItemAction.ADD),
  );

export const buildLocalCancelTicket = (order: Order, detail: OrderDetail) =>
  buildTicket(
    order,
    TicketType.CANCEL,
    isComboLine(order, detail)
      ? kitchenItems(order, childrenOf(order, detail), TicketItemAction.REMOVE)
      : [buildItem(detail, TicketItemAction.REMOVE)],
  );

/** A combo's quantity changed: its products are added or taken off. */
const buildComboQuantityTicket = (
  order: Order,
  before: OrderDetail,
  after: OrderDetail,
): Ticket | null => {
  if (after.quantity === before.quantity || !after.quantity) return null;
  const grew = after.quantity > before.quantity;
  const items = childrenOf(order, after).flatMap((child) => {
    const previous = Math.round(
      (child.quantity * before.quantity) / after.quantity,
    );
    const change = Math.abs(child.quantity - previous);
    if (!change) return [];
    return [
      buildItem(
        child,
        grew ? TicketItemAction.ADD : TicketItemAction.REMOVE,
        change,
        after.product?.name ?? null,
      ),
    ];
  });
  if (!items.length) return null;
  return buildTicket(order, grew ? TicketType.ADD : TicketType.CANCEL, items);
};

/**
 * Ticket for an item edit, or null when quantity, variant and
 * customizations didn't change. Like the server's planTicketForUpdate.
 */
export const buildLocalUpdateTicket = (
  order: Order,
  before: OrderDetail,
  after: OrderDetail,
): Ticket | null => {
  if (isComboLine(order, after))
    return buildComboQuantityTicket(order, before, after);
  const oldOptionId = before.productOption?.id ?? null;
  const newOptionId = after.productOption?.id ?? null;

  if (
    oldOptionId !== newOptionId ||
    customizationKey(before.modifiers) !== customizationKey(after.modifiers)
  ) {
    return buildTicket(order, TicketType.UPDATE, [
      buildItem(before, TicketItemAction.REMOVE),
      buildItem(after, TicketItemAction.ADD),
    ]);
  }

  if (after.quantity > before.quantity) {
    return buildTicket(order, TicketType.ADD, [
      buildItem(after, TicketItemAction.ADD, after.quantity - before.quantity),
    ]);
  }

  if (after.quantity < before.quantity) {
    return buildTicket(order, TicketType.CANCEL, [
      buildItem(
        after,
        TicketItemAction.REMOVE,
        before.quantity - after.quantity,
      ),
    ]);
  }

  return null;
};
