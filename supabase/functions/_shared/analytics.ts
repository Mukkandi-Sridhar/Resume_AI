type AnalyticsEventInput = {
  userId: string;
  resumeId?: string;
  eventName: string;
  eventData?: Record<string, unknown>;
  tokenUsage?: number;
  latencyMs?: number;
  requestId?: string;
};

export async function trackAnalyticsEvent(
  userClient: any,
  input: AnalyticsEventInput,
): Promise<void> {
  const { error } = await userClient.from("analytics_events").insert({
    user_id: input.userId,
    resume_id: input.resumeId ?? null,
    event_name: input.eventName,
    event_data: input.eventData ?? {},
    token_usage: input.tokenUsage ?? null,
    latency_ms: input.latencyMs ?? null,
    request_id: input.requestId ?? null,
  });

  if (error) {
    throw error;
  }
}

