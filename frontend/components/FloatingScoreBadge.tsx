"use client";

import { motion } from "framer-motion";
import { useScoreStore } from "@/stores/useScoreStore";

export function FloatingScoreBadge() {
  const { overallAts, clarity, impact } = useScoreStore();

  return (
    <motion.aside
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="absolute right-6 top-6 z-20 rounded-2xl border border-brand/30 bg-white/95 px-4 py-3 shadow-[0_16px_36px_rgba(15,23,42,0.14)] backdrop-blur"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">ATS Score</p>
      <p className="font-display text-2xl font-bold text-brand">{Math.round(overallAts)}</p>
      <div className="mt-1 text-[11px] text-slate-600">Impact {impact.toFixed(1)} | Clarity {clarity.toFixed(1)}</div>
    </motion.aside>
  );
}
