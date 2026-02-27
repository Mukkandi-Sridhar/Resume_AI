import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { callAIGateway } from "../_shared/ai.ts";
import { trackAnalyticsEvent } from "../_shared/analytics.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/http.ts";
import { logError, logWarn } from "../_shared/logging.ts";
import { createUserClient } from "../_shared/supabase.ts";
import {
  safeJsonParse,
  ScoreResumeInputSchema,
} from "../_shared/validation.ts";

const ACTION_VERBS = new Set([
  "led",
  "built",
  "created",
  "implemented",
  "designed",
  "optimized",
  "delivered",
  "launched",
  "improved",
  "owned",
  "architected",
  "scaled",
  "automated",
  "reduced",
  "increased",
]);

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

function clamp10(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(10, Number(value.toFixed(2))));
}

function clamp100(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Number(value.toFixed(2))));
}

function extractBullets(input: unknown): string[] {
  if (typeof input === "string") {
    return input
      .split(/\n|\u2022|-/g)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  if (Array.isArray(input)) {
    return input
      .flatMap((item) => extractBullets(item))
      .filter(Boolean);
  }

  if (isObject(input)) {
    return Object.values(input)
      .flatMap((value) => extractBullets(value))
      .filter(Boolean);
  }

  return [];
}

function tokenizeRoleKeywords(targetRole: string | undefined): string[] {
  if (!targetRole) {
    return [];
  }

  return targetRole
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

function scoreBullets(bullets: string[], roleKeywords: string[]) {
  if (bullets.length === 0) {
    return {
      actionVerb: 0,
      length: 0,
      metrics: 0,
      keywords: 0,
      overall10: 0,
      ats100: 0,
    };
  }

  let actionVerbHits = 0;
  let optimalLengthHits = 0;
  let metricHits = 0;
  let keywordHits = 0;

  for (const bullet of bullets) {
    const words = bullet.toLowerCase().trim().split(/\s+/g);
    if (words[0] && ACTION_VERBS.has(words[0])) {
      actionVerbHits += 1;
    }

    if (bullet.length >= 45 && bullet.length <= 220) {
      optimalLengthHits += 1;
    }

    if (/\d|%|\$|x\b|k\b|m\b/i.test(bullet)) {
      metricHits += 1;
    }

    if (
      roleKeywords.length > 0 &&
      roleKeywords.some((keyword) => bullet.toLowerCase().includes(keyword))
    ) {
      keywordHits += 1;
    }
  }

  const actionVerb = actionVerbHits / bullets.length;
  const length = optimalLengthHits / bullets.length;
  const metrics = metricHits / bullets.length;
  const keywords = roleKeywords.length > 0 ? keywordHits / bullets.length : 0.5;
  const overall10 = clamp10(
    (actionVerb * 0.35 + length * 0.2 + metrics * 0.3 + keywords * 0.15) * 10,
  );

  return {
    actionVerb: clamp10(actionVerb * 10),
    length: clamp10(length * 10),
    metrics: clamp10(metrics * 10),
    keywords: clamp10(keywords * 10),
    overall10,
    ats100: clamp100(overall10 * 10),
  };
}

type AIScoreSection = {
  clarity?: number;
  impact?: number;
  ownership?: number;
  seniority?: number;
};

type AIScorePayload = {
  sections?: Record<string, AIScoreSection>;
  overall?: AIScoreSection;
};

function parseAIScore(raw: string): AIScorePayload {
  const parsed = safeJsonParse<AIScorePayload>(stripCodeFence(raw), {});
  if (!isObject(parsed)) {
    return {};
  }
  return parsed;
}

function scoreFromAI(section: AIScoreSection | undefined): number {
  if (!section) {
    return 0;
  }
  const clarity = clamp10(Number(section.clarity ?? 0));
  const impact = clamp10(Number(section.impact ?? 0));
  const ownership = clamp10(Number(section.ownership ?? 0));
  const seniority = clamp10(Number(section.seniority ?? 0));
  return clamp10((clarity + impact + ownership + seniority) / 4);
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

  const parsed = ScoreResumeInputSchema.safeParse(requestBody);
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

    const { data: resume, error: resumeError } = await userClient
      .from("resumes")
      .select("id, resume_data, target_role")
      .eq("id", payload.resumeId)
      .single();

    if (resumeError || !resume) {
      return errorResponse("Resume not found", 404);
    }

    const resumeData = isObject(resume.resume_data) ? resume.resume_data : {};
    const roleKeywords = tokenizeRoleKeywords(payload.targetRole ?? resume.target_role);
    const sectionScores: Record<string, Record<string, number>> = {};

    for (const [sectionName, sectionValue] of Object.entries(resumeData)) {
      const bullets = extractBullets(sectionValue);
      const ruleScore = scoreBullets(bullets, roleKeywords);
      sectionScores[sectionName] = {
        rule_score: ruleScore.overall10,
        action_verb_score: ruleScore.actionVerb,
        length_score: ruleScore.length,
        metrics_score: ruleScore.metrics,
        keyword_score: ruleScore.keywords,
        ats_score: ruleScore.ats100,
      };
    }

    let aiScorePayload: AIScorePayload = {};
    try {
      const aiRaw = await callAIGateway(
        [
          {
            role: "system",
            content:
              "You are a resume scoring model. Return strict JSON only in this shape: " +
              '{"sections":{"sectionName":{"clarity":0-10,"impact":0-10,"ownership":0-10,"seniority":0-10}},' +
              '"overall":{"clarity":0-10,"impact":0-10,"ownership":0-10,"seniority":0-10}}.',
          },
          {
            role: "user",
            content:
              `Target role: ${payload.targetRole ?? resume.target_role ?? "not provided"}\n` +
              `Resume JSON: ${JSON.stringify(resumeData)}`,
          },
        ],
        {
          temperature: 0.1,
          maxTokens: 900,
        },
      );
      aiScorePayload = parseAIScore(aiRaw);
    } catch (aiError) {
      logWarn("score_resume_ai_fallback", requestId, {
        error: aiError instanceof Error ? aiError.message : String(aiError),
      });
    }

    let sectionCount = 0;
    let sectionAtsAccumulator = 0;
    let impactAccumulator = 0;
    let clarityAccumulator = 0;
    let seniorityAccumulator = 0;

    for (const [sectionName, values] of Object.entries(sectionScores)) {
      const aiSection = aiScorePayload.sections?.[sectionName];
      const aiComposite = scoreFromAI(aiSection);
      const ruleScore = values.rule_score ?? 0;
      const blended10 = clamp10(ruleScore * 0.6 + aiComposite * 0.4);
      const blendedAts = clamp100(blended10 * 10);

      values.ai_score = aiComposite;
      values.final_score = blended10;
      values.ats_score = blendedAts;
      values.clarity_score = clamp10(Number(aiSection?.clarity ?? blended10));
      values.impact_score = clamp10(Number(aiSection?.impact ?? blended10));
      values.seniority_score = clamp10(Number(aiSection?.seniority ?? blended10));

      sectionCount += 1;
      sectionAtsAccumulator += blendedAts;
      clarityAccumulator += values.clarity_score;
      impactAccumulator += values.impact_score;
      seniorityAccumulator += values.seniority_score;
    }

    const overallAts = sectionCount > 0
      ? clamp100(sectionAtsAccumulator / sectionCount)
      : 0;
    const overallClarity = sectionCount > 0
      ? clamp10(clarityAccumulator / sectionCount)
      : clamp10(Number(aiScorePayload.overall?.clarity ?? 0));
    const overallImpact = sectionCount > 0
      ? clamp10(impactAccumulator / sectionCount)
      : clamp10(Number(aiScorePayload.overall?.impact ?? 0));
    const overallSeniority = sectionCount > 0
      ? clamp10(seniorityAccumulator / sectionCount)
      : clamp10(Number(aiScorePayload.overall?.seniority ?? 0));

    const { data: latestVersion } = await userClient
      .from("resume_versions")
      .select("id")
      .eq("resume_id", payload.resumeId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const scoreInsert = await userClient.from("scores").insert({
      resume_id: payload.resumeId,
      user_id: userId,
      version_id: latestVersion?.id ?? null,
      section_scores: sectionScores,
      overall_score: overallAts,
      impact_score: overallImpact,
      clarity_score: overallClarity,
      ats_score: overallAts,
      seniority_score: overallSeniority,
    });

    if (scoreInsert.error) {
      return errorResponse("Failed to persist scores", 500, scoreInsert.error.message);
    }

    try {
      await trackAnalyticsEvent(userClient, {
        userId,
        resumeId: payload.resumeId,
        eventName: "score_resume_request",
        eventData: {
          overall_ats: overallAts,
          section_count: sectionCount,
        },
        latencyMs: Date.now() - startedAt,
        requestId,
      });
    } catch (analyticsError) {
      logWarn("score_resume_analytics_failed", requestId, {
        error: analyticsError instanceof Error
          ? analyticsError.message
          : String(analyticsError),
      });
    }

    return jsonResponse(
      {
        resume_id: payload.resumeId,
        scores: {
          sections: sectionScores,
          overall: {
            overall_score: overallAts,
            ats_score: overallAts,
            clarity_score: overallClarity,
            impact_score: overallImpact,
            seniority_score: overallSeniority,
          },
        },
      },
      200,
    );
  } catch (error) {
    logError("score_resume_failure", requestId, {
      error: error instanceof Error ? error.message : String(error),
    });
    return errorResponse("Failed to score resume", 500);
  }
});
