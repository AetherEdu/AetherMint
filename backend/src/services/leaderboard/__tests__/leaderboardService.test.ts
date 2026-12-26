import { AntiCheatService } from '../../antiCheat/antiCheatService';
import { LeaderboardService } from '../leaderboardService';

describe('LeaderboardService', () => {
  let antiCheat: AntiCheatService;
  let service: LeaderboardService;

  beforeEach(() => {
    antiCheat = new AntiCheatService({
      maxSubmissionsPerWindow: 20,
      defaultMaxScore: 5000,
      minPeerSamplesForAnomaly: 50,
    });
    service = new LeaderboardService(antiCheat, { cacheTtlMs: 60_000 });
  });

  it('ranks per course/challenge across time windows with deterministic tie-breaking', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    // Two tied users at score 800; u-bob achieved earlier so comes first, both share rank 1
    service.submitScore({
      userId: 'u-alice',
      displayName: 'Alice',
      scopeType: 'course',
      scopeId: 'soroban-101',
      score: 800,
      completionSeconds: 60,
      submittedAt: new Date(now.getTime() - 1000),
    });
    service.submitScore({
      userId: 'u-bob',
      displayName: 'Bob',
      scopeType: 'course',
      scopeId: 'soroban-101',
      score: 800,
      completionSeconds: 60,
      submittedAt: new Date(now.getTime() - 5000),
    });
    service.submitScore({
      userId: 'u-carol',
      displayName: 'Carol',
      scopeType: 'course',
      scopeId: 'soroban-101',
      score: 650,
      completionSeconds: 60,
      submittedAt: twoDaysAgo,
    });
    service.submitScore({
      userId: 'u-dave',
      displayName: 'Dave',
      scopeType: 'course',
      scopeId: 'soroban-101',
      score: 950,
      completionSeconds: 60,
      submittedAt: tenDaysAgo,
    });

    // Weekly window excludes Dave (10 days ago)
    const weekly = service.getLeaderboard('course', 'soroban-101', {
      window: 'weekly',
      now,
    });
    expect(weekly.entries.map((e) => e.userId)).toEqual([
      'u-bob',
      'u-alice',
      'u-carol',
    ]);
    // Competition ranking: 1, 1, 3
    expect(weekly.entries.map((e) => e.rank)).toEqual([1, 1, 3]);
    expect(weekly.entries[0].isTied).toBe(true);
    expect(weekly.entries[1].isTied).toBe(true);
    expect(weekly.entries[2].isTied).toBe(false);

    // Daily window excludes Carol (2 days ago) and Dave (10 days ago)
    const daily = service.getLeaderboard('course', 'soroban-101', {
      window: 'daily',
      now,
    });
    expect(daily.entries.map((e) => e.userId)).toEqual(['u-bob', 'u-alice']);

    // All-time includes Dave at rank #1
    const allTime = service.getLeaderboard('course', 'soroban-101', {
      window: 'all-time',
      now,
    });
    expect(allTime.entries[0].userId).toBe('u-dave');
    expect(allTime.entries[0].rank).toBe(1);
  });

  it('handles hidden scores deterministically without shifting public ranks', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    service.submitScore({
      userId: 'u-hidden',
      displayName: 'Secret User',
      scopeType: 'challenge',
      scopeId: 'zk-sprint',
      score: 999,
      completionSeconds: 50,
      hidden: true,
      submittedAt: now,
    });
    service.submitScore({
      userId: 'u-public-1',
      displayName: 'Public One',
      scopeType: 'challenge',
      scopeId: 'zk-sprint',
      score: 700,
      completionSeconds: 50,
      submittedAt: now,
    });

    const withoutHidden = service.getLeaderboard('challenge', 'zk-sprint', {
      includeHidden: false,
      now,
    });
    expect(withoutHidden.entries).toHaveLength(1);
    expect(withoutHidden.entries[0].userId).toBe('u-public-1');
    expect(withoutHidden.entries[0].rank).toBe(1);
    expect(withoutHidden.hiddenCount).toBe(1);

    const withHidden = service.getLeaderboard('challenge', 'zk-sprint', {
      includeHidden: true,
      now,
    });
    expect(withHidden.entries).toHaveLength(2);
    const hiddenRow = withHidden.entries[1];
    expect(hiddenRow.isHidden).toBe(true);
    expect(hiddenRow.score).toBeNull();
    expect(hiddenRow.rank).toBeNull();
    expect(hiddenRow.displayName).toBe('Hidden Participant');
  });

  it('caches and paginates leaderboard queries and invalidates cache on updates', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    for (let i = 1; i <= 5; i++) {
      service.submitScore({
        userId: `u-${i}`,
        displayName: `User ${i}`,
        scopeType: 'course',
        scopeId: 'defi-201',
        score: i * 100,
        completionSeconds: 30,
        submittedAt: now,
      });
    }

    const page1 = service.getLeaderboard('course', 'defi-201', {
      page: 1,
      pageSize: 2,
      now,
    });
    expect(page1.cached).toBe(false);
    expect(page1.entries).toHaveLength(2);
    expect(page1.pagination.total).toBe(5);
    expect(page1.pagination.totalPages).toBe(3);
    expect(page1.pagination.hasNextPage).toBe(true);

    const page1Cached = service.getLeaderboard('course', 'defi-201', {
      page: 1,
      pageSize: 2,
      now,
    });
    expect(page1Cached.cached).toBe(true);

    // New submission invalidates cache
    service.submitScore({
      userId: 'u-6',
      displayName: 'User 6',
      scopeType: 'course',
      scopeId: 'defi-201',
      score: 900,
      completionSeconds: 30,
      submittedAt: now,
    });

    const page1Fresh = service.getLeaderboard('course', 'defi-201', {
      page: 1,
      pageSize: 2,
      now,
    });
    expect(page1Fresh.cached).toBe(false);
    expect(page1Fresh.entries[0].userId).toBe('u-6');
  });

  it('awards milestone achievements on verified submissions and exposes profile summary', () => {
    const res = service.submitScore({
      userId: 'achiever-1',
      displayName: 'Achiever',
      scopeType: 'challenge',
      scopeId: 'perf-challenge',
      score: 1000,
      maxScore: 1000,
      completionSeconds: 120,
    });

    expect(res.accepted).toBe(true);
    const awardedIds = res.newlyAwardedMilestones.map((m) => m.id);
    expect(awardedIds).toContain('first-verified-score');
    expect(awardedIds).toContain('score-500');
    expect(awardedIds).toContain('leaderboard-champion');
    expect(awardedIds).toContain('perfect-precision');

    const profile = service.getUserAchievements('achiever-1');
    expect(profile.totalEarned).toBeGreaterThanOrEqual(4);
    expect(profile.completionRate).toBeGreaterThan(0);
  });
});
