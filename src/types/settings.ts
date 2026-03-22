import type { SourceType, ConnectionStatus } from './sources';

export interface ConnectionConfig {
  id: string;
  sourceType: SourceType;
  displayName?: string;
  status: ConnectionStatus;
  lastSync?: string;
  config?: Record<string, unknown>;
}

export interface LicenseInfo {
  key: string | null;
  tier: 'free' | 'pro';
  email: string | null;
  expiresAt: string | null;
  lastRefreshed: string | null;
}

export interface QuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  resetsAt: string;
  tier: 'free' | 'pro';
}
