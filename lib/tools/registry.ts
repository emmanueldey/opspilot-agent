import { nanoid } from 'nanoid';
import { z } from 'zod';
import { getDb, toJson } from '@/lib/db/client';
import { publish } from '@/lib/events';
import type { ToolExecutionRecord } from '@/lib/types';

export interface ToolContext {
  runId: string;
  stepId: string;
  // Optional mock-output hint. Lets the scenario inject a canned response
  // without each implementation needing demo-mode branches.
  mockOutput?: unknown;
}

export interface ToolDefinition<I, O> {
  name: string;
  description: string;
  inputSchema: z.ZodType<I>;
  execute(input: I, ctx: ToolContext): Promise<O>;
}

class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition<unknown, unknown>>();

  register<I, O>(tool: ToolDefinition<I, O>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool as unknown as ToolDefinition<unknown, unknown>);
  }

  get(name: string): ToolDefinition<unknown, unknown> | undefined {
    return this.tools.get(name);
  }

  list(): ToolDefinition<unknown, unknown>[] {
    return Array.from(this.tools.values());
  }

  async invoke(
    name: string,
    rawInput: unknown,
    ctx: ToolContext,
  ): Promise<ToolExecutionRecord> {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Unknown tool: ${name}`);

    const parsed = tool.inputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid input for tool ${name}: ${detail}`);
    }

    const startedAt = Date.now();
    let status: 'success' | 'error' = 'success';
    let output: unknown = null;
    let errorMessage: string | null = null;
    let thrown: unknown = null;
    try {
      output = await tool.execute(parsed.data, ctx);
    } catch (err) {
      status = 'error';
      errorMessage = err instanceof Error ? err.message : String(err);
      thrown = err;
    }

    const record: ToolExecutionRecord = {
      id: nanoid(),
      runId: ctx.runId,
      stepId: ctx.stepId,
      toolName: name,
      input: parsed.data,
      output,
      durationMs: Date.now() - startedAt,
      status,
      errorMessage,
      createdAt: Date.now(),
    };
    getDb()
      .prepare(
        `INSERT INTO tool_executions (id, run_id, step_id, tool_name, input, output, duration_ms, status, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.runId,
        record.stepId,
        record.toolName,
        toJson(record.input),
        toJson(record.output),
        record.durationMs,
        record.status,
        record.errorMessage,
        record.createdAt,
      );
    publish(ctx.runId, { type: 'tool_execution', record });

    if (thrown) throw thrown;
    return record;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __opspilotToolRegistry: ToolRegistry | undefined;
}

export function getToolRegistry(): ToolRegistry {
  if (!global.__opspilotToolRegistry) {
    global.__opspilotToolRegistry = new ToolRegistry();
    // Lazy import keeps the registry decoupled from concrete tools and
    // avoids circular imports during module init.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./bootstrap');
  }
  return global.__opspilotToolRegistry;
}
