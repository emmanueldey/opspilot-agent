import { z } from 'zod';
import type { ToolDefinition } from '../registry';

const inputSchema = z.object({
  jql: z.string().min(1, 'JQL query is required'),
  maxResults: z.number().int().min(1).max(50).optional().default(5),
});

interface JiraIssue {
  key: string;
  summary: string;
  status: string;
  resolution: string | null;
  url: string;
}

interface JiraQueryOutput {
  total: number;
  issues: JiraIssue[];
}

export const jiraQueryTool: ToolDefinition<z.infer<typeof inputSchema>, JiraQueryOutput> = {
  name: 'jira_query',
  description: 'Search Jira for issues matching a JQL expression.',
  inputSchema,
  async execute(_input, ctx) {
    if (ctx.mockOutput) return ctx.mockOutput as JiraQueryOutput;
    // Real Jira adapter goes here. Until then, return an empty result rather
    // than throwing — keeps the tool callable in live mode without crashing
    // a run when the scenario forgot to set mockOutput.
    return { total: 0, issues: [] };
  },
};
