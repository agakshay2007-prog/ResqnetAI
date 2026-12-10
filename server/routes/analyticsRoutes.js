import { Router } from 'express';
import { getDashboardAnalytics } from '../controllers/analyticsController.js';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.get('/dashboard', protect, authorize(ROLES.ADMIN), getDashboardAnalytics);

export default router;
