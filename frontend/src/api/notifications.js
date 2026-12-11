import { api, unwrap } from "./client";

export function getNotifications() {
  return unwrap(api.get("/notifications"));
}

export function getNotification(id) {
  return unwrap(api.get(`/notifications/${id}`));
}
