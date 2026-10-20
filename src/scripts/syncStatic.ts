import { GtfsStaticService } from '../services/gtfsStaticService.js';
import { pool } from '../config/db.js';

async function main() {
  console.log('🚀 Starting static GTFS data synchronization...');
  const todayStr = new Date().toISOString().split('T')[0]!;
  
  try {
    await GtfsStaticService.runSync(todayStr);
    console.log('✨ Static GTFS data synchronization completed successfully.');
  } catch (error) {
    console.error('❌ Critical error in static GTFS data synchronization:', error);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

main();