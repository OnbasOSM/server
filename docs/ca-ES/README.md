# onbas-api-rodalies

API REST amb sortides en temps real i horaris de Rodalies de Catalunya (Barcelona), basada en feeds GTFS i GTFS-Realtime.

## Execució en local

```bash
cp .env.example .env
bun install
docker compose up -d postgres redis
bun run dev
```

O executa tot l'stack amb Docker:

```bash
docker compose up -d --build
```

## Endpoints

| Endpoint | Descripció |
| --- | --- |
| `GET /api/departures?station=&limit=` | Properes sortides d'una estació, amb retards i cancel·lacions en temps real. |
| `GET /api/schedule?station=&date=&limit=` | Horari d'una estació per a un dia concret (per defecte, avui). |
| `GET /api/health` (també disponible a `/health`) | Estat del servei (PostgreSQL i Redis). |

## Referència de l'API (Scalar)

L'API està documentada amb una especificació OpenAPI 3.1 i es mostra amb Scalar:

- Referència interactiva: <http://localhost:3000/docs>
- Especificació OpenAPI en brut: <http://localhost:3000/openapi.json>

L'especificació és a `src/docs/openapi.ts`; actualitza-la cada vegada que canviï un endpoint.
