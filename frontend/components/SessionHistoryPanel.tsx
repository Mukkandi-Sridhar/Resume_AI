"use client";

import { motion } from "framer-motion";
import { ResumeSession } from "@/lib/types";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

type SessionHistoryPanelProps = {
  activeResumeId: string | null;
  onOpenSession: (resumeId: string) => Promise<void> | void;
};

function formatDate(value: string | null): string {
  if (!value) {
    return "No activity";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "No activity";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function SessionRow({
  session,
  active,
  onOpenSession
}: {
  session: ResumeSession;
  active: boolean;
  onOpenSession: (resumeId: string) => Promise<void> | void;
}) {
  return (
    <button
      type="button"
      onClick={() => void onOpenSession(session.resume_id)}
      className={`w-full rounded-xl border px-3 py-2 text-left transition ${
        active
          ? "border-brand/40 bg-brand/10"
          : "border-slate-200 bg-white hover:border-brand/30 hover:bg-brand/5"
      }`}
    >
      <div className="flex items-center justify-between">
        <p className="truncate text-xs font-semibold text-ink">{session.title}</p>
        <span className="text-[10px] font-semibold text-slate-500">v{session.version_number}</span>
      </div>
      <p className="mt-1 truncate text-[11px] text-slate-600">
        {session.target_role || "Role not set"} | {session.completion_percent}% complete
      </p>
      <p className="mt-1 text-[10px] text-slate-500">{formatDate(session.updated_at)}</p>
    </button>
  );
}

export function SessionHistoryPanel({ activeResumeId, onOpenSession }: SessionHistoryPanelProps) {
  const { sessions, loadingSessions } = useWorkspaceStore();

  return (
    <section className="lux-card rounded-2xl p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-ink">Interview Sessions</h3>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          {sessions.length} total
        </span>
      </div>
      <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
        {loadingSessions ? (
          <div className="space-y-2">
            <div className="h-10 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-200" />
          </div>
        ) : (
          sessions.map((session) => (
            <motion.div key={session.resume_id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
              <SessionRow
                session={session}
                active={session.resume_id === activeResumeId}
                onOpenSession={onOpenSession}
              />
            </motion.div>
          ))
        )}
      </div>
    </section>
  );
}

