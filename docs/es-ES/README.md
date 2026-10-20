# onbas-api-rodalies

API REST con salidas en tiempo real y horarios de Rodalies de Catalunya (Barcelona), basada en feeds GTFS y GTFS-Realtime.

## Ejecución en local

```bash
cp .env.example .env
bun install
docker compose up -d postgres redis
bun run dev
```

O ejecuta todo el stack con Docker:

```bash
docker compose up -d --build
```

## Endpoints

| Endpoint | Descripción |
| --- | --- |
| `GET /api/departures?station=&limit=` | Próximas salidas de una estación, con retrasos y cancelaciones en tiempo real. |
| `GET /api/schedule?station=&date=&limit=` | Horario de una estación para un día concreto (por defecto, hoy). |
| `GET /api/health` (también disponible en `/health`) | Estado del servicio (PostgreSQL y Redis). |

## Referencia de la API (Scalar)

La API está documentada con una especificación OpenAPI 3.1 y se muestra con Scalar:

- Referencia interactiva: <http://localhost:3000/docs>
- Especificación OpenAPI en bruto: <http://localhost:3000/openapi.json>

La especificación está en `src/docs/openapi.ts`; actualízala cada vez que cambie un endpoint.
