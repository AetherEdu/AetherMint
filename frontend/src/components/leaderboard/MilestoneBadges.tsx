'use client';

import React from 'react';
import { Award, CheckCircle2, Lock, Sparkles, Trophy } from 'lucide-react';
import { MilestoneRarity, ProfileMilestoneAchievement } from './types';

interface MilestoneBadgesProps {
  achievements: ProfileMilestoneAchievement[];
  completionRate?: number;
  title?: string;
}

const RARITY_STYLES: Record<MilestoneRarity, string> = {
  common:
    'border-gray-300 bg-gray-50 text-gray-800 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-200',
  rare:
    'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-200',
  epic:
    'border-purple-300 bg-purple-50 text-purple-900 dark:border-purple-700 dark:bg-purple-900/30 dark:text-purple-200',
  legendary:
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200',
};

export function MilestoneBadges({
  achievements,
  completionRate,
  title = 'Milestone Achievements',
}: MilestoneBadgesProps) {
  const earnedCount = achievements.filter((a) => a.earned).length;
  const computedRate =
    completionRate ??
    (achievements.length > 0
      ? Math.round((earnedCount / achievements.length) * 100)
      : 0);

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {title}
          </h3>
        </div>
        <span
          data-testid="milestone-summary"
          className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
        >
          {earnedCount} / {achievements.length} earned ({computedRate}%)
        </span>
      </div>

      {achievements.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No milestone achievements available yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((item) => (
            <div
              key={item.id}
              data-testid={`milestone-${item.id}`}
              className={`rounded-lg border p-3.5 transition ${
                item.earned
                  ? RARITY_STYLES[item.rarity]
                  : 'border-dashed border-gray-200 bg-gray-50/50 text-gray-500 opacity-80 dark:border-gray-700 dark:bg-gray-800/30 dark:text-gray-400'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {item.earned ? (
                    item.rarity === 'legendary' ? (
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )
                  ) : (
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-semibold text-sm">{item.name}</span>
                </div>
                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-current/20">
                  {item.rarity}
                </span>
              </div>

              <p className="mt-1.5 text-xs opacity-90">{item.description}</p>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span>{item.requirement}</span>
                  <span>{item.progress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-current transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                  />
                </div>
              </div>

              {item.earned && item.earnedDate && (
                <div className="mt-2 flex items-center gap-1 text-[11px] font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Earned {new Date(item.earnedDate).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
