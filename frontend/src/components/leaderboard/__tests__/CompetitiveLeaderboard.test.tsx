import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CompetitiveLeaderboard } from '../CompetitiveLeaderboard';
import {
  PaginatedLeaderboardData,
  ProfileAchievementsData,
} from '../types';

const mockLeaderboardData: PaginatedLeaderboardData = {
  scopeType: 'course',
  scopeId: 'soroban-101',
  window: 'weekly',
  entries: [
    {
      rank: 1,
      tieGroupRank: 1,
      isTied: true,
      userId: 'u1',
      displayName: 'Alice',
      score: 950,
      isHidden: false,
      flaggedForReview: false,
      achievedAt: '2026-10-15T10:00:00.000Z',
      milestoneCount: 4,
    },
    {
      rank: 1,
      tieGroupRank: 1,
      isTied: true,
      userId: 'u2',
      displayName: 'Bob',
      score: 950,
      isHidden: false,
      flaggedForReview: false,
      achievedAt: '2026-10-15T11:00:00.000Z',
      milestoneCount: 2,
    },
    {
      rank: null,
      tieGroupRank: null,
      isTied: false,
      userId: 'u3',
      displayName: 'Hidden Participant',
      score: null,
      isHidden: true,
      flaggedForReview: false,
      achievedAt: '2026-10-15T11:30:00.000Z',
      milestoneCount: 1,
    },
  ],
  pagination: {
    page: 1,
    pageSize: 20,
    total: 3,
    totalPages: 2,
    hasNextPage: true,
    hasPrevPage: false,
  },
  hiddenCount: 1,
  cached: true,
  generatedAt: '2026-10-15T12:00:00.000Z',
};

const mockAchievements: ProfileAchievementsData = {
  userId: 'u1',
  totalEarned: 1,
  totalAvailable: 2,
  completionRate: 50,
  achievements: [
    {
      id: 'first-verified-score',
      name: 'First Steps',
      description: 'Complete your first verified score.',
      icon: 'trophy',
      rarity: 'common',
      requirement: 'Submit 1 verified score',
      targetValue: 1,
      earned: true,
      earnedDate: '2026-10-15T10:00:00.000Z',
      progress: 100,
      currentValue: 1,
    },
    {
      id: 'leaderboard-champion',
      name: 'Grand Champion',
      description: 'Claim #1 spot.',
      icon: 'crown',
      rarity: 'legendary',
      requirement: 'Reach rank #1',
      targetValue: 1,
      earned: false,
      progress: 0,
      currentValue: 0,
    },
  ],
};

describe('CompetitiveLeaderboard', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: mockLeaderboardData }),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders tied ranks, masked hidden scores, anti-cheat badge, pagination, and profile milestone achievements', () => {
    render(
      <CompetitiveLeaderboard
        scopeType="course"
        scopeId="soroban-101"
        currentUserId="u1"
        initialData={mockLeaderboardData}
        initialAchievements={mockAchievements}
      />,
    );

    expect(screen.getByText('Anti-Cheat Protected')).toBeInTheDocument();
    expect(screen.getAllByText('T-1')).toHaveLength(2);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Hidden Participant')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (3 entries)')).toBeInTheDocument();
    expect(screen.getByTestId('milestone-summary')).toHaveTextContent(
      '1 / 2 earned (50%)',
    );
    expect(screen.getByText('First Steps')).toBeInTheDocument();
  });

  it('triggers API fetch when switching time windows or paginating', async () => {
    render(
      <CompetitiveLeaderboard
        scopeType="course"
        scopeId="soroban-101"
        initialData={mockLeaderboardData}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Daily' }));
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('window=daily&page=1'),
    );

    const nextButton = await screen.findByRole('button', { name: /Next/i });
    fireEvent.click(nextButton);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('page=2'),
    );
  });
});
