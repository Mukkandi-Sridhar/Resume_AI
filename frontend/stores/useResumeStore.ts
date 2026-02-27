"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ChatMessageResponse,
  ResumeDocument,
  ResumeResponse,
  ResumeSectionState
} from "@/lib/types";

type VersionItem = {
  versionNumber: number;
  timestamp: string;
  resume: ResumeDocument;
  sectionState: ResumeSectionState;
};

type ResumeState = {
  resumeId: string | null;
  versionNumber: number;
  updatedAt: string | null;
  resume: ResumeDocument;
  sectionState: ResumeSectionState;
  updatedSection: string | null;
  localVersions: VersionItem[];
  initializeFromServer: (payload: ResumeResponse, options?: { force?: boolean }) => void;
  applyChatResponse: (payload: ChatMessageResponse) => void;
  setUpdatedSection: (section: string | null) => void;
};

const EMPTY_RESUME: ResumeDocument = {
  contact: {
    full_name: "",
    email: "",
    linkedin: "",
    github: "",
    location: ""
  },
  summary: "",
  experience: [],
  projects: [],
  education: [],
  certifications: [],
  involvement: [],
  skills: [],
  metadata: {}
};

const EMPTY_STATE: ResumeSectionState = {
  contact: "EMPTY",
  summary: "EMPTY",
  experience: "EMPTY",
  projects: "EMPTY",
  education: "EMPTY",
  certifications: "EMPTY",
  involvement: "EMPTY",
  skills: "EMPTY"
};

function nowIso() {
  return new Date().toISOString();
}

function keepLast20(versions: VersionItem[]): VersionItem[] {
  return versions.slice(0, 20);
}

export const useResumeStore = create<ResumeState>()(
  persist(
    (set, get) => ({
      resumeId: null,
      versionNumber: 0,
      updatedAt: null,
      resume: EMPTY_RESUME,
      sectionState: EMPTY_STATE,
      updatedSection: null,
      localVersions: [],
      initializeFromServer: (payload, options) => {
        const current = get();
        const serverUpdatedAt = new Date(payload.updated_at).getTime();
        const localUpdatedAt = current.updatedAt ? new Date(current.updatedAt).getTime() : 0;
        const force = options?.force ?? false;
        const changedResume = current.resumeId && current.resumeId !== payload.resume_id;

        // Conflict default: server wins unless local is newer by timestamp.
        if (!force && localUpdatedAt > serverUpdatedAt && !changedResume) {
          return;
        }

        set({
          resumeId: payload.resume_id,
          versionNumber: payload.version_number,
          updatedAt: payload.updated_at,
          resume: payload.resume,
          sectionState: payload.section_state,
          updatedSection: null,
          localVersions: changedResume ? [] : current.localVersions
        });
      },
      applyChatResponse: (payload) => {
        const current = get();
        const snapshot: VersionItem = {
          versionNumber: current.versionNumber,
          timestamp: current.updatedAt ?? nowIso(),
          resume: current.resume,
          sectionState: current.sectionState
        };

        set({
          versionNumber: payload.version_number,
          updatedAt: nowIso(),
          resume: payload.resume,
          sectionState: payload.section_state,
          updatedSection: payload.updated_section,
          localVersions: keepLast20([snapshot, ...current.localVersions])
        });
      },
      setUpdatedSection: (section) => set({ updatedSection: section })
    }),
    {
      name: "recruiterai-resume-store",
      partialize: (state) => ({
        resumeId: state.resumeId,
        versionNumber: state.versionNumber,
        updatedAt: state.updatedAt,
        resume: state.resume,
        sectionState: state.sectionState,
        localVersions: state.localVersions
      })
    }
  )
);
