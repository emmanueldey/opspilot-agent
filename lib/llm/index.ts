import { MockLlmProvider } from './mock';
import { OpenAiProvider } from './openai';
import type { LlmProvider } from './provider';

let cached: LlmProvider | undefined;

export function getLlmProvider(): LlmProvider {
  if (cached) return cached;
  const mode = process.env.OPSPILOT_MODE ?? 'demo';
  if (mode === 'live' && process.env.OPENAI_API_KEY) {
    cached = new OpenAiProvider(process.env.OPENAI_API_KEY);
  } else {
    cached = new MockLlmProvider();
  }
  return cached;
}

export type { LlmProvider, LlmRequest, LlmResponse } from './provider';
