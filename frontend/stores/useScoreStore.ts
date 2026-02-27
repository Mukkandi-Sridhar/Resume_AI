"use client";

import { create } from "zustand";

type ScoreState = {
  overallAts: number;
  clarity: number;
  impact: number;
  seniority: number;
  setScores: (scores: { ats: number; clarity: number; impact: number; seniority: number }) => void;
};

export const useScoreStore = create<ScoreState>((set) => ({
  overallAts: 0,
  clarity: 0,
  impact: 0,
  seniority: 0,
  setScores: (scores) =>
    set({
      overallAts: scores.ats,
      clarity: scores.clarity,
      impact: scores.impact,
      seniority: scores.seniority
    })
}));

