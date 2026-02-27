"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getResume } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProfileStore } from "@/stores/useProfileStore";
import { useResumeStore } from "@/stores/useResumeStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import { Card } from "@/components/ui/Card/Card";
import { ProfileModal } from "@/components/ProfileModal";

function formatDate(value: string | null): string {
  if (!value) {
    return "No activity";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "No activity";
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function DashboardPage() {
  const router = useRouter();
  const { ensureSession, isReady, fullName, email, logout } = useAuthStore();
  const { profile, loadProfile } = useProfileStore();
  const { sessions, loadSessions, loadingSessions } = useWorkspaceStore();
  const { initializeFromServer } = useResumeStore();
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      await ensureSession();
      if (!useAuthStore.getState().isReady) {
        router.replace("/auth");
        return;
      }
      await Promise.all([loadProfile(), loadSessions()]);
      setCheckedAuth(true);
    })();
  }, [ensureSession, loadProfile, loadSessions, router]);

  const userInitial = useMemo(() => (profile?.full_name || fullName || email || "U").charAt(0).toUpperCase(), [profile, fullName, email]);

  async function createNewResume() {
    const resume = await getResume();
    initializeFromServer(resume, { force: true });
    router.push(`/workspace?resume_id=${encodeURIComponent(resume.resume_id)}`);
  }

  if (!checkedAuth || !isReady) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-slate-500 bg-[#F8FAFC]">Loading dashboard...</main>;
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC]">
      {/* Top Navbar */}
      <nav className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 md:px-12 sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-xs font-bold text-white shadow-sm">
            R
          </div>
          <span className="font-display text-[15px] font-semibold tracking-tight text-ink">RecruiterAI</span>
        </div>

        <div className="flex items-center gap-4">
          {/* Avatar button */}
          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-xs font-medium text-white shadow-sm transition hover:bg-slate-700 outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2"
          >
            {userInitial}
          </button>
        </div>
      </nav>

      <div className="mx-auto max-w-5xl p-6 md:p-10 lg:p-12">
        <header className="mb-8">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Welcome back.</h1>
          <p className="text-slate-600 mt-2 text-sm leading-relaxed max-w-2xl">
            Start a new interview session to build a tailored resume, or continue refining your existing drafts.
          </p>
        </header>

        <section className="mb-12 grid gap-6 lg:grid-cols-3">
          {/* PRIMARY ACTION */}
          <Card
            hoverable
            className="group lg:col-span-2 relative flex cursor-pointer flex-col justify-between overflow-hidden bg-white border border-slate-200 p-8 shadow-sm transition-all hover:border-brand/30 hover:shadow-md"
            onClick={() => void createNewResume()}
          >
            <div className="absolute right-0 top-0 -mr-16 -mt-16 h-64 w-64 rounded-full bg-brand/[0.03] transition-transform duration-700 group-hover:scale-110" />
            <div className="relative z-10">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10 text-brand mb-6">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="M12 5v14" /></svg>
              </div>
              <h2 className="font-display text-xl font-semibold text-ink">New Resume Interview</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-sm">
                Chat with our AI recruiter to automatically generate a polished, ATS-ready resume from scratch.
              </p>
            </div>
          </Card>

          {/* SECONDARY PANEL */}
          <Card className="flex flex-col bg-slate-50 border border-slate-200 shadow-sm p-6 justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200 text-sm font-semibold text-ink shadow-sm">
                  {userInitial}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink truncate">{profile?.full_name || fullName || "Unknown User"}</p>
                  <p className="text-xs text-slate-500">Profile</p>
                </div>
              </div>
              <div className="space-y-3 mt-6">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium mb-1">Target Role</p>
                  <p className="text-sm text-ink">{profile?.target_role || "Not specified"}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium mb-1">Experience</p>
                  <p className="text-sm text-ink">{profile?.years_experience ? `${profile.years_experience} years` : "Not specified"}</p>
                </div>
              </div>
            </div>
            <div className="pt-4 mt-4 border-t border-slate-200">
              <p className="text-xs text-slate-600"><span className="font-semibold text-ink">{sessions.length}</span> resumes total</p>
            </div>
          </Card>
        </section>

        <section>
          <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
            <h2 className="font-display text-lg font-semibold text-ink">Recent Resumes</h2>
          </div>

          {loadingSessions ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-200/50" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {sessions.map((session) => (
                <Link
                  key={session.resume_id}
                  href={`/workspace?resume_id=${encodeURIComponent(session.resume_id)}`}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:-translate-y-1 hover:border-brand/35 hover:shadow-lg hover:shadow-brand/5"
                >
                  <div>
                    <p className="truncate font-display text-base font-semibold text-ink group-hover:text-brand transition-colors">{session.title}</p>
                    <p className="mt-1.5 text-xs text-slate-500 flex items-center gap-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-70"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                      Updated {formatDate(session.updated_at)}
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                      <span>Completion</span>
                      <span className={session.completion_percent >= 100 ? "text-teal-600" : "text-slate-700"}>
                        {session.completion_percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${session.completion_percent >= 100 ? "bg-teal-500" : "bg-brand"}`}
                        style={{ width: `${session.completion_percent}%` }}
                      />
                    </div>
                  </div>
                </Link>
              ))}
              {sessions.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center text-sm text-slate-500">
                  No resumes found. Click "New Resume Interview" to begin.
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </main>
  );
}
