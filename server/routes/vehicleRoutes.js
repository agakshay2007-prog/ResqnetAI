import { Router } from 'express';
import { body } from 'express-validator';
import { createVehicle, getVehicles, updateVehicle } from '../controllers/vehicleController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { ROLES, VEHICLE_TYPES } from '../config/constants.js';

const router = Router();

router.post(
  '/',
  protect,
  authorize(ROLES.ADMIN),
  [
    body('vehicleId').trim().notEmpty().withMessage('Vehicle ID is required'),
    body('name').trim().notEmpty().withMessage('Vehicle name is required'),
    body('type').isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
    body('capacityUnits').isInt({ min: 1 }).withMessage('Capacity must be >= 1'),
    body('currentLocationName').trim().notEmpty().withMessage('Current location is required')
  ],
  validateRequest,
  createVehicle
);

router.get('/', protect, getVehicles);
router.patch('/:id', protect, authorize(ROLES.ADMIN), updateVehicle);

export default router;
