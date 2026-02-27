"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getResumeSessions } from "@/lib/api";
import { ResumeSession } from "@/lib/types";

type WorkspaceState = {
  sessions: ResumeSession[];
  loadingSessions: boolean;
  error: string | null;
  loadSessions: (limit?: number) => Promise<void>;
};

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      sessions: [],
      loadingSessions: false,
      error: null,
      loadSessions: async (limit = 25) => {
        set({ loadingSessions: true, error: null });
        try {
          const response = await getResumeSessions(limit);
          set({ sessions: response.sessions, loadingSessions: false });
        } catch (error) {
          set({
            loadingSessions: false,
            error: error instanceof Error ? error.message : "Failed to load sessions"
          });
        }
      }
    }),
    {
      name: "recruiterai-workspace-store",
      partialize: (state) => ({
        sessions: state.sessions
      })
    }
  )
);
