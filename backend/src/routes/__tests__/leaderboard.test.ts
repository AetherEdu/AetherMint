import express from 'express';
import request from 'supertest';
import leaderboardRouter from '../leaderboard';
import { leaderboardService } from '../../services/leaderboard';
import { antiCheatService } from '../../services/antiCheat';

describe('Leaderboard API routes (/api/leaderboard)', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/leaderboard', leaderboardRouter);

  beforeEach(() => {
    leaderboardService.reset();
    antiCheatService.reset();
  });

  it('submits verified scores, returns paginated cached leaderboard, toggles visibility, and returns achievements', async () => {
    const submitRes = await request(app)
      .post('/api/leaderboard/course/stellar-basics/scores')
      .send({
        userId: 'learner-1',
        displayName: 'Ada Lovelace',
        score: 750,
        maxScore: 1000,
        completionSeconds: 45,
        submissionNonce: 'n-1',
      });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.success).toBe(true);
    expect(submitRes.body.data.accepted).toBe(true);
    expect(submitRes.body.data.newlyAwardedMilestones.length).toBeGreaterThan(0);

    const listRes = await request(app).get(
      '/api/leaderboard/course/stellar-basics?window=weekly&page=1&pageSize=10',
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.entries).toHaveLength(1);
    expect(listRes.body.data.entries[0].rank).toBe(1);
    expect(listRes.body.data.cached).toBe(false);

    const cachedRes = await request(app).get(
      '/api/leaderboard/course/stellar-basics?window=weekly&page=1&pageSize=10',
    );
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.body.data.cached).toBe(true);

    // Hide score
    const visRes = await request(app)
      .patch('/api/leaderboard/course/stellar-basics/visibility')
      .send({ userId: 'learner-1', hidden: true });
    expect(visRes.status).toBe(200);
    expect(visRes.body.data.hidden).toBe(true);

    // Profile achievements
    const achRes = await request(app).get(
      '/api/leaderboard/users/learner-1/achievements',
    );
    expect(achRes.status).toBe(200);
    expect(achRes.body.data.totalEarned).toBeGreaterThan(0);
  });

  it('rejects anti-cheat violations with 422 and rate-limit breaches with 429', async () => {
    const cheatRes = await request(app)
      .post('/api/leaderboard/challenge/speed-run/scores')
      .send({
        userId: 'cheater-1',
        displayName: 'Fast Bot',
        score: 900,
        completionSeconds: 1,
      });

    expect(cheatRes.status).toBe(422);
    expect(cheatRes.body.success).toBe(false);

    // Exhaust rate limit (default 5 per minute)
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/api/leaderboard/challenge/rate-test/scores')
        .send({
          userId: 'spammer',
          score: 100 + i,
          completionSeconds: 20,
        });
    }

    const rateLimited = await request(app)
      .post('/api/leaderboard/challenge/rate-test/scores')
      .send({
        userId: 'spammer',
        score: 200,
        completionSeconds: 20,
      });
    expect(rateLimited.status).toBe(429);
  });
});
