import { z } from 'zod';
import type { ToolDefinition } from '../registry';

const inputSchema = z.object({
  action: z.string().min(1),
  target: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

interface ExecuteActionOutput {
  action: string;
  target: string;
  status: 'ok' | 'noop';
  details: string;
}

// Simulates an operational action (restart a service, rotate a key, etc.) in
// demo mode. The scenario layer supplies a mockOutput so the dashboard can
// show a realistic confirmation message. In live mode, this is where a
// real ops adapter (AWS SDK, kubectl, etc.) would plug in.
export const executeActionTool: ToolDefinition<z.infer<typeof inputSchema>, ExecuteActionOutput> = {
  name: 'execute_action',
  description: 'Execute an operational action against a target system.',
  inputSchema,
  async execute(input, ctx) {
    if (ctx.mockOutput) return ctx.mockOutput as ExecuteActionOutput;
    return {
      action: input.action,
      target: input.target,
      status: 'noop',
      details: 'No live executor configured; action skipped.',
    };
  },
};
