import express, { Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import {
  leaderboardService,
  LeaderboardScopeType,
  LeaderboardWindow,
} from '../services/leaderboard';
import { antiCheatService } from '../services/antiCheat';

const router: import('express').Router = express.Router();

const VALID_SCOPES: LeaderboardScopeType[] = ['course', 'challenge'];
const VALID_WINDOWS: LeaderboardWindow[] = [
  'daily',
  'weekly',
  'monthly',
  'all-time',
];

const validateRequest = (req: Request, res: Response, next: express.NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }
  return next();
};

/**
 * GET /api/leaderboard/users/:userId/achievements
 * Retrieve milestone achievements (earned & locked) for a user's profile.
 */
router.get(
  '/users/:userId/achievements',
  [param('userId').isString().trim().notEmpty().withMessage('userId is required')],
  validateRequest,
  (req: Request, res: Response) => {
    const profile = leaderboardService.getUserAchievements(req.params.userId);
    return res.json({ success: true, data: profile });
  },
);

/**
 * GET /api/leaderboard/anti-cheat/audit
 * Retrieve recent anti-cheat validation audit events.
 */
router.get(
  '/anti-cheat/audit',
  [query('limit').optional().isInt({ min: 1, max: 200 }).toInt()],
  validateRequest,
  (req: Request, res: Response) => {
    const limit = typeof req.query.limit === 'number' ? req.query.limit : 50;
    const events = antiCheatService.getAuditEvents(limit);
    return res.json({ success: true, data: events });
  },
);

/**
 * GET /api/leaderboard/:scopeType/:scopeId
 * Fetch cached, paginated leaderboard for a course or challenge with time window.
 */
router.get(
  '/:scopeType/:scopeId',
  [
    param('scopeType')
      .isIn(VALID_SCOPES)
      .withMessage(`scopeType must be one of: ${VALID_SCOPES.join(', ')}`),
    param('scopeId').isString().trim().notEmpty().withMessage('scopeId is required'),
    query('window')
      .optional()
      .isIn(VALID_WINDOWS)
      .withMessage(`window must be one of: ${VALID_WINDOWS.join(', ')}`),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('pageSize').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('includeHidden').optional().isBoolean().toBoolean(),
  ],
  validateRequest,
  (req: Request, res: Response) => {
    const scopeType = req.params.scopeType as LeaderboardScopeType;
    const scopeId = req.params.scopeId;
    const window = (req.query.window as LeaderboardWindow | undefined) ?? 'all-time';
    const page = typeof req.query.page === 'number' ? req.query.page : 1;
    const pageSize = typeof req.query.pageSize === 'number' ? req.query.pageSize : 20;
    const includeHidden = Boolean(req.query.includeHidden);

    const data = leaderboardService.getLeaderboard(scopeType, scopeId, {
      window,
      page,
      pageSize,
      includeHidden,
    });

    return res.json({ success: true, data });
  },
);

/**
 * POST /api/leaderboard/:scopeType/:scopeId/scores
 * Submit a score validated by anti-cheat rules and award milestone achievements.
 */
router.post(
  '/:scopeType/:scopeId/scores',
  [
    param('scopeType')
      .isIn(VALID_SCOPES)
      .withMessage(`scopeType must be one of: ${VALID_SCOPES.join(', ')}`),
    param('scopeId').isString().trim().notEmpty().withMessage('scopeId is required'),
    body('userId').isString().trim().notEmpty().withMessage('userId is required'),
    body('displayName')
      .optional()
      .isString()
      .trim()
      .isLength({ min: 1, max: 100 }),
    body('score').isNumeric().withMessage('score must be a number'),
    body('maxScore').optional().isFloat({ gt: 0 }),
    body('completionSeconds').optional().isFloat({ min: 0 }),
    body('minCompletionSeconds').optional().isFloat({ min: 0 }),
    body('submissionNonce').optional().isString().trim().notEmpty(),
    body('hidden').optional().isBoolean(),
    body('avatarUrl').optional().isString(),
  ],
  validateRequest,
  (req: Request, res: Response) => {
    const scopeType = req.params.scopeType as LeaderboardScopeType;
    const scopeId = req.params.scopeId;
    const {
      userId,
      displayName,
      score,
      maxScore,
      completionSeconds,
      minCompletionSeconds,
      submissionNonce,
      hidden,
      avatarUrl,
    } = req.body;

    const result = leaderboardService.submitScore({
      userId,
      displayName: displayName || userId,
      avatarUrl,
      scopeType,
      scopeId,
      score: Number(score),
      maxScore: maxScore !== undefined ? Number(maxScore) : undefined,
      completionSeconds:
        completionSeconds !== undefined ? Number(completionSeconds) : undefined,
      minCompletionSeconds:
        minCompletionSeconds !== undefined
          ? Number(minCompletionSeconds)
          : undefined,
      submissionNonce,
      hidden,
    });

    if (!result.accepted) {
      const isRateLimited = result.verdict.violations.some(
        (v) => v.code === 'RATE_LIMIT_EXCEEDED',
      );
      return res.status(isRateLimited ? 429 : 422).json({
        success: false,
        message: 'Score submission rejected by anti-cheat validation',
        data: result,
      });
    }

    return res.status(201).json({ success: true, data: result });
  },
);

/**
 * PATCH /api/leaderboard/:scopeType/:scopeId/visibility
 * Toggle whether a user's score is hidden on the specified leaderboard.
 */
router.patch(
  '/:scopeType/:scopeId/visibility',
  [
    param('scopeType')
      .isIn(VALID_SCOPES)
      .withMessage(`scopeType must be one of: ${VALID_SCOPES.join(', ')}`),
    param('scopeId').isString().trim().notEmpty().withMessage('scopeId is required'),
    body('userId').isString().trim().notEmpty().withMessage('userId is required'),
    body('hidden').isBoolean().withMessage('hidden must be a boolean'),
  ],
  validateRequest,
  (req: Request, res: Response) => {
    const scopeType = req.params.scopeType as LeaderboardScopeType;
    const scopeId = req.params.scopeId;
    const { userId, hidden } = req.body;

    const updated = leaderboardService.setHiddenPreference(
      userId,
      scopeType,
      scopeId,
      hidden,
    );

    return res.json({ success: true, data: updated });
  },
);

export default router;
