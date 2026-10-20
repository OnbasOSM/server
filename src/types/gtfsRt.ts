export interface StopTimeUpdateRT {
    stopId: string;
    stopSequence?: number;
    arrivalDelay?: number;
    departureDelay?: number;
    arrivalTime?: number;
    departureTime?: number;
    scheduleRelationship?: string;
}

export interface TripUpdateRT {
    tripId: string;
    routeId?: string;
    scheduleRelationship: string;
    timestamp: number;
    stopTimeUpdates: Record<string, StopTimeUpdateRT>;
}