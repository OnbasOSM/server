import type { Request, Response } from 'express';
import { pool } from '../config/db.js';
import { redis } from '../config/redis.js';

export class HealthController {
  static async checkHealth(req: Request, res: Response) {
    let dbStatus = 'disconnected';
    let redisStatus = 'disconnected';

    try {
      await pool.query('SELECT 1');
      dbStatus = 'connected';
    } catch {
      dbStatus = 'error';
    }

    try {
      const pong = await redis.ping();
      if (pong === 'PONG') redisStatus = 'connected';
    } catch {
      redisStatus = 'error';
    }

    const isHealthy = dbStatus === 'connected' && redisStatus === 'connected';
    const now = new Date();
    const timeZone = 'Europe/Madrid';

    const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
    const currentTimeStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(now);

    return res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? 'ok' : 'degraded',
      timestamp_madrid: `${todayStr}T${currentTimeStr}`,
      services: {
        database: dbStatus,
        redis: redisStatus
      }
    });
  }
}