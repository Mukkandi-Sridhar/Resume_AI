type LogLevel = "info" | "warn" | "error";

function log(
  level: LogLevel,
  event: string,
  requestId: string,
  data?: Record<string, unknown>,
) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    request_id: requestId,
    ...(data ?? {}),
  };
  console.log(JSON.stringify(entry));
}

export function logInfo(
  event: string,
  requestId: string,
  data?: Record<string, unknown>,
) {
  log("info", event, requestId, data);
}

export function logWarn(
  event: string,
  requestId: string,
  data?: Record<string, unknown>,
) {
  log("warn", event, requestId, data);
}

export function logError(
  event: string,
  requestId: string,
  data?: Record<string, unknown>,
) {
  log("error", event, requestId, data);
}

