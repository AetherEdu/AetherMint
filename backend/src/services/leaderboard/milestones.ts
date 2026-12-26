import { MilestoneDefinition } from './types';

export interface UserMilestoneMetrics {
  totalSubmissions: number;
  bestScore: number;
  cumulativeScore: number;
  bestRank: number | null;
  distinctScopes: number;
  perfectScores: number;
}

export interface EvaluatableMilestone extends MilestoneDefinition {
  evaluate: (metrics: UserMilestoneMetrics) => number;
}

export const MILESTONE_DEFINITIONS: EvaluatableMilestone[] = [
  {
    id: 'first-verified-score',
    name: 'First Steps',
    description: 'Complete your first anti-cheat verified course or challenge score.',
    icon: 'trophy',
    rarity: 'common',
    requirement: 'Submit 1 verified score',
    targetValue: 1,
    evaluate: (m) => m.totalSubmissions,
  },
  {
    id: 'consistent-competitor',
    name: 'Consistent Competitor',
    description: 'Submit 5 verified scores across courses or challenges.',
    icon: 'flame',
    rarity: 'common',
    requirement: 'Submit 5 verified scores',
    targetValue: 5,
    evaluate: (m) => m.totalSubmissions,
  },
  {
    id: 'multi-domain-explorer',
    name: 'Knowledge Explorer',
    description: 'Compete on 3 distinct course or challenge leaderboards.',
    icon: 'compass',
    rarity: 'rare',
    requirement: 'Rank in 3 distinct courses/challenges',
    targetValue: 3,
    evaluate: (m) => m.distinctScopes,
  },
  {
    id: 'score-500',
    name: 'Rising Scholar',
    description: 'Reach a cumulative verified score of 500 points.',
    icon: 'star',
    rarity: 'common',
    requirement: 'Earn 500 cumulative points',
    targetValue: 500,
    evaluate: (m) => m.cumulativeScore,
  },
  {
    id: 'score-2500',
    name: 'Master Strategist',
    description: 'Reach a cumulative verified score of 2,500 points.',
    icon: 'award',
    rarity: 'rare',
    requirement: 'Earn 2,500 cumulative points',
    targetValue: 2500,
    evaluate: (m) => m.cumulativeScore,
  },
  {
    id: 'top-10-finisher',
    name: 'Top 10 Contender',
    description: 'Break into the top 10 of any course or challenge leaderboard.',
    icon: 'medal',
    rarity: 'rare',
    requirement: 'Reach rank #10 or higher',
    targetValue: 1,
    evaluate: (m) => (m.bestRank !== null && m.bestRank <= 10 ? 1 : 0),
  },
  {
    id: 'podium-top-3',
    name: 'Podium Finisher',
    description: 'Finish in the top 3 of any course or challenge leaderboard.',
    icon: 'crown',
    rarity: 'epic',
    requirement: 'Reach rank #3 or higher',
    targetValue: 1,
    evaluate: (m) => (m.bestRank !== null && m.bestRank <= 3 ? 1 : 0),
  },
  {
    id: 'leaderboard-champion',
    name: 'Grand Champion',
    description: 'Claim the #1 spot on a course or challenge leaderboard.',
    icon: 'crown',
    rarity: 'legendary',
    requirement: 'Reach rank #1',
    targetValue: 1,
    evaluate: (m) => (m.bestRank === 1 ? 1 : 0),
  },
  {
    id: 'perfect-precision',
    name: 'Flawless Mastery',
    description: 'Achieve a perfect 100% score on a verified course or challenge.',
    icon: 'sparkles',
    rarity: 'epic',
    requirement: 'Achieve a perfect score',
    targetValue: 1,
    evaluate: (m) => m.perfectScores,
  },
];
