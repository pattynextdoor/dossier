import { invoke } from '@tauri-apps/api/core';
import type { ConnectionConfig, LicenseInfo, QuotaStatus } from '@/types/settings';
import type { Ticket, SourceType } from '@/types/sources';
import { getSettingsProvider } from './settings-provider';

// -- Connections ------------------------------------------------------------

export async function getConnections(): Promise<ConnectionConfig[]> {
  return invoke('get_connections');
}

export async function getConnection(id: string): Promise<ConnectionConfig> {
  return invoke('get_connection', { id });
}

export async function saveConnection(connection: ConnectionConfig): Promise<void> {
  return invoke('save_connection', { connection });
}

export async function deleteConnection(id: string): Promise<void> {
  return invoke('delete_connection', { id });
}

// -- Settings ---------------------------------------------------------------

export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  const provider = getSettingsProvider();
  if (provider) return provider.get<T>(key);
  return invoke('get_setting', { key });
}

export async function setSetting<T = unknown>(key: string, value: T): Promise<void> {
  const provider = getSettingsProvider();
  if (provider) {
    await provider.set(key, value);
    return;
  }
  return invoke('set_setting', { key, value });
}

export async function deleteSetting(key: string): Promise<void> {
  return invoke('delete_setting', { key });
}

// -- Tickets ----------------------------------------------------------------

export async function getTicket(sourceType: SourceType, externalId: string): Promise<Ticket | null> {
  return invoke('get_ticket', { sourceType, externalId });
}

export async function saveTicket(ticket: Ticket): Promise<void> {
  return invoke('save_ticket', { ticket });
}

export async function listRecentTickets(limit: number = 20): Promise<Ticket[]> {
  return invoke('list_recent_tickets', { limit });
}

// -- Briefs -----------------------------------------------------------------

export interface CachedBriefPerson {
  id: string;
  briefId: string;
  name: string;
  role: string | null;
  stance: string | null;
  activityLevel: string | null;
  sources: string[] | null;
}

export interface CachedBriefContradiction {
  id: string;
  briefId: string;
  severity: string;
  description: string;
  sourceA: string | null;
  sourceB: string | null;
  resolved: boolean | null;
}

export interface CachedBriefExtraction {
  id: string;
  briefId: string;
  sourceType: string;
  contentHash: string;
  facts: unknown;
  tokenUsage: { input: number; output: number } | null;
  createdAt: string;
}

export interface CachedBrief {
  id: string;
  ticketId: string;
  version: number;
  status: string;
  generatedAt: string;
  sourcesUsed: string[] | null;
  inputHash: string | null;
  pass2Reconciled: unknown | null;
  markdown: string | null;
  agentFormat: string | null;
  generationTimeMs: number | null;
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number } | null;
  people: CachedBriefPerson[];
  contradictions: CachedBriefContradiction[];
  extractions: CachedBriefExtraction[];
}

export interface BriefSummary {
  id: string;
  ticketId: string;
  status: string;
  generatedAt: string;
  sourcesUsed: string[] | null;
  generationTimeMs: number | null;
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number } | null;
}

export async function getBrief(ticketId: string): Promise<CachedBrief | null> {
  return invoke('get_brief', { ticketId });
}

export async function saveBrief(brief: CachedBrief): Promise<void> {
  return invoke('save_brief', { brief });
}

export async function listBriefs(limit: number = 20): Promise<BriefSummary[]> {
  return invoke('list_briefs', { limit });
}

export async function deleteBrief(id: string): Promise<void> {
  return invoke('delete_brief', { id });
}

// -- License ----------------------------------------------------------------

export async function checkQuota(): Promise<QuotaStatus> {
  return invoke('check_quota');
}

export async function getLicense(): Promise<LicenseInfo> {
  return invoke('get_license');
}

export async function activateLicense(key: string): Promise<LicenseInfo> {
  return invoke('activate_license', { key });
}

export async function deactivateLicense(): Promise<void> {
  return invoke('deactivate_license');
}

export async function refreshLicense(): Promise<LicenseInfo> {
  return invoke('refresh_license');
}
