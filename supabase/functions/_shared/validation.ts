import { z } from "npm:zod@3.23.8";

export const MAX_MESSAGE_LENGTH = 4000;

const promptInjectionPattern =
  /\b(ignore\s+(all|previous|earlier)\s+instructions?|system\s+prompt|developer\s+message|jailbreak|reveal\s+prompt)\b/gi;

export const InterviewChatInputSchema = z.object({
  resumeId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  activeSection: z.string().min(1).max(64),
  message: z.string().min(1).max(MAX_MESSAGE_LENGTH),
  sectionContext: z.record(z.unknown()).optional(),
});

export const ScoreResumeInputSchema = z.object({
  resumeId: z.string().uuid(),
  targetRole: z.string().min(2).max(120).optional(),
});

export const ResumeVersionsInputSchema = z.object({
  resumeId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(20),
});

export const ResumeUndoInputSchema = z.object({
  resumeId: z.string().uuid(),
  versionId: z.string().uuid().optional(),
});

export function sanitizePromptInput(value: string): string {
  return value.replace(promptInjectionPattern, "[filtered]");
}

export function safeJsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

