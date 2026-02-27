"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { firebaseLogin, getCurrentUser, postLogout } from "@/lib/api";
import { firebaseSignOut, isFirebaseLoginAvailable, signInWithGooglePopup } from "@/lib/firebase";

type AuthState = {
  userId: string | null;
  email: string | null;
  fullName: string | null;
  csrfToken: string | null;
  isReady: boolean;
  loading: boolean;
  ensureSession: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logoutLocal: () => void;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      userId: null,
      email: null,
      fullName: null,
      csrfToken: null,
      isReady: false,
      loading: false,
      ensureSession: async () => {
        set({ loading: true });
        try {
          const user = await getCurrentUser();
          set({
            userId: user.id,
            email: user.email,
            fullName: user.full_name,
            isReady: true,
            loading: false
          });
          return;
        } catch {
          set({
            userId: null,
            email: null,
            fullName: null,
            csrfToken: null,
            isReady: false,
            loading: false
          });
        }
      },
      loginWithGoogle: async () => {
        if (!isFirebaseLoginAvailable()) {
          throw new Error("Firebase web auth is not configured");
        }
        set({ loading: true });
        const idToken = await signInWithGooglePopup();
        const response = await firebaseLogin(idToken);
        set({
          userId: response.user.id,
          email: response.user.email,
          fullName: response.user.full_name,
          csrfToken: response.csrf_token,
          isReady: true,
          loading: false
        });
      },
      logoutLocal: () =>
        set({
          userId: null,
          email: null,
          fullName: null,
          csrfToken: null,
          isReady: false,
          loading: false
        }),
      logout: async () => {
        const csrfToken = get().csrfToken;
        try {
          await postLogout(csrfToken);
          await firebaseSignOut();
        } catch {
          // best-effort local cleanup
        }
        set({
          userId: null,
          email: null,
          fullName: null,
          csrfToken: null,
          isReady: false,
          loading: false
        });
      }
    }),
    {
      name: "recruiterai-auth-store",
      partialize: (state) => ({
        userId: state.userId,
        email: state.email,
        fullName: state.fullName,
        csrfToken: state.csrfToken
      })
    }
  )
);
