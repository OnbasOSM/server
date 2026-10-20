import { Router } from 'express';
import { DeparturesController } from '../controllers/departuresController.js';
import { ScheduleController } from '../controllers/scheduleController.js';
import { HealthController } from '../controllers/healthController.js';

const router = Router();

router.get('/departures', DeparturesController.getDeparturesByStation);

router.get('/schedule', ScheduleController.getScheduleByStation);

router.get('/health', HealthController.checkHealth);

export { router as apiRouter };