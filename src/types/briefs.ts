export type BriefStatus = 'generating' | 'complete' | 'failed';

export type ContradictionSeverity = 'high' | 'medium' | 'low';

export type ActivityLevel = 'high' | 'medium' | 'low';

export interface Brief {
  id: string;
  ticketId: string;
  version: number;
  status: BriefStatus;
  generatedAt: string;
  sourcesUsed: string[];
  inputHash: string;
  pass2Reconciled?: unknown;
  markdown: string;
  agentFormat: string;
  generationTimeMs: number;
  tokenUsage: {
    pass1: number;
    pass2: number;
    pass3: number;
    total: number;
  };
}

export interface BriefContradiction {
  id: string;
  briefId: string;
  severity: ContradictionSeverity;
  description: string;
  sourceA: string;
  sourceB: string;
  resolved: boolean;
}

export interface BriefPerson {
  id: string;
  briefId: string;
  name: string;
  role?: string;
  stance?: string;
  activityLevel?: ActivityLevel;
  sources: string[];
}
