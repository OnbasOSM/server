const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Error' } }
  }
});

const stationParameter = {
  name: 'station',
  in: 'query',
  required: true,
  description: 'Station `stop_id` or (partial) station name.',
  schema: { type: 'string' },
  example: 'Barcelona Sants'
};

const healthResponse = (description: string) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Health' } }
  }
});

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Onbas API Rodalies',
    version: '1.0.0',
    description:
      'REST API with real-time and scheduled departures for Rodalies de Catalunya (Barcelona), built on GTFS and GTFS-Realtime feeds.'
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Departures', description: 'Upcoming departures merged with real-time delay data.' },
    { name: 'Schedule', description: 'Static timetable for a station on a given day.' },
    { name: 'Health', description: 'Service status.' }
  ],
  paths: {
    '/api/departures': {
      get: {
        tags: ['Departures'],
        summary: 'Get upcoming departures for a station',
        description:
          'Returns the next departures from the current Europe/Madrid time, enriched with GTFS-Realtime delay and cancellation data.',
        operationId: 'getDepartures',
        parameters: [
          stationParameter,
          {
            name: 'limit',
            in: 'query',
            description: 'Maximum number of departures to return.',
            schema: { type: 'integer', default: 20, maximum: 100 }
          }
        ],
        responses: {
          '200': {
            description: 'Upcoming departures (the list is empty when nothing matches).',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeparturesResponse' } }
            }
          },
          '400': errorResponse("Missing the 'station' query parameter."),
          '500': errorResponse('Internal server error.')
        }
      }
    },
    '/api/schedule': {
      get: {
        tags: ['Schedule'],
        summary: 'Get the timetable of a station',
        description: 'Returns the scheduled stops of a station for a given day (defaults to today in Europe/Madrid).',
        operationId: 'getSchedule',
        parameters: [
          stationParameter,
          {
            name: 'date',
            in: 'query',
            description: 'Service date. Defaults to today in Europe/Madrid.',
            schema: { type: 'string', format: 'date' },
            example: '2026-10-20'
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Maximum number of entries to return.',
            schema: { type: 'integer', default: 100, maximum: 500 }
          }
        ],
        responses: {
          '200': {
            description: 'Scheduled stops (the list is empty when nothing matches).',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ScheduleResponse' } }
            }
          },
          '400': errorResponse("Missing the 'station' query parameter."),
          '500': errorResponse('Internal server error.')
        }
      }
    },
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Check service health',
        description: 'Checks the PostgreSQL and Redis connections. Also available at `/health`.',
        operationId: 'getHealth',
        responses: {
          '200': healthResponse('All services are connected.'),
          '503': healthResponse('At least one service is unavailable.')
        }
      }
    }
  },
  components: {
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: { error: { type: 'string' } }
      },
      Departure: {
        type: 'object',
        required: ['trip_id', 'line', 'destination', 'delay_seconds', 'status'],
        properties: {
          trip_id: { type: 'string' },
          line: { type: 'string', example: 'R1' },
          destination: { type: 'string', example: 'Maçanet-Massanes' },
          scheduled_departure: { type: ['string', 'null'], description: 'GTFS time (HH:MM:SS).', example: '08:15:00' },
          estimated_departure: {
            type: ['string', 'null'],
            description: 'Scheduled time plus delay; null when the trip is canceled.',
            example: '08:17:30'
          },
          delay_seconds: { type: 'integer', example: 150 },
          status: { type: 'string', enum: ['SCHEDULED', 'ON_TIME', 'DELAYED', 'EARLY', 'CANCELED'] }
        }
      },
      DeparturesResponse: {
        type: 'object',
        required: ['query_time', 'departures_count', 'departures'],
        properties: {
          station: { type: 'string', description: 'Echoed query; only present when nothing matched.' },
          station_id: { type: 'string' },
          station_name: { type: 'string' },
          query_time: { type: 'string', description: 'Local Europe/Madrid time.', example: '2026-10-20T08:10:00' },
          departures_count: { type: 'integer' },
          departures: { type: 'array', items: { $ref: '#/components/schemas/Departure' } }
        }
      },
      ScheduleEntry: {
        type: 'object',
        required: ['trip_id', 'line', 'destination', 'stop_sequence'],
        properties: {
          trip_id: { type: 'string' },
          line: { type: 'string', example: 'R2' },
          destination: { type: 'string' },
          scheduled_arrival: { type: ['string', 'null'], example: '08:14:00' },
          scheduled_departure: { type: ['string', 'null'], example: '08:15:00' },
          stop_sequence: { type: 'integer' }
        }
      },
      ScheduleResponse: {
        type: 'object',
        required: ['date', 'schedule_count', 'schedules'],
        properties: {
          station: { type: 'string', description: 'Echoed query; only present when nothing matched.' },
          station_id: { type: 'string' },
          station_name: { type: 'string' },
          date: { type: 'string', format: 'date' },
          schedule_count: { type: 'integer' },
          schedules: { type: 'array', items: { $ref: '#/components/schemas/ScheduleEntry' } }
        }
      },
      Health: {
        type: 'object',
        required: ['status', 'timestamp_madrid', 'services'],
        properties: {
          status: { type: 'string', enum: ['ok', 'degraded'] },
          timestamp_madrid: { type: 'string', example: '2026-10-20T08:10:00' },
          services: {
            type: 'object',
            properties: {
              database: { type: 'string', enum: ['connected', 'disconnected', 'error'] },
              redis: { type: 'string', enum: ['connected', 'disconnected', 'error'] }
            }
          }
        }
      }
    }
  }
} as const;
