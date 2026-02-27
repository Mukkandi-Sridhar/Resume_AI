"use client";

import { FormEvent, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useChatStore } from "@/stores/useChatStore";

const bubbleBase =
  "max-w-[70%] rounded-[18px] px-4 py-2.5 text-[13px] leading-[1.6] shadow-sm";

export function RecruiterInterviewPanel() {
  const { messages, draft, loading, activeQuestion, setDraft, sendAnswer } = useChatStore();

  const progress = useMemo(() => {
    const assistantMessages = messages.filter((msg) => msg.role === "assistant").length;
    return Math.min(100, Math.round((assistantMessages / 8) * 100));
  }, [messages]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendAnswer(draft);
  }

  return (
    <section className="flex h-full flex-col p-4">
      <header className="mb-2 border-b border-slate-200 pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">Recruiter Interview</h2>
          <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
            {progress}% complete
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
          <motion.div
            className="h-full bg-gradient-to-r from-brand to-accent"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.35 }}
          />
        </div>
      </header>

      <div className="mb-3 flex-1 space-y-3 overflow-y-auto pr-1">
        <AnimatePresence mode="popLayout">
          {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`${bubbleBase} ${message.role === "user"
                  ? "bg-brand text-white rounded-br-[6px]"
                  : "border border-slate-200 bg-white/95 text-ink rounded-bl-[6px]"
                  }`}
              >
                {message.content}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {loading && (
          <div className="max-w-[72%] rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <div className="mb-2 h-2 w-32 rounded-full bg-slate-300/80 animate-pulseLine" />
            <div className="h-2 w-24 rounded-full bg-slate-300/70 animate-pulseLine" />
          </div>
        )}
      </div>

      <div className="mb-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        Next question: <span className="font-medium text-ink">{activeQuestion || "Preparing..."}</span>
      </div>

      <form onSubmit={handleSubmit} className="sticky bottom-0 flex gap-2 border-t border-slate-200 bg-white pt-3">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Type your answer"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand"
          disabled={loading}
        />
        <button
          type="submit"
          className="rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
          disabled={loading || !draft.trim()}
        >
          Send
        </button>
      </form>
    </section>
  );
}
