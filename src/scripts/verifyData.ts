// src/scripts/verifyData.ts
import { pool } from '../config/db.js';
import { redis } from '../config/redis.js';

async function verifyData() {
  console.log('🔍 STARTING DATA VERIFICATION...\n');

  try {
    // 1. Verificación Postgres
    const metaRes = await pool.query("SELECT value, updated_at FROM gtfs_metadata WHERE key = 'last_static_sync'");
    const countsRes = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM routes) AS routes,
        (SELECT COUNT(*) FROM stops) AS stops,
        (SELECT COUNT(*) FROM trips) AS trips,
        (SELECT COUNT(*) FROM stop_times) AS stop_times
    `);

    console.log('📊 --- POSTGRESQL (STATIC DATA) ---');
    console.log(`- Last synchronization: ${metaRes.rows[0]?.value || 'Never'} (${metaRes.rows[0]?.updated_at})`);
    console.log(`- Lines (routes):      ${countsRes.rows[0].routes}`);
    console.log(`- Stations (stops):   ${countsRes.rows[0].stops}`);
    console.log(`- Trips (trips):       ${countsRes.rows[0].trips}`);
    console.log(`- Schedules (stop_times):${countsRes.rows[0].stop_times}\n`);

    // 2. Verificación Redis
    const keys = await redis.keys('rt:trip:*');
    console.log('⚡ --- REDIS (STATIC DATA) ---');
    console.log(`- Trips in real-time active in memory: ${keys.length}`);

    if (keys.length > 0) {
      const sampleKey = keys[0]!;
      const sampleData = await redis.get(sampleKey);
      console.log(`\nExample of key [${sampleKey}]:`);
      console.log(JSON.stringify(JSON.parse(sampleData || '{}'), null, 2));
    }

    console.log('\n✅ VERIFICATION COMPLETED SUCCESSFULLY.');
  } catch (error) {
    console.error('❌ ERROR DURING VERIFICATION:', error);
  } finally {
    await pool.end();
    redis.disconnect();
  }
}

verifyData();