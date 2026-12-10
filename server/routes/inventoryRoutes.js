import { Router } from 'express';
import { body } from 'express-validator';
import {
  getInventory,
  getInventoryTransactions,
  upsertInventoryItem,
  updateInventory,
  deleteInventoryItem
} from '../controllers/inventoryController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { ROLES, SUPPLY_ITEMS } from '../config/constants.js';

const router = Router();

router.get('/', protect, getInventory);
router.get(
  '/transactions',
  protect,
  authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER),
  getInventoryTransactions
);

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

router.delete(
  '/:id',
  protect,
  authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER),
  deleteInventoryItem
);

export default router;
