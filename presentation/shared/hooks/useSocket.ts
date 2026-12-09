import { Manager, Socket } from "socket.io-client";
import { useEffect, useState, useCallback } from "react";
import { Platform } from "react-native";
import { SecureStorageAdapter } from "@/helpers/adapters/secure-storage.adapter";

/**
 * @author Santiago Quirumbay
 * @version 1.1 13-04-2025 Add restaurantId to extraHeaders
 */
export const useSocket = (serverPath: string) => {
  const [online, setOnline] = useState<boolean | undefined>(false);

  const [socket, setSocket] = useState<Socket | null>(null);

  const conectarSocket = useCallback(async () => {
    const token = (await SecureStorageAdapter.getItem("token")) || "";

    // Browsers can't send custom headers on a WebSocket, and polling from
    // another origin is blocked by CORS, so on web the token goes in the
    // handshake auth over a WebSocket (the backend reads both).
    const isWeb = Platform.OS === "web";
    const manager = new Manager(
      serverPath,
      isWeb
        ? { transports: ["websocket"] }
        : { extraHeaders: { authentication: token } },
    );

    const socketTemp = manager.socket("/", isWeb ? { auth: { token } } : {});

    setSocket(socketTemp);
  }, [serverPath]);

  const desconectarSocket = useCallback(() => {
    socket?.disconnect();
  }, [socket]);

  useEffect(() => {
    setOnline(socket?.connected);
  }, [socket]);

  useEffect(() => {
    socket?.on("connect", () => {
      setOnline(true);
    });
  }, [socket]);

  useEffect(() => {
    socket?.on("disconnect", () => {
      setOnline(false);
    });
  }, [socket]);

  return {
    socket,
    online,
    conectarSocket,
    desconectarSocket,
  };
};
