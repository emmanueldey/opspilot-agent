import { z } from 'zod';
import type { ToolDefinition } from '../registry';

const inputSchema = z.object({
  query: z.string().min(1),
  k: z.number().int().min(1).max(10).optional().default(3),
});

interface SearchHit {
  title: string;
  snippet: string;
  url: string;
  score: number;
}

interface SearchDocsOutput {
  query: string;
  hits: SearchHit[];
}

// Placeholder for vector search over an internal docs corpus. Returns
// scenario-provided mock hits in demo mode.
export const searchDocsTool: ToolDefinition<z.infer<typeof inputSchema>, SearchDocsOutput> = {
  name: 'search_docs',
  description: 'Semantic search over the internal knowledge base / runbooks.',
  inputSchema,
  async execute(input, ctx) {
    if (ctx.mockOutput) return ctx.mockOutput as SearchDocsOutput;
    return { query: input.query, hits: [] };
  },
};
