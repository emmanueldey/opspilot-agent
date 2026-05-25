// Side-effecting module that registers built-in tools. Loaded lazily by the
// registry on first access.
import { getToolRegistry } from './registry';
import { jiraQueryTool } from './implementations/jira-query';
import { slackPostTool } from './implementations/slack-post';
import { executeActionTool } from './implementations/execute-action';
import { searchDocsTool } from './implementations/search-docs';

const registry = getToolRegistry();
registry.register(jiraQueryTool);
registry.register(slackPostTool);
registry.register(executeActionTool);
registry.register(searchDocsTool);
