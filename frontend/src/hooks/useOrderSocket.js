import { useEffect } from "react";
import { io } from "socket.io-client";
import { useAuthStore } from "../store/authStore";

const SOCKET_URL = import.meta.env.VITE_ORDER_SOCKET_URL || "http://localhost:5005";

export function useOrderSocket(onStatus) {
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (!token) return undefined;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("order:status_updated", (payload) => {
      onStatus?.(payload);
    });

    return () => {
      socket.disconnect();
    };
  }, [token, onStatus]);
}
