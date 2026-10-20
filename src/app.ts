import express from 'express';
import dotenv from 'dotenv';
import cron from 'node-cron';
import { GtfsStaticService } from './services/gtfsStaticService.js';
import { GtfsRealtimeService } from './services/gtfsRealtimeService.js';
import { apiRouter } from './routes/apiRoutes.js';
import { apiReference } from '@scalar/express-api-reference';
import { openApiDocument } from './docs/openapi.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/openapi.json', (_req, res) => {
  res.json(openApiDocument);
});
app.get('/docs', apiReference({ url: '/openapi.json', pageTitle: 'Onbas API Rodalies' }));

app.use('/api', apiRouter);
app.get('/health', (req, res, next) => {
  req.url = '/api/health';
  apiRouter(req, res, next);
});

app.listen(PORT, async () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);

  const todayStr: string = new Date().toISOString().split('T')[0]!;
  await GtfsStaticService.checkAndSyncOnStartup().catch((err) => {
    console.error('❌ Error en el check estático de inicio:', err);
  });

  cron.schedule('0 4 * * *', async () => {
    console.log('⏰ [04:00 AM] Iniciando sincronización diaria de datos estáticos GTFS...');
    const syncDate: string = new Date().toISOString().split('T')[0]!;
    await GtfsStaticService.runSync(syncDate).catch((err) => {
      console.error('❌ Error en el cron de las 04:00 AM:', err);
    });
  }, {
    timezone: "Europe/Madrid"
  });

  GtfsRealtimeService.startWorker(30000);
});