import crypto from 'crypto';
import {
  AntiCheatService,
  antiCheatService as defaultAntiCheatService,
} from '../antiCheat/antiCheatService';
import { ScoreSubmissionInput } from '../antiCheat/types';
import { MILESTONE_DEFINITIONS, UserMilestoneMetrics } from './milestones';
import {
  LeaderboardQueryOptions,
  LeaderboardScopeType,
  LeaderboardWindow,
  PaginatedLeaderboardResponse,
  RankedLeaderboardEntry,
  ScoreSubmissionRecord,
  SubmitScoreResponse,
  UserMilestoneView,
  UserProfileAchievements,
} from './types';

interface CacheItem {
  value: PaginatedLeaderboardResponse;
  expiresAt: number;
}

const WINDOW_DURATION_MS: Record<Exclude<LeaderboardWindow, 'all-time'>, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

export class LeaderboardService {
  private readonly submissions: ScoreSubmissionRecord[] = [];
  // Keys: `${userId}:${scopeType}:${scopeId}` -> hidden flag
  private readonly hiddenPreferences = new Map<string, boolean>();
  // userId -> Map<milestoneId, earnedIsoDate>
  private readonly earnedMilestones = new Map<string, Map<string, string>>();
  private readonly cache = new Map<string, CacheItem>();
  private readonly cacheTtlMs: number;

  constructor(
    private readonly antiCheat: AntiCheatService = defaultAntiCheatService,
    options: { cacheTtlMs?: number } = {},
  ) {
    this.cacheTtlMs = options.cacheTtlMs ?? 30_000;
  }

  /**
   * Validate and record a score submission, invalidate affected caches,
   * and evaluate newly earned milestone achievements.
   */
  submitScore(
    input: ScoreSubmissionInput & {
      displayName: string;
      avatarUrl?: string;
      hidden?: boolean;
    },
  ): SubmitScoreResponse {
    const verdict = this.antiCheat.validateSubmission(input);
    if (!verdict.allowed) {
      return {
        accepted: false,
        verdict,
        newlyAwardedMilestones: [],
      };
    }

    const now = input.submittedAt ?? new Date();
    const record: ScoreSubmissionRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      displayName: input.displayName.trim() || input.userId,
      avatarUrl: input.avatarUrl,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      score: input.score,
      maxScore: input.maxScore ?? 10_000,
      achievedAt: now.getTime(),
      flaggedForReview: verdict.action === 'FLAG_REVIEW',
    };

    this.submissions.push(record);

    if (typeof input.hidden === 'boolean') {
      this.setHiddenPreference(
        input.userId,
        input.scopeType,
        input.scopeId,
        input.hidden,
      );
    }

    this.invalidateScopeCache(input.scopeType, input.scopeId);

    // Evaluate updated rank in all-time scope for milestone checks
    const rankedAll = this.computeRankedEntries(
      input.scopeType,
      input.scopeId,
      'all-time',
      now,
      true,
    );
    const userEntry = rankedAll.entries.find((e) => e.userId === input.userId);

    const newlyAwardedMilestones = record.flaggedForReview
      ? []
      : this.evaluateAndAwardMilestones(input.userId, userEntry?.rank ?? null, now);

    // Refresh milestone count on entry if newly awarded
    const finalEntry = userEntry
      ? {
          ...userEntry,
          milestoneCount: this.getEarnedCount(input.userId),
        }
      : undefined;

    return {
      accepted: true,
      verdict,
      entry: finalEntry,
      newlyAwardedMilestones,
    };
  }

  /**
   * Toggle deterministic hidden-score preference for a user in a given scope.
   */
  setHiddenPreference(
    userId: string,
    scopeType: LeaderboardScopeType,
    scopeId: string,
    hidden: boolean,
  ): { userId: string; scopeType: LeaderboardScopeType; scopeId: string; hidden: boolean } {
    const key = this.visibilityKey(userId, scopeType, scopeId);
    this.hiddenPreferences.set(key, hidden);
    this.invalidateScopeCache(scopeType, scopeId);
    return { userId, scopeType, scopeId, hidden };
  }

  /**
   * Fetch a cached, paginated, deterministically ranked leaderboard.
   */
  getLeaderboard(
    scopeType: LeaderboardScopeType,
    scopeId: string,
    options: LeaderboardQueryOptions = {},
  ): PaginatedLeaderboardResponse {
    const window: LeaderboardWindow = options.window ?? 'all-time';
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.max(1, Math.min(100, Math.floor(options.pageSize ?? 20)));
    const includeHidden = Boolean(options.includeHidden);
    const now = options.now ?? new Date();

    const cacheKey = `${scopeType}:${scopeId}:${window}:${page}:${pageSize}:${includeHidden}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now.getTime()) {
      return {
        ...cached.value,
        cached: true,
      };
    }

    const { entries, hiddenCount } = this.computeRankedEntries(
      scopeType,
      scopeId,
      window,
      now,
      includeHidden,
    );

    const total = entries.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const startIdx = (page - 1) * pageSize;
    const pagedEntries = entries.slice(startIdx, startIdx + pageSize);

    const response: PaginatedLeaderboardResponse = {
      scopeType,
      scopeId,
      window,
      entries: pagedEntries,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      hiddenCount,
      cached: false,
      generatedAt: now.toISOString(),
    };

    this.cache.set(cacheKey, {
      value: response,
      expiresAt: now.getTime() + this.cacheTtlMs,
    });

    return response;
  }

  /**
   * Return profile milestone achievements (earned + locked + completion rate).
   */
  getUserAchievements(userId: string): UserProfileAchievements {
    const metrics = this.computeUserMetrics(userId);
    const earnedMap = this.earnedMilestones.get(userId) ?? new Map<string, string>();

    const achievements: UserMilestoneView[] = MILESTONE_DEFINITIONS.map((def) => {
      const currentValue = def.evaluate(metrics);
      const earnedDate = earnedMap.get(def.id);
      const earned = Boolean(earnedDate);
      const progress = earned
        ? 100
        : Math.min(100, Math.round((currentValue / Math.max(1, def.targetValue)) * 100));

      return {
        id: def.id,
        name: def.name,
        description: def.description,
        icon: def.icon,
        rarity: def.rarity,
        requirement: def.requirement,
        targetValue: def.targetValue,
        earned,
        earnedDate,
        progress,
        currentValue,
      };
    });

    const totalEarned = achievements.filter((a) => a.earned).length;
    const totalAvailable = achievements.length;
    const completionRate =
      totalAvailable > 0 ? Math.round((totalEarned / totalAvailable) * 100) : 0;

    return {
      userId,
      totalEarned,
      totalAvailable,
      completionRate,
      achievements,
    };
  }

  clearCache(): void {
    this.cache.clear();
  }

  reset(): void {
    this.submissions.length = 0;
    this.hiddenPreferences.clear();
    this.earnedMilestones.clear();
    this.cache.clear();
  }

  /**
   * Deterministically aggregate best score per user within the requested time window,
   * resolve ties using standard competition ranking (1, 1, 3) with secondary tie-breaks
   * (earliest achievedAt ASC, then userId ASC), and isolate hidden entries cleanly.
   */
  private computeRankedEntries(
    scopeType: LeaderboardScopeType,
    scopeId: string,
    window: LeaderboardWindow,
    now: Date,
    includeHidden: boolean,
  ): { entries: RankedLeaderboardEntry[]; hiddenCount: number } {
    const cutoffMs =
      window === 'all-time'
        ? 0
        : now.getTime() - WINDOW_DURATION_MS[window];

    // Best submission per user in this scope + window (tie-break: earliest achievedAt)
    const bestByUser = new Map<string, ScoreSubmissionRecord>();
    for (const sub of this.submissions) {
      if (sub.scopeType !== scopeType || sub.scopeId !== scopeId) continue;
      if (sub.achievedAt < cutoffMs) continue;

      const existing = bestByUser.get(sub.userId);
      if (
        !existing ||
        sub.score > existing.score ||
        (sub.score === existing.score && sub.achievedAt < existing.achievedAt)
      ) {
        bestByUser.set(sub.userId, sub);
      }
    }

    const visibleRecords: ScoreSubmissionRecord[] = [];
    const hiddenRecords: ScoreSubmissionRecord[] = [];

    for (const rec of bestByUser.values()) {
      const isUserHidden =
        this.hiddenPreferences.get(
          this.visibilityKey(rec.userId, scopeType, scopeId),
        ) === true;
      // Flagged entries are quarantined/hidden until review clears them
      if (isUserHidden || rec.flaggedForReview) {
        hiddenRecords.push(rec);
      } else {
        visibleRecords.push(rec);
      }
    }

    // Deterministic comparator: score DESC, achievedAt ASC, userId ASC
    const deterministicSort = (
      a: ScoreSubmissionRecord,
      b: ScoreSubmissionRecord,
    ): number => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.achievedAt !== b.achievedAt) return a.achievedAt - b.achievedAt;
      return a.userId.localeCompare(b.userId);
    };

    visibleRecords.sort(deterministicSort);
    hiddenRecords.sort((a, b) => a.userId.localeCompare(b.userId));

    // Count score occurrences among visible entries to mark exact ties
    const scoreCounts = new Map<number, number>();
    for (const rec of visibleRecords) {
      scoreCounts.set(rec.score, (scoreCounts.get(rec.score) ?? 0) + 1);
    }

    const rankedVisible: RankedLeaderboardEntry[] = [];
    let currentRank = 0;
    let previousScore: number | null = null;

    visibleRecords.forEach((rec, index) => {
      if (previousScore === null || rec.score !== previousScore) {
        currentRank = index + 1;
        previousScore = rec.score;
      }
      const isTied = (scoreCounts.get(rec.score) ?? 0) > 1;

      rankedVisible.push({
        rank: currentRank,
        tieGroupRank: currentRank,
        isTied,
        userId: rec.userId,
        displayName: rec.displayName,
        avatarUrl: rec.avatarUrl,
        score: rec.score,
        isHidden: false,
        flaggedForReview: rec.flaggedForReview,
        achievedAt: new Date(rec.achievedAt).toISOString(),
        milestoneCount: this.getEarnedCount(rec.userId),
      });
    });

    const hiddenEntries: RankedLeaderboardEntry[] = includeHidden
      ? hiddenRecords.map((rec) => ({
          rank: null,
          tieGroupRank: null,
          isTied: false,
          userId: rec.userId,
          displayName: rec.flaggedForReview
            ? 'Under Review'
            : 'Hidden Participant',
          score: null,
          isHidden: true,
          flaggedForReview: rec.flaggedForReview,
          achievedAt: new Date(rec.achievedAt).toISOString(),
          milestoneCount: this.getEarnedCount(rec.userId),
        }))
      : [];

    return {
      entries: [...rankedVisible, ...hiddenEntries],
      hiddenCount: hiddenRecords.length,
    };
  }

  private evaluateAndAwardMilestones(
    userId: string,
    latestRank: number | null,
    now: Date,
  ): UserMilestoneView[] {
    const metrics = this.computeUserMetrics(userId, latestRank);
    let earnedMap = this.earnedMilestones.get(userId);
    if (!earnedMap) {
      earnedMap = new Map<string, string>();
      this.earnedMilestones.set(userId, earnedMap);
    }

    const newlyAwarded: UserMilestoneView[] = [];
    for (const def of MILESTONE_DEFINITIONS) {
      if (earnedMap.has(def.id)) continue;
      const currentValue = def.evaluate(metrics);
      if (currentValue >= def.targetValue) {
        const earnedDate = now.toISOString();
        earnedMap.set(def.id, earnedDate);
        newlyAwarded.push({
          id: def.id,
          name: def.name,
          description: def.description,
          icon: def.icon,
          rarity: def.rarity,
          requirement: def.requirement,
          targetValue: def.targetValue,
          earned: true,
          earnedDate,
          progress: 100,
          currentValue,
        });
      }
    }

    return newlyAwarded;
  }

  private computeUserMetrics(
    userId: string,
    latestRank: number | null = null,
  ): UserMilestoneMetrics {
    const verified = this.submissions.filter(
      (s) => s.userId === userId && !s.flaggedForReview,
    );
    const distinctScopes = new Set(
      verified.map((s) => `${s.scopeType}:${s.scopeId}`),
    ).size;

    let bestScore = 0;
    let cumulativeScore = 0;
    let perfectScores = 0;
    for (const s of verified) {
      if (s.score > bestScore) bestScore = s.score;
      cumulativeScore += s.score;
      if (s.maxScore > 0 && s.score >= s.maxScore) {
        perfectScores += 1;
      }
    }

    return {
      totalSubmissions: verified.length,
      bestScore,
      cumulativeScore,
      bestRank: latestRank,
      distinctScopes,
      perfectScores,
    };
  }

  private getEarnedCount(userId: string): number {
    return this.earnedMilestones.get(userId)?.size ?? 0;
  }

  private visibilityKey(
    userId: string,
    scopeType: LeaderboardScopeType,
    scopeId: string,
  ): string {
    return `${userId}:${scopeType}:${scopeId}`;
  }

  private invalidateScopeCache(
    scopeType: LeaderboardScopeType,
    scopeId: string,
  ): void {
    const prefix = `${scopeType}:${scopeId}:`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }
}

export const leaderboardService = new LeaderboardService();
