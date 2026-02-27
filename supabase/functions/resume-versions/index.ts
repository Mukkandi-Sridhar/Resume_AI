import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { trackAnalyticsEvent } from "../_shared/analytics.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/http.ts";
import { logError, logWarn } from "../_shared/logging.ts";
import { createUserClient } from "../_shared/supabase.ts";
import { ResumeVersionsInputSchema } from "../_shared/validation.ts";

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

  const parsed = ResumeVersionsInputSchema.safeParse(requestBody);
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

    const { data: versions, error: versionsError } = await userClient
      .from("resume_versions")
      .select("id, version_number, snapshot, diff, created_at")
      .eq("resume_id", payload.resumeId)
      .order("version_number", { ascending: false })
      .limit(payload.limit);

    if (versionsError) {
      return errorResponse("Failed to fetch versions", 500, versionsError.message);
    }

    try {
      await trackAnalyticsEvent(userClient, {
        userId,
        resumeId: payload.resumeId,
        eventName: "resume_versions_request",
        eventData: {
          returned_count: versions?.length ?? 0,
          requested_limit: payload.limit,
        },
        latencyMs: Date.now() - startedAt,
        requestId,
      });
    } catch (analyticsError) {
      logWarn("resume_versions_analytics_failed", requestId, {
        error: analyticsError instanceof Error
          ? analyticsError.message
          : String(analyticsError),
      });
    }

    return jsonResponse(
      {
        resume_id: payload.resumeId,
        versions: versions ?? [],
      },
      200,
    );
  } catch (error) {
    logError("resume_versions_failure", requestId, {
      error: error instanceof Error ? error.message : String(error),
    });
    return errorResponse("Failed to fetch resume versions", 500);
  }
});

