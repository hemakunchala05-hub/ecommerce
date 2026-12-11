import { create } from "zustand";

export const useUiStore = create((set) => ({
  mobileNavOpen: false,
  searchOpen: false,
  openMobileNav: () => set({ mobileNavOpen: true, searchOpen: false }),
  closeMobileNav: () => set({ mobileNavOpen: false }),
  openSearch: () => set({ searchOpen: true, mobileNavOpen: false }),
  closeSearch: () => set({ searchOpen: false }),
}));
