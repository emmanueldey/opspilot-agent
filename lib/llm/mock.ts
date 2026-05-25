import type { LlmProvider, LlmRequest, LlmResponse } from './provider';

// Rough char-to-token heuristic. Mirrors the magnitude of tiktoken's BPE
// without pulling in the WASM dependency for demo mode.
function approxTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

// Per-1k-token pricing for representative GPT-4-class models. Values are
// indicative — adjust when real adapters are wired up.
const PRICING: Record<string, { in: number; out: number }> = {
  'gpt-4o': { in: 0.005, out: 0.015 },
  'gpt-4o-mini': { in: 0.00015, out: 0.0006 },
  'o1-preview': { in: 0.015, out: 0.06 },
};

function priceFor(model: string): { in: number; out: number } {
  return PRICING[model] ?? PRICING['gpt-4o'];
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock';

  async complete(req: LlmRequest): Promise<LlmResponse> {
    // Simulated latency makes the dashboard feel like a real agent loop
    // rather than instantaneously cycling through steps.
    const latencyMs = 700 + Math.floor(Math.random() * 600);
    await delay(latencyMs);

    const text =
      req.mockResponse ??
      `[mock response] ${req.userPrompt.slice(0, 120)}${req.userPrompt.length > 120 ? '…' : ''}`;

    const tokensIn = approxTokens(req.systemPrompt) + approxTokens(req.userPrompt);
    const tokensOut = approxTokens(text);
    const price = priceFor(req.model);
    const costUsd = (tokensIn / 1000) * price.in + (tokensOut / 1000) * price.out;

    return {
      text,
      tokensIn,
      tokensOut,
      costUsd: Number(costUsd.toFixed(6)),
      latencyMs,
      model: req.model,
    };
  }
}
