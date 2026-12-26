import { AntiCheatService } from '../antiCheatService';

describe('AntiCheatService', () => {
  let service: AntiCheatService;

  beforeEach(() => {
    service = new AntiCheatService({
      maxSubmissionsPerWindow: 3,
      rateLimitWindowMs: 60_000,
      defaultMaxScore: 1000,
      defaultMinCompletionSeconds: 10,
      minPeerSamplesForAnomaly: 5,
    });
  });

  it('accepts valid submissions within bounds and completion limits', () => {
    const verdict = service.validateSubmission({
      userId: 'u1',
      scopeType: 'course',
      scopeId: 'stellar-101',
      score: 450,
      completionSeconds: 45,
      submissionNonce: 'nonce-1',
    });

    expect(verdict.allowed).toBe(true);
    expect(verdict.action).toBe('ACCEPT');
    expect(verdict.violations).toHaveLength(0);
  });

  it('rejects out-of-range scores, duplicate nonces, and impossible completion times', () => {
    const outOfRange = service.validateSubmission({
      userId: 'u1',
      scopeType: 'challenge',
      scopeId: 'ch-1',
      score: 1500,
      completionSeconds: 30,
    });
    expect(outOfRange.allowed).toBe(false);
    expect(outOfRange.violations[0].code).toBe('INVALID_SCORE_RANGE');

    const tooFast = service.validateSubmission({
      userId: 'u2',
      scopeType: 'challenge',
      scopeId: 'ch-1',
      score: 500,
      completionSeconds: 2,
    });
    expect(tooFast.allowed).toBe(false);
    expect(tooFast.violations.some((v) => v.code === 'IMPOSSIBLE_COMPLETION_TIME')).toBe(
      true,
    );

    const first = service.validateSubmission({
      userId: 'u3',
      scopeType: 'challenge',
      scopeId: 'ch-1',
      score: 400,
      completionSeconds: 30,
      submissionNonce: 'dup-nonce',
    });
    expect(first.allowed).toBe(true);

    const replay = service.validateSubmission({
      userId: 'u3',
      scopeType: 'challenge',
      scopeId: 'ch-1',
      score: 400,
      completionSeconds: 30,
      submissionNonce: 'dup-nonce',
    });
    expect(replay.allowed).toBe(false);
    expect(replay.violations.some((v) => v.code === 'DUPLICATE_NONCE')).toBe(true);
  });

  it('enforces per-user sliding-window rate limits', () => {
    const baseTime = new Date('2026-10-01T12:00:00.000Z');
    for (let i = 0; i < 3; i++) {
      const res = service.validateSubmission({
        userId: 'rate-user',
        scopeType: 'course',
        scopeId: 'c1',
        score: 200 + i * 10,
        completionSeconds: 30,
        submittedAt: new Date(baseTime.getTime() + i * 1000),
      });
      expect(res.allowed).toBe(true);
    }

    const blocked = service.validateSubmission({
      userId: 'rate-user',
      scopeType: 'course',
      scopeId: 'c1',
      score: 250,
      completionSeconds: 30,
      submittedAt: new Date(baseTime.getTime() + 4000),
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.violations.some((v) => v.code === 'RATE_LIMIT_EXCEEDED')).toBe(
      true,
    );
  });

  it('flags statistical peer anomalies for review', () => {
    // Establish tightly clustered baseline scores around ~100
    const baseline = [95, 100, 102, 98, 105, 99, 101];
    baseline.forEach((score, i) => {
      service.validateSubmission({
        userId: `peer-${i}`,
        scopeType: 'challenge',
        scopeId: 'algo-1',
        score,
        completionSeconds: 60,
      });
    });

    const outlier = service.validateSubmission({
      userId: 'outlier-user',
      scopeType: 'challenge',
      scopeId: 'algo-1',
      score: 115, // moderate z-score ~4.5 -> FLAG_REVIEW or REJECT
      completionSeconds: 60,
    });

    expect(
      outlier.violations.some((v) => v.code === 'STATISTICAL_ANOMALY'),
    ).toBe(true);
    expect(['FLAG_REVIEW', 'REJECT']).toContain(outlier.action);
  });
});
