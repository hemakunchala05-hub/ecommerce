import { api, unwrap } from "./client";

export function registerUser(payload) {
  return unwrap(api.post("/users/register", payload));
}

export function loginUser(payload) {
  return unwrap(api.post("/users/login", payload));
}

export function verifyEmail(payload) {
  return unwrap(api.post("/users/verify-email", payload));
}

export function resendVerification(payload) {
  return unwrap(api.post("/users/resend-verification", payload));
}

export function getProfile() {
  return unwrap(api.get("/users/profile"));
}

export function updateProfile(payload) {
  return unwrap(api.put("/users/profile", payload));
}
