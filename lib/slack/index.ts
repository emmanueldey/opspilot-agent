import { MockSlackProvider } from './mock';
import { LiveSlackProvider } from './client';
import type { SlackProvider } from './provider';

let cached: SlackProvider | undefined;

export function getSlackProvider(): SlackProvider {
  if (cached) return cached;
  const mode = process.env.OPSPILOT_MODE ?? 'demo';
  if (mode === 'live' && process.env.SLACK_BOT_TOKEN) {
    cached = new LiveSlackProvider(process.env.SLACK_BOT_TOKEN);
  } else {
    cached = new MockSlackProvider();
  }
  return cached;
}

export type { SlackProvider, SlackPostRequest } from './provider';
