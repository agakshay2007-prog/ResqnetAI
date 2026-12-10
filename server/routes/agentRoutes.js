import { Router } from 'express';
import {
  coordinateEmergency,
  getAgentLogs,
  getAgentStatus,
  getRoadConditions,
  setRoadCondition
} from '../controllers/agentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.post('/coordinate/:emergencyId', protect, authorize(ROLES.ADMIN), coordinateEmergency);
router.get('/logs', protect, authorize(ROLES.ADMIN, ROLES.WAREHOUSE_MANAGER), getAgentLogs);
router.get('/status', protect, authorize(ROLES.ADMIN), getAgentStatus);
router.get('/road-conditions', protect, getRoadConditions);
router.patch('/road-conditions', protect, authorize(ROLES.ADMIN), setRoadCondition);

export default router;
