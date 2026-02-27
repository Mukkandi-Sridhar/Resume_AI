import {
  ChatHistoryResponse,
  ChatMessageResponse,
  ResumeResponse,
  ResumeSessionsResponse,
  ScoreResponse,
  UserProfile
} from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  csrfToken?: string | null;
};

export class ApiRequestError extends Error {
  status: number;
  responseText: string;

  constructor(message: string, status: number, responseText: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.responseText = responseText;
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };
  if (options.csrfToken) {
    headers["x-csrf-token"] = options.csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Backend unreachable at ${API_BASE}. ${reason}`);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new ApiRequestError(text || `Request failed: ${response.status}`, response.status, text || "");
  }
  return (await response.json()) as T;
}

export type DevLoginResponse = {
  access_token_expires_at: string;
  refresh_token_expires_at: string;
  csrf_token: string;
  user: {
    id: string;
    email: string;
    full_name: string | null;
  };
};

export async function devLogin(email: string, fullName: string): Promise<DevLoginResponse> {
  return request<DevLoginResponse>("/api/auth/dev-login", {
    method: "POST",
    body: { email, full_name: fullName }
  });
}

export async function firebaseLogin(idToken: string): Promise<DevLoginResponse> {
  return request<DevLoginResponse>("/api/auth/firebase-login", {
    method: "POST",
    body: { id_token: idToken }
  });
}

export async function postLogout(csrfToken: string | null): Promise<void> {
  await request("/api/auth/logout", {
    method: "POST",
    csrfToken
  });
}

export async function getCurrentUser(): Promise<DevLoginResponse["user"]> {
  return request<DevLoginResponse["user"]>("/api/auth/me");
}

export async function getResume(resumeId?: string): Promise<ResumeResponse> {
  const query = resumeId ? `?resume_id=${encodeURIComponent(resumeId)}` : "";
  return request<ResumeResponse>(`/api/resume${query}`);
}

export async function postChatMessage(params: {
  resumeId: string;
  userMessage: string;
  activeSection?: string | null;
  csrfToken: string | null;
  clientVersionNumber?: number;
  localUpdatedAt?: string;
}): Promise<ChatMessageResponse> {
  return request<ChatMessageResponse>("/api/chat/message", {
    method: "POST",
    csrfToken: params.csrfToken,
    body: {
      resume_id: params.resumeId,
      user_message: params.userMessage,
      active_section: params.activeSection ?? null,
      client_version_number: params.clientVersionNumber ?? null,
      local_updated_at: params.localUpdatedAt ?? null
    }
  });
}

export async function getScore(resumeId: string): Promise<ScoreResponse> {
  return request<ScoreResponse>(`/api/score?resume_id=${encodeURIComponent(resumeId)}`);
}

export async function undoResume(resumeId: string, csrfToken: string | null): Promise<void> {
  await request("/api/resume/undo", {
    method: "POST",
    csrfToken,
    body: { resume_id: resumeId }
  });
}

export async function getChatHistory(resumeId: string): Promise<ChatHistoryResponse> {
  return request<ChatHistoryResponse>(`/api/chat/history?resume_id=${encodeURIComponent(resumeId)}`);
}

export async function getProfile(): Promise<UserProfile> {
  return request<UserProfile>("/api/profile");
}

export async function updateProfile(
  payload: {
    full_name?: string | null;
    headline?: string | null;
    location?: string | null;
    years_experience?: number | null;
    target_role?: string | null;
  },
  csrfToken: string | null
): Promise<UserProfile> {
  return request<UserProfile>("/api/profile", {
    method: "PUT",
    csrfToken,
    body: payload
  });
}

export async function getResumeSessions(limit = 25): Promise<ResumeSessionsResponse> {
  return request<ResumeSessionsResponse>(`/api/resume/sessions?limit=${limit}`);
}
