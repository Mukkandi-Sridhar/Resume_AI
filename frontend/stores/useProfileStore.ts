"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getProfile, updateProfile } from "@/lib/api";
import { UserProfile } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";

type ProfileUpdatePayload = {
  full_name?: string | null;
  headline?: string | null;
  location?: string | null;
  years_experience?: number | null;
  target_role?: string | null;
};

type ProfileState = {
  profile: UserProfile | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  loadProfile: () => Promise<void>;
  saveProfile: (payload: ProfileUpdatePayload) => Promise<void>;
};

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      profile: null,
      loading: false,
      saving: false,
      error: null,
      loadProfile: async () => {
        set({ loading: true, error: null });
        try {
          const profile = await getProfile();
          set({ profile, loading: false });
        } catch (error) {
          set({
            loading: false,
            error: error instanceof Error ? error.message : "Failed to load profile"
          });
        }
      },
      saveProfile: async (payload) => {
        const csrfToken = useAuthStore.getState().csrfToken;
        set({ saving: true, error: null });
        try {
          const profile = await updateProfile(payload, csrfToken);
          set({ profile, saving: false });
        } catch (error) {
          set({
            saving: false,
            error: error instanceof Error ? error.message : "Failed to save profile"
          });
        }
      }
    }),
    {
      name: "recruiterai-profile-store",
      partialize: (state) => ({
        profile: state.profile
      })
    }
  )
);
