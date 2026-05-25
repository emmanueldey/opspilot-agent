export interface LlmRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  // Hint passed by the executor so the mock provider can return a scenario-
  // appropriate canned response. Ignored by real LLM adapters.
  mockResponse?: string;
}

export interface LlmResponse {
  text: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  latencyMs: number;
  model: string;
}

export interface LlmProvider {
  readonly name: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}
