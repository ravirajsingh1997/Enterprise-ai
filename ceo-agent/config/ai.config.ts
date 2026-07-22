export interface AiConfig {
  provider: "claude" | "openai" | "gemini" | "grok" | "perplexity" | "ollama";
  model: string;
  fallbackProvider?: AiConfig["provider"];
  fallbackModel?: string;
  temperature: number;
  maxTokens: number;
}

export const aiConfig: AiConfig = {
  provider: (process.env.AI_PROVIDER as AiConfig["provider"]) ?? "claude",
  model: process.env.AI_MODEL ?? "claude-sonnet-5",
  fallbackModel: process.env.AI_FALLBACK_MODEL,
  temperature: 0.3,
  maxTokens: 4096,
};
