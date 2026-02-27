"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getChatHistory, getScore, postChatMessage } from "@/lib/api";
import { ChatItem } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useResumeStore } from "@/stores/useResumeStore";
import { useScoreStore } from "@/stores/useScoreStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

type ChatState = {
  messages: ChatItem[];
  draft: string;
  loading: boolean;
  activeQuestion: string;
  setDraft: (value: string) => void;
  bootstrapInterview: () => Promise<void>;
  loadHistory: (resumeId: string) => Promise<void>;
  sendAnswer: (message: string) => Promise<void>;
};

function createMessage(role: "user" | "assistant", content: string): ChatItem {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: new Date().toISOString()
  };
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      messages: [],
      draft: "",
      loading: false,
      activeQuestion: "",
      setDraft: (value) => set({ draft: value }),
      bootstrapInterview: async () => {
        const { messages, loading } = get();
        if (loading || messages.length > 0) {
          return;
        }
        const { csrfToken } = useAuthStore.getState();
        const { resumeId, versionNumber, updatedAt } = useResumeStore.getState();
        if (!resumeId) {
          return;
        }
        set({ loading: true });
        try {
          const response = await postChatMessage({
            resumeId,
            userMessage: "",
            csrfToken,
            clientVersionNumber: versionNumber,
            localUpdatedAt: updatedAt ?? undefined
          });
          useResumeStore.getState().applyChatResponse(response);
          set({
            messages: [createMessage("assistant", response.question)],
            activeQuestion: response.question,
            loading: false
          });
        } catch {
          set({ loading: false });
        }
      },
      loadHistory: async (resumeId) => {
        if (get().loading) {
          return;
        }
        set({ loading: true });
        try {
          const history = await getChatHistory(resumeId);
          const mapped: ChatItem[] = history.messages
            .filter((item) => item.role === "user" || item.role === "assistant")
            .map((item) => ({
              id: crypto.randomUUID(),
              role: item.role as "user" | "assistant",
              content: item.content,
              createdAt: item.created_at
            }));

          const latestAssistant = [...mapped].reverse().find((item) => item.role === "assistant");
          set({
            messages: mapped,
            activeQuestion: latestAssistant?.content ?? "",
            loading: false,
            draft: ""
          });
          if (mapped.length === 0) {
            await get().bootstrapInterview();
          }
        } catch {
          set({
            messages: [],
            activeQuestion: "",
            loading: false,
            draft: ""
          });
          await get().bootstrapInterview();
        }
      },
      sendAnswer: async (message) => {
        const trimmed = message.trim();
        if (!trimmed || get().loading) {
          return;
        }

        const userMessage = createMessage("user", trimmed);
        set((state) => ({
          messages: [...state.messages, userMessage],
          draft: "",
          loading: true
        }));

        const { csrfToken } = useAuthStore.getState();
        const resumeState = useResumeStore.getState();
        if (!resumeState.resumeId) {
          set({ loading: false });
          return;
        }

        try {
          const response = await postChatMessage({
            resumeId: resumeState.resumeId,
            userMessage: trimmed,
            csrfToken,
            clientVersionNumber: resumeState.versionNumber,
            localUpdatedAt: resumeState.updatedAt ?? undefined
          });

          useResumeStore.getState().applyChatResponse(response);
          const assistantMessage = createMessage("assistant", response.question);
          set((state) => ({
            messages: [...state.messages, assistantMessage],
            activeQuestion: response.question,
            loading: false
          }));

          if (response.updated_section) {
            setTimeout(() => useResumeStore.getState().setUpdatedSection(null), 1400);
          }

          const scoreResponse = await getScore(resumeState.resumeId);
          useScoreStore.getState().setScores({
            ats: scoreResponse.overall.ats,
            clarity: scoreResponse.overall.clarity,
            impact: scoreResponse.overall.impact,
            seniority: scoreResponse.overall.seniority
          });
          await useWorkspaceStore.getState().loadSessions();
        } catch {
          set((state) => ({
            messages: [...state.messages, createMessage("assistant", "Please answer that again with more detail.")],
            loading: false
          }));
        }
      }
    }),
    {
      name: "recruiterai-chat-store",
      partialize: (state) => ({
        messages: state.messages,
        draft: state.draft,
        activeQuestion: state.activeQuestion
      })
    }
  )
);
