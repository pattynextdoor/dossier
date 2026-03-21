import { invoke } from '@tauri-apps/api/core';
import type { ConnectionConfig } from '@/types/settings';
import type { Ticket, SourceType } from '@/types/sources';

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
  return invoke('get_setting', { key });
}

export async function setSetting<T = unknown>(key: string, value: T): Promise<void> {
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
