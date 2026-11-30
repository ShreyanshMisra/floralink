"use client";

import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

interface DemoState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const demoStore = createStore<DemoState>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

export function useDemoStore<T>(selector: (state: DemoState) => T) {
  return useStore(demoStore, selector);
}
