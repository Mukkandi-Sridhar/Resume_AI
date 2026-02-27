"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type UIState = {
  chatPanelWidth: number;
  setChatPanelWidth: (value: number) => void;
};

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      chatPanelWidth: 42,
      setChatPanelWidth: (value) => set({ chatPanelWidth: Math.max(30, Math.min(55, value)) })
    }),
    {
      name: "recruiterai-ui-store"
    }
  )
);

