export type AIMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type AIGatewayOptions = {
  model?: string;
  maxTokens?: number;
  temperature?: number;
};

function getEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callAIGateway(
  messages: AIMessage[],
  options: AIGatewayOptions = {},
): Promise<string> {
  const gatewayUrl = getEnv("AI_GATEWAY_URL");
  const gatewayKey = getEnv("AI_GATEWAY_API_KEY");
  const model =
    options.model ?? Deno.env.get("AI_GATEWAY_MODEL") ??
      "google/gemini-3-flash-preview";

  const maxAttempts = 2;
  let lastError = "Unknown AI gateway error";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch(gatewayUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${gatewayKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens ?? 600,
      }),
    });

    if (response.ok) {
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content === "string") {
        return content;
      }
      throw new Error("AI response did not contain message content");
    }

    const bodyText = await response.text();
    lastError = `AI gateway error ${response.status}: ${bodyText}`;

    if ((response.status === 402 || response.status === 429) && attempt < maxAttempts) {
      await sleep(300 * attempt);
      continue;
    }

    break;
  }

  throw new Error(lastError);
}

