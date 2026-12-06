export enum PushNotificationType {
  NEW_PAYMENT = "NEW_PAYMENT",
  LOW_STOCK = "LOW_STOCK",
  RESTAURANT_ACCESS_GRANTED = "RESTAURANT_ACCESS_GRANTED",
  CASH_SESSION_CLOSED = "CASH_SESSION_CLOSED",
  CASH_SESSION_REASSIGNED = "CASH_SESSION_REASSIGNED",
  CASH_WITHDRAWAL_PENDING = "CASH_WITHDRAWAL_PENDING",
  CASH_WITHDRAWAL_DECIDED = "CASH_WITHDRAWAL_DECIDED",
  /** Someone else changed an order of yours. */
  ORDER_CHANGED = "ORDER_CHANGED",
  /** An order was handed to you, or taken from you. */
  ORDER_ASSIGNED = "ORDER_ASSIGNED",
  /** Someone else deleted an order of yours or merged it into another. */
  ORDER_REMOVED = "ORDER_REMOVED",
}
