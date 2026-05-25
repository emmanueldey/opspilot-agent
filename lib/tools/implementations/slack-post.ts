import { z } from 'zod';
import { getSlackProvider } from '@/lib/slack';
import type { ToolDefinition } from '../registry';

const inputSchema = z.object({
  channel: z.string().min(1),
  text: z.string().min(1),
  kind: z.enum(['info', 'approval', 'update', 'resolution']).default('info'),
  threadTs: z.string().nullable().optional(),
});

interface SlackPostOutput {
  messageId: string;
  channel: string;
  kind: string;
  ts: number;
}

export const slackPostTool: ToolDefinition<z.infer<typeof inputSchema>, SlackPostOutput> = {
  name: 'slack_post',
  description: 'Post a message to a Slack channel (or mock channel in demo mode).',
  inputSchema,
  async execute(input, ctx) {
    const provider = getSlackProvider();
    const msg = await provider.post({
      runId: ctx.runId,
      channel: input.channel,
      text: input.text,
      kind: input.kind,
      threadTs: input.threadTs ?? null,
    });
    return {
      messageId: msg.id,
      channel: msg.channel,
      kind: msg.kind,
      ts: msg.createdAt,
    };
  },
};
