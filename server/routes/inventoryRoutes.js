import { Router } from 'express';
import { body } from 'express-validator';
import {
  getInventory,
  upsertInventoryItem,
  updateInventory
} from '../controllers/inventoryController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { ROLES, SUPPLY_ITEMS } from '../config/constants.js';

const router = Router();

router.get('/', protect, getInventory);

router.post(
  '/',
  protect,
  authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER),
  [
    body('warehouse').notEmpty().withMessage('Warehouse ID is required'),
    body('itemName').isIn(SUPPLY_ITEMS).withMessage('Invalid supply item'),
    body('quantity').isInt({ min: 0 }).withMessage('Quantity must be >= 0')
  ],
  validateRequest,
  upsertInventoryItem
);

router.patch(
  '/:id',
  protect,
  authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER),
  updateInventory
);

export default router;
