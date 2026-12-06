/**
 * The order on screen right now, if any. A push about that order doesn't
 * show a banner: the screen already shows the change live.
 */
let viewingOrderId: string | null = null;

export const setViewingOrderId = (orderId: string | null) => {
  viewingOrderId = orderId;
};

export const getViewingOrderId = () => viewingOrderId;
