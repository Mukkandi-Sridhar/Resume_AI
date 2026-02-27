"use client";

import { motion } from "framer-motion";
import { useResumeStore } from "@/stores/useResumeStore";

const sections = ["contact", "summary", "experience", "projects", "education", "certifications", "involvement", "skills"] as const;

export function CompletionBar() {
  const { sectionState } = useResumeStore();
  const completed = sections.filter((key) => sectionState[key] !== "EMPTY").length;
  const pct = Math.round((completed / sections.length) * 100);

  return (
    <div className="lux-card rounded-xl p-3">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600">Resume Completion</span>
        <span className="font-semibold text-ink">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
        <motion.div
          className="h-full bg-gradient-to-r from-brand to-accent"
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>
    </div>
  );
}
