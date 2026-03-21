import { jiraConnector } from './jira';
import { githubConnector } from './github';
import { slackConnector } from './slack';
import { confluenceConnector } from './confluence';
import type { SourceConnector, SourceType } from '@/types/sources';

export { jiraConnector } from './jira';
export { githubConnector } from './github';
export { slackConnector } from './slack';
export { confluenceConnector } from './confluence';
export { adfToMarkdown } from './adf-to-markdown';
export { slackMrkdwnToMarkdown } from './slack-mrkdwn';
export { confluenceStorageToMarkdown } from './confluence-storage';
export { mapJiraIssueToPayload } from './jira';
export { mapGitHubSearchToPayload } from './github';
export { mapSlackSearchToPayload } from './slack';
export { mapConfluenceSearchToPayload } from './confluence';

const connectors: Record<string, SourceConnector> = {
  jira: jiraConnector,
  github: githubConnector,
  slack: slackConnector,
  confluence: confluenceConnector,
};

export function getConnector(sourceType: SourceType): SourceConnector | undefined {
  return connectors[sourceType];
}

export function getAllConnectors(): SourceConnector[] {
  return Object.values(connectors);
}
