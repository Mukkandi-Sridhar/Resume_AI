import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { trackAnalyticsEvent } from "../_shared/analytics.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/http.ts";
import { logError, logWarn } from "../_shared/logging.ts";
import { createUserClient } from "../_shared/supabase.ts";
import { ResumeUndoInputSchema } from "../_shared/validation.ts";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type ResumeVersionRow = {
  id: string;
  version_number: number;
  snapshot: Record<string, unknown>;
};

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

  const parsed = ResumeUndoInputSchema.safeParse(requestBody);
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
      .select("id, current_version_number")
      .eq("id", payload.resumeId)
      .single();

    if (resumeError || !resume) {
      return errorResponse("Resume not found", 404);
    }

    let targetVersion: ResumeVersionRow | null = null;

    if (payload.versionId) {
      const { data, error } = await userClient
        .from("resume_versions")
        .select("id, version_number, snapshot")
        .eq("id", payload.versionId)
        .eq("resume_id", payload.resumeId)
        .maybeSingle();

      if (error) {
        return errorResponse("Failed to load target version", 500, error.message);
      }
      targetVersion = data as ResumeVersionRow | null;
    } else {
      const { data, error } = await userClient
        .from("resume_versions")
        .select("id, version_number, snapshot")
        .eq("resume_id", payload.resumeId)
        .order("version_number", { ascending: false })
        .limit(2);

      if (error) {
        return errorResponse("Failed to load version history", 500, error.message);
      }

      targetVersion = (data && data.length > 1 ? data[1] : data?.[0] ?? null) as
        | ResumeVersionRow
        | null;
    }

    if (!targetVersion) {
      return errorResponse("No prior version available to restore", 404);
    }

    const snapshot = targetVersion.snapshot;
    if (!isObject(snapshot)) {
      return errorResponse("Version snapshot is invalid", 500);
    }

    const snapshotResumeData = isObject(snapshot.resume_data)
      ? snapshot.resume_data
      : {};
    const snapshotSectionStates = isObject(snapshot.section_states)
      ? snapshot.section_states
      : {};

    const newVersionNumber = (resume.current_version_number ?? 0) + 1;

    const { error: resumeUpdateError } = await userClient
      .from("resumes")
      .update({
        resume_data: snapshotResumeData,
        section_states: snapshotSectionStates,
        current_version_number: newVersionNumber,
      })
      .eq("id", payload.resumeId);

    if (resumeUpdateError) {
      return errorResponse("Failed to restore resume", 500, resumeUpdateError.message);
    }

    const { data: insertedVersion, error: versionInsertError } = await userClient
      .from("resume_versions")
      .insert({
        resume_id: payload.resumeId,
        user_id: userId,
        version_number: newVersionNumber,
        snapshot: {
          resume_data: snapshotResumeData,
          section_states: snapshotSectionStates,
        },
        diff: {
          undo_from_version: resume.current_version_number,
          restored_version: targetVersion.version_number,
          source_version_id: targetVersion.id,
        },
      })
      .select("id, version_number, created_at")
      .single();

    if (versionInsertError) {
      return errorResponse(
        "Failed to create restore version",
        500,
        versionInsertError.message,
      );
    }

    try {
      await trackAnalyticsEvent(userClient, {
        userId,
        resumeId: payload.resumeId,
        eventName: "resume_undo_request",
        eventData: {
          restored_version: targetVersion.version_number,
          new_version_number: newVersionNumber,
        },
        latencyMs: Date.now() - startedAt,
        requestId,
      });
    } catch (analyticsError) {
      logWarn("resume_undo_analytics_failed", requestId, {
        error: analyticsError instanceof Error
          ? analyticsError.message
          : String(analyticsError),
      });
    }

    return jsonResponse(
      {
        resume_id: payload.resumeId,
        restored_from: {
          version_id: targetVersion.id,
          version_number: targetVersion.version_number,
        },
        current: {
          version_id: insertedVersion.id,
          version_number: insertedVersion.version_number,
          snapshot: {
            resume_data: snapshotResumeData,
            section_states: snapshotSectionStates,
          },
        },
      },
      200,
    );
  } catch (error) {
    logError("resume_undo_failure", requestId, {
      error: error instanceof Error ? error.message : String(error),
    });
    return errorResponse("Failed to undo resume", 500);
  }
});
