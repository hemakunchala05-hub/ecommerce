import axios from "axios";
import { TOKEN_STORAGE_KEY } from "../constants";
import { ApiError, getErrorMessage } from "../utils/errors";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://api-gateway-dpxk.onrender.com";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    "Content-Type": "application/json",
  },
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = getErrorMessage(error);
    const apiError = new ApiError(message, status, error.response?.data);

    const url = String(error.config?.url || "");
    const isAuthAttempt = url.includes("/users/login") || url.includes("/users/register");
    if (status === 401 && unauthorizedHandler && !isAuthAttempt) {
      unauthorizedHandler(apiError);
    }

    return Promise.reject(apiError);
  }
);

export async function unwrap(promise) {
  const response = await promise;
  return response.data;
}
