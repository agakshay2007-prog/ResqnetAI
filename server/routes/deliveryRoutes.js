import { Router } from 'express';
import { body } from 'express-validator';
import {
  getDeliveries,
  getDeliveryById,
  updateDeliveryStatus
} from '../controllers/deliveryController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { DELIVERY_STATUSES, ROLES } from '../config/constants.js';

const router = Router();

router.get('/', protect, getDeliveries);
router.get('/:id', protect, getDeliveryById);

router.patch(
  '/:id/status',
  protect,
  authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER),
  [body('status').isIn(DELIVERY_STATUSES).withMessage('Invalid delivery status')],
  validateRequest,
  updateDeliveryStatus
);

export default router;
