"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LiveResumeDocument } from "@/components/LiveResumeDocument";
import { RecruiterInterviewPanel } from "@/components/RecruiterInterviewPanel";
import { ApiRequestError, getResume, getScore } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useChatStore } from "@/stores/useChatStore";
import { useProfileStore } from "@/stores/useProfileStore";
import { useResumeStore } from "@/stores/useResumeStore";
import { useScoreStore } from "@/stores/useScoreStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import { ProfileModal } from "@/components/ProfileModal";

export function WorkspaceClient({ requestedResumeId }: { requestedResumeId: string | null }) {
  const router = useRouter();
  const { ensureSession, isReady, email, fullName, logout } = useAuthStore();
  const { resumeId, initializeFromServer, sectionState } = useResumeStore();
  const { loadHistory } = useChatStore();
  const { loadProfile } = useProfileStore();
  const { loadSessions } = useWorkspaceStore();
  const { overallAts, setScores } = useScoreStore();
  const initialized = useRef(false);
  const [mounted, setMounted] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const boot = useCallback(async () => {
    try {
      setBootError(null);
      await ensureSession();
      if (!useAuthStore.getState().isReady) {
        router.replace("/auth");
        return;
      }
      await loadProfile();
      let resumeResponse;
      try {
        resumeResponse = await getResume(requestedResumeId ?? resumeId ?? undefined);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 404) {
          resumeResponse = await getResume();
        } else {
          throw error;
        }
      }
      initializeFromServer(resumeResponse, { force: true });
      await loadSessions();
      await loadHistory(resumeResponse.resume_id);
      const scoreResponse = await getScore(resumeResponse.resume_id);
      setScores({
        ats: scoreResponse.overall.ats,
        clarity: scoreResponse.overall.clarity,
        impact: scoreResponse.overall.impact,
        seniority: scoreResponse.overall.seniority
      });
      setCheckedAuth(true);
    } catch (error) {
      setBootError(error instanceof Error ? error.message : "Failed to initialize");
    }
  }, [
    ensureSession,
    initializeFromServer,
    loadHistory,
    loadProfile,
    loadSessions,
    requestedResumeId,
    resumeId,
    router,
    setScores
  ]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initialized.current) {
      return;
    }
    initialized.current = true;
    void boot();
  }, [boot]);

  useEffect(() => {
    if (!bootError || retryCount >= 5) {
      return;
    }
    const handle = setTimeout(() => {
      setRetryCount((count) => count + 1);
      void boot();
    }, 1200);
    return () => clearTimeout(handle);
  }, [boot, bootError, retryCount]);

  const completedSections = ["contact", "summary", "experience", "projects", "education", "certifications", "involvement", "skills"].filter(
    (key) => sectionState[key as keyof typeof sectionState] !== "EMPTY"
  ).length;
  const progress = Math.round((completedSections / 8) * 100);
  const avatar = (fullName || email || "U").charAt(0).toUpperCase();

  if (!mounted || (!isReady && !bootError) || !checkedAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="lux-card rounded-xl px-5 py-3 text-sm text-slate-700">
          Loading workspace...
        </div>
      </main>
    );
  }

  if (bootError) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="max-w-xl rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          <p>{bootError}</p>
          <button
            type="button"
            onClick={() => {
              setRetryCount(0);
              void boot();
            }}
            className="mt-3 rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      {/* TOP BAR (GLOBAL) */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 md:px-8 shadow-sm relative z-10">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white font-bold text-sm">
            R
          </div>
          <span className="font-display font-semibold text-ink tracking-tight hidden sm:block">RecruiterAI</span>
        </div>

        <div className="flex items-center gap-4 md:gap-6">
          {/* Progress Indicator */}
          <div className="hidden min-w-[200px] items-center gap-3 md:flex">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
              Progress
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand transition-all duration-700 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-700">{progress}%</span>
          </div>

          <div className="h-4 w-px bg-slate-200 hidden md:block" />

          {/* Floating ATS Score Badge */}
          <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">ATS</span>
            <span className="text-xs font-bold text-ink">{Math.round(overallAts)}</span>
          </div>

          {/* User Profile Avatar / Settings Trigger */}
          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-xs font-medium text-white shadow-sm transition hover:bg-slate-700 outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2"
          >
            {avatar}
          </button>
        </div>
      </div>

      <div className="grid h-[calc(100vh-68px)] grid-cols-1 lg:grid-cols-5">
        <section className="h-[50vh] border-r border-slate-200 bg-white lg:col-span-2 lg:h-full">
          <RecruiterInterviewPanel />
        </section>
        <section className="h-[50vh] bg-[#F8FAFC] lg:col-span-3 lg:h-full">
          <LiveResumeDocument />
        </section>
      </div>

      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </main>
  );
}
