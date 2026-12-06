# SafeClick

SafeClick is a production-grade cybersecurity platform for scanning URLs, decoding QR codes, checking email breach exposure, and managing threat workflows with role-based access control, real-time alerts, and continuous watchlist monitoring.

## Highlights

- **Core security engines preserved**: URL lexical and live HTTP/SSL analysis, SSRF protection, QR decoding, and 3-tier email breach checking (HIBP -> XposedOrNot -> LeakCheck, with offline demo fallback when providers are unreachable).
- **8 interrelated MongoDB collections**: `User`, `RefreshToken`, `ScanRecord`, `ThreatIndicator`, `IncidentTicket`, `WatchlistMonitor`, `Notification`, `AuditLog` (plus legacy `Scan` model retained for backward compatibility).
- **3-tier RBAC**: `super_admin`, `analyst`, and `user` roles enforced on backend and frontend routes.
- **Real-time workflows**: Socket.io notifications for watchlist alerts and ticket updates.
- **Background worker**: Scheduled watchlist rescans with persisted notifications.
- **Modern frontend**: React + Vite + Tailwind CSS, Phosphor Icons, Chart.js analytics, responsive and accessible UI.

## Architecture

```mermaid
flowchart LR
  U[User Browser] -->|HTTPS| FE[React Vite Client]
  FE -->|REST /api/v1| API[Express API]
  FE <-->|Socket.io| RT[Realtime Gateway]
  API --> AUTH[Auth + RBAC + Refresh Rotation]
  API --> SCAN[Scan Engines]
  SCAN --> URL[URL Analyzer + SSL + Threat Intel]
  SCAN --> QR[QR Decoder]
  SCAN --> EMAIL[HIBP / XposedOrNot]
  API --> DB[(MongoDB)]
  WORKER[Watchlist Worker] --> SCAN
  WORKER --> DB
  WORKER --> RT
  RT --> DB
```

## Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ REFRESH_TOKEN : has
  USER ||--o{ SCAN_RECORD : creates
  USER ||--o{ THREAT_INDICATOR : creates
  USER ||--o{ INCIDENT_TICKET : reports
  USER ||--o{ INCIDENT_TICKET : assigned_as_analyst
  USER ||--o{ WATCHLIST_MONITOR : owns
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_LOG : acts
  SCAN_RECORD ||--o{ INCIDENT_TICKET : referenced_by
  THREAT_INDICATOR }o--o{ SCAN_RECORD : matched_in

  USER {
    ObjectId id
    string name
    string email
    string passwordHash
    string role
    boolean isActive
    date lastLogin
  }
  REFRESH_TOKEN {
    ObjectId id
    ObjectId user
    string tokenHash
    date expiresAt
    date revokedAt
    string replacedByToken
  }
  SCAN_RECORD {
    ObjectId id
    ObjectId user
    string type
    string target
    string verdict
    number riskScore
    object details
    ObjectId[] matchedIndicators
    date createdAt
  }
  THREAT_INDICATOR {
    ObjectId id
    string pattern
    string indicatorType
    string severity
    string description
    ObjectId createdBy
    boolean isActive
  }
  INCIDENT_TICKET {
    ObjectId id
    ObjectId scan
    ObjectId reportedBy
    ObjectId assignedAnalyst
    string category
    string status
    string analystNotes
    ObjectId[] watchers
  }
  WATCHLIST_MONITOR {
    ObjectId id
    ObjectId user
    string targetType
    string targetValue
    number intervalMinutes
    date lastCheckedAt
    string lastStatus
    boolean isActive
  }
  NOTIFICATION {
    ObjectId id
    ObjectId user
    string title
    string message
    string type
    boolean isRead
  }
  AUDIT_LOG {
    ObjectId id
    ObjectId actor
    string action
    string targetEntity
    object metadata
  }
```

## API Summary (`/api/v1`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/health`, `/api/v1/health` | Public | Health status (status, environment, uptime, timestamp, DB state) |
| POST | `/api/v1/auth/register` | Public | Register new user |
| POST | `/api/v1/auth/login` | Public | Login, returns access token + refresh cookie |
| POST | `/api/v1/auth/refresh` | Cookie | Refresh token rotation |
| POST | `/api/v1/auth/logout` | Auth | Revoke refresh token and clear cookie |
| GET | `/api/v1/auth/me` | Auth | Current user profile |
| POST | `/api/v1/scans/url` | Optional/Auth | Scan URL (SSRF-safe, threat indicators) |
| POST | `/api/v1/scans/qr` | Optional/Auth | Decode QR image and analyze URL payload |
| POST | `/api/v1/scans/email` | Optional/Auth | Email breach check (HIBP/XposedOrNot/LeakCheck + offline demo fallback) |
| POST | `/api/v1/scans/bulk` | Optional/Auth | Bulk URL scan (JSON/CSV) |
| GET | `/api/v1/scans` | Auth | Paginated/filtered scan history |
| GET | `/api/v1/scans/:id` | Auth | Scan details |
| DELETE | `/api/v1/scans/:id` | Owner/Admin | Delete scan |
| POST | `/api/v1/tickets` | Auth | Create incident ticket |
| GET | `/api/v1/tickets` | Auth | List tickets (own/all by role+scope) |
| PATCH | `/api/v1/tickets/:id` | Owner/Analyst/Admin | Update/resolve ticket |
| GET/POST/PATCH/DELETE | `/api/v1/watchlist` | Auth | Manage watchlist monitors |
| GET/POST/PATCH | `/api/v1/indicators` | Analyst/Admin | Manage threat indicators |
| DELETE | `/api/v1/indicators/:id` | Super Admin | Delete indicator |
| GET/PATCH | `/api/v1/notifications` | Auth | Notifications and read state |
| GET | `/api/v1/admin/stats` | Super Admin | System analytics |
| GET/PATCH/DELETE | `/api/v1/admin/users` | Super Admin | User management |
| GET | `/api/v1/admin/audit-logs` | Super Admin | Audit log visibility |

## Documentation

- `docs/TECHNICAL_REPORT.md` — technical report / submission summary.
- `docs/openapi.yaml` — OpenAPI 3.0 (Swagger) spec for core `/api/*` endpoints.
- `docs/SRS_AND_WIREFRAMES.md` — SRS (functional/non-functional requirements, roles) and low-fidelity wireframes.

## Live Production URL

- Production (Vercel): `https://safeclick-eta.vercel.app`
- Health check: `https://safeclick-eta.vercel.app/api/health`

## Local Setup

### Option A — Docker MongoDB + demo seed (recommended for presentation)

```bash
npm install
npm --prefix client install
cp .env.example .env
docker start safeclick-db   # or: docker run -d --name safeclick-db -p 27017:27017 mongo:7
npm run demo
```

App runs at: `http://localhost:5000`

### Option B — Zero-Docker local fallback (no local mongod required)

```bash
npm install
npm --prefix client install
cp .env.example .env
npm start
```

In non-production mode, if `MONGO_URI` is unavailable, SafeClick automatically falls back to an in-memory MongoDB (`mongodb-memory-server`) and seeds demo accounts/data when empty.

### Option C — Development mode

```bash
npm run dev                # backend
npm --prefix client run dev # frontend (Vite)
```

### Production build (local)

```bash
npm run build
npm start
```

## Demo Credentials

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@safeclick.io` | `Admin@1234` |
| Security Analyst | `analyst@safeclick.io` | `Analyst@1234` |
| Standard User | `user@safeclick.io` | `User@1234` |

## Automated Testing

```bash
npm test
```

- Test stack: **Jest + Supertest + mongodb-memory-server**.
- Coverage includes: `/api/health`, auth (register/login/refresh/profile), RBAC (`401/403`), URL scanner + SSRF blocking, QR scan endpoint validation/flow, email breach check (including offline demo fallback), ticket escalation/lifecycle, watchlist CRUD, scan pagination/filtering, and admin audit logs.
- Expected result: **all tests pass (20+).**

## Deployment Notes (Vercel)

- `vercel.json` routes `/api/*` to the Express serverless entry (`api/index.js`) and serves the Vite client (`client/dist`).
- Server exports the Express app for serverless use while keeping local `npm start` behavior.
- MongoDB connection is cached for serverless cold starts.
- Set environment variables in Vercel: `MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `NODE_ENV=production`, and optional provider keys.

## Security Notes

- Helmet, CORS allowlist (local + Vercel domains), rate limiting, input sanitization, and SSRF protections are enforced.
- Access tokens are short-lived JWTs; refresh tokens are rotated and stored as HTTP-only cookies.
- Audit logs capture security-relevant administrative and user actions.
- No secrets are committed; use `.env` locally and Vercel environment variables in production.
