# Layered SPA — Svelte Membership Management Platform

**Project type: Web Application**

Offline-first, tenant-aware membership management SPA built with Svelte 5, strict four-layer
architecture, and zero internet dependency. The entire system starts with one command and runs
fully inside containers. There are no local runtimes, no environment files, and no external
services required.

---

## Quick Start

```bash
docker-compose up
```

Two services start automatically:

| Service   | Port | Description |
|-----------|------|-------------|
| **proxy** | [localhost:8080](http://localhost:8080) | Nginx static proxy — recommended entry point; SPA fallback routing, asset caching, gzip |
| **app**   | [localhost:4173](http://localhost:4173) | Vite preview server (SPA assets, alternative access) |

Open **http://localhost:8080** in any browser. No other commands, environment files, or
external services are needed.

To stop:

```bash
docker-compose down
```

> **Docker is the only supported execution path.**
> There is no local setup procedure. Do not run `npm install` or `npm run` locally.

---

## Demo Credentials

| Username    | Password   | Role                | Tenant   | Scope                        |
|-------------|------------|---------------------|----------|------------------------------|
| `admin`     | `admin123` | Administrator       | tenant-a | Tenant-wide                  |
| `frontdesk` | `desk123`  | Front Desk Staff    | tenant-a | loc-main                     |
| `coach`     | `coach123` | Coach               | tenant-a | loc-main / team-swim (read)  |
| `auditor`   | `audit123` | Auditor             | tenant-a | Tenant-wide (read-only)      |
| `admin_b`   | `admin123` | Administrator       | tenant-b | Tenant-wide                  |
| `desk_b`    | `desk123`  | Front Desk Staff    | tenant-b | loc-west                     |

---

## Security Model

### At-Rest Encryption

Sensitive member fields (`dob`, `storedValue`, `idNumber`) are encrypted at rest in IndexedDB
using AES-256-GCM with a PBKDF2-derived key (600 000 iterations, per-installation salt and
passphrase generated at runtime on first use). The passphrase and salt live in localStorage;
the derived key lives in sessionStorage for the session only. Raw key material is never exported
or surfaced by any UI or API endpoint.

`idNumber` is always rendered in masked `****last4` format for all roles, including
Administrator, preventing incidental exposure in standard view. The unmasked value remains
solely in IndexedDB storage, encrypted at rest.

### Role-Based Access Control

| Role             | Permissions summary                                                             |
|------------------|---------------------------------------------------------------------------------|
| Administrator    | Full access — all mutations, risk override, compliance, settings                |
| Front Desk Staff | Member read/write, document write/share, coupon issue/redeem, check-ins         |
| Coach            | Read-only — members, events, certifications, analytics (no mutations)           |
| Auditor          | Read-only — members, documents, analytics, audit log; no mutations              |

All mutating service methods enforce role and scope checks before execution. Every
authorization denial is recorded as an `auth:denied` entry in the immutable audit log,
including read paths where a specific resource is requested and denied.

### Session Isolation

Sign-out clears the session, the derived encryption key, and all sessionStorage. Per-tenant
data filtering prevents cross-tenant leakage at every query boundary. Upload sessions are
namespaced as `upload_sessions:<tenantId>`. Audit log access is strictly filtered to the
authenticated session's tenant.

---

## Verification Procedure

After `docker-compose up`, open **http://localhost:8080** and walk through each capability:

### 1. Login and Role Restrictions

1. Sign in as `admin` / `admin123`. Dashboard shows all six tenant-a members, full
   permission tags, and session scope (tenant-a, loc-main).
2. Sign out. Sign in as `coach` / `coach123`. Dashboard shows only scoped members
   (loc-main + team-swim). Attempt to edit a member — no Edit button appears.
3. Sign out. Sign in as `auditor` / `audit123`. Navigate to Members — visible but no
   write controls. Navigate to Analytics — metrics visible. Navigate to Compliance —
   Audit Log shows entries.

### 2. Coupon Risk Override

1. Sign in as `admin`. Go to Members, click **Jane Smith** (mbr-002).
2. Observe the "Chargeback Risk" risk banner.
3. In Coupons, click **Redeem** on her active coupon. A Risk Override modal appears.
   Click **Confirm Override** — coupon is redeemed. Only Administrators can confirm.
4. Repeat signed in as `frontdesk` — modal blocks the action.

### 3. Document Upload, Resume, Versioning

1. Sign in as `admin`. Go to Documents. Click **Upload**, select any file.
2. Progress bar fills to 100%. Document appears at `v1`.
3. Upload the same file again — version increments to `v2` (auto-versioning).
4. Click **Preview** — PDF/PNG/JPG/TXT/CSV open inline. Unsupported types show a
   "use download" message.
5. If upload is interrupted, resuming skips already-confirmed chunks.

### 4. Watermark and Share Link Expiry

1. Click **Download** on any document row. Flash shows the watermark string:
   `ID:<memberId-or-userId> | <ISO-timestamp>`.
2. Click **Share**. Flash shows token, expiration (24 h), and max opens (10).
   After 10 opens or 24 h the link is invalidated.

### 5. Reporting and Export

1. Sign in as `admin`. Go to Analytics.
2. Attendance tab shows KPI cards and breakdown tables by class and by member.
3. Click **CSV** or **Excel** — file downloads immediately via browser Blob API
   (no server round-trip). CSV is plain text; Excel is XML Spreadsheet 2003 format.

### 6. Quality Alerts and Auto-Degradation

1. On Analytics, switch to **Data Quality**. View composite score and component bars.
2. If a threshold is breached, an AlertBanner appears with a degradation notice:
   "Non-essential previews and report ranges auto-degraded to 90 days."
3. Click **Acknowledge** — degradation clears and the report range reverts to 365 days.

### 7. Encryption and Field Masking

1. Go to Compliance, **Encryption** tab. Encrypt a value; paste IV + ciphertext into
   Decrypt to recover the original. Uses AES-256-GCM via the Web Crypto API.
2. **Config** tab — Sensitive Fields section shows DOB masked as `**/**/YYYY` and
   stored value as `$*.**`. `idNumber` is shown as `****last4` for all roles.

### 8. Backup, Restore, and Compatibility

1. Go to Compliance, **Backup** tab. Click **Create Backup** — AES-256-GCM encrypted
   JSON blob appears.
2. Copy the JSON. Go to Settings → **Clear All Storage** (admin + confirmation) to wipe.
3. Sign in again, go to Compliance → Backup, paste JSON → **Restore**. All state
   recovered (same passphrase = same derived key).
4. Restoring with a different session key returns a decryption error.

### 9. Operations Center

1. Sign in as `admin`. Go to Operations.
2. **Events tab**: Select "Morning Swim". View seed check-ins. The swim-standard field
   template shows lane, equipment, and pool-temp fields.
3. Click **Check In** — status computed by 10-min late / 15-min missed rules.
   Duplicate check-ins for the same member + event are blocked.
4. **Certifications tab**: Approve the pending step on cert-001 — status changes to
   "completed" and a trace log entry is appended.
5. Auditor cannot check in, mark missed, or approve/reject (read-only enforcement).

### 10. Authorization Hardening

1. Sign in as `auditor`. Attempt any mutation — all denied with error messages.
2. Sign in as `coach`. Attempt to mark a member as missed or reject a cert step —
   denied (requires ops:checkin / ops:cert-approve).
3. Settings → Clear All Storage requires `settings:manage` (admin only) + confirmation.
4. All authorization denials are recorded in the audit log.

---

## Running Tests

The test suite runs entirely inside Docker via a dedicated test container.
**There is no local execution path.**

```bash
./run_tests.sh                # unit + API + component suites (full run)
./run_tests.sh unit           # domain-rules + persistence-adapters only
./run_tests.sh api            # application-service contracts + HTTP virtual layer
./run_tests.sh component      # Svelte component rendering + DOM interaction tests
```

### Test Suites

| Suite              | Scope                                                                                      | Coverage gates                         |
|--------------------|--------------------------------------------------------------------------------------------|----------------------------------------|
| **unit_tests**     | Domain rules, persistence adapters, seed loader, mock-server transport helpers             | 90% stmts / 88% funcs / 90% branches  |
| **api_tests**      | Application-service contracts; real-TCP HTTP contract layer with deep schema assertions    | 90% across all four metrics            |
| **component_tests**| All 13 SPA route pages + shared components — DOM assertions, role-gated elements          | Informational (no hard gate)           |

Coverage reports are generated in `coverage/unit/`, `coverage/api/`, and `coverage/component/`
as interactive `index.html`, machine-readable `coverage-summary.json`, and `lcov.info`.

CI exits non-zero on any suite failure or coverage-gate breach.

---

## Architecture

```
src/layers/
  domain-rules/           Pure functions — no I/O, no framework imports
    auth.js               Roles, permissions, scope enforcement, sessions
    member.js             Member entity, tier rules, risk detection
    coupon.js             Fixed values ($5/$10/$20), one-time lock, expiration
    document.js           Chunking, preview types, watermarks, share links
    operations.js         Check-in rules, cert workflows, notifications
    analytics.js          Attendance metrics, quality scoring, CSV builder
    leaderboard.js        Configurable member leaderboard ranking
    compliance.js         Config validation, masking, audit entries, backup rules
    tenant.js             Tenant entity, filtering
    validators.js         Input validation (tenant ID, email, plan)

  application-services/   Orchestration — calls domain-rules + persistence-adapters
    auth-service.js       Sign-in/out, PBKDF2 key derivation, authorize(), sessions
    member-service.js     CRUD with at-rest encryption, tier changes, risk controls
    coupon-service.js     Issue/redeem with expiration validation and risk controls
    document-service.js   Resumable chunked upload, scope-aware access, share links
    operations-service.js Auth-gated events, check-ins, certifications
    analytics-service.js  Metrics, quality scoring, leaderboard, CSV/Excel export
    business-config-service.js  Rate plans, tax/fee table, signed hot-update
    compliance-service.js Auth-gated config/encryption/audit/backup
    tenant-service.js     Auth-gated tenant CRUD
    settings-service.js   Auth-gated storage introspection + confirmed destructive wipe

  persistence-adapters/   Browser API isolation — never imported by UI
    local-storage-adapter.js   localStorage with lspa_ key-prefix isolation
    indexeddb-adapter.js       IndexedDB for entities, audit log, documents + shares
    crypto-adapter.js          PBKDF2 key derivation + AES-256-GCM encrypt/decrypt
    audit-log-adapter.js       Immutable append-only audit log (IndexedDB, tenant-indexed)
    export-adapter.js          Blob/FileSaver CSV + Excel XML export
    seed-loader.js             Vite build-time imports of seed data

  ui/                     Svelte 5 components — imports only from application-services
    router.js             Hash-based SPA router (no dependencies)
    components/           NavRail, Layout, MemberDrawer, RiskOverrideModal, …
    pages/                Dashboard, Members, Documents, Operations, Analytics,
                          Compliance, Tenants, Keys, Settings, BusinessConfig,
                          ShareLink, Login, NotFound
```

**Project classification: Pure Frontend SPA — no backend server.**
All data lives in IndexedDB / localStorage inside the browser. There is no REST API server,
no database process, and no network calls to external services.

**Real-TCP HTTP contract layer** — `api_tests/mock-server.js` starts a genuine Node.js
`http.createServer()` server on a random loopback port inside the vitest process. Because the
server shares the same `globalThis` as the test runner (same fake-indexeddb, same jsdom
localStorage), every `fetch()` call in `http-layer.test.js` crosses a real TCP boundary while
reading and writing the exact same state as the application. This gives observable
METHOD + PATH + schema assertions without a separate database process.

**Deep-payload validation** — every GET response is asserted against a typed schema validator
(e.g. `assertMemberSchema`, `assertCheckinSchema`, `assertAttendanceSchema`). Every mutation
that produces a resource (coupon issue, check-in, points adjustment) is followed by a re-fetch
or inline schema check to prove that state was actually written, not just acknowledged.

**100% SPA route coverage** — `component_tests/` covers all 13 route-level Svelte pages:
Dashboard, Members, Documents, Operations, Analytics, Compliance, Settings, Tenants,
BusinessConfig, Keys, ShareLink, Login, and NotFound. Every test uses
`@testing-library/svelte` DOM assertions against `document.body.innerHTML`, verifying
rendered content, permission-based element visibility, and loading/error states.

**Layer rule**: each layer may only import from the layer(s) below it.
UI → application-services → domain-rules / persistence-adapters. Domain-rules import nothing.

---

## Seed Data

All seed data lives in `seed/` and is bundled at build time via Vite imports. No runtime
network requests are made.

| File                   | Contents                                                              |
|------------------------|-----------------------------------------------------------------------|
| `tenants.json`         | 3 tenants (Acme, Globex, Initech)                                     |
| `users.json`           | 6 users across 2 tenants, 4 roles                                     |
| `members.json`         | 8 members with varied tiers, points, risk flags, idNumbers            |
| `coupons.json`         | 4 coupons ($5/$10/$20) with mixed redeemed/active states              |
| `events.json`          | 4 events across 2 tenants with field template refs                    |
| `checkins.json`        | 5 check-in records (on-time, late, missed)                            |
| `certifications.json`  | 2 certs with locationId/teamId, multi-step approvals and trace logs   |
| `field-templates.json` | Configurable event field schemas                                      |
| `config.json`          | Versioned signed app config (thresholds, limits, weights)             |
| `business-config.json` | Rate plans, payment methods, tax/fee table                            |
| `signing-keys/`        | Per-tenant and per-channel local signing keys                         |

---

## Container Configuration

All configuration is embedded in source files and Dockerfiles. There are no `.env` files,
no external API calls, no absolute paths, and no CDN or network dependencies.

| Config                    | Location              |
|---------------------------|-----------------------|
| Vite build                | `vite.config.js`      |
| Svelte preprocessor       | `svelte.config.js`    |
| Nginx SPA fallback        | `nginx/nginx.conf`    |
| Multi-stage Docker build  | `Dockerfile`          |
| Test container            | `Dockerfile.test`     |
| Service ports (4173/8080) | `docker-compose.yml`  |
| App config / thresholds   | `seed/config.json`    |

---

## Project Structure

```
.
├── docker-compose.yml          # app:4173 + proxy:8080
├── Dockerfile                  # Multi-stage: build → Vite preview → Nginx proxy
├── Dockerfile.test             # Isolated test runner container
├── run_tests.sh                # One-click test execution in Docker
├── package.json                # Dependencies and npm scripts
├── vite.config.js              # Vite + Svelte plugin
├── svelte.config.js            # Svelte 5 preprocessor
├── vitest.config.unit.js       # Unit test config (90% coverage gates)
├── vitest.config.api.js        # API test config (90% coverage gates)
├── vitest.config.component.js  # Component test config (Svelte + DOM)
├── index.html                  # SPA entry point
├── nginx/nginx.conf            # Production proxy config
├── public/sw.js                # Service worker (offline caching)
├── seed/                       # Build-time bundled seed data
├── src/
│   ├── main.js                 # Entry point + SW registration
│   ├── App.svelte              # Root: login gate + router
│   └── layers/                 # 4-layer architecture (48 source files)
├── unit_tests/                 # Domain rules + persistence adapter tests
├── api_tests/                  # Application-service contracts + HTTP virtual layer
├── component_tests/            # Svelte component + DOM rendering tests
└── ui_tests/                   # Route guards, component security, session isolation
```

---

## Acceptance Verification Checklist

| Requirement | Status | Evidence |
|---|---|---|
| At-rest encryption (PBKDF2 + AES-256-GCM) for sensitive fields | Done | `crypto-adapter.js` deriveKey(); `member-service.js` encrypt/decryptSensitiveFields |
| `idNumber` universally masked `****last4` for ALL roles | Done | `applyMaskingPolicy` always masks `idNumber`; MemberDrawer view-mode shows masked value |
| Raw key material never exposed in UI | Done | Per-installation passphrase at runtime; never returned by API |
| Authorization on all mutating methods | Done | All mutations in all services gated with role + scope check |
| Auth-denial logging on ALL `authorize()` denial paths | Done | Every `!auth.allowed` branch emits `auth:denied` to audit log (reads + mutations) |
| Destructive storage wipe requires admin + confirmation | Done | `settings-service.js` clearAllStorage(confirmed) |
| Document scope filtering (location/team) | Done | `createDocumentMeta` includes locationId/teamId; `authorizeDoc` checks scope |
| Coupon expiration validation (strict MM/DD/YYYY) | Done | `validateExpiration` with month/day range + future-date check |
| Resumable uploads with session tracking | Done | `upload_sessions:<tenantId>` in IDB; chunk-level resume; `getUploadSessions()` |
| Session isolation on sign-out | Done | `signOut` clears session + crypto key + sessionStorage |
| Audit logging for auth denials | Done | `auth:denied` entries with action, userId, tenantId, and detail |
| Sign-in/sign-out audit entries | Done | `auth:sign-in` and `auth:sign-out` logged |
| Read-only roles truly read-only E2E | Done | E2E test: Auditor blocked on all mutations |
| Cross-tenant document isolation | Done | E2E test: tenant-a docs invisible to tenant-b user |
| Coach review-only (no check-in / cert-approve) | Done | `ops:checkin` and `ops:cert-approve` removed from Coach permissions |
| OLA gap closed in performCheckIn / markMissed | Done | Target member tenant + scope validated inside both mutation functions |
| Per-tenant localStorage key namespacing | Done | `degrade_ack:<tenantId>` and `leaderboard_settings:<tenantId>` |
| Share-link unauthenticated access | Done | `resolveShareLink(token)` — no session; token is sole authorization |
| Business config read auth | Done | All 7 read functions require `compliance:manage` |
| Backup audit log restoration | Done | `restoreBackup` restores `data.auditLog` via idempotent `appendEntry` |
| Backup cross-tenant sanitization | Done | `sanitizeEntityForBackup()` — explicit allowlist; foreign-tenantId objects excluded |
| Upload session tenant isolation | Done | Sessions keyed as `upload_sessions:<tenantId>` |
| Configurable leaderboard | Done | `leaderboard.js`; Analytics UI Leaderboard tab |
| Business Configuration page | Done | `BusinessConfig.svelte` + `/business-config` route (compliance:manage) |
| Frontend component tests (Svelte + DOM) | Done | `component_tests/` — all 13 route pages + NavRail, App, MemberDrawer |
| 100% SPA route coverage in component_tests | Done | Tenants, BusinessConfig, Keys, ShareLink added; every page has DOM-level assertions |
| Seed-loader adapter unit coverage | Done | `unit_tests/persistence-adapters/seed-loader.test.js` |
| Analytics tests with no persistence-adapter mocks | Done | `vi.mock(export-adapter)` removed; real adapter runs against jsdom stubs |
| Real-TCP HTTP contract layer (not MSW) | Done | `api_tests/mock-server.js` — genuine `http.createServer()` on loopback; real `fetch()` calls |
| Deep-payload schema assertions on all GET responses | Done | `assertMemberSchema`, `assertCheckinSchema`, `assertAttendanceSchema`, etc. on every GET |
| Mutation state verification (re-fetch after write) | Done | Points/stored-value/update tested via GET after mutation; checkin returns full entry schema |
| Mock-server helper unit tests | Done | `unit_tests/mock-server/mock-server-helpers.test.js` — match, readBody, send isolated |
| Container-only execution | Done | `docker-compose up` + `./run_tests.sh`; no local npm commands |
