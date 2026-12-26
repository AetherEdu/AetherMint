'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Medal,
  ShieldAlert,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { MilestoneBadges } from './MilestoneBadges';
import {
  LeaderboardScopeType,
  LeaderboardWindow,
  PaginatedLeaderboardData,
  ProfileAchievementsData,
} from './types';

export interface CompetitiveLeaderboardProps {
  scopeType: LeaderboardScopeType;
  scopeId: string;
  title?: string;
  apiBaseUrl?: string;
  currentUserId?: string;
  initialWindow?: LeaderboardWindow;
  pageSize?: number;
  initialData?: PaginatedLeaderboardData;
  initialAchievements?: ProfileAchievementsData;
}

const WINDOW_OPTIONS: Array<{ value: LeaderboardWindow; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'all-time', label: 'All Time' },
];

export function CompetitiveLeaderboard({
  scopeType,
  scopeId,
  title,
  apiBaseUrl = '/api/leaderboard',
  currentUserId,
  initialWindow = 'weekly',
  pageSize = 20,
  initialData,
  initialAchievements,
}: CompetitiveLeaderboardProps) {
  const [selectedWindow, setSelectedWindow] =
    useState<LeaderboardWindow>(initialWindow);
  const [page, setPage] = useState<number>(initialData?.pagination.page ?? 1);
  const [includeHidden, setIncludeHidden] = useState<boolean>(false);
  const [data, setData] = useState<PaginatedLeaderboardData | null>(
    initialData ?? null,
  );
  const [achievements, setAchievements] =
    useState<ProfileAchievementsData | null>(initialAchievements ?? null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [isScoreHidden, setIsScoreHidden] = useState<boolean>(false);

  const fetchLeaderboard = useCallback(
    async (
      targetWindow: LeaderboardWindow,
      targetPage: number,
      showHidden: boolean,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          window: targetWindow,
          page: String(targetPage),
          pageSize: String(pageSize),
          includeHidden: String(showHidden),
        });
        const response = await fetch(
          `${apiBaseUrl}/${encodeURIComponent(scopeType)}/${encodeURIComponent(scopeId)}?${params.toString()}`,
        );
        if (!response.ok) {
          throw new Error(`Failed to load leaderboard (${response.status})`);
        }
        const json = await response.json();
        setData(json.data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load leaderboard',
        );
      } finally {
        setLoading(false);
      }
    },
    [apiBaseUrl, pageSize, scopeId, scopeType],
  );

  const fetchAchievements = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const response = await fetch(
        `${apiBaseUrl}/users/${encodeURIComponent(currentUserId)}/achievements`,
      );
      if (response.ok) {
        const json = await response.json();
        setAchievements(json.data);
      }
    } catch {
      // Achievements are supplementary; leaderboard remains usable
    }
  }, [apiBaseUrl, currentUserId]);

  useEffect(() => {
    if (!initialData) {
      void fetchLeaderboard(selectedWindow, page, includeHidden);
    }
  }, [fetchLeaderboard, includeHidden, initialData, page, selectedWindow]);

  useEffect(() => {
    if (!initialAchievements && currentUserId) {
      void fetchAchievements();
    }
  }, [currentUserId, fetchAchievements, initialAchievements]);

  const handleWindowChange = (nextWindow: LeaderboardWindow) => {
    setSelectedWindow(nextWindow);
    setPage(1);
    void fetchLeaderboard(nextWindow, 1, includeHidden);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    void fetchLeaderboard(selectedWindow, nextPage, includeHidden);
  };

  const handleToggleIncludeHidden = () => {
    const next = !includeHidden;
    setIncludeHidden(next);
    setPage(1);
    void fetchLeaderboard(selectedWindow, 1, next);
  };

  const handleToggleMyVisibility = async () => {
    if (!currentUserId) return;
    const nextHidden = !isScoreHidden;
    try {
      const response = await fetch(
        `${apiBaseUrl}/${encodeURIComponent(scopeType)}/${encodeURIComponent(scopeId)}/visibility`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUserId, hidden: nextHidden }),
        },
      );
      if (response.ok) {
        setIsScoreHidden(nextHidden);
        void fetchLeaderboard(selectedWindow, page, includeHidden);
      }
    } catch {
      setError('Failed to update score visibility preference');
    }
  };

  const renderRankBadge = (rank: number | null, isTied: boolean) => {
    if (rank === null) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
          <EyeOff className="h-3 w-3" aria-hidden="true" />
          Hidden
        </span>
      );
    }
    const label = isTied ? `T-${rank}` : `#${rank}`;
    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
          <Crown className="h-4 w-4" aria-hidden="true" />
          {label}
        </span>
      );
    }
    if (rank === 2 || rank === 3) {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
          <Medal className="h-4 w-4" aria-hidden="true" />
          {label}
        </span>
      );
    }
    return (
      <span className="font-medium text-gray-700 dark:text-gray-300">
        {label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Competitive Leaderboard"
        className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-800">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {title ||
                  `${scopeType === 'course' ? 'Course' : 'Challenge'} Leaderboard`}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Anti-Cheat Protected
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Scope: {scopeType} / {scopeId}
              {data?.cached ? ' · Cached' : ''}
              {data && data.hiddenCount > 0
                ? ` · ${data.hiddenCount} hidden`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Leaderboard time window"
              className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={selectedWindow === opt.value}
                  onClick={() => handleWindowChange(opt.value)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                    selectedWindow === opt.value
                      ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white'
                      : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleIncludeHidden}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              {includeHidden ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {includeHidden ? 'Hide Masked' : 'Show Masked'}
            </button>

            {currentUserId && (
              <button
                type="button"
                onClick={handleToggleMyVisibility}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                {isScoreHidden ? 'Unhide My Score' : 'Hide My Score'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            Loading leaderboard rankings...
          </div>
        ) : !data || data.entries.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            No verified scores recorded for this window yet.
          </div>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-800">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="py-2.5 pr-4">Rank</th>
                    <th className="py-2.5 pr-4">Participant</th>
                    <th className="py-2.5 pr-4">Score</th>
                    <th className="py-2.5 pr-4">Milestones</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.entries.map((entry) => {
                    const isCurrentUser =
                      currentUserId && entry.userId === currentUserId;
                    return (
                      <tr
                        key={`${entry.userId}-${entry.rank ?? 'hidden'}`}
                        data-testid={`leaderboard-row-${entry.userId}`}
                        className={
                          isCurrentUser
                            ? 'bg-blue-50/70 dark:bg-blue-900/20'
                            : undefined
                        }
                      >
                        <td className="whitespace-nowrap py-3 pr-4">
                          {renderRankBadge(entry.rank, entry.isTied)}
                        </td>
                        <td className="py-3 pr-4 font-medium text-gray-900 dark:text-white">
                          {entry.displayName}
                          {isCurrentUser && (
                            <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-200">
                              You
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-mono font-semibold text-gray-900 dark:text-gray-100">
                          {entry.isHidden || entry.score === null
                            ? '—'
                            : entry.score.toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-gray-600 dark:text-gray-300">
                          {entry.milestoneCount}
                        </td>
                        <td className="whitespace-nowrap py-3">
                          {entry.flaggedForReview ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                              <ShieldAlert
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Under Review
                            </span>
                          ) : entry.isHidden ? (
                            <span className="text-xs text-gray-500">
                              Private
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Verified
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} entries)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!data.pagination.hasPrevPage}
                  onClick={() => handlePageChange(data.pagination.page - 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 font-medium disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={!data.pagination.hasNextPage}
                  onClick={() => handlePageChange(data.pagination.page + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 font-medium disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {achievements && (
        <MilestoneBadges
          achievements={achievements.achievements}
          completionRate={achievements.completionRate}
        />
      )}
    </div>
  );
}
