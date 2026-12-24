/**
 * @openapi
 * tags:
 *   - name: Enrollments
 *     description: Course enrollment management
 */

import express, { Router, Request, Response, NextFunction } from "express";
import { EnrollmentController } from "../controllers/EnrollmentController";

const router: Router = express.Router();
const enrollmentController = new EnrollmentController();

const h =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any> | any) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn.call(enrollmentController, req, res, next);

/**
 * @openapi
 * /api/enrollments/course/{courseId}:
 *   get:
 *     tags: [Enrollments]
 *     summary: Get all enrollments for a course
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: courseId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Enrollments retrieved
 */
router.get("/course/:courseId", h(enrollmentController.getCourseEnrollments));

/**
 * @openapi
 * /api/enrollments/{userId}:
 *   get:
 *     tags: [Enrollments]
 *     summary: Get enrollment for user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Enrollment details retrieved
 */
router.get("/:userId", h(enrollmentController.getUserEnrollments));

/**
 * @openapi
 * /api/enrollments:
 *   post:
 *     tags: [Enrollments]
 *     summary: Enroll user in course
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: User enrolled
 */
router.post("/", h(enrollmentController.createEnrollment));

/**
 * @openapi
 * /api/enrollments/{enrollmentId}:
 *   delete:
 *     tags: [Enrollments]
 *     summary: Unenroll user from course
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: enrollmentId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: User unenrolled
 */
router.delete("/:enrollmentId", h(enrollmentController.cancelEnrollment));

/**
 * @openapi
 * /api/enrollments/{enrollmentId}/progress:
 *   put:
 *     tags: [Enrollments]
 *     summary: Update enrollment progress
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: enrollmentId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Progress updated
 */
router.put("/:enrollmentId/progress", h(enrollmentController.updateEnrollmentProgress));

export default router;
