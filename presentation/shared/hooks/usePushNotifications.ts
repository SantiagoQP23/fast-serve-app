import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Href, router, useRootNavigationState } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { PushNotificationsService } from "@/core/push-notifications/services/push-notifications.service";
import { SecureStorageAdapter } from "@/helpers/adapters/secure-storage.adapter";
import { useAuthStore } from "@/presentation/auth/store/useAuthStore";
import { PushNotificationType } from "@/core/push-notifications/enums/push-notification-type.enum";
import { PushNotification } from "@/core/push-notifications/model/push-notification.model";
import {
  useNotificationsHydrated,
  useNotificationsStore,
} from "@/presentation/shared/store/useNotificationsStore";
import { useAppForeground } from "@/presentation/shared/hooks/useAppForeground";
import { getViewingOrderId } from "@/presentation/orders/viewing-order";
import { useOrdersStore } from "@/presentation/orders/store/useOrdersStore";
import i18n from "@/core/i18n/i18n.config";

const ORDER_PUSH_TYPES: string[] = [
  PushNotificationType.ORDER_CHANGED,
  PushNotificationType.ORDER_ASSIGNED,
  PushNotificationType.ORDER_REMOVED,
];

/** The server sends order pushes through this Android channel. */
const ORDERS_CHANNEL_ID = "orders";

interface PendingOrder {
  orderId: string;
  restaurantId?: string;
  deleted?: boolean;
}

/** TASK_LIST_DUE opens that list; TASK_ASSIGNED opens the tasks screen. */
const toTasksHref = (notification: PushNotification): string =>
  notification.type === PushNotificationType.TASK_LIST_DUE &&
  notification.payload?.runId
    ? `/tasks/run/${notification.payload.runId}`
    : "/tasks";

const toPendingOrder = (
  notification: PushNotification,
): PendingOrder | null => {
  const orderId = notification.payload?.orderId;
  if (typeof orderId !== "string" || !orderId) return null;
  const restaurantId = notification.payload?.restaurantId;
  return {
    orderId,
    restaurantId: typeof restaurantId === "string" ? restaurantId : undefined,
    deleted: notification.payload?.deleted === true,
  };
};

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as any as PushNotification;
    // The order on screen already shows the change live.
    const viewingOrderId = getViewingOrderId();
    const isViewedOrder =
      !!data &&
      !!viewingOrderId &&
      ORDER_PUSH_TYPES.includes(data.type) &&
      data.payload?.orderId === viewingOrderId;

    return {
      shouldPlaySound: !isViewedOrder,
      shouldSetBadge: !isViewedOrder,
      shouldShowBanner: !isViewedOrder,
      shouldShowList: !isViewedOrder,
    };
  },
});

interface SendPushOptions {
  to: string[];
  title: string;
  body: string;
  data?: Record<string, any>;
}

async function sendPushNotification(options: SendPushOptions) {
  const { to, title, body, data } = options;

  const message = {
    to: to,
    sound: "default",
    title: title,
    body: body,
    data: data,
  };

  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
  });
}

async function setupAndroidChannel() {
  if (Platform.OS !== "android") return;

  // Android 13+ only shows the permission prompt once a channel exists.
  await Notifications.setNotificationChannelAsync("default", {
    name: "default",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#FF231F7C",
  });

  // Changes other people make to your orders. Its own channel so it can be
  // muted or given another sound from the Android settings.
  await Notifications.setNotificationChannelAsync(ORDERS_CHANNEL_ID, {
    name: i18n.t("auth:settings.orderChangesChannel"),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

/** Asks the OS for permission, but only if the user hasn't answered yet. */
async function askForPermissionOnce() {
  await setupAndroidChannel();

  const { refreshPermission, requestPermission } =
    useNotificationsStore.getState();
  const permission = await refreshPermission();
  if (permission === "undetermined") await requestPermission();
}

async function getPushTokenAsync() {
  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId;
  if (!projectId) {
    console.log("Push notifications: project ID not found");
    return null;
  }

  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    console.log({ [Platform.OS]: data });
    return data;
  } catch (e: unknown) {
    console.log("Push notifications: couldn't get the push token", e);
    return null;
  }
}

export const usePushNotifications = () => {
  const [pendingChatId, setPendingChatId] = useState<string | null>("");
  const [pendingPaymentId, setPendingPaymentId] = useState<string | null>("");
  const [pendingCashSessionId, setPendingCashSessionId] = useState<
    string | null
  >(null);
  const [pendingInventoryItemId, setPendingInventoryItemId] = useState<
    string | null
  >("");
  const [pendingRestaurantsOpen, setPendingRestaurantsOpen] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  /** Screen to open for a task push (a list of today, or the tasks screen). */
  const [pendingTasksHref, setPendingTasksHref] = useState<string | null>(null);
  const rootNavigationState = useRootNavigationState();

  const authStatus = useAuthStore((state) => state.status);
  const authToken = useAuthStore((state) => state.token);
  const lastRegisteredRef = useRef<string | null>(null);

  const [expoPushToken, setExpoPushToken] = useState("");
  const [notifications, setNotifications] = useState<
    Notifications.Notification[]
  >([]);

  const notificationsEnabled = useNotificationsStore((state) => state.enabled);
  const notificationPermission = useNotificationsStore(
    (state) => state.permission,
  );
  const refreshPermission = useNotificationsStore(
    (state) => state.refreshPermission,
  );
  const notificationsHydrated = useNotificationsHydrated();

  // The user may allow notifications from the system settings.
  useEffect(() => {
    refreshPermission().catch(() => {});
  }, [refreshPermission]);
  useAppForeground(() => {
    refreshPermission().catch(() => {});
  });

  // Ask for permission once the user is signed in, not on the login screen.
  useEffect(() => {
    if (authStatus !== "authenticated" || !notificationsHydrated) return;
    if (!notificationsEnabled || !Device.isDevice) return;

    askForPermissionOnce().catch((error) =>
      console.log("Push notifications: permission request failed", error),
    );
  }, [authStatus, notificationsHydrated, notificationsEnabled]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !notificationsHydrated) return;
    if (!notificationsEnabled || notificationPermission !== "granted") return;
    if (!Device.isDevice) return;

    let cancelled = false;
    getPushTokenAsync().then(async (token) => {
      if (cancelled || !token) return;
      setExpoPushToken(token);
      await SecureStorageAdapter.setItem("expoPushToken", token);
    });

    return () => {
      cancelled = true;
    };
  }, [
    authStatus,
    notificationsHydrated,
    notificationsEnabled,
    notificationPermission,
  ]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !authToken) return;
    if (!notificationsEnabled || !expoPushToken) return;

    const registrationKey = `${authToken}:${expoPushToken}`;
    if (lastRegisteredRef.current === registrationKey) return;

    PushNotificationsService.registerToken({ token: expoPushToken })
      .then(() => {
        lastRegisteredRef.current = registrationKey;
      })
      .catch((error: any) => {
        console.log("Failed to register push token", error);
      });
  }, [expoPushToken, authStatus, authToken, notificationsEnabled]);

  // Turned off in settings: this device stops receiving pushes.
  useEffect(() => {
    if (authStatus !== "authenticated" || !notificationsHydrated) return;
    if (notificationsEnabled) return;

    lastRegisteredRef.current = null;
    PushNotificationsService.unregisterStoredToken().catch((error: any) => {
      console.log("Failed to unregister push token", error);
    });
  }, [authStatus, notificationsHydrated, notificationsEnabled]);

  useEffect(() => {
    // Browsers get no Expo pushes, and getLastNotificationResponse throws
    // on web (plans/app-en-web.md decision 5).
    if (Platform.OS === "web") return;
    const notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        setNotifications((prevNotifications) => [
          notification,
          ...prevNotifications,
        ]);

        // Acceso a una sucursal nueva: refresca los restaurantes del usuario.
        const data = notification.request.content
          .data as any as PushNotification;
        if (data?.type === PushNotificationType.RESTAURANT_ACCESS_GRANTED) {
          useAuthStore.getState().revalidateSession();
        }
      },
    );

    const responseListener =
      Notifications.addNotificationResponseReceivedListener((response) => {
        // const chatId = response.notification.request.content.data?.chatId;
        // if (typeof chatId === "string" && chatId.length > 0) {
        //   setPendingChatId(chatId);
        // }

        const notification = response?.notification?.request?.content
          ?.data as any as PushNotification;

        if (notification) {
          switch (notification.type) {
            case PushNotificationType.NEW_PAYMENT:
            case PushNotificationType.CASH_WITHDRAWAL_PENDING:
            case PushNotificationType.CASH_WITHDRAWAL_DECIDED:
              // router.push(`/payments/${notification.payload.paymentId}`);
              setPendingPaymentId(String(notification.payload.paymentId));
              break;
            case PushNotificationType.CASH_SESSION_CLOSED:
            case PushNotificationType.CASH_SESSION_REASSIGNED:
              setPendingCashSessionId(
                String(notification.payload.cashSessionId),
              );
              break;
            case PushNotificationType.LOW_STOCK:
              setPendingInventoryItemId(
                notification.payload.inventoryItemId as string,
              );
              break;
            case PushNotificationType.RESTAURANT_ACCESS_GRANTED:
              setPendingRestaurantsOpen(true);
              break;
            case PushNotificationType.ORDER_CHANGED:
            case PushNotificationType.ORDER_ASSIGNED:
            case PushNotificationType.ORDER_REMOVED:
              setPendingOrder(toPendingOrder(notification));
              break;
            case PushNotificationType.TASK_ASSIGNED:
            case PushNotificationType.TASK_LIST_DUE:
              setPendingTasksHref(toTasksHref(notification));
              break;
          }
        }
      });

    const handleInitialNotificationResponse = () => {
      const response = Notifications.getLastNotificationResponse();

      const notification = response?.notification?.request?.content
        ?.data as any as PushNotification;
      // if (typeof chatId === "string" && chatId.length > 0) {
      //   setPendingChatId(chatId);
      //
      // }
      //
      if (notification) {
        switch (notification.type) {
          case PushNotificationType.NEW_PAYMENT:
          case PushNotificationType.CASH_WITHDRAWAL_PENDING:
          case PushNotificationType.CASH_WITHDRAWAL_DECIDED:
            // router.push(`/payments/${notification.payload.paymentId}`);
            setPendingPaymentId(String(notification.payload.paymentId));
            break;
          case PushNotificationType.CASH_SESSION_CLOSED:
          case PushNotificationType.CASH_SESSION_REASSIGNED:
            setPendingCashSessionId(String(notification.payload.cashSessionId));
            break;
          case PushNotificationType.LOW_STOCK:
            setPendingInventoryItemId(
              notification.payload.inventoryItemId as string,
            );
            break;
          case PushNotificationType.RESTAURANT_ACCESS_GRANTED:
            setPendingRestaurantsOpen(true);
            break;
          case PushNotificationType.ORDER_CHANGED:
          case PushNotificationType.ORDER_ASSIGNED:
          case PushNotificationType.ORDER_REMOVED:
            setPendingOrder(toPendingOrder(notification));
            break;
          case PushNotificationType.TASK_ASSIGNED:
          case PushNotificationType.TASK_LIST_DUE:
            setPendingTasksHref(toTasksHref(notification));
            break;

          // case PushNotificationType.NEW_ORDER:
          //   router.push(`/orders/${notification.payload.orderId}`);
          //   break;
        }
      }
    };

    handleInitialNotificationResponse();

    return () => {
      notificationListener.remove();
      responseListener.remove();
    };
  }, []);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingChatId) return;

    router.push(`/transaction/${pendingChatId}`);
    setPendingChatId(null);
  }, [pendingChatId, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingPaymentId) return;

    router.push(`/transaction/${pendingPaymentId}`);
    setPendingPaymentId(null);
  }, [pendingPaymentId, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingCashSessionId) return;

    router.push(`/cash-session/${pendingCashSessionId}`);
    setPendingCashSessionId(null);
  }, [pendingCashSessionId, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingInventoryItemId) return;

    router.push({
      pathname: "/(profile)/inventory/items/detail",
      params: { itemId: pendingInventoryItemId },
    });
    setPendingInventoryItemId(null);
  }, [pendingInventoryItemId, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState?.key) return;
    if (!pendingTasksHref) return;
    router.push(pendingTasksHref as Href);
    setPendingTasksHref(null);
  }, [pendingTasksHref, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingRestaurantsOpen) return;

    // La lista muestra la sucursal nueva después de refrescar la sesión.
    useAuthStore
      .getState()
      .revalidateSession()
      .finally(() => {
        setPendingRestaurantsOpen(false);
        router.push("/(profile)/restaurant/list");
      });
  }, [pendingRestaurantsOpen, rootNavigationState?.key]);

  useEffect(() => {
    if (!rootNavigationState.key) return;
    if (!pendingOrder) return;
    setPendingOrder(null);

    // Deleted: the push already says it, there's nothing to open.
    if (pendingOrder.deleted) return;

    // An order of another branch: pick the branch first.
    const currentRestaurantId = useAuthStore.getState().currentRestaurant?.id;
    if (
      pendingOrder.restaurantId &&
      currentRestaurantId &&
      pendingOrder.restaurantId !== currentRestaurantId
    ) {
      router.push("/(profile)/restaurant/list");
      return;
    }

    const { orders, setActiveOrder } = useOrdersStore.getState();
    const order = orders.find((o) => o.id === pendingOrder.orderId);
    if (order && !order.isClosed) {
      setActiveOrder(order);
      router.push(`/(order)/${order.num}`);
      return;
    }

    // Not loaded here or already closed: this screen fetches it by id.
    router.push(`/(order-view)/${pendingOrder.orderId}`);
  }, [pendingOrder, rootNavigationState?.key]);

  return {
    // Props
    expoPushToken,
    notifications,

    // Methods
    sendPushNotification,
  };
};
