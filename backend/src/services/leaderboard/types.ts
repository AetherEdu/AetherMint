import { AntiCheatScopeType, AntiCheatVerdict } from '../antiCheat/types';

export type LeaderboardScopeType = AntiCheatScopeType;
export type LeaderboardWindow = 'daily' | 'weekly' | 'monthly' | 'all-time';

export interface ScoreSubmissionRecord {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  scopeType: LeaderboardScopeType;
  scopeId: string;
  score: number;
  maxScore: number;
  achievedAt: number; // epoch ms
  flaggedForReview: boolean;
}

export interface RankedLeaderboardEntry {
  rank: number | null;
  tieGroupRank: number | null;
  isTied: boolean;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  score: number | null;
  isHidden: boolean;
  flaggedForReview: boolean;
  achievedAt: string;
  milestoneCount: number;
}

export interface LeaderboardQueryOptions {
  window?: LeaderboardWindow;
  page?: number;
  pageSize?: number;
  includeHidden?: boolean;
  now?: Date;
}

export interface PaginatedLeaderboardResponse {
  scopeType: LeaderboardScopeType;
  scopeId: string;
  window: LeaderboardWindow;
  entries: RankedLeaderboardEntry[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  hiddenCount: number;
  cached: boolean;
  generatedAt: string;
}

export type MilestoneRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface MilestoneDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: MilestoneRarity;
  requirement: string;
  targetValue: number;
}

export interface UserMilestoneView extends MilestoneDefinition {
  earned: boolean;
  earnedDate?: string;
  progress: number; // 0..100
  currentValue: number;
}

export interface UserProfileAchievements {
  userId: string;
  totalEarned: number;
  totalAvailable: number;
  completionRate: number;
  achievements: UserMilestoneView[];
}

export interface SubmitScoreResponse {
  accepted: boolean;
  verdict: AntiCheatVerdict;
  entry?: RankedLeaderboardEntry;
  newlyAwardedMilestones: UserMilestoneView[];
}
