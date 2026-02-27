export async function enforceRateLimit(
  userClient: any,
  userId: string,
  eventName: string,
  limitPerMinute: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const windowStart = new Date(Date.now() - 60 * 1000).toISOString();

  const { count, error } = await userClient
    .from("analytics_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("event_name", eventName)
    .gte("created_at", windowStart);

  if (error) {
    throw error;
  }

  const usage = count ?? 0;
  if (usage >= limitPerMinute) {
    return { allowed: false, remaining: 0 };
  }

  return { allowed: true, remaining: Math.max(limitPerMinute - usage - 1, 0) };
}

