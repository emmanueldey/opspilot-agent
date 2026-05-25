import type { SlackMessageRecord } from '@/lib/types';
import type { SlackPostRequest, SlackProvider } from './provider';

// Real Slack adapter — stubbed for demo mode. To activate:
//   1. npm i @slack/web-api
//   2. set SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET
//   3. set OPSPILOT_MODE=live
// The interface is identical to MockSlackProvider so the executor doesn't
// know which one it's talking to.
export class LiveSlackProvider implements SlackProvider {
  readonly name = 'slack';

  constructor(private readonly botToken: string) {
    if (!botToken) throw new Error('SLACK_BOT_TOKEN is required');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async post(_req: SlackPostRequest): Promise<SlackMessageRecord> {
    throw new Error(
      'LiveSlackProvider is not implemented in demo mode. Install @slack/web-api ' +
        'and set OPSPILOT_MODE=live to enable real Slack posts.',
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async list(_runId: string): Promise<SlackMessageRecord[]> {
    throw new Error('LiveSlackProvider.list is not implemented in demo mode.');
  }
}
