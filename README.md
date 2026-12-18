# Onbas · Server

Backend d'[Onbas](https://github.com/OnbasOSM): processa les peticions de l'app i retorna les dades del transport públic de l'Àrea Metropolitana de Barcelona en temps real, a partir dels feeds oberts GTFS i GTFS-Realtime dels operadors.

**Documentació:** [Català](docs/ca-ES/README.md) · [Español](docs/es-ES/README.md) · [English (UK)](docs/en-GB/README.md) · [English (US)](docs/en-US/README.md)

> 🚧 **En desenvolupament.** De moment només hi ha Rodalies; la resta d'operadors arribaran com a mòduls nous.

## Operadors

| Operador | Estat |
| --- | --- |
| Rodalies de Catalunya (Renfe) | ✅ Disponible |
| Metro i Bus (TMB) | 🕒 Pendent |
| FGC | 🕒 Pendent |
| Tram (TRAM) | 🕒 Pendent |
| Bus interurbà (AMB) | 🕒 Pendent |

## Tecnologies

- [Bun](https://bun.sh) + [Express](https://expressjs.com) amb TypeScript
- [PostgreSQL](https://www.postgresql.org) per a les dades estàtiques (GTFS)
- [Redis](https://redis.io) com a memòria cau del temps real (GTFS-Realtime)
- Documentació de l'API amb OpenAPI 3.1 i [Scalar](https://scalar.com)

## Autoallotjament amb Docker

La manera més senzilla de tenir el teu propi servidor:

```bash
git clone https://github.com/OnbasOSM/server.git
cd server
cp .env.example .env   # canvia com a mínim DB_PASSWORD
docker compose up -d --build
```

Això aixeca PostgreSQL, Redis i l'API a <http://localhost:3000>. En arrencar, el servidor descarrega el GTFS estàtic si no en té o si està desactualitzat, i després el sincronitza cada dia a les 04:00.

## Desenvolupament en local

```bash
cp .env.example .env
bun install
docker compose up -d postgres redis
bun run dev
```

### Scripts

| Ordre | Què fa |
| --- | --- |
| `bun run dev` | Arrenca el servidor en mode desenvolupament (es recarrega en desar) |
| `bun run build` | Compila TypeScript a `dist/` |
| `bun run start` | Executa la versió compilada |
| `bun run sync-static` | Força la sincronització del GTFS estàtic |
| `bun run verify-data` | Comprova que les dades de la base de dades són correctes |

## Variables d'entorn

| Variable | Descripció | Per defecte (Docker) |
| --- | --- | --- |
| `PORT` | Port de l'API | `3000` |
| `DB_HOST` / `DB_PORT` | Servidor de PostgreSQL | `postgres` / `5432` |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | Credencials de PostgreSQL | `onbas_admin` / `onbas_password` / `rodalies_db` |
| `REDIS_HOST` / `REDIS_PORT` | Servidor de Redis | `redis` / `6379` |
| `RENFE_GTFS_STATIC_URL` | URL del GTFS estàtic de Renfe | Feed oficial de Renfe |
| `RENFE_GTFS_RT_URL` | URL del GTFS-Realtime de Renfe | Feed oficial de Renfe |
| `TZ` | Zona horària | `Europe/Madrid` |

> ⚠️ Si exposes el servidor a internet, canvia la contrasenya per defecte de PostgreSQL i no publiquis els ports `5432` i `6379`.

## Endpoints

| Endpoint | Descripció |
| --- | --- |
| `GET /api/departures?station=&limit=` | Properes sortides d'una estació, amb retards i cancel·lacions en temps real |
| `GET /api/schedule?station=&date=&limit=` | Horari d'una estació per a un dia concret (per defecte, avui) |
| `GET /api/health` (també `/health`) | Estat del servei (PostgreSQL i Redis) |

### Referència de l'API

- Referència interactiva (Scalar): <http://localhost:3000/docs>
- Especificació OpenAPI: <http://localhost:3000/openapi.json>

L'especificació és a `src/docs/openapi.ts`; actualitza-la cada vegada que canviï un endpoint.

## Contribuir

Llegeix la [guia de contribució](https://github.com/OnbasOSM/.github/blob/main/CONTRIBUTING.md) i el [Codi de Conducta](https://github.com/OnbasOSM/.github/blob/main/CODE_OF_CONDUCT.md). Per a problemes de seguretat, segueix la [política de seguretat](https://github.com/OnbasOSM/.github/blob/main/SECURITY.md).

## Llicència

[AGPL-3.0](LICENSE). Si modifiques aquest servidor i l'ofereixes com a servei, has de publicar-ne el codi font.

Dades: Renfe (dades obertes de Rodalies de Catalunya).
