export type LeaderboardScopeType = 'course' | 'challenge';
export type LeaderboardWindow = 'daily' | 'weekly' | 'monthly' | 'all-time';
export type MilestoneRarity = 'common' | 'rare' | 'epic' | 'legendary';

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

export interface LeaderboardPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedLeaderboardData {
  scopeType: LeaderboardScopeType;
  scopeId: string;
  window: LeaderboardWindow;
  entries: RankedLeaderboardEntry[];
  pagination: LeaderboardPagination;
  hiddenCount: number;
  cached: boolean;
  generatedAt: string;
}

export interface ProfileMilestoneAchievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: MilestoneRarity;
  requirement: string;
  targetValue: number;
  earned: boolean;
  earnedDate?: string;
  progress: number;
  currentValue: number;
}

export interface ProfileAchievementsData {
  userId: string;
  totalEarned: number;
  totalAvailable: number;
  completionRate: number;
  achievements: ProfileMilestoneAchievement[];
}
