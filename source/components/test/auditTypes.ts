import type { AuditOptions } from '#src/commands/test/run/audit.js';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';

export interface AuditProps {
  options: AuditOptions;
  sourceKey: string | undefined;
  scope?: ApiKeyScope;
}

export interface Comparison {
  id: string;
  user: string;
  resource: string;
  action: string;
  tenant: string;
  originalDecision: boolean;
  newDecision: boolean;
  matches: boolean;
}

export interface ReplayFailure {
  id: string;
  error: string;
}

export type ComparisonResult = Comparison | ReplayFailure;

export interface ProgressState {
  current: number;
  total: number;
}

export type ProcessPhase = 'fetching' | 'processing' | 'checking' | 'complete';
