import type { SourceType, ConnectionStatus } from './sources';

export interface ConnectionConfig {
  id: string;
  sourceType: SourceType;
  displayName?: string;
  status: ConnectionStatus;
  lastSync?: string;
  config?: Record<string, unknown>;
}
