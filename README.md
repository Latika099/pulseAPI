# PulseAPI

PulseAPI is an Express and MongoDB endpoint-monitoring service with a responsive React dashboard.
## Key Features

- Real-time API health monitoring
- Automated health checks every 60 seconds
- Manual health checks
- Endpoint management
- Response-time and uptime tracking
- Interactive performance charts
- Search and status filtering
- Secure URL validation and SSRF protection
- Persistent monitoring history using MongoDB

## Technology Stack

- Frontend: React.js, Vite, Recharts
- Backend: Node.js, Express.js
- Database: MongoDB Atlas, Mongoose
- Testing: Node.js Test Runner
- Development Tools: CodeZero, VS Code, Git, GitHub

## Architecture

```mermaid
flowchart LR
  Browser[React dashboard] -->|same-origin /api| Express[Express API]
  Vite[Vite dev proxy] --> Express
  Express --> Models[Mongoose models]
  Models --> Mongo[(MongoDB)]
  Scheduler[60-second scheduler or manual check] --> Guard[Public URL and redirect guard]
  Guard -->|HTTP or HTTPS| Target[Monitored public endpoint]
  Guard --> Models
```

The browser reads endpoint records and monitoring history from Express. The scheduler and manual-check route share one health-check runner; it records results and updates each endpoint's latest status, response time, and all-history uptime percentage.

## Requirements

- Node.js 18 or newer
- A MongoDB instance

## Setup

Copy `.env.example` to `.env`, then set `MONGODB_URI` to your MongoDB connection string. The defaults use a local database named `pulseapi`.

Install dependencies:

```sh
npm install
```

Start the backend in one terminal:

```sh
npm start
```

Start the Vite dashboard in another terminal:

```sh
npm run dev:frontend
```

Open `http://localhost:5173`. Vite proxies `/api` and `/health` requests to the backend at `http://127.0.0.1:3000`, so the browser uses the real API without a separate CORS configuration. The backend's `npm run dev` script restarts the server when source files change. Configure `PORT`, `CHECK_INTERVAL_MS` (default 60000), and `REQUEST_TIMEOUT_MS` (default 10000) in `.env` as needed.

Build and preview the static dashboard with:

```sh
npm run build:frontend
npm run preview:frontend
```

The production assets are written to `frontend/dist`. In production, serve that directory with SPA fallback and configure the web server or hosting platform to proxy `/api` to the PulseAPI backend.

## Dashboard

The dashboard loads endpoint records and monitoring history from the backend. It refreshes those records every 30 seconds and displays live recorded status, endpoint count, operational and failed counts, average latest response time, uptime, recent history, and a Recharts response-time chart. Search and status filters operate on the endpoint records returned by the API. The chart uses real monitoring-history response times; when there is no history, the dashboard shows an empty state.

Use **Add endpoint** to register an HTTP or HTTPS URL, the pencil action to rename it, and the trash action to delete it. **Run health check** sends `POST /api/monitoring/check` to check all enabled endpoints immediately. The automatic monitor still checks enabled endpoints at its configured interval.

## API

All responses use JSON except a successful endpoint deletion, which returns `204 No Content`. Invalid request fields, URLs, IDs, and pagination values return `400`; missing endpoint records return `404`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Process health response |
| POST | `/api/endpoints` | Register an endpoint |
| GET | `/api/endpoints` | List endpoints (`page`, `limit`; default 1 and 20, maximum limit 100) |
| GET | `/api/endpoints/:id` | Get one endpoint |
| PATCH | `/api/endpoints/:id` | Update `name`, `url`, or `enabled` |
| DELETE | `/api/endpoints/:id` | Delete an endpoint |
| POST | `/api/monitoring/check` | Immediately check all enabled endpoints and return cycle counts |
| GET | `/api/monitoring/history` | Read check history, optionally filtered by `endpointId` and `status=up|down`, with `page` and `limit` |

Create an endpoint with:

```sh
curl -X POST http://localhost:3000/api/endpoints \
  -H "Content-Type: application/json" \
  -d '{"name":"Example site","url":"https://example.com"}'
```

Endpoint list and history responses have a `data` array and pagination metadata. Use an endpoint ID to request filtered history, for example `/api/monitoring/history?endpointId=ID&limit=10`.

## Monitoring behavior

Enabled endpoints are checked once when the service starts and then every `CHECK_INTERVAL_MS` milliseconds. A check makes an HTTP GET request and records its timestamp, result, response status code, response time, and any error. Successful 2xx responses are `up`; other HTTP responses, timeouts, and request failures are `down`. Endpoint documents expose the most recent result and uptime percentage, calculated as successful checks divided by all recorded checks for that endpoint.

The service stores endpoint definitions and check history in MongoDB. Deleting an endpoint does not delete its existing history records.

## Security behavior

Endpoint URLs must use HTTP or HTTPS and cannot contain URL credentials. Literal private, loopback, link-local, reserved, and non-global addresses are rejected. Before each check, the monitor resolves hostnames, rejects the whole DNS result if any address is unsafe, and connects to one of the approved resolved addresses so DNS cannot change between validation and connection. Redirects are followed manually, each destination receives the same validation, and no more than five redirects are followed. DNS lookup and each HTTP request have a timeout. Network error details are reduced to safe generic messages in stored history and server logs.

The monitor is intended for public Internet endpoints. It does not provide private-network monitoring. There is no authentication, authorization, tenant isolation, or rate limiting; do not expose this API or dashboard to untrusted users without placing it behind an authenticated access layer.

## Tests and build

Run the automated backend, security, and frontend API contract tests with:

```sh
npm test
```

Build the production frontend with:

```sh
npm run build:frontend
```

The automated suite uses fake model data and in-process route/response contracts; it does not open network sockets, connect to MongoDB Atlas, or read `.env`. The frontend API contract tests check the shared route map and backend endpoint validator. Database-backed CRUD and monitoring workflows require a configured MongoDB instance for manual verification.

## Known limitations

- Endpoint and monitoring-history APIs are unauthenticated. Protect them before public deployment.
- Checks are made from the PulseAPI host. Public endpoints that only resolve to private or reserved IP ranges are deliberately blocked.
- Uptime is calculated across every stored check. History has no retention or cleanup policy, so the history collection grows over time.
- The dashboard refreshes every 30 seconds and requests the latest 100 monitoring-history entries; it displays the eight most recent entries in the activity panel.
- The reported npm audit findings remain unresolved. The user reported two critical findings, but the npm audit endpoint could not be reached during this review, so the affected packages and compatible fixes could not be confirmed. `npm audit fix` also failed at the registry audit request. No clean audit result is claimed.
## Testing Results

- Automated tests: 22 passed, 0 failed
- Frontend production build: Successful
- MongoDB Atlas connection: Verified
- API registration and manual monitoring: Verified
- Successful and failed HTTP responses: Verified
- Response-time and uptime tracking: Verified

## CodeZero Usage

See [CODE0_USAGE.md](./CODE0_USAGE.md) for CodeZero
contributions, implementation activities and verification results.
### Code0 Development Activities

| Activity | Code0 Contribution | Independent Verification |
|---|---|---|
| Backend architecture | Designed the Express APIs, Mongoose models and monitoring service | Started the backend and verified MongoDB Atlas connectivity |
| API development | Implemented endpoint management, health checks and uptime tracking | Registered public APIs and verified successful and failed responses |
| Frontend development | Developed the React dashboard, charts and backend integration | Built and launched the frontend and verified displayed monitoring data |
| Security and testing | Implemented URL validation, SSRF protection and automated tests | Independently executed npm test; all 22 tests passed |

Code0 accelerated development and debugging, while I independently
verified application behavior, API monitoring results, database
connectivity and automated test outcomes.

For detailed contributions, see [CODE0_USAGE.md](./CODE0_USAGE.md).
## Application Screenshots
<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/580e98e4-6986-43ee-9651-3e7e1337e0ca" />
<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/eb278ab3-5ed3-4184-a50a-6e29c17b8e28" />

