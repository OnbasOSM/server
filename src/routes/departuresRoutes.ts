import { Router } from 'express';
import { DeparturesController } from '../controllers/departuresController.js';

const router = Router();

router.get('/departures', DeparturesController.getDeparturesByStation);

export { router as departuresRouter };