import { useCallback, useContext } from "react";

import { LoginResponseDto } from "@/core/auth/dto/login.response.dto";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { useOrdersStore } from "@/presentation/orders/store/useOrdersStore";
import { useMenuStore } from "@/presentation/restaurant-menu/store/useMenuStore";
import { useNewOrderStore } from "@/presentation/orders/store/newOrderStore";
import { SocketContext } from "@/presentation/shared/context/SocketContext";

/**
 * Moves the app into the restaurant of a login response: used when
 * switching, creating a restaurant and creating a branch, so the three do
 * the same thing.
 *
 * Pending offline orders of the previous restaurant stay in its outbox (keyed
 * by restaurant) and go out when the user switches back.
 */
export const useEnterRestaurant = () => {
  const changeStatus = useAuthStore((state) => state.changeStatus);
  const resetOrders = useOrdersStore((state) => state.reset);
  const setActiveProduct = useMenuStore((state) => state.setActiveProduct);
  const resetNewOrder = useNewOrderStore((state) => state.resetAll);
  const { socket, desconectarSocket, conectarSocket } =
    useContext(SocketContext);

  return useCallback(
    async (data: LoginResponseDto) => {
      // Reset state from the previous restaurant first: changing the
      // restaurant starts the new restaurant's sync right away, and resetting
      // after it could wipe the orders that sync already loaded.
      resetOrders();
      setActiveProduct(null);
      resetNewOrder();

      // Also loads menu, payment methods, production areas, printers and
      // tables of the new restaurant.
      await changeStatus(
        data.token,
        data.user,
        data.currentRestaurant || undefined,
      );

      // Reconnect the socket to join the new restaurant's room.
      if (socket?.connected) {
        desconectarSocket();
        setTimeout(() => {
          conectarSocket();
        }, 100);
      }
    },
    [
      changeStatus,
      resetOrders,
      setActiveProduct,
      resetNewOrder,
      socket,
      desconectarSocket,
      conectarSocket,
    ],
  );
};
