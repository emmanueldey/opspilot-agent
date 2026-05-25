import type { LlmProvider, LlmRequest, LlmResponse } from './provider';

// Real OpenAI adapter — stubbed for the demo build. Wire `openai` package
// and OPENAI_API_KEY to activate. Kept as a separate file so the interface
// boundary stays visible and reviewers can see the swap point.
export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';

  constructor(private readonly apiKey: string) {
    if (!apiKey) throw new Error('OPENAI_API_KEY is required for OpenAiProvider');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async complete(_req: LlmRequest): Promise<LlmResponse> {
    throw new Error(
      'OpenAiProvider is not implemented in demo mode. Set OPSPILOT_MODE=live and ' +
        'install the `openai` SDK to enable real completions.',
    );
  }
}
