# SafeClick — SRS and Wireframes

## 1. Software Requirements Specification (SRS)

### 1.1 Purpose
SafeClick is a web-based cybersecurity platform that helps users evaluate URL, QR, and email threats, monitor risky targets, and manage incident response workflows. The system provides role-based access for standard users, security analysts, and administrators.

### 1.2 Scope
The system includes:
- Public landing/home page and authentication (register/login).
- URL scanning with SSRF-safe analysis, lexical/HTTP/SSL signals, and threat-indicator matching.
- QR image decoding and safety analysis of decoded URL payloads.
- Email breach exposure checks using external providers with safe offline/demo fallback.
- Scan history with pagination/filtering.
- Watchlist monitoring (URL/email) with scheduled checks and notifications.
- Incident ticket creation and analyst/admin workflow management.
- Admin dashboard for users, scans, stats, and audit logs.

### 1.3 User Roles
| Role | Permissions |
|---|---|
| `user` | Register/login, run scans, view own scans, manage own watchlist, create/view own tickets, receive notifications. |
| `analyst` | All user permissions plus view/manage indicators, view all scans/tickets (operational scope), investigate/update/resolve tickets. |
| `super_admin` | All analyst permissions plus user management, audit log access, admin stats, indicator deletion, scan deletion/admin operations. |

### 1.4 Functional Requirements
- **FR-1 Authentication:** System shall allow registration, login, refresh-token rotation, logout, and profile retrieval.
- **FR-2 RBAC:** System shall enforce role-based access on frontend routes and backend API endpoints.
- **FR-3 URL Scan:** System shall accept a URL, validate it, block SSRF/private/local targets, analyze risk, and return verdict + risk score.
- **FR-4 QR Scan:** System shall accept an uploaded QR image, decode payload, analyze URL payloads, and return result.
- **FR-5 Email Breach Check:** System shall validate email input and return breach results from providers (HIBP/XposedOrNot/LeakCheck) with deterministic offline demo fallback when providers are unreachable.
- **FR-6 Bulk Scan:** System shall accept URL lists (JSON/CSV) and return per-URL results.
- **FR-7 Scan History:** System shall store scans and provide paginated/filterable history; users see own scans, privileged roles can view all.
- **FR-8 Watchlist:** System shall allow CRUD for URL/email watchlist items and periodic re-checks.
- **FR-9 Tickets:** System shall allow ticket creation from scans and status/notes/assignment workflow for analysts/admins.
- **FR-10 Notifications:** System shall store notifications and support mark-read/read-all; real-time events via Socket.io.
- **FR-11 Admin:** System shall provide admin stats, user management, scan oversight, and audit logs.
- **FR-12 Health:** System shall expose public `/api/health` with service/db status.

### 1.5 Non-Functional Requirements
- **NFR-1 Security:** JWT access + rotated refresh cookies, bcrypt password hashing, Helmet, CORS allowlist, rate limiting, input sanitization, SSRF protections.
- **NFR-2 Reliability:** Health endpoint for monitoring; DB connection handling for local/serverless; offline-safe demo fallbacks.
- **NFR-3 Performance:** Server-side pagination/filtering for scan/ticket/admin lists; bounded bulk scan size.
- **NFR-4 Usability:** Responsive UI, clear verdict/risk visuals, accessible labels/focus styles/alerts.
- **NFR-5 Maintainability:** Modular MVC-style backend (routes/controllers/models/utils), documented API and setup.
- **NFR-6 Testability:** Automated backend Jest+Supertest tests; frontend Vitest+Testing Library component tests.
- **NFR-7 Deployment:** Vercel-compatible full-stack deployment (`api/index.js`, `vercel.json`) and Render config.

### 1.6 External Interfaces
- **Frontend:** React + Vite SPA.
- **Backend:** Express REST API (`/api/v1/*`) + Socket.io.
- **Database:** MongoDB (Atlas/Local/memory fallback).
- **External services:** Have I Been Pwned, XposedOrNot, LeakCheck (optional; fallback supported).

---

## 2. Low-Fidelity Wireframes

### 2.1 Home (Public Landing)

```mermaid
flowchart TB
  A[Top Nav: Logo | Login | Get Started] --> B[Hero: Headline + CTA + Trust badges]
  B --> C[Live Threat Verdict Card / Demo Preview]
  C --> D[Feature Cards: URL Scan | QR Scan | Breach Check]
  D --> E[Stats / How It Works]
  E --> F[Footer]
```

```text
+----------------------------------------------------------------------------------+
| SafeClick logo                                   [Log in] [Get started]         |
+----------------------------------------------------------------------------------+
| Guard every click...                         +-------------------------------+   |
| [Start scanning] [Sign in]                   | LIVE THREAT VERDICT           |   |
| SSRF-hardened  TLS  Real-time                | URL: paypal-secure-login.tk   |   |
|                                              | Risk: 92  [MALICIOUS]         |   |
|                                              | Signals: ...                  |   |
|                                              +-------------------------------+   |
+----------------------------------------------------------------------------------+
| [URL Scan card]   [QR Scan card]   [Breach Check card]                           |
+----------------------------------------------------------------------------------+
| Stats / CTA / Footer                                                             |
+----------------------------------------------------------------------------------+
```

### 2.2 Dashboard (Authenticated)

```mermaid
flowchart TB
  N[Nav + Role badge + Notifications] --> S[Summary cards: scans/tickets/watchlist/risk]
  S --> C[Charts: verdict distribution / recent activity]
  C --> T[Recent scans table]
```

```text
+----------------------------------------------------------------------------------+
| Nav: Dashboard Scanner QR Breach Watchlist Tickets (Analyst/Admin)   [Bell][User]|
+----------------------------------------------------------------------------------+
| Welcome / Role                                                                   |
| [Total Scans] [Safe] [Threats] [Open Tickets] [Watchlist Active]                 |
+----------------------------------------------------------------------------------+
| [Verdict chart]                     | [Recent activity / trend]                  |
+----------------------------------------------------------------------------------+
| Recent Scans: target | type | verdict | score | date | action                    |
+----------------------------------------------------------------------------------+
```

### 2.3 URL Scanner

```mermaid
flowchart TB
  N[Nav] --> F[URL input + Scan button]
  F --> L[Loading scan bar]
  L --> R[Risk gauge + verdict + summary]
  R --> D[Details: SSL/redirects/indicators/reasons]
  D --> A[Actions: create ticket / rescan]
```

```text
+----------------------------------------------------------------------------------+
| URL Deep Inspection                                                              |
| [ https://example.com ........................................ ] [Scan URL]      |
| [Scanning bar]                                                                   |
+----------------------------------------------------------------------------------+
| [Risk Gauge 0-100]   Verdict: SUSPICIOUS   Score: 58                            |
| Summary: Suspicious TLD and phishing signals detected                            |
+----------------------------------------------------------------------------------+
| Reasons / Indicators / SSL / Redirect / DNS details                              |
| [Create Ticket] [Scan Another]                                                   |
+----------------------------------------------------------------------------------+
```

### 2.4 Tickets (User/Analyst Workflow)

```mermaid
flowchart TB
  N[Nav] --> H[Tickets header + filters]
  H --> L[Tickets list/table]
  L --> D[Ticket detail panel/modal: status, assignee, notes]
  D --> U[Update status / assign / resolve]
```

```text
+----------------------------------------------------------------------------------+
| Tickets                                                    [Filter] [Status]    |
+----------------------------------------------------------------------------------+
| ID/Title            Category     Status          Assignee        Updated         |
| Phishing URL...     phishing     investigating  analyst         ...              |
| Suspicious QR...    qr-threat    open           -               ...              |
+----------------------------------------------------------------------------------+
| Ticket Detail                                                                    |
| Description / Scan link / Analyst notes                                          |
| [Assign] [Set Investigating] [Resolve] [Reject]                                  |
+----------------------------------------------------------------------------------+
```

### 2.5 Admin Panel (Super Admin)

```mermaid
flowchart TB
  N[Nav + Admin role] --> K[Admin KPI cards]
  K --> M[User management table]
  M --> A[Audit logs / scan oversight]
```

```text
+----------------------------------------------------------------------------------+
| Admin Panel                                                                      |
| [Users] [Scans] [Tickets] [Watchlists] [Audit Logs]                             |
+----------------------------------------------------------------------------------+
| User Management                                                                  |
| Name / Email / Role / Active / Actions (change role, deactivate, delete)         |
+----------------------------------------------------------------------------------+
| Audit Logs                                                                       |
| Actor | Action | Target | Metadata | Timestamp                                   |
+----------------------------------------------------------------------------------+
```
