import axios from "axios";
import GtfsRealtimeBindings, { transit_realtime } from 'gtfs-realtime-bindings';
import { redis } from "../config/redis";
import type { TripUpdateRT, StopTimeUpdateRT } from "../types/gtfsRt";

const GTFS_RT_URL = process.env.RENFE_GTFS_RT_URL || 'https://data.renfe.com/gtfs-rt/trip-updates.pb';
const TTL_SECONDS = 120;

export class GtfsRealtimeService {
    private static isRunning: boolean = false;

    static async fetchAndSyncRealtime(): Promise<void> {
        if (this.isRunning) {
            console.log('GTFS Realtime sync is already running. Skipping this run.');
            return;
        }

        this.isRunning = true;

        try {
            const response = await axios.get(GTFS_RT_URL, {
                responseType: 'arraybuffer',
                timeout: 10000, // 10 seconds timeout
                headers: {
                    'User-Agent': 'x341dev Rodalies API/1.0',
                    'Accept': 'application/x-protobuf'
                }
            });

            const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(response.data));

            let processedCount = 0;
            const pipeline = redis.pipeline();

            for (const entity of feed.entity) {
                if (!entity.tripUpdate || !entity.tripUpdate.trip) continue;

                const tripUpdate = entity.tripUpdate;
                const tripId = tripUpdate.trip.tripId;

                if (!tripId) continue;

                const scheduleRel = tripUpdate.trip.scheduleRelationship?.toString() || 'SCHEDULED';
                const stopTimeUpdatesMap: Record<string, StopTimeUpdateRT> = {};

                if (tripUpdate.stopTimeUpdate) {
                    for (const stu of tripUpdate.stopTimeUpdate) {
                        const stopId = stu.stopId;
                        if (!stopId) continue;

                        stopTimeUpdatesMap[stopId] = {
                            stopId,
                            stopSequence: stu.stopSequence ?? undefined,
                            arrivalDelay: stu.arrival?.delay ?? undefined,
                            departureDelay: stu.departure?.delay ?? undefined,
                            arrivalTime: stu.arrival?.time ? Number(stu.arrival.time) : undefined,
                            departureTime: stu.departure?.time ? Number(stu.departure.time) : undefined,
                            scheduleRelationship: stu.scheduleRelationship?.toString() || 'SCHEDULED'
                        };
                    }
                }

                const rtData: TripUpdateRT = {
                    tripId,
                    routeId: tripUpdate.trip.routeId ?? undefined,
                    scheduleRelationship: scheduleRel,
                    timestamp: Number(feed.header.timestamp) || Math.floor(Date.now() / 1000),
                    stopTimeUpdates: stopTimeUpdatesMap
                };


                const redisKey = `rt:trip:${tripId}`;
                pipeline.set(redisKey, JSON.stringify(rtData), 'EX', TTL_SECONDS);
                processedCount++;
            }

            await pipeline.exec();

            console.log(`GTFS Realtime sync completed. Processed ${processedCount} trip updates.`);
        } catch (error) {
            console.error('Error fetching or processing GTFS Realtime data:', error);
        } finally {
            this.isRunning = false;
        }
    }

    static startWorker(intervalMs: number = 30000): NodeJS.Timeout {
        console.log(`Starting GTFS Realtime worker with interval ${intervalMs / 1000} seconds`);
        
        this.fetchAndSyncRealtime().catch(() => {});

        return setInterval(() => {
            this.fetchAndSyncRealtime().catch(() => {});
        }, intervalMs);
    }

    static async getTripRealtimeData(tripId: string): Promise<TripUpdateRT | null> {
        const data = await redis.get(`rt:trip:${tripId}`);
        if (!data) return null;
        return JSON.parse(data) as TripUpdateRT;
    }
}