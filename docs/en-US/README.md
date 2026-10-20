# onbas-api-rodalies

REST API with real-time and scheduled departures for Rodalies de Catalunya (Barcelona), built on GTFS and GTFS-Realtime feeds.

## Running locally

```bash
cp .env.example .env
bun install
docker compose up -d postgres redis
bun run dev
```

Or run the whole stack with Docker:

```bash
docker compose up -d --build
```

## Endpoints

| Endpoint | Description |
| --- | --- |
| `GET /api/departures?station=&limit=` | Upcoming departures for a station, including real-time delays and cancellations. |
| `GET /api/schedule?station=&date=&limit=` | Timetable of a station for a given day (defaults to today). |
| `GET /api/health` (also available at `/health`) | Service health (PostgreSQL and Redis). |

## API reference (Scalar)

The API is documented with an OpenAPI 3.1 specification and rendered with Scalar:

- Interactive reference: <http://localhost:3000/docs>
- Raw OpenAPI specification: <http://localhost:3000/openapi.json>

The specification lives in `src/docs/openapi.ts`; update it whenever an endpoint changes.
