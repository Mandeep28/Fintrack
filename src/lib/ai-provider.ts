import { createOpenAI } from "@ai-sdk/openai";

export interface AIModelConfig {
  model: ReturnType<ReturnType<typeof createOpenAI>["chat"]>;
  providerName: "openrouter" | "openai";
  modelId: string;
}

/**
 * Returns a Vercel AI SDK chat model configured for OpenRouter or OpenAI.
 * Returns null when no API key is configured.
 */
export function getAIProviderModel(): AIModelConfig | null {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (openRouterKey) {
    const modelId = process.env.AI_MODEL?.trim() || "openrouter/free";
    const openrouter = createOpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: openRouterKey,
      headers: {
        "HTTP-Referer": "https://fintrack.app",
        "X-Title": "FinTrack AI",
      },
    });
    return {
      model: openrouter.chat(modelId),
      providerName: "openrouter",
      modelId,
    };
  }

  if (openAiKey) {
    const modelId = process.env.AI_MODEL?.trim() || "gpt-4o-mini";
    const openai = createOpenAI({
      apiKey: openAiKey,
    });
    return {
      model: openai.chat(modelId),
      providerName: "openai",
      modelId,
    };
  }

  return null;
}
