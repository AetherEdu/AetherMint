import crypto from 'crypto';
import {
  AntiCheatAction,
  AntiCheatAuditEvent,
  AntiCheatConfig,
  AntiCheatRuleViolation,
  AntiCheatVerdict,
  ScoreSubmissionInput,
} from './types';

const DEFAULT_CONFIG: AntiCheatConfig = {
  maxSubmissionsPerWindow: 5,
  rateLimitWindowMs: 60_000,
  defaultMaxScore: 10_000,
  defaultMinCompletionSeconds: 5,
  zScoreThreshold: 3.5,
  maxSingleJumpRatio: 5.0,
  minPeerSamplesForAnomaly: 5,
  flagRiskThreshold: 40,
  rejectRiskThreshold: 75,
};

export class AntiCheatService {
  private readonly config: AntiCheatConfig;
  private readonly submissionTimestamps = new Map<string, number[]>();
  private readonly usedNonces = new Set<string>();
  private readonly scopeScoreHistory = new Map<string, number[]>();
  private readonly userBestScores = new Map<string, number>();
  private readonly auditLog: AntiCheatAuditEvent[] = [];

  constructor(config: Partial<AntiCheatConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  validateSubmission(input: ScoreSubmissionInput): AntiCheatVerdict {
    const now = (input.submittedAt ?? new Date()).getTime();
    const violations: AntiCheatRuleViolation[] = [];
    let riskScore = 0;

    const maxScore = input.maxScore ?? this.config.defaultMaxScore;
    const minCompletion =
      input.minCompletionSeconds ?? this.config.defaultMinCompletionSeconds;
    const scopeKey = `${input.scopeType}:${input.scopeId}`;
    const rateKey = `${input.userId}:${scopeKey}`;

    // 1. Score range & numeric sanity
    if (
      typeof input.score !== 'number' ||
      !Number.isFinite(input.score) ||
      input.score < 0 ||
      input.score > maxScore
    ) {
      violations.push({
        code: 'INVALID_SCORE_RANGE',
        severity: 'critical',
        message: `Score must be a finite number between 0 and ${maxScore}`,
        details: { score: input.score, maxScore },
      });
      riskScore += 100;
    }

    // 2. Replay / duplicate nonce check
    if (input.submissionNonce) {
      const nonceKey = `${rateKey}:${input.submissionNonce}`;
      if (this.usedNonces.has(nonceKey)) {
        violations.push({
          code: 'DUPLICATE_NONCE',
          severity: 'critical',
          message: 'Duplicate score submission nonce detected',
          details: { nonce: input.submissionNonce },
        });
        riskScore += 85;
      }
    }

    // 3. Sliding-window rate limit check per user + scope
    const recentTimestamps = (this.submissionTimestamps.get(rateKey) ?? []).filter(
      (ts) => now - ts < this.config.rateLimitWindowMs,
    );
    if (recentTimestamps.length >= this.config.maxSubmissionsPerWindow) {
      violations.push({
        code: 'RATE_LIMIT_EXCEEDED',
        severity: 'critical',
        message: `Exceeded maximum ${this.config.maxSubmissionsPerWindow} submissions within ${Math.round(this.config.rateLimitWindowMs / 1000)}s`,
        details: {
          recentCount: recentTimestamps.length,
          limit: this.config.maxSubmissionsPerWindow,
        },
      });
      riskScore += 80;
    }

    // 4. Impossible completion duration check
    if (
      input.completionSeconds !== undefined &&
      input.completionSeconds < minCompletion
    ) {
      violations.push({
        code: 'IMPOSSIBLE_COMPLETION_TIME',
        severity: 'critical',
        message: `Completion time (${input.completionSeconds}s) is below minimum allowed (${minCompletion}s)`,
        details: {
          completionSeconds: input.completionSeconds,
          minCompletionSeconds: minCompletion,
        },
      });
      riskScore += 80;
    }

    // 5. Statistical peer distribution anomaly detection (z-score)
    const peerScores = this.scopeScoreHistory.get(scopeKey) ?? [];
    if (
      Number.isFinite(input.score) &&
      input.score >= 0 &&
      peerScores.length >= this.config.minPeerSamplesForAnomaly
    ) {
      const mean =
        peerScores.reduce((sum, s) => sum + s, 0) / peerScores.length;
      const variance =
        peerScores.reduce((sum, s) => sum + (s - mean) ** 2, 0) /
        peerScores.length;
      const stdDev = Math.sqrt(variance);
      if (stdDev > 0) {
        const zScore = (input.score - mean) / stdDev;
        if (zScore > this.config.zScoreThreshold) {
          violations.push({
            code: 'STATISTICAL_ANOMALY',
            severity: zScore > this.config.zScoreThreshold * 1.5 ? 'critical' : 'warning',
            message: `Submitted score is a statistical outlier (z=${zScore.toFixed(2)})`,
            details: {
              zScore: Math.round(zScore * 100) / 100,
              peerMean: Math.round(mean * 100) / 100,
              peerStdDev: Math.round(stdDev * 100) / 100,
            },
          });
          riskScore += zScore > this.config.zScoreThreshold * 1.5 ? 75 : 45;
        }
      }
    }

    // 6. Sudden score spike vs user's previous best in this scope
    const previousBest = this.userBestScores.get(rateKey);
    if (
      previousBest !== undefined &&
      previousBest > 0 &&
      Number.isFinite(input.score) &&
      input.score > previousBest * this.config.maxSingleJumpRatio &&
      input.score - previousBest > 250
    ) {
      violations.push({
        code: 'SUDDEN_SCORE_SPIKE',
        severity: 'warning',
        message: `Score jumped by ${(input.score / previousBest).toFixed(1)}x from previous best (${previousBest})`,
        details: { previousBest, submittedScore: input.score },
      });
      riskScore += 45;
    }

    const boundedRisk = Math.min(100, riskScore);
    const hasCritical = violations.some((v) => v.severity === 'critical');

    let action: AntiCheatAction = 'ACCEPT';
    if (hasCritical || boundedRisk >= this.config.rejectRiskThreshold) {
      action = 'REJECT';
    } else if (boundedRisk >= this.config.flagRiskThreshold) {
      action = 'FLAG_REVIEW';
    }

    const allowed = action !== 'REJECT';

    // Record timestamp for rate limiting (even on attempts)
    recentTimestamps.push(now);
    this.submissionTimestamps.set(rateKey, recentTimestamps);

    if (allowed) {
      if (input.submissionNonce) {
        this.usedNonces.add(`${rateKey}:${input.submissionNonce}`);
      }
      if (action === 'ACCEPT') {
        peerScores.push(input.score);
        if (peerScores.length > 500) peerScores.shift();
        this.scopeScoreHistory.set(scopeKey, peerScores);
      }
      const nextBest =
        previousBest === undefined
          ? input.score
          : Math.max(previousBest, input.score);
      this.userBestScores.set(rateKey, nextBest);
    }

    const checkedAt = new Date(now).toISOString();
    this.auditLog.push({
      id: crypto.randomUUID(),
      userId: input.userId,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      score: input.score,
      action,
      riskScore: boundedRisk,
      violations,
      timestamp: checkedAt,
    });
    if (this.auditLog.length > 1000) {
      this.auditLog.shift();
    }

    return {
      allowed,
      action,
      riskScore: boundedRisk,
      violations,
      checkedAt,
    };
  }

  getAuditEvents(limit: number = 50): AntiCheatAuditEvent[] {
    return this.auditLog.slice(-limit).reverse();
  }

  reset(): void {
    this.submissionTimestamps.clear();
    this.usedNonces.clear();
    this.scopeScoreHistory.clear();
    this.userBestScores.clear();
    this.auditLog.length = 0;
  }
}

export const antiCheatService = new AntiCheatService();
