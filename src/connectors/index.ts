import { jiraConnector } from './jira';
import { githubConnector } from './github';
import type { SourceConnector, SourceType } from '@/types/sources';

export { jiraConnector } from './jira';
export { githubConnector } from './github';
export { adfToMarkdown } from './adf-to-markdown';
export { mapJiraIssueToPayload } from './jira';
export { mapGitHubSearchToPayload } from './github';

const connectors: Record<string, SourceConnector> = {
  jira: jiraConnector,
  github: githubConnector,
};

export function getConnector(sourceType: SourceType): SourceConnector | undefined {
  return connectors[sourceType];
}

export function getAllConnectors(): SourceConnector[] {
  return Object.values(connectors);
}
