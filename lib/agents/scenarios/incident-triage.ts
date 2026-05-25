import type { Scenario } from './types';

// The vertical-slice demo: a production DB CPU spike triggers an agent run
// that reasons over the alert, checks Jira history, drafts a remediation
// plan, requests human approval for a production action, executes it, and
// posts a resolution back to #incidents.
export const incidentTriageScenario: Scenario = {
  id: 'incident-triage',
  title: 'Production DB CPU spike — #incidents',
  description:
    'Triages a PagerDuty-style alert about prod-db-1 CPU at 98%, decides on a remediation, and gates the destructive action behind a Slack approval.',
  steps: [
    {
      kind: 'llm_call',
      title: 'Analyze incoming alert',
      model: 'gpt-4o',
      systemPrompt:
        'You are an SRE incident-response agent. Be terse. Identify the most likely cause and the smallest safe remediation.',
      userPrompt:
        'PagerDuty alert: host=prod-db-1 metric=cpu value=98% duration=8m. Recent deploys: api@2026-05-25T17:02Z. Connection count is 4x baseline. What is your initial read?',
      mockResponse:
        'Symptoms match the Q3 connection-pool leak pattern: sustained CPU >95% with 4x baseline connections shortly after an API deploy. Most likely cause: pgbouncer pool not recycling idle connections from the new api build. Smallest safe remediation: restart the pgbouncer pool on prod-db-1 and confirm CPU recovers within 2 min. Will check Jira for prior incidents before proposing the action.',
    },
    {
      kind: 'tool_execution',
      title: 'Query Jira for related incidents',
      toolName: 'jira_query',
      input: {
        jql: 'project = INC AND text ~ "connection pool" AND created >= -180d',
        maxResults: 3,
      },
      mockOutput: {
        total: 2,
        issues: [
          {
            key: 'INC-104',
            summary: 'pgbouncer pool exhausted after api deploy — restart resolved in 90s',
            status: 'Resolved',
            resolution: 'Fixed',
            url: 'https://example.atlassian.net/browse/INC-104',
          },
          {
            key: 'INC-211',
            summary: 'prod-db-1 CPU 99% — connection leak from worker pool',
            status: 'Resolved',
            resolution: 'Fixed',
            url: 'https://example.atlassian.net/browse/INC-211',
          },
        ],
      },
    },
    {
      kind: 'llm_call',
      title: 'Synthesize remediation plan',
      model: 'gpt-4o',
      systemPrompt:
        'You draft a 3-bullet remediation plan. Reference prior incident keys when relevant. Flag any destructive action explicitly.',
      userPrompt:
        'Given INC-104 and INC-211 both resolved with a pgbouncer pool restart, propose the plan for the current incident.',
      mockResponse:
        '• Post initial status to #incidents acknowledging the alert and linking INC-104 / INC-211.\n• Restart the pgbouncer connection pool on prod-db-1 (DESTRUCTIVE — production write, requires approval).\n• Watch CPU + connection count for 5 min; post resolution or escalate to on-call DBA if not recovering.',
    },
    {
      kind: 'tool_execution',
      title: 'Post initial status to #incidents',
      toolName: 'slack_post',
      input: {
        channel: '#incidents',
        kind: 'info',
        text:
          ':rotating_light: Investigating high CPU on `prod-db-1` (98%, 8m). Pattern matches INC-104 / INC-211 (connection-pool exhaustion after api deploy). Drafting remediation now.',
      },
    },
    {
      kind: 'approval',
      title: 'Approval required: restart pgbouncer pool',
      action: 'Restart pgbouncer connection pool on prod-db-1',
      payload: {
        target: 'prod-db-1',
        operation: 'pgbouncer.pool.restart',
        estimatedDowntimeSeconds: 3,
      },
      riskScore: 72,
      riskLevel: 'high',
      riskReasons: [
        'Targets a production database host.',
        'Brief connection interruption (~3s) will surface as transient 5xx for in-flight queries.',
        'Two prior incidents resolved with this exact action, but rollback is non-trivial mid-restart.',
      ],
      alternatives: [
        'Wait 5 minutes to see if CPU self-recovers as the new api build settles.',
        'Drain traffic to the replica first, then restart the primary pool.',
      ],
      slack: {
        channel: '#incidents',
        text:
          ':warning: *Approval needed* — propose to restart the pgbouncer pool on `prod-db-1`. Risk: HIGH (72/100). Two priors resolved this way (INC-104, INC-211). Click Approve in the OpsPilot dashboard to proceed.',
      },
    },
    {
      kind: 'tool_execution',
      title: 'Execute pgbouncer pool restart',
      toolName: 'execute_action',
      input: {
        action: 'pgbouncer.pool.restart',
        target: 'prod-db-1',
        params: { drainSeconds: 2 },
      },
      mockOutput: {
        action: 'pgbouncer.pool.restart',
        target: 'prod-db-1',
        status: 'ok',
        details:
          'Pool drained in 2.1s, restarted cleanly. New connections recycling; CPU trending down (98% → 76% → 41% over 90s).',
      },
    },
    {
      kind: 'llm_call',
      title: 'Draft resolution message',
      model: 'gpt-4o-mini',
      systemPrompt: 'Write a concise incident resolution note for Slack. Include the action taken, the metric recovery, and the root cause to investigate.',
      userPrompt:
        'pgbouncer restart succeeded; CPU dropped 98% → 41% in 90s; connection count back to baseline. Root cause still suspected to be api deploy.',
      mockResponse:
        ':white_check_mark: *Resolved* — pgbouncer pool restarted on `prod-db-1`. CPU 98% → 41% in 90s, connection count back to baseline. Likely root cause: connection leak in api@2026-05-25T17:02Z deploy. Filing follow-up to bisect the deploy and add a pool-saturation alarm at 70%.',
    },
    {
      kind: 'tool_execution',
      title: 'Post resolution to #incidents',
      toolName: 'slack_post',
      input: {
        channel: '#incidents',
        kind: 'resolution',
        text:
          ':white_check_mark: *Resolved* — pgbouncer pool restarted on `prod-db-1`. CPU 98% → 41% in 90s, connection count back to baseline. Filing follow-up to bisect api@2026-05-25T17:02Z.',
      },
    },
  ],
};

export const scenarios: Record<string, Scenario> = {
  [incidentTriageScenario.id]: incidentTriageScenario,
};
