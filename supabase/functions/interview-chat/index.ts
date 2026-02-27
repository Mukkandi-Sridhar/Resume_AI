import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { callAIGateway, type AIMessage } from "../_shared/ai.ts";
import { trackAnalyticsEvent } from "../_shared/analytics.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/http.ts";
import { logError, logInfo, logWarn } from "../_shared/logging.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import { createUserClient } from "../_shared/supabase.ts";
import {
  InterviewChatInputSchema,
  safeJsonParse,
  sanitizePromptInput,
} from "../_shared/validation.ts";

type ActionType = "ask_question" | "update_resume" | "warning";
type SectionState = "EMPTY" | "COLLECTING" | "DRAFTED" | "REFINED" | "FINAL";

type InterviewStage = {
  action: ActionType;
  question: string;
  missing_fields: string[];
  warnings: string[];
};

type WriterStage = {
  section_content: unknown;
  suggested_state?: SectionState;
  change_summary?: string;
};

type ReviewerStage = {
  impact_score: number;
  clarity_score: number;
  missing_fields: string[];
  warnings: string[];
};

const SECTION_STATES: SectionState[] = [
  "EMPTY",
  "COLLECTING",
  "DRAFTED",
  "REFINED",
  "FINAL",
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) {
    return trimmed;
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function coerceStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function clampScore(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.max(0, Math.min(10, Number(numeric.toFixed(2))));
}

function normalizeAction(value: unknown): ActionType {
  if (value === "ask_question" || value === "update_resume" || value === "warning") {
    return value;
  }
  return "update_resume";
}

function nextQuestionFallback(section: string): string {
  return `Tell me about a specific achievement for your ${section} section.`;
}

function normalizeInterviewStage(
  value: unknown,
  section: string,
): InterviewStage {
  const base: InterviewStage = {
    action: "update_resume",
    question: nextQuestionFallback(section),
    missing_fields: [],
    warnings: [],
  };

  if (!isObject(value)) {
    return base;
  }

  const question = typeof value.question === "string" && value.question.trim()
    ? value.question.trim()
    : base.question;

  return {
    action: normalizeAction(value.action),
    question,
    missing_fields: coerceStringList(value.missing_fields),
    warnings: coerceStringList(value.warnings),
  };
}

function normalizeWriterStage(value: unknown): WriterStage {
  if (!isObject(value)) {
    return { section_content: {} };
  }
  const suggestedState = SECTION_STATES.includes(value.suggested_state as SectionState)
    ? value.suggested_state as SectionState
    : undefined;

  return {
    section_content: value.section_content ?? {},
    suggested_state: suggestedState,
    change_summary: typeof value.change_summary === "string"
      ? value.change_summary.trim()
      : undefined,
  };
}

function normalizeReviewerStage(value: unknown): ReviewerStage {
  if (!isObject(value)) {
    return {
      impact_score: 0,
      clarity_score: 0,
      missing_fields: [],
      warnings: [],
    };
  }

  return {
    impact_score: clampScore(value.impact_score),
    clarity_score: clampScore(value.clarity_score),
    missing_fields: coerceStringList(value.missing_fields),
    warnings: coerceStringList(value.warnings),
  };
}

function normalizeJson(text: string): unknown {
  return safeJsonParse(stripCodeFence(text), {});
}

function isEmptyContent(value: unknown): boolean {
  if (value == null) {
    return true;
  }
  if (typeof value === "string") {
    return value.trim().length === 0;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (isObject(value)) {
    return Object.keys(value).length === 0;
  }
  return false;
}

function chooseNextState(
  currentState: SectionState,
  suggestedState: SectionState | undefined,
  hasContent: boolean,
): SectionState {
  const currentIndex = SECTION_STATES.indexOf(currentState);
  if (!hasContent) {
    return currentState;
  }

  const baseline = currentIndex >= 0 ? currentState : "EMPTY";
  const baselineIndex = SECTION_STATES.indexOf(baseline);

  const defaultProgress = Math.min(baselineIndex + 1, SECTION_STATES.length - 1);
  const suggestedIndex = suggestedState
    ? SECTION_STATES.indexOf(suggestedState)
    : defaultProgress;
  const boundedIndex = Math.max(defaultProgress, suggestedIndex);
  return SECTION_STATES[Math.min(boundedIndex, SECTION_STATES.length - 1)];
}

function mergeUniqueStrings(...groups: string[][]): string[] {
  return [...new Set(groups.flat().map((item) => item.trim()).filter(Boolean))];
}

function summarizeContext(context: unknown): string {
  try {
    return JSON.stringify(context);
  } catch {
    return "{}";
  }
}

async function runJsonStage<T>(
  requestId: string,
  stage: "interview" | "extraction" | "writer" | "reviewer",
  messages: AIMessage[],
  fallback: T,
  normalize: (raw: unknown) => T,
): Promise<T> {
  try {
    const rawResponse = await callAIGateway(messages, {
      temperature: stage === "interview" ? 0.3 : 0.2,
      maxTokens: stage === "writer" ? 900 : 500,
    });
    return normalize(normalizeJson(rawResponse));
  } catch (error) {
    logWarn("interview_chat_ai_stage_fallback", requestId, {
      stage,
      error: error instanceof Error ? error.message : String(error),
    });
    return fallback;
  }
}

async function ensureSession(
  userClient: any,
  userId: string,
  resumeId: string,
  activeSection: string,
  sessionId?: string,
): Promise<string> {
  if (sessionId) {
    const { data: existing } = await userClient
      .from("chat_sessions")
      .select("id")
      .eq("id", sessionId)
      .eq("resume_id", resumeId)
      .single();

    if (existing?.id) {
      await userClient
        .from("chat_sessions")
        .update({
          active_section: activeSection,
        })
        .eq("id", existing.id);
      return existing.id;
    }
  }

  const { data: created, error } = await userClient
    .from("chat_sessions")
    .insert({
      user_id: userId,
      resume_id: resumeId,
      active_section: activeSection,
      status: "active",
    })
    .select("id")
    .single();

  if (error || !created?.id) {
    throw new Error(error?.message ?? "Could not create chat session");
  }

  return created.id;
}

serve(async (req: Request) => {
  const startedAt = Date.now();
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  const authHeader = req.headers.get("authorization");
  if (!authHeader) {
    return errorResponse("Missing authorization header", 401);
  }

  let requestBody: unknown;
  try {
    requestBody = await req.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }

  const parsed = InterviewChatInputSchema.safeParse(requestBody);
  if (!parsed.success) {
    return errorResponse("Invalid payload", 400, parsed.error.flatten());
  }

  const payload = parsed.data;
  const userClient = createUserClient(authHeader);

  try {
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return errorResponse("Unauthorized", 401);
    }
    const userId = authData.user.id;

    const rate = await enforceRateLimit(
      userClient,
      userId,
      "interview_chat_request",
      30,
    );
    if (!rate.allowed) {
      return errorResponse(
        "Rate limit exceeded. Please try again in a minute.",
        429,
      );
    }

    const { data: resume, error: resumeError } = await userClient
      .from("resumes")
      .select("id, resume_data, section_states, current_version_number")
      .eq("id", payload.resumeId)
      .single();

    if (resumeError || !resume) {
      return errorResponse("Resume not found", 404);
    }

    const sessionId = await ensureSession(
      userClient,
      userId,
      payload.resumeId,
      payload.activeSection,
      payload.sessionId,
    );

    const sanitizedMessage = sanitizePromptInput(payload.message);

    const userMessageInsert = await userClient.from("chat_messages").insert({
      session_id: sessionId,
      user_id: userId,
      role: "user",
      content: sanitizedMessage,
      extracted_data: {},
    });

    if (userMessageInsert.error) {
      return errorResponse("Failed to store user message", 500);
    }

    const sectionContext = payload.sectionContext ??
      resume.resume_data?.[payload.activeSection] ?? {};
    const currentState = (resume.section_states?.[payload.activeSection] ??
      "EMPTY") as SectionState;

    const { data: recentMessages } = await userClient
      .from("chat_messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(6);

    const chatContext = (recentMessages ?? [])
      .reverse()
      .map((message: { role: string; content: string }) =>
        `${message.role}: ${message.content}`
      )
      .join("\n");

    const interviewResult = await runJsonStage<InterviewStage>(
      requestId,
      "interview",
      [
        {
          role: "system",
          content:
            "You are the Interview Agent. Determine the next best action for a resume interview. " +
            "Output strict JSON only with this shape: " +
            '{"action":"ask_question|update_resume|warning","question":"string","missing_fields":["string"],"warnings":["string"]}.',
        },
        {
          role: "user",
          content:
            `Active section: ${payload.activeSection}\n` +
            `Section state: ${currentState}\n` +
            `Current section data: ${summarizeContext(sectionContext)}\n` +
            `Recent messages (limited):\n${chatContext}\n\n` +
            `Latest user answer:\n${sanitizedMessage}`,
        },
      ],
      {
        action: "update_resume",
        question: nextQuestionFallback(payload.activeSection),
        missing_fields: [],
        warnings: [],
      },
      (raw) => normalizeInterviewStage(raw, payload.activeSection),
    );

    const extractionResult = await runJsonStage<Record<string, unknown>>(
      requestId,
      "extraction",
      [
        {
          role: "system",
          content:
            "You are the Extraction Agent. Return JSON only. Extract structured facts from the user answer. " +
            "Use key names suitable for resume writing.",
        },
        {
          role: "user",
          content:
            `Active section: ${payload.activeSection}\n` +
            `Current section data: ${summarizeContext(sectionContext)}\n` +
            `User answer: ${sanitizedMessage}`,
        },
      ],
      {},
      (raw) => (isObject(raw) ? raw : {}),
    );

    const writerResult = await runJsonStage<WriterStage>(
      requestId,
      "writer",
      [
        {
          role: "system",
          content:
            "You are the Resume Writer Agent. Merge extracted facts into the active section. " +
            "Output JSON only with shape: " +
            '{"section_content":{},"suggested_state":"COLLECTING|DRAFTED|REFINED|FINAL","change_summary":"string"}.',
        },
        {
          role: "user",
          content:
            `Active section: ${payload.activeSection}\n` +
            `Current section data: ${summarizeContext(sectionContext)}\n` +
            `Extracted facts: ${summarizeContext(extractionResult)}\n` +
            "Produce polished, ATS-ready updates.",
        },
      ],
      { section_content: extractionResult },
      normalizeWriterStage,
    );

    const reviewerResult = await runJsonStage<ReviewerStage>(
      requestId,
      "reviewer",
      [
        {
          role: "system",
          content:
            "You are the Reviewer Agent. Evaluate quality of the updated section. " +
            "Output JSON only with shape: " +
            '{"impact_score":0,"clarity_score":0,"missing_fields":["string"],"warnings":["string"]}. ' +
            "Scores must be between 0 and 10.",
        },
        {
          role: "user",
          content:
            `Active section: ${payload.activeSection}\n` +
            `Current section data: ${summarizeContext(sectionContext)}\n` +
            `Proposed section data: ${summarizeContext(writerResult.section_content)}\n`,
        },
      ],
      {
        impact_score: 0,
        clarity_score: 0,
        missing_fields: [],
        warnings: [],
      },
      normalizeReviewerStage,
    );

    const generatedSection = isEmptyContent(writerResult.section_content)
      ? extractionResult
      : writerResult.section_content;
    const hasUpdate = !isEmptyContent(generatedSection) &&
      interviewResult.action !== "ask_question";

    const updates = hasUpdate
      ? { [payload.activeSection]: generatedSection }
      : {};

    let finalAction: ActionType = hasUpdate ? "update_resume" : interviewResult.action;
    if (!hasUpdate && finalAction === "update_resume") {
      finalAction = "ask_question";
    }

    let persistedState = currentState;
    let nextVersionNumber = resume.current_version_number ?? 0;

    if (hasUpdate) {
      const updatedResumeData = {
        ...(resume.resume_data ?? {}),
        ...updates,
      };

      persistedState = chooseNextState(
        currentState,
        writerResult.suggested_state,
        true,
      );

      const updatedSectionStates = {
        ...(resume.section_states ?? {}),
        [payload.activeSection]: persistedState,
      };

      nextVersionNumber = (resume.current_version_number ?? 0) + 1;
      const diff = {
        [payload.activeSection]: {
          before: resume.resume_data?.[payload.activeSection] ?? null,
          after: generatedSection,
          before_state: currentState,
          after_state: persistedState,
        },
      };

      const { error: resumeUpdateError } = await userClient
        .from("resumes")
        .update({
          resume_data: updatedResumeData,
          section_states: updatedSectionStates,
          current_version_number: nextVersionNumber,
        })
        .eq("id", payload.resumeId);

      if (resumeUpdateError) {
        return errorResponse("Failed to update resume", 500, resumeUpdateError.message);
      }

      const { error: versionInsertError } = await userClient
        .from("resume_versions")
        .insert({
          resume_id: payload.resumeId,
          user_id: userId,
          version_number: nextVersionNumber,
          snapshot: {
            resume_data: updatedResumeData,
            section_states: updatedSectionStates,
          },
          diff,
        });

      if (versionInsertError) {
        return errorResponse(
          "Failed to write resume version",
          500,
          versionInsertError.message,
        );
      }
    }

    const response = {
      action: finalAction,
      question: interviewResult.question,
      updates,
      analysis: {
        impact_score: reviewerResult.impact_score,
        clarity_score: reviewerResult.clarity_score,
        missing_fields: mergeUniqueStrings(
          interviewResult.missing_fields,
          reviewerResult.missing_fields,
        ),
        warnings: mergeUniqueStrings(
          interviewResult.warnings,
          reviewerResult.warnings,
        ),
      },
    };

    const assistantContent = finalAction === "update_resume"
      ? writerResult.change_summary ??
        `Updated your ${payload.activeSection} section. ${interviewResult.question}`
      : interviewResult.question;

    const assistantInsert = await userClient.from("chat_messages").insert({
      session_id: sessionId,
      user_id: userId,
      role: "assistant",
      content: assistantContent,
      extracted_data: response,
    });

    if (assistantInsert.error) {
      logWarn("interview_chat_assistant_message_failed", requestId, {
        error: assistantInsert.error.message,
      });
    }

    try {
      await trackAnalyticsEvent(userClient, {
        userId,
        resumeId: payload.resumeId,
        eventName: "interview_chat_request",
        eventData: {
          action: response.action,
          active_section: payload.activeSection,
          resulting_state: persistedState,
          next_version_number: nextVersionNumber,
        },
        latencyMs: Date.now() - startedAt,
        requestId,
      });
    } catch (analyticsError) {
      logWarn("interview_chat_analytics_failed", requestId, {
        error: analyticsError instanceof Error
          ? analyticsError.message
          : String(analyticsError),
      });
    }

    logInfo("interview_chat_success", requestId, {
      resume_id: payload.resumeId,
      session_id: sessionId,
      action: response.action,
    });
    return jsonResponse(response, 200);
  } catch (error) {
    logError("interview_chat_failure", requestId, {
      error: error instanceof Error ? error.message : String(error),
    });

    return jsonResponse(
      {
        action: "warning",
        question:
          "I hit a temporary issue while processing that. Please resend your last answer.",
        updates: {},
        analysis: {
          impact_score: 0,
          clarity_score: 0,
          missing_fields: [],
          warnings: ["Temporary AI processing issue"],
        },
      },
      200,
    );
  }
});
