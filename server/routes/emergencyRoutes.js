import { Router } from 'express';
import { body } from 'express-validator';
import {
  createEmergency,
  getEmergencies,
  getEmergencyById,
  updateEmergencyStatus
} from '../controllers/emergencyController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import {
  EMERGENCY_CATEGORIES,
  EMERGENCY_STATUSES,
  LOCATION_SOURCES,
  ROLES,
  SEVERITIES,
  SUPPLY_ITEMS
} from '../config/constants.js';

const router = Router();

router.post(
  '/',
  protect,
  authorize(ROLES.CITIZEN, ROLES.ADMIN),
  [
    body('title').trim().notEmpty().withMessage('Emergency title is required'),
    body('description').trim().notEmpty().withMessage('Emergency description is required'),
    body('category').isIn(EMERGENCY_CATEGORIES).withMessage('Invalid emergency category'),
    body('severity').optional().isIn(SEVERITIES).withMessage('Invalid severity level'),
    body('locationName').trim().notEmpty().withMessage('Location is required'),
    body('locationSource').optional().isIn(LOCATION_SOURCES).withMessage('Invalid location source'),
    body('affectedPeople').isInt({ min: 1 }).withMessage('Affected people must be at least 1'),
    body('requiredSupplies').isArray({ min: 1 }).withMessage('At least one supply item is required'),
    body('requiredSupplies.*.item').isIn(SUPPLY_ITEMS).withMessage('Invalid supply item requested'),
    body('requiredSupplies.*.quantity').isInt({ min: 1 }).withMessage('Supply quantity must be >= 1'),
    body('contactInfo').trim().notEmpty().withMessage('Contact information is required')
  ],
  validateRequest,
  createEmergency
);

router.get('/', protect, getEmergencies);
router.get('/:id', protect, getEmergencyById);

router.patch(
  '/:id/status',
  protect,
  authorize(ROLES.ADMIN),
  [body('status').isIn(EMERGENCY_STATUSES).withMessage('Invalid emergency status')],
  validateRequest,
  updateEmergencyStatus
);

export default router;
