import type { RiskLevel } from '@/lib/types';

export interface LlmStepSpec {
  kind: 'llm_call';
  title: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  mockResponse: string;
}

export interface ToolStepSpec {
  kind: 'tool_execution';
  title: string;
  toolName: string;
  input: unknown;
  mockOutput?: unknown;
}

export interface ApprovalStepSpec {
  kind: 'approval';
  title: string;
  action: string;
  payload: unknown;
  riskScore: number;
  riskLevel: RiskLevel;
  riskReasons: string[];
  alternatives: string[];
  slack: {
    channel: string;
    text: string;
  };
}

export type ScenarioStep = LlmStepSpec | ToolStepSpec | ApprovalStepSpec;

export interface Scenario {
  id: string;
  title: string;
  description: string;
  steps: ScenarioStep[];
}
