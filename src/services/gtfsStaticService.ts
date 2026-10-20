import axios from 'axios';
import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import csvParser from 'csv-parser';
import { pool } from '../config/db.js';

const TEMP_DIR = path.join(process.cwd(), 'tmp_gtfs');
const GTFS_URL = process.env.RENFE_GTFS_STATIC_URL || 'https://data.renfe.com/dataset/ff2f116a-c215-467f-94d3-05952e428213/resource/c4a9388f-1a94-436f-870d-f286b24d77cb/download/gtfs.zip';

const RODALIES_PREFIXES = [
  'R1', 'R2', 'R2N', 'R2S', 'R3', 'R4', 'R7', 'R8',
  'R11', 'R12', 'R13', 'R14', 'R15', 'R16', 'R17',
  'RG1', 'RT1', 'RT2', 'RL1', 'RL2', 'RL3', 'RL4'
];

const cleanStr = (val?: string): string => {
  if (!val) return '';
  return val.replace(/^\uFEFF/, '').trim();
};

const sanitizeRow = (row: Record<string, string>): Record<string, string> => {
  const cleanRow: Record<string, string> = {};
  for (const key of Object.keys(row)) {
    cleanRow[cleanStr(key)] = cleanStr(row[key]);
  }
  return cleanRow;
};

export class GtfsStaticService {

  static async checkAndSyncOnStartup(): Promise<void> {
    console.log('🔍 Comprobando estado de datos estáticos GTFS...');
    try {
      const res = await pool.query(
        "SELECT value FROM gtfs_metadata WHERE key = 'last_static_sync'"
      );

      const todayStr = new Date().toISOString().split('T')[0]!;
      const lastSync = res.rows[0]?.value;

      if (lastSync === todayStr) {
        console.log(`✅ Los datos GTFS estáticos ya están actualizados a fecha de hoy (${todayStr}).`);
        return;
      }

      console.log(`⚠️ Datos desactualizados o inexistentes (Última sync: ${lastSync || 'ninguna'}). Iniciando sincronización...`);
      await this.runSync(todayStr);

    } catch (error) {
      console.error('❌ Error durante la comprobación/sincronización de arranque:', error);
    }
  }

  static async runSync(todayStr: string): Promise<void> {
    console.time('⏱️ Tiempo total de sincronización GTFS');

    try {
      if (fs.existsSync(TEMP_DIR)) fs.rmSync(TEMP_DIR, { recursive: true, force: true });
      fs.mkdirSync(TEMP_DIR, { recursive: true });

      console.log('⬇️ Descargando GTFS Static desde Renfe...');
      const zipPath = path.join(TEMP_DIR, 'gtfs.zip');
      const response = await axios({
        url: GTFS_URL,
        method: 'GET',
        responseType: 'arraybuffer'
      });

      fs.writeFileSync(zipPath, response.data);

      console.log('📦 Descomprimiendo archivos GTFS...');
      const zip = new AdmZip(zipPath);
      zip.extractAllTo(TEMP_DIR, true);

      const validRouteIds = await this.getFilteredRouteIds();
      console.log(`📌 Líneas (Routes) de Rodalies validadas: ${validRouteIds.size}`);

      const { validTripIds, validServiceIds } = await this.getFilteredTrips(validRouteIds);
      console.log(`🚆 Viajes (Trips) filtrados: ${validTripIds.size}`);

      const validStopIds = await this.getFilteredStops(validTripIds);
      console.log(`🚏 Estaciones (Stops) filtradas: ${validStopIds.size}`);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        console.log('🧹 Limpiando tablas estáticas anteriores...');
        await client.query('TRUNCATE stop_times, trips, calendar_dates, calendar, stops, routes CASCADE');

        console.log('💾 Insertando routes, stops, calendar y calendar_dates...');
        await this.importRoutes(client, validRouteIds);
        await this.importStops(client, validStopIds);
        await this.importCalendar(client, validServiceIds);
        await this.importCalendarDates(client, validServiceIds);

        console.log('💾 Insertando trips...');
        await this.importTrips(client, validTripIds);

        console.log('💾 Insertando stop_times (este proceso puede demorarse unos segundos)...');
        await this.importStopTimes(client, validTripIds);

        await client.query(
          `INSERT INTO gtfs_metadata (key, value, updated_at) 
           VALUES ('last_static_sync', $1, NOW()) 
           ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
          [todayStr]
        );

        await client.query('COMMIT');
        console.log('✅ Base de datos actualizada con éxito.');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

    } catch (error) {
      console.error('❌ Error en el proceso de sincronización:', error);
      throw error;
    } finally {
      if (fs.existsSync(TEMP_DIR)) {
        fs.rmSync(TEMP_DIR, { recursive: true, force: true });
      }
      console.timeEnd('⏱️ Tiempo total de sincronización GTFS');
    }
  }

  private static async getFilteredRouteIds(): Promise<Set<string>> {
    const validRoutes = new Set<string>();
    const filePath = path.join(TEMP_DIR, 'routes.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      const shortName = row.route_short_name || '';
      const longName = row.route_long_name || '';
      const routeId = row.route_id || '';

      const isRodalies = RODALIES_PREFIXES.some(prefix => 
        shortName.toUpperCase().startsWith(prefix) || 
        longName.toUpperCase().includes(prefix) || 
        routeId.toUpperCase().startsWith(prefix)
      );

      if (isRodalies && routeId) {
        validRoutes.add(routeId);
      }
    }

    return validRoutes;
  }

  private static async getFilteredTrips(validRouteIds: Set<string>) {
    const validTripIds = new Set<string>();
    const validServiceIds = new Set<string>();
    const filePath = path.join(TEMP_DIR, 'trips.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.route_id && validRouteIds.has(row.route_id)) {
        if (row.trip_id) validTripIds.add(row.trip_id);
        if (row.service_id) validServiceIds.add(row.service_id);
      }
    }

    return { validTripIds, validServiceIds };
  }

  private static async getFilteredStops(validTripIds: Set<string>): Promise<Set<string>> {
    const validStopIds = new Set<string>();
    const filePath = path.join(TEMP_DIR, 'stop_times.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.trip_id && validTripIds.has(row.trip_id)) {
        if (row.stop_id) validStopIds.add(row.stop_id);
      }
    }

    return validStopIds;
  }

  private static async importRoutes(client: any, validRouteIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'routes.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());
    const rows: any[] = [];

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.route_id && validRouteIds.has(row.route_id)) {
        rows.push([row.route_id, row.agency_id || null, row.route_short_name || null, row.route_long_name || null, Number(row.route_type) || 2]);
      }
    }

    for (const r of rows) {
      await client.query(
        'INSERT INTO routes (route_id, agency_id, route_short_name, route_long_name, route_type) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
        r
      );
    }
  }

  private static async importStops(client: any, validStopIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'stops.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());
    const rows: any[] = [];

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.stop_id && validStopIds.has(row.stop_id)) {
        rows.push([row.stop_id, row.stop_name || 'Desconocida', row.stop_lat ? Number(row.stop_lat) : null, row.stop_lon ? Number(row.stop_lon) : null]);
      }
    }

    for (const r of rows) {
      await client.query(
        'INSERT INTO stops (stop_id, stop_name, stop_lat, stop_lon) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        r
      );
    }
  }

  private static async importCalendar(client: any, validServiceIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'calendar.txt');
    if (!fs.existsSync(filePath)) return;

    const parser = fs.createReadStream(filePath).pipe(csvParser());
    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.service_id && validServiceIds.has(row.service_id) && row.start_date && row.end_date) {
        const startDate = `${row.start_date.slice(0,4)}-${row.start_date.slice(4,6)}-${row.start_date.slice(6,8)}`;
        const endDate = `${row.end_date.slice(0,4)}-${row.end_date.slice(4,6)}-${row.end_date.slice(6,8)}`;
        await client.query(
          `INSERT INTO calendar (service_id, monday, tuesday, wednesday, thursday, friday, saturday, sunday, start_date, end_date) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
          [row.service_id, Number(row.monday), Number(row.tuesday), Number(row.wednesday), Number(row.thursday), Number(row.friday), Number(row.saturday), Number(row.sunday), startDate, endDate]
        );
      }
    }
  }

  private static async importCalendarDates(client: any, validServiceIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'calendar_dates.txt');
    if (!fs.existsSync(filePath)) return;

    const parser = fs.createReadStream(filePath).pipe(csvParser());
    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.service_id && validServiceIds.has(row.service_id) && row.date) {
        const date = `${row.date.slice(0,4)}-${row.date.slice(4,6)}-${row.date.slice(6,8)}`;
        await client.query(
          'INSERT INTO calendar_dates (service_id, date, exception_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [row.service_id, date, Number(row.exception_type)]
        );
      }
    }
  }

  private static async importTrips(client: any, validTripIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'trips.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());
    const BATCH_SIZE = 1000;
    let batch: any[] = [];

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.trip_id && validTripIds.has(row.trip_id)) {
        batch.push(row);
        if (batch.length >= BATCH_SIZE) {
          await this.insertTripBatch(client, batch);
          batch = [];
        }
      }
    }
    if (batch.length > 0) {
      await this.insertTripBatch(client, batch);
    }
  }

  private static async insertTripBatch(client: any, batch: any[]) {
    const values: any[] = [];
    const placeholders = batch.map((row, idx) => {
      const base = idx * 5;
      values.push(row.trip_id, row.route_id, row.service_id, row.trip_headsign || null, Number(row.direction_id) || 0);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
    }).join(',');

    await client.query(
      `INSERT INTO trips (trip_id, route_id, service_id, trip_headsign, direction_id) VALUES ${placeholders} ON CONFLICT DO NOTHING`,
      values
    );
  }

  private static async importStopTimes(client: any, validTripIds: Set<string>) {
    const filePath = path.join(TEMP_DIR, 'stop_times.txt');
    const parser = fs.createReadStream(filePath).pipe(csvParser());
    const BATCH_SIZE = 1000;
    let batch: any[] = [];

    for await (const rawRow of parser) {
      const row = sanitizeRow(rawRow);
      if (row.trip_id && validTripIds.has(row.trip_id)) {
        const arrival = this.formatTime(row.arrival_time ?? '');
        const departure = this.formatTime(row.departure_time ?? '');

        batch.push({ ...row, arrival_time: arrival, departure_time: departure });
        if (batch.length >= BATCH_SIZE) {
          await this.insertStopTimeBatch(client, batch);
          batch = [];
        }
      }
    }
    if (batch.length > 0) {
      await this.insertStopTimeBatch(client, batch);
    }
  }

  private static async insertStopTimeBatch(client: any, batch: any[]) {
    const values: any[] = [];
    const placeholders = batch.map((row, idx) => {
      const base = idx * 5;
      values.push(row.trip_id, row.arrival_time, row.departure_time, row.stop_id, Number(row.stop_sequence) || 0);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
    }).join(',');

    await client.query(
      `INSERT INTO stop_times (trip_id, arrival_time, departure_time, stop_id, stop_sequence) VALUES ${placeholders} ON CONFLICT DO NOTHING`,
      values
    );
  }

  private static formatTime(timeStr: string): string {
    if (!timeStr) return '00:00:00';
    const parts = timeStr.split(':');
    let hours = parseInt(parts[0]!, 10);
    if (hours >= 24) hours = hours % 24;
    return `${hours.toString().padStart(2, '0')}:${parts[1]}:${parts[2]}`;
  }
}