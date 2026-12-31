export type ByokProvider =
  | "openai"
  | "anthropic"
  | "gemini"
  | "openai_compatible";

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export const DEFAULT_BYOK_MODELS: Record<ByokProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
  openai_compatible: "openai/gpt-4o-mini",
};
