import type { RiskLevel } from '@/lib/types';

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  reasons: string[];
  alternatives: string[];
}

// Risk scoring is intentionally configurable per-action. The scenario layer
// provides hard-coded assessments for the demo; this scorer is used when a
// tool is invoked without an explicit risk hint.
//
// Heuristics are illustrative — production scoring should incorporate
// blast-radius signals (row counts, env, IAM scope) rather than substring
// matches on the action label.
export function scoreAction(input: {
  action: string;
  payload: unknown;
}): RiskAssessment {
  const reasons: string[] = [];
  let score = 0;

  const label = input.action.toLowerCase();
  if (/(restart|stop|kill|terminate|drop|delete|purge)/.test(label)) {
    score += 40;
    reasons.push('Action verb indicates a destructive or service-impacting operation.');
  }
  if (/prod|production|live/.test(label)) {
    score += 30;
    reasons.push('Targets a production environment.');
  }
  if (typeof input.payload === 'object' && input.payload !== null) {
    const flat = JSON.stringify(input.payload).toLowerCase();
    if (/bulk|all|truncate/.test(flat)) {
      score += 20;
      reasons.push('Payload suggests a bulk or unscoped operation.');
    }
    if (/billing|payment|transfer|payout/.test(flat)) {
      score += 25;
      reasons.push('Payload references financial fields.');
    }
  }

  score = Math.min(score, 100);
  const level: RiskLevel = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';

  return {
    score,
    level,
    reasons: reasons.length ? reasons : ['No elevated risk signals detected.'],
    alternatives: [
      'Run against staging first and verify metrics before promoting.',
      'Reduce blast radius by scoping to a single instance or shard.',
    ],
  };
}
