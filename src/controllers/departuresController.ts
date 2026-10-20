import type { Request, Response } from 'express';
import { pool } from '../config/db.js';
import { GtfsRealtimeService } from '../services/gtfsRealtimeService.js';

function getMadridTimeComponents(date: Date = new Date()) {
  const timeZone = 'Europe/Madrid';

  const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(date);

  const currentTimeStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date);

  const [h, m] = currentTimeStr.split(':');
  const currentMinuteStr = `${h}:${m}:00`;

  const dayOfWeek = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(date).toLowerCase();

  return { todayStr, currentTimeStr, currentMinuteStr, dayOfWeek };
}

export class DeparturesController {

  static async getDeparturesByStation(req: Request, res: Response) {
    try {
      const { station, limit = '20' } = req.query;

      if (!station || typeof station !== 'string') {
        return res.status(400).json({ error: "Query parameter 'station' (stop_id or name) is required." });
      }

      const now = new Date();
      const { todayStr, currentTimeStr, currentMinuteStr, dayOfWeek } = getMadridTimeComponents(now);
      const formattedLocalTime = `${todayStr}T${currentTimeStr}`;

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
          AND st.departure_time >= $6
        ORDER BY st.departure_time ASC
        LIMIT $7;
      `;

      const limitNum = Math.min(Number(limit) || 20, 100);
      const queryParams = [
        todayStr,
        dayOfWeek,
        station,
        `%${station}%`,
        `%${station}%`,
        currentMinuteStr,
        limitNum
      ];

      const dbRes = await pool.query(sqlQuery, queryParams);

      if (dbRes.rows.length === 0) {
        return res.json({
          station,
          query_time: formattedLocalTime,
          departures_count: 0,
          departures: []
        });
      }

      const departures = await Promise.all(
        dbRes.rows.map(async (row) => {
          const tripId = row.trip_id;
          const stopId = row.stop_id;
          const scheduledDeparture = row.departure_time;

          const rtData = await GtfsRealtimeService.getTripRealtimeData(tripId);

          let status = 'SCHEDULED';
          let delaySeconds = 0;
          let estimatedDeparture: string | null = scheduledDeparture;

          if (rtData) {
            if (rtData.scheduleRelationship === 'CANCELED' || rtData.scheduleRelationship === '3') {
              status = 'CANCELED';
              estimatedDeparture = null;
            } else {
              const stopUpdate = rtData.stopTimeUpdates[stopId];
              if (stopUpdate) {
                delaySeconds = stopUpdate.departureDelay ?? stopUpdate.arrivalDelay ?? 0;
                
                if (delaySeconds > 60) {
                  status = 'DELAYED';
                } else if (delaySeconds < -60) {
                  status = 'EARLY';
                } else {
                  status = 'ON_TIME';
                }

                if (scheduledDeparture) {
                  estimatedDeparture = addSecondsToTime(scheduledDeparture, delaySeconds);
                }
              }
            }
          }

          return {
            trip_id: tripId,
            line: row.line || 'Rodalies',
            destination: row.destination || 'Unknown',
            scheduled_departure: scheduledDeparture,
            estimated_departure: estimatedDeparture,
            delay_seconds: delaySeconds,
            status
          };
        })
      );

      return res.json({
        station_id: dbRes.rows[0].stop_id,
        station_name: dbRes.rows[0].stop_name,
        query_time: formattedLocalTime,
        departures_count: departures.length,
        departures
      });

    } catch (error) {
      console.error('Error fetching station departures:', error);
      return res.status(500).json({ error: 'Internal server error while fetching station departures.' });
    }
  }
}

function addSecondsToTime(timeStr: string, secondsToAdd: number): string {
  const parts = timeStr.split(':').map(Number);
  const h = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  const s = parts[2] ?? 0;

  let totalSeconds = h * 3600 + m * 60 + s + secondsToAdd;

  if (totalSeconds < 0) totalSeconds += 24 * 3600;
  totalSeconds = totalSeconds % (24 * 3600);

  const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
  const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, '0');

  return `${hours}:${minutes}:${seconds}`;
}