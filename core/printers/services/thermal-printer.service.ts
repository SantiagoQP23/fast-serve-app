import { formatQuantity } from "@/core/orders/utils/bill-split.util";
import ThermalPrinterModule from "react-native-thermal-printer";
import { Printer } from "@/core/common/models/printer.model";
import { Order } from "@/core/orders/models/order.model";
import { OrderDetailStatus } from "@/core/orders/models/order-detail.model";
import { OrderType } from "@/core/orders/enums/order-type.enum";
import { TicketItem } from "@/core/tickets/models/ticket-item.model";
import { TicketType } from "@/core/tickets/enums/ticket-type.enum";
import { Bill, BillSource } from "@/core/orders/models/bill.model";
import {
  formatModifierLines,
  sortedRows,
  type OrderDetailModifier,
} from "@/core/menu/models/customization.model";

const formatDateTime = (date: Date | string): string => {
  const d = new Date(date);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatTime = (date: Date | string): string => {
  const d = new Date(date);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Kitchen lines for a product's customization, one per row, with removed
 * items in capitals so they stand out ("SIN CHIFLES").
 */
const kitchenModifierText = (
  rows: OrderDetailModifier[] | null | undefined,
  without = "-",
): string =>
  sortedRows(rows)
    .map((row) => {
      const [line] = formatModifierLines([row], { without });
      return `[L]  ${row.kind === "REMOVED" ? `<b>${line.toUpperCase()}</b>` : line}\n`;
    })
    .join("");

/**
 * Receipt lines: customizations that changed the price, and a combo's
 * products (priced only when they had an upcharge), indented.
 */
const receiptModifierText = (
  rows: OrderDetailModifier[] | null | undefined,
  without = "-",
): string =>
  sortedRows(rows)
    .filter((row) => row.kind === "COMBO_ITEM" || Number(row.priceDelta) !== 0)
    .map((row) => {
      const [line] = formatModifierLines([row], { without });
      const delta =
        Number(row.priceDelta) *
        (row.kind === "COMBO_ITEM" ? Number(row.quantity ?? 1) : 1);
      if (!delta) return `[L]   ${line}\n`;
      return `[L]   ${line}[R]${delta < 0 ? "-" : "+"}$${Math.abs(delta).toFixed(2)}\n`;
    })
    .join("");

// ESC B n t — printer buzzer: beeps `times` times, each lasting `duration` x 50ms (1-9).
const buzzer = (times: number, duration: number): string =>
  `\x1B\x42${String.fromCharCode(times)}${String.fromCharCode(duration)}`;

const TICKET_BUZZER: Record<TicketType, string> = {
  [TicketType.NEW]: buzzer(3, 3),
  [TicketType.ADD]: buzzer(2, 2),
  [TicketType.UPDATE]: buzzer(4, 1),
  [TicketType.CANCEL]: buzzer(5, 6),
};

export class ThermalPrinterService {
  static printTest = async (
    printer: Printer,
    restaurantName?: string,
  ): Promise<void> => {
    const payload =
      `[C]<b>TEST PRINT</b>\n` +
      `[C]================================\n` +
      `[L]Restaurant: ${restaurantName || "N/A"}\n` +
      `[L]Printer: ${printer.name}\n` +
      `[L]Type: ${printer.connectionType}\n` +
      `[L]IP: ${printer.ipAddress || "N/A"}\n` +
      `[L]Port: ${printer.port}\n` +
      `[L]Date: ${new Date().toLocaleString()}\n` +
      `[C]================================\n` +
      `[C]Printer OK\n` +
      `[C]\n` +
      `[C]\n` +
      `[C]\n`;
    if (printer.connectionType === "TCP") {
      if (!printer.ipAddress) {
        throw new Error("TCP printer is missing IP address");
      }
      await ThermalPrinterModule.printTcp({
        ip: printer.ipAddress,
        port: printer.port,
        payload,
        autoCut: true,
      });
    } else {
      throw new Error("Only TCP printers are supported");
    }
  };

  static printOrder = async (
    printer: Printer,
    order: Order,
    translations: Record<string, string>,
  ): Promise<void> => {
    const detailsText = order.details
      // Combo products show as the combo's picks, not as $0 lines.
      .filter((detail) => !detail.parentDetailId)
      .map((detail) => {
        const lineTotal = (detail.quantity * detail.price).toFixed(2);
        let extra = "";
        if (detail.productOption) {
          extra += `[L]  + ${detail.productOption.name}\n`;
        }
        extra += kitchenModifierText(detail.modifiers, translations.without);
        if (detail.tags.length) {
          extra += `[L]  + ${detail.tags.map((t) => t.name).join(", ")}\n`;
        }
        if (detail.description) {
          extra += `[L]  + ${detail.description}\n`;
        }
        extra += `[L]  $${detail.price.toFixed(2)} / ${translations.quantity}\n`;

        return `[L]<b>${detail.quantity}x ${detail.product.name}</b>[R]$${lineTotal}\n${extra}`;
      })
      .join("");

    const payload =
      `[C]<b>${translations.orderNumber}</b>\n` +
      `[C]${order.table ? `${translations.table}: ${order.table.name}` : translations.takeAway}\n` +
      `[C]================================\n` +
      `[L]${translations.waiter}: ${order.user?.person.firstName ?? translations.deletedUser}\n` +
      `[L]${translations.date}: ${new Date(order.createdAt).toLocaleString()}\n` +
      `[L]${translations.status}: ${translations.orderStatus}\n` +
      `[L]${translations.payment}: ${translations.paymentStatus} | ${order.isPaid ? translations.paid : translations.unpaid}\n` +
      `[L]${translations.type}: ${translations.orderType}\n` +
      `[L]${translations.people}: ${order.people}\n` +
      `${order.deliveryTime ? `[L]${translations.deliveryTime}: ${new Date(order.deliveryTime).toLocaleString()}\n` : ""}` +
      `${order.notes ? `[C]--------------------------------\n[L]${translations.notes}: ${order.notes}\n` : ""}` +
      `[C]================================\n` +
      `${detailsText}` +
      `[C]================================\n` +
      `[R]<b>${translations.total}: $${order.total.toFixed(2)}</b>\n` +
      `[C]================================\n` +
      `[C]${new Date().toLocaleString()}\n`;

    if (printer.connectionType === "TCP") {
      if (!printer.ipAddress) {
        throw new Error("TCP printer is missing IP address");
      }
      await ThermalPrinterModule.printTcp({
        ip: printer.ipAddress,
        port: printer.port,
        payload,
        autoCut: true,
      });
    } else {
      throw new Error("Only TCP printers are supported");
    }
  };

  static printComanda = async (
    printer: Printer,
    order: Order,
    areaName: string,
    areaDetails: Order["details"],
    translations: {
      comandaTitle: string;
      area: (name: string) => string;
      order: string;
      table: (name: string) => string;
      takeAway: string;
      waiter: string;
      date: string;
      people: string;
      notes: string;
      inPlace: string;
      detailTakeAway: string;
      deletedUser: string;
      /** Prefix for removed items, e.g. "Sin". */
      without?: string;
    },
  ): Promise<void> => {
    const detailsText = areaDetails
      .filter(
        (d) =>
          d.status !== OrderDetailStatus.CANCELLED &&
          d.status !== OrderDetailStatus.DELIVERED &&
          !d.product?.comboParts?.length,
      )
      .map((detail) => {
        let extra = "";

        const showProductOptionName =
          detail.product.options.length > 1 && detail.productOption;

        if (showProductOptionName) {
          extra += `[L] ${detail.productOption!.name}\n`;
        } else {
          extra += `\n`;
        }
        extra += kitchenModifierText(detail.modifiers, translations.without);
        if (detail.tags.length) {
          extra += `[L]  + ${detail.tags.map((t) => t.name).join(", ")}\n`;
        }
        if (detail.description) {
          extra += `[L]  *** ${detail.description} ***\n`;
        }
        if (detail.typeOrderDetail !== order.type) {
          const typeLabel =
            detail.typeOrderDetail === OrderType.TAKE_AWAY
              ? translations.detailTakeAway
              : translations.inPlace;
          extra += `[L]  [${typeLabel}]\n`;
        }

        return `[L]${detail.quantity - detail.qtyDelivered} - ${detail.product.name}${extra}`;
      })
      .join("");

    const payload =
      `[C]${translations.comandaTitle}\n` +
      `[C]${translations.area(areaName).toUpperCase()}\n` +
      `[C]\n` +
      `[C]${translations.order}\n` +
      `[C]<font size='big'>${order.table ? translations.table(order.table.name) : translations.takeAway}</font>\n` +
      `[C]\n` +
      `[L]${translations.waiter}: ${order.user?.person.firstName ?? translations.deletedUser} ${order.user?.person.lastName ?? ""}\n` +
      `[L]${translations.date}: ${formatDateTime(order.createdAt)}\n` +
      `[L]${translations.people}: ${order.people}\n` +
      `${order.notes ? `[C]-------------------------------------\n[L]${translations.notes}: ${order.notes}\n` : ""}` +
      `[C]\n` +
      `[C]----------------------------------------------\n` +
      `${detailsText}` +
      `[C]-----------------------------------------------\n` +
      `[C]${formatDateTime(new Date())}\n` +
      `[C]\n` +
      `[C]\n` +
      `\x1B\x42\x03\x03 \n` +
      `[C]\n`;

    if (printer.connectionType === "TCP") {
      if (!printer.ipAddress) {
        throw new Error("TCP printer is missing IP address");
      }
      await ThermalPrinterModule.printTcp({
        ip: printer.ipAddress,
        port: printer.port,
        payload,
        autoCut: true,
        printerWidthMM: 80,
        mmFeedPaper: 10,
      });
    } else {
      throw new Error("Only TCP printers are supported");
    }
  };

  static printTicket = async (
    printer: Printer,
    order: Order,
    areaName: string,
    areaItems: TicketItem[],
    ticketType: TicketType,
    ticketTypeLabel: string,
    translations: {
      comandaTitle: string;
      area: (name: string) => string;
      order: string;
      table: (name: string) => string;
      takeAway: string;
      waiter: string;
      date: string;
      people: string;
      notes: string;
      inPlace: string;
      detailTakeAway: string;
      deletedUser: string;
      deliveryTime: string;
      itemAction: (action: TicketItem["action"]) => string;
      /** Prefix for removed items, e.g. "Sin". */
      without?: string;
    },
  ): Promise<void> => {
    const isCancel = ticketType === TicketType.CANCEL;
    const isUpdate = ticketType === TicketType.UPDATE;
    const qtyPrefix = isCancel ? "-" : "";
    // A time the waiter picked goes big under the table, so the kitchen
    // doesn't start it early; the standard time stays a small line.
    const isScheduled = !!order.isScheduled && !!order.deliveryTime;

    const detailsText = areaItems
      .map((item) => {
        let extra = "";

        if (item.productOptionName) {
          extra += `[L] ${item.productOptionName}\n`;
        } else {
          extra += `\n`;
        }
        extra += kitchenModifierText(
          item.modifiersSnapshot,
          translations.without,
        );
        if (item.tagsSnapshot) {
          extra += `[L]  + ${item.tagsSnapshot}\n`;
        }
        if (item.description) {
          extra += `[L]  *** ${item.description} ***\n`;
        }
        if (item.orderDetail && item.orderDetail.typeOrderDetail !== order.type) {
          const typeLabel =
            item.orderDetail.typeOrderDetail === OrderType.TAKE_AWAY
              ? translations.detailTakeAway
              : translations.inPlace;
          extra += `[L]  [${typeLabel}]\n`;
        }

        const actionPrefix = isUpdate
          ? `${translations.itemAction(item.action)} `
          : "";

        const comboLine = item.comboName ? `[L]${item.comboName}\n` : "";

        return `${comboLine}[L]${actionPrefix}${qtyPrefix}${item.quantity} - ${item.productName}${extra}`;
      })
      .join("");

    const payload =
      `[C]${translations.comandaTitle}\n` +
      `[C]${translations.area(areaName).toUpperCase()}\n` +
      `[C]<font size='big'><b>${ticketTypeLabel}</b></font>\n` +
      `[C]\n` +
      `[C]${translations.order}\n` +
      `[C]<font size='big'>${order.table ? translations.table(order.table.name) : translations.takeAway}</font>\n` +
      `${isScheduled ? `[C]\n[C]<font size='big'><b>${translations.deliveryTime}</b></font>\n[C]<font size='big'><b>${formatTime(order.deliveryTime)}</b></font>\n` : ""}` +
      `[C]\n` +
      `[L]${translations.waiter}: ${order.user?.person.firstName ?? translations.deletedUser} ${order.user?.person.lastName ?? ""}\n` +
      `[L]${translations.date}: ${formatDateTime(order.createdAt)}\n` +
      `[L]${translations.people}: ${order.people}\n` +
      `${order.deliveryTime && !isScheduled ? `[L]<b>${translations.deliveryTime}: ${formatTime(order.deliveryTime)}</b>\n` : ""}` +
      `${order.notes ? `[C]-------------------------------------\n[L]${translations.notes}: ${order.notes}\n` : ""}` +
      `[C]\n` +
      `[C]----------------------------------------------\n` +
      `${detailsText}` +
      `[C]-----------------------------------------------\n` +
      `[C]${formatDateTime(new Date())}\n` +
      `[C]\n` +
      `[C]\n` +
      `${TICKET_BUZZER[ticketType]} \n` +
      `[C]\n`;

    if (printer.connectionType === "TCP") {
      if (!printer.ipAddress) {
        throw new Error("TCP printer is missing IP address");
      }
      await ThermalPrinterModule.printTcp({
        ip: printer.ipAddress,
        port: printer.port,
        payload,
        autoCut: true,
        printerWidthMM: 80,
        mmFeedPaper: 10,
      });
    } else {
      throw new Error("Only TCP printers are supported");
    }
  };

  static printBill = async (
    printer: Printer,
    bill: Bill,
    translations: {
      title: string;
      orderNumber: string;
      table: (name: string) => string;
      takeAway: string;
      waiter: string;
      deletedUser: string;
      subtotal: string;
      discount: string;
      total: string;
      payments: string;
      /** Prefix for removed items, e.g. "Sin". */
      without?: string;
    },
  ): Promise<void> => {
    const itemsText = bill.details
      .map((detail) => {
        const productName =
          bill.source === BillSource.ORDER && detail.orderDetail
            ? detail.orderDetail.product.name
            : detail.product?.name || "";
        const optionName =
          detail.productOption?.name || detail.orderDetail?.productOption?.name;

        const modifiers = detail.orderDetail?.modifiers ?? detail.modifiers;

        return (
          `[L]${formatQuantity(detail.quantity)}x ${productName}${optionName ? ` (${optionName})` : ""}[R]$${detail.total.toFixed(2)}\n` +
          receiptModifierText(modifiers, translations.without)
        );
      })
      .join("");

    const transactionsText = bill.transactions
      .map(
        (tx) =>
          `[L]${tx.paymentMethod?.name}[R]$${tx.amount.toFixed(2)}\n`,
      )
      .join("");

    const orderInfoText = bill.order
      ? `[C]${translations.orderNumber}\n` +
        `[C]${bill.order.table ? translations.table(bill.order.table.name) : translations.takeAway}\n` +
        `[L]${translations.waiter}: ${bill.owner?.person.firstName ?? translations.deletedUser}\n` +
        `[C]--------------------------------\n`
      : "";

    const payload =
      `[C]<font size='big'><b>${translations.title} #${bill.num}</b></font>\n` +
      // Split bills: who this one is for.
      `${bill.label ? `[C]<font size='tall'><b>${bill.label}</b></font>\n` : ""}` +
      `[C]${new Date(bill.createdAt).toLocaleString()}\n` +
      `[C]--------------------------------\n` +
      `${orderInfoText}` +
      `${itemsText}` +
      `[C]--------------------------------\n` +
      `[L]${translations.subtotal}[R]$${bill.subtotal.toFixed(2)}\n` +
      `${bill.discount > 0 ? `[L]${translations.discount}[R]-$${bill.discount.toFixed(2)}\n` : ""}` +
      `[L]<b>${translations.total}</b>[R]<b>$${bill.total.toFixed(2)}</b>\n` +
      `${
        bill.transactions.length > 0
          ? `[C]--------------------------------\n[C]${translations.payments}\n${transactionsText}`
          : ""
      }` +
      `[C]--------------------------------\n` +
      `[C]${new Date().toLocaleString()}\n` +
      `[C]\n` +
      `[C]\n` +
      `\x1B\x42\x03\x03 \n` +
      `[C]\n`;

    if (printer.connectionType === "TCP") {
      if (!printer.ipAddress) {
        throw new Error("TCP printer is missing IP address");
      }
      await ThermalPrinterModule.printTcp({
        ip: printer.ipAddress,
        port: printer.port,
        payload,
        autoCut: true,
        printerWidthMM: 80,
        mmFeedPaper: 10,
      });
    } else {
      throw new Error("Only TCP printers are supported");
    }
  };
}
