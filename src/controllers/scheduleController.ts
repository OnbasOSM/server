import type { Request, Response } from 'express';
import { pool } from '../config/db.js';

function getMadridTimeComponents(date: Date = new Date()) {
  const timeZone = 'Europe/Madrid';
  const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(date);
  const dayOfWeek = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(date).toLowerCase();
  return { todayStr, dayOfWeek };
}

export class ScheduleController {
    
  static async getScheduleByStation(req: Request, res: Response) {
    try {
      const { station, date, limit = '100' } = req.query;

      if (!station || typeof station !== 'string') {
        return res.status(400).json({ 
          error: "Query parameter 'station' (stop_id or name) is required." 
        });
      }

      let targetDate = date && typeof date === 'string' ? date : undefined;
      let dayOfWeek: string;

      if (targetDate) {
        const parsedDate = new Date(`${targetDate}T12:00:00`);
        dayOfWeek = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', weekday: 'long' }).format(parsedDate).toLowerCase();
      } else {
        const components = getMadridTimeComponents(new Date());
        targetDate = components.todayStr;
        dayOfWeek = components.dayOfWeek;
      }

      const sqlQuery = `
        WITH active_services AS (
          SELECT service_id 
          FROM calendar 
          WHERE start_date <= $1 AND end_date >= $1 
            AND (
              ($2 = 'monday' AND monday = 1) OR
              ($2 = 'tuesday' AND tuesday = 1) OR
              ($2 = 'wednesday' AND wednesday = 1) OR
              ($2 = 'thursday' AND thursday = 1) OR
              ($2 = 'friday' AND friday = 1) OR
              ($2 = 'saturday' AND saturday = 1) OR
              ($2 = 'sunday' AND sunday = 1)
            )
          EXCEPT 
          SELECT service_id FROM calendar_dates WHERE date = $1 AND exception_type = 2
          UNION
          SELECT service_id FROM calendar_dates WHERE date = $1 AND exception_type = 1
        )
        SELECT 
          st.trip_id,
          st.stop_id,
          s.stop_name,
          st.arrival_time,
          st.departure_time,
          st.stop_sequence,
          COALESCE(
            NULLIF(TRIM(t.trip_headsign), ''),
            (
              SELECT s_last.stop_name
              FROM stop_times st_last
              JOIN stops s_last ON st_last.stop_id = s_last.stop_id
              WHERE st_last.trip_id = st.trip_id
              ORDER BY st_last.stop_sequence DESC
              LIMIT 1
            )
          ) AS destination,
          r.route_short_name AS line
        FROM stop_times st
        JOIN trips t ON st.trip_id = t.trip_id
        JOIN routes r ON t.route_id = r.route_id
        JOIN stops s ON st.stop_id = s.stop_id
        WHERE (st.stop_id = $3 OR st.stop_id LIKE $4 OR s.stop_name ILIKE $5)
          AND t.service_id IN (SELECT service_id FROM active_services)
        ORDER BY st.departure_time ASC
        LIMIT $6;
      `;

      const limitNum = Math.min(Number(limit) || 100, 500);
      const queryParams = [
        targetDate,
        dayOfWeek,
        station,
        `%${station}%`,
        `%${station}%`,
        limitNum
      ];

      const dbRes = await pool.query(sqlQuery, queryParams);

      if (dbRes.rows.length === 0) {
        return res.json({
          station,
          date: targetDate,
          schedule_count: 0,
          schedules: []
        });
      }

      const schedules = dbRes.rows.map((row) => ({
        trip_id: row.trip_id,
        line: row.line || 'Rodalies',
        destination: row.destination || 'Unknown',
        scheduled_arrival: row.arrival_time,
        scheduled_departure: row.departure_time,
        stop_sequence: row.stop_sequence
      }));

      return res.json({
        station_id: dbRes.rows[0].stop_id,
        station_name: dbRes.rows[0].stop_name,
        date: targetDate,
        schedule_count: schedules.length,
        schedules
      });

    } catch (error) {
      console.error('Error fetching station schedule:', error);
      return res.status(500).json({ error: 'Internal server error while fetching station schedule.' });
    }
  }
}