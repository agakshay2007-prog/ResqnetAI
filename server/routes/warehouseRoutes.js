import { Router } from 'express';
import { body } from 'express-validator';
import {
  createWarehouse,
  getWarehouses,
  getNearbyWarehouses,
  updateWarehouse
} from '../controllers/warehouseController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.post(
  '/',
  protect,
  authorize(ROLES.ADMIN),
  [
    body('name').trim().notEmpty().withMessage('Warehouse name is required'),
    body('code').trim().notEmpty().withMessage('Warehouse code is required'),
    body('locationName').trim().notEmpty().withMessage('Location is required')
  ],
  validateRequest,
  createWarehouse
);

router.get('/', protect, getWarehouses);
router.get('/nearby', protect, getNearbyWarehouses);
router.patch('/:id', protect, authorize(ROLES.ADMIN), updateWarehouse);

export default router;
