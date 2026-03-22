// ---------------------------------------------------------------------------
// Provider interface
// ---------------------------------------------------------------------------

export interface SettingsProvider {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
}

// ---------------------------------------------------------------------------
// File-based provider (for MCP server / standalone use)
// Uses dynamic imports for Node.js modules so this file can be
// imported in a browser context without breaking the build.
// ---------------------------------------------------------------------------

export class FileSettingsProvider implements SettingsProvider {
  private cache: Record<string, unknown> | null = null;

  private async configPath(): Promise<string> {
    const { homedir } = await import('node:os');
    const { join } = await import('node:path');
    return join(homedir(), '.config', 'dossier', 'settings.json');
  }

  private async load(): Promise<Record<string, unknown>> {
    if (this.cache) return this.cache;
    try {
      const { readFile } = await import('node:fs/promises');
      const path = await this.configPath();
      const raw = await readFile(path, 'utf-8');
      this.cache = JSON.parse(raw);
      return this.cache!;
    } catch {
      return {};
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const data = await this.load();
    return (data[key] as T) ?? null;
  }

  async set(key: string, value: unknown): Promise<void> {
    const { mkdir, writeFile } = await import('node:fs/promises');
    const { dirname } = await import('node:path');
    const data = await this.load();
    data[key] = value;
    this.cache = data;
    const path = await this.configPath();
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(data, null, 2), { mode: 0o600 });
  }
}

// ---------------------------------------------------------------------------
// Global provider management
// ---------------------------------------------------------------------------

let activeProvider: SettingsProvider | null = null;

export function setSettingsProvider(provider: SettingsProvider): void {
  activeProvider = provider;
}

export function getSettingsProvider(): SettingsProvider | null {
  return activeProvider;
}
