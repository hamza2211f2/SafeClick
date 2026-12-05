# SafeClick — Technical Report / Submission Summary

## 1. Project Overview
SafeClick is a full-stack cybersecurity platform for URL threat scanning, QR payload inspection, email breach checking, watchlist monitoring, incident ticketing, and role-based administration. It is built as a production-style MERN-adjacent web application (React + Express + MongoDB) with real-time Socket.io alerts.

**Live production URL:** `https://<your-vercel-deployment>.vercel.app` (replace with final Vercel URL)  
**Health endpoint:** `/api/health` (public, no auth)

## 2. System Architecture

```mermaid
flowchart LR
  U[User Browser] --> FE[React + Vite Client]
  FE -->|REST /api/v1| API[Express API / Vercel Serverless]
  FE <-->|Socket.io local/full server| RT[Realtime Events]
  API --> MW[Helmet/CORS/RateLimit/Sanitize/Auth/RBAC]
  MW --> CTRL[Controllers]
  CTRL --> ENG[Scan Engines]
  ENG --> URL[URL Analyzer + SSRF + TLS + Threat Indicators]
  ENG --> QR[QR Decode + URL Analyzer]
  ENG --> EMAIL[HIBP -> XposedOrNot -> LeakCheck -> OfflineDemoIntel fallback]
  CTRL --> DB[(MongoDB Atlas / Local / In-Memory fallback)]
  WORKER[Watchlist Worker] --> ENG
  WORKER --> DB
  WORKER --> RT
```

## 3. Technology Stack
- **Frontend:** React 19, Vite, Tailwind CSS, React Router, Axios, Chart.js, socket.io-client.
- **Backend:** Node.js, Express 5, Socket.io, Multer, Jimp, jsQR, Axios.
- **Database:** MongoDB + Mongoose (Atlas in production; local/in-memory fallback in non-production).
- **Security:** JWT access/refresh rotation, bcrypt, Helmet, CORS allowlist, rate limiting, sanitization, SSRF protections.
- **Testing:** Jest, Supertest, mongodb-memory-server.
- **Deployment:** Vercel (static client + serverless API), Render config also included.

## 4. MongoDB Collections (8 Core)

| Collection | Purpose | Key Relationships |
|---|---|---|
| `User` | Accounts, roles, active status | Owns scans/tickets/watchlists/notifications |
| `RefreshToken` | Rotated refresh token hashes | Belongs to User |
| `ScanRecord` | URL/QR/Email scan results | Belongs to User; referenced by IncidentTicket; matches ThreatIndicators |
| `ThreatIndicator` | Local malicious domains/keywords/TLDs/IPs | Created by analyst/admin; matched during URL scans |
| `IncidentTicket` | Escalated incidents and workflow | References ScanRecord, reportedBy User, assignedAnalyst User |
| `WatchlistMonitor` | Scheduled URL/email monitoring targets | Belongs to User; worker creates scan records/alerts |
| `Notification` | In-app real-time/user notifications | Belongs to User |
| `AuditLog` | Security/admin/user action trail | Actor User + target metadata |

## 5. ERD (Mermaid)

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
    ObjectId _id
    string name
    string email
    string passwordHash
    enum role
    boolean isActive
  }
  REFRESH_TOKEN {
    ObjectId _id
    ObjectId user
    string tokenHash
    date expiresAt
    date revokedAt
  }
  SCAN_RECORD {
    ObjectId _id
    ObjectId user
    enum type
    string target
    enum verdict
    number riskScore
    object details
    ObjectId[] matchedIndicators
  }
  THREAT_INDICATOR {
    ObjectId _id
    string pattern
    enum indicatorType
    enum severity
    boolean isActive
    ObjectId createdBy
  }
  INCIDENT_TICKET {
    ObjectId _id
    ObjectId scan
    ObjectId reportedBy
    ObjectId assignedAnalyst
    string category
    enum status
    string analystNotes
  }
  WATCHLIST_MONITOR {
    ObjectId _id
    ObjectId user
    enum targetType
    string targetValue
    number intervalMinutes
    string lastVerdict
  }
  NOTIFICATION {
    ObjectId _id
    ObjectId user
    string title
    string message
    boolean isRead
  }
  AUDIT_LOG {
    ObjectId _id
    ObjectId actor
    string action
    string targetEntity
    string targetId
  }
```

## 6. RBAC Matrix

| Capability | User | Analyst | Super Admin |
|---|---:|---:|---:|
| Register/Login/Profile | Yes | Yes | Yes |
| URL/QR/Email/Bulk scan | Yes | Yes | Yes |
| Own scan history | Yes | Yes | Yes |
| Watchlist CRUD | Yes | Yes | Yes |
| Create own tickets | Yes | Yes | Yes |
| View/manage all tickets (`scope=all`) | No | Yes | Yes |
| Manage threat indicators (view/create/update) | No | Yes | Yes |
| Delete threat indicators | No | No | Yes |
| Admin global scan history | No | Yes | Yes |
| Admin stats/users/audit logs | No | No | Yes |

## 7. Security / OWASP / SSRF Controls
- **Auth:** bcrypt password hashes; JWT access tokens; refresh-token rotation with HTTP-only cookie.
- **Access control:** backend `protect` + `authorizeRoles(...)` + object-level ownership checks.
- **SSRF protection:** URL scanner rejects embedded credentials, non-80/443 ports, localhost/internal domains, private/link-local/loopback IP literals and DNS-resolved private IPs; redirects are revalidated.
- **Input hardening:** request sanitization, validation, upload MIME/size limits.
- **Transport/API hardening:** Helmet, CORS allowlist, rate limiting, centralized error handler.
- **Resilience:** email breach lookup uses HIBP -> XposedOrNot -> LeakCheck; offline/network-only provider failures fall back to deterministic `OfflineDemoIntel` for demo continuity.

## 8. API Verification (Key Endpoints)
- `GET /api/health` — public health check (status, environment, uptime, timestamp, db).
- `GET /api/v1/health` — public v1 health check.
- `POST /api/v1/auth/register|login|refresh|logout` — auth lifecycle.
- `GET /api/v1/auth/me`, `PUT /api/v1/auth/profile` — profile.
- `POST /api/v1/scans/url|qr|email|bulk`, `GET /api/v1/scans` — scan workflows.
- `POST/GET/PATCH /api/v1/tickets` — incident lifecycle.
- `GET/POST/PATCH/DELETE /api/v1/watchlist` — watchlist.
- `GET/POST/PATCH/DELETE /api/v1/indicators` — threat intel (RBAC).
- `GET /api/v1/admin/*` — admin/analyst privileged operations.

## 9. Live Demo Walkthrough (5 Minutes)
1. Login as `user@safeclick.io / User@1234`.
2. Run URL scan: safe URL, phishing URL, and SSRF test (`http://127.0.0.1/admin`) to show block.
3. Run QR scan (image upload) and email breach check (offline demo email like `breach-test@example.com`).
4. Escalate result to Incident Ticket.
5. Login as `analyst@safeclick.io / Analyst@1234` and move ticket to Investigating/Resolved.
6. Login as `admin@safeclick.io / Admin@1234` to show Global Scan History, User/Role Management, Audit Logs.

## 10. Local Run Commands
```bash
npm install
npm --prefix client install
cp .env.example .env
docker start safeclick-db   # optional
npm run demo                # or npm start (zero-Docker fallback)
npm test                    # automated tests
```
