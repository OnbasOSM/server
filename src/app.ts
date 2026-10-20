import express from 'express';
import dotenv from 'dotenv';
import cron from 'node-cron';
import { GtfsStaticService } from './services/gtfsStaticService.js';
import { GtfsRealtimeService } from './services/gtfsRealtimeService.js';
import { departuresRouter } from './routes/departuresRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Endpoints API REST
app.use('/api', departuresRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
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