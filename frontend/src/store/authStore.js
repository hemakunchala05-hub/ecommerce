import { create } from "zustand";
import * as authApi from "../api/auth";
import { getStoredToken, setStoredToken, setUnauthorizedHandler } from "../api/client";

export const useAuthStore = create((set, get) => ({
  token: getStoredToken(),
  user: null,
  initializing: true,
  loading: false,

  isAuthenticated: () => Boolean(get().token && get().user),
  isAdmin: () => get().user?.role === "admin",

  setSession: (token, user) => {
    setStoredToken(token);
    set({ token, user });
  },

  logout: () => {
    setStoredToken(null);
    set({ token: null, user: null });
  },

  bootstrap: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ initializing: false, token: null, user: null });
      return;
    }
    try {
      const data = await authApi.getProfile();
      set({ token, user: data.user, initializing: false });
    } catch {
      setStoredToken(null);
      set({ token: null, user: null, initializing: false });
    }
  },

  login: async (email, password) => {
    set({ loading: true });
    try {
      const data = await authApi.loginUser({ email, password });
      get().setSession(data.token, data.user);
      return data;
    } finally {
      set({ loading: false });
    }
  },

  verifyEmail: async (email, code) => {
    set({ loading: true });
    try {
      const data = await authApi.verifyEmail({ email, code });
      get().setSession(data.token, data.user);
      return data;
    } finally {
      set({ loading: false });
    }
  },

  resendVerification: async (email) => {
    set({ loading: true });
    try {
      return await authApi.resendVerification({ email });
    } finally {
      set({ loading: false });
    }
  },

  register: async (payload) => {
    set({ loading: true });
    try {
      return await authApi.registerUser(payload);
    } finally {
      set({ loading: false });
    }
  },

  refreshProfile: async () => {
    const data = await authApi.getProfile();
    set({ user: data.user });
    return data.user;
  },

  updateProfile: async (payload) => {
    const data = await authApi.updateProfile(payload);
    set({ user: data.user });
    return data;
  },
}));

setUnauthorizedHandler(() => {
  useAuthStore.getState().logout();
});
