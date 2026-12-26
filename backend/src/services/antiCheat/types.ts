export type AntiCheatScopeType = 'course' | 'challenge';

export type AntiCheatAction = 'ACCEPT' | 'FLAG_REVIEW' | 'REJECT';

export type AntiCheatRuleCode =
  | 'INVALID_SCORE_RANGE'
  | 'RATE_LIMIT_EXCEEDED'
  | 'DUPLICATE_NONCE'
  | 'IMPOSSIBLE_COMPLETION_TIME'
  | 'STATISTICAL_ANOMALY'
  | 'SUDDEN_SCORE_SPIKE';

export interface ScoreSubmissionInput {
  userId: string;
  displayName?: string;
  scopeType: AntiCheatScopeType;
  scopeId: string;
  score: number;
  maxScore?: number;
  completionSeconds?: number;
  minCompletionSeconds?: number;
  submissionNonce?: string;
  submittedAt?: Date;
  metadata?: Record<string, unknown>;
}

export interface AntiCheatRuleViolation {
  code: AntiCheatRuleCode;
  severity: 'warning' | 'critical';
  message: string;
  details?: Record<string, unknown>;
}

export interface AntiCheatVerdict {
  allowed: boolean;
  action: AntiCheatAction;
  riskScore: number; // 0..100
  violations: AntiCheatRuleViolation[];
  checkedAt: string;
}

export interface AntiCheatAuditEvent {
  id: string;
  userId: string;
  scopeType: AntiCheatScopeType;
  scopeId: string;
  score: number;
  action: AntiCheatAction;
  riskScore: number;
  violations: AntiCheatRuleViolation[];
  timestamp: string;
}

export interface AntiCheatConfig {
  maxSubmissionsPerWindow: number;
  rateLimitWindowMs: number;
  defaultMaxScore: number;
  defaultMinCompletionSeconds: number;
  zScoreThreshold: number;
  maxSingleJumpRatio: number;
  minPeerSamplesForAnomaly: number;
  flagRiskThreshold: number;
  rejectRiskThreshold: number;
}
