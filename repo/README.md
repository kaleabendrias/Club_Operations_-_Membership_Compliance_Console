# Layered SPA — Svelte Membership Management Platform

Offline-first, tenant-aware membership management SPA built with Svelte 5, strict
layered architecture, and zero internet dependency. The entire system starts with
one command and runs fully inside containers.

## Quick Start

### Docker (recommended)

```bash
docker compose up
```

Two services start:

| Service | Port | Purpose |
|---------|------|---------|
| **app** | [localhost:4173](http://localhost:4173) | Vite preview server (SPA with HMR-ready assets) |
| **proxy** | [localhost:8080](http://localhost:8080) | Nginx static proxy (production-grade SPA fallback, asset caching) |

Open either URL in a browser. No other commands, env files, or external services
are needed.

To stop:

```bash
docker compose down
```

### Local (no Docker)

```bash
npm install
npm run build
npm run preview
```

Open http://localhost:4173.

## Demo Credentials

| Username | Password | Role | Tenant | Scope |
|----------|----------|------|--------|-------|
| `admin` | `admin123` | Administrator | tenant-a | Tenant-wide |
| `frontdesk` | `desk123` | Front Desk Staff | tenant-a | loc-main |
| `coach` | `coach123` | Coach | tenant-a | loc-main / team-swim |
| `auditor` | `audit123` | Auditor | tenant-a | Tenant-wide (read-only) |
| `admin_b` | `admin123` | Administrator | tenant-b | Tenant-wide |
| `desk_b` | `desk123` | Front Desk Staff | tenant-b | loc-west |

## Security Model

### At-Rest Encryption
- Sensitive member fields (DOB, storedValue) are encrypted at rest in localStorage
  using AES-256-GCM with a PBKDF2-derived key (600 000 iterations, per-app salt)
- The encryption key is derived from the user's password at sign-in time
- Only ciphertext + IV is stored; the key is held in sessionStorage for the session
- Raw key material is never exposed through any UI or API endpoint

### Authorization
- All mutating service methods enforce role-based permission checks
- Read operations enforce tenant + location + team scope filtering
- Destructive actions (storage wipe) require Administrator role + explicit confirmation
- Authorization denials are logged to the immutable audit log
- Signing key access restricted to Administrator role

### Session Isolation
- Sign-out clears the session, derived encryption key, and all sessionStorage
- Per-tenant data filtering prevents cross-user/cross-tenant data leakage
- Document metadata includes locationId/teamId for scope-aware access control

## Verification Procedure

After `docker compose up`, open http://localhost:8080 and walk through each
capability:

### 1. Login and Role Restrictions

1. Sign in as `admin` / `admin123`. Dashboard shows all 6 tenant-a members,
   full permission tags, and session scope (tenant-a, loc-main).
2. Sign out. Sign in as `coach` / `coach123`. Dashboard shows fewer members
   (only those in scope: loc-main + team-swim). Nav rail shows the same pages
   but write operations are blocked — attempt Edit Profile on a member drawer
   and observe no Edit button appears.
3. Sign out. Sign in as `auditor` / `audit123`. Navigate to Members — rows are
   visible but the drawer shows no edit, tier, balance, or coupon controls.
   Navigate to Analytics — metrics are visible. Navigate to Compliance — Audit
   Log tab shows entries.

### 2. Coupon Risk Override

1. Sign in as `admin`. Go to Members, click **Jane Smith** (mbr-002).
2. Observe the risk banner: "Chargeback Risk".
3. In the Coupons section, click **Redeem** on her active coupon. A red Risk
   Override modal appears listing the flag. Click **Confirm Override** — coupon
   is redeemed. The modal enforces that only Administrators can confirm.
4. Try the same flow signed in as `frontdesk` — the modal states "only an
   Administrator can override" and blocks the action.

### 3. Document Upload, Resume, Versioning

1. Sign in as `admin`. Go to Documents.
2. Click **Upload**, select any file (e.g. a .txt or .png). Observe the progress
   bar fill to 100%. The document appears in the table with version `v1`.
3. Upload the same file again. The version increments to `v2` (auto-versioning
   on re-upload with same filename).
4. Click **Preview** — PDF/PNG/JPG/TXT/CSV open in an in-app modal. Unsupported
   types show "Preview not supported for this file type. Use download instead."
5. Chunk size (5 MB) and max file size (500 MB) are shown in the info bar.
6. If an upload is interrupted, resuming re-upload skips already-confirmed chunks.

### 4. Watermark and Share Link Expiry

1. On any document row, click **Download**. The flash message shows the watermark
   string: `ID:<memberId-or-userId> | <ISO-timestamp>`.
2. Click **Share**. The flash message shows the share token, expiration (24 hours
   from now), and max opens (10). Each open increments the counter; after 10
   opens or 24 hours the link is invalidated.

### 5. Reporting and Export

1. Sign in as `admin`. Go to Analytics.
2. Attendance tab shows KPI cards (total, on-time %, late %, missed %) and
   breakdown tables by class and by member.
3. Click **CSV** or **Excel** buttons — a file downloads immediately via
   Blob/FileSaver (no server round-trip). CSV is plain text; Excel is XML
   Spreadsheet 2003 format (.xls) openable in Excel and LibreOffice.

### 6. Quality Alerts and Auto-Degradation

1. On the Analytics page, switch to the **Data Quality** tab. View the composite
   score, completeness, consistency, duplication rate, and timeliness bars.
2. If any threshold is breached (e.g. duplication rate >2%), an AlertBanner
   appears at the top of the page with a warning and a degradation notice:
   "Non-essential previews and report ranges auto-degraded to 90 days."
3. Click **Acknowledge** to dismiss the degradation. Report range reverts to
   the full default (365 days).

### 7. Encryption and Field Masking

1. Go to Compliance, **Encryption** tab.
2. Type any value in the Encrypt field, click **Encrypt**. The IV and ciphertext
   (base64) appear. Paste them into the Decrypt fields, click **Decrypt** — the
   original value is recovered. This uses AES-256-GCM via the Web Crypto API
   with a PBKDF2-derived key.
3. Switch to the **Config** tab. The Sensitive Fields section shows DOB masked
   as `**/**/YYYY` and stored value as `$*.**`.
4. Sensitive member fields (DOB, storedValue) are encrypted at rest in storage.

### 8. Backup, Restore, and Compatibility

1. Go to Compliance, **Backup** tab. Click **Create Backup**. A JSON blob
   appears in the textarea — this is the AES-256-GCM encrypted payload of all
   localStorage keys plus the audit log.
2. Copy the JSON. Click Settings > **Clear All Storage** (requires admin
   confirmation) to wipe state.
3. Sign in again, go to Compliance > Backup, paste the JSON into Restore, click
   **Restore**. All state is recovered (same password = same derived key).
4. Attempting to restore a backup with a newer version than the current schema
   returns an error (backward compatibility check). Attempting to restore a
   backup encrypted with a different session key returns a decryption error.

### 9. Operations Center

1. Sign in as `admin`. Go to Operations.
2. **Events tab**: Select "Morning Swim". View seed check-ins (on-time, late,
   missed). The field template (swim-standard) shows lane assignment, equipment,
   pool temp fields.
3. Click **Check In** on an unchecked member — status is computed by the 10-min
   late / 15-min missed rules. Duplicate check-ins for the same member+event
   are blocked (max 1 per class).
4. **Certifications tab**: View cert-001 (Lifeguard). Two steps approved, one
   pending. Click **Approve** on the final step — status changes to "completed"
   and a trace log entry is appended.
5. Auditor role cannot check in, mark missed, or approve/reject certification
   steps (read-only enforcement).

### 10. Authorization Hardening (New)

1. Sign in as `auditor`. Attempt any mutation (member edit, coupon issue,
   check-in, storage clear) — all are denied with appropriate error messages.
2. Sign in as `coach`. Attempt to mark a member as missed or reject a
   certification step — denied (requires ops:checkin / ops:cert-approve).
3. Settings > Clear All Storage requires `settings:manage` (admin only) and
   explicit confirmation flag.
4. Signing keys are only visible to Administrators.
5. All authorization denials are recorded in the audit log.

## Running Tests

### Docker

```bash
./run_tests.sh          # both suites in Docker (one-click, reproducible)
./run_tests.sh unit     # unit tests only
./run_tests.sh api      # API tests only
```

### Local

```bash
npm install
npm test                # both suites
npm run test:unit       # unit tests only (domain-rules + persistence-adapters)
npm run test:api        # API tests only (application-services contracts)
```

| Suite | Tests | Stmts | Branches | Functions | Lines |
|-------|-------|-------|----------|-----------|-------|
| **unit_tests** | 265 | 99.6% | 95.7% | 91.4% | 99.6% |
| **api_tests** | 288 | 99.7% | 91.7% | 100% | 99.7% |

Coverage gates enforce **90% minimum** across all four metrics in each suite.
CI exits non-zero if any threshold is breached.

Reports are generated in `coverage/unit/` and `coverage/api/`:
- Machine-readable: `coverage-summary.json`, `coverage-final.json`, `lcov.info`
- Human-readable: `index.html` (interactive), console text summary

## Acceptance Verification Checklist

| Requirement | Status | Evidence |
|---|---|---|
| At-rest encryption (PBKDF2 + AES-256-GCM) for DOB/storedValue | Done | `crypto-adapter.js` deriveKey(), `member-service.js` encrypt/decryptSensitiveFields |
| Raw key material never exposed in UI | Done | `exportKeyForBackup` removed, `encryptField`/`decryptField` require admin auth |
| Authorization on all mutating methods | Done | `markMissed`, `rejectStep`, `clearAllStorage`, `setTenantActive`, `getEventById`, `getCertById`, `getCheckins`, `previewDocument`, `downloadDocument`, `updateDocTags` all gated |
| Destructive storage wipe requires admin + confirmation | Done | `settings-service.js` clearAllStorage(confirmed) |
| Document scope filtering (location/team) | Done | `createDocumentMeta` includes locationId/teamId, `authorizeDoc` checks scope |
| Coupon expiration validation (strict MM/DD/YYYY) | Done | `validateExpiration` with month/day range + future-date check |
| Resumable uploads with session tracking | Done | `upload_sessions` in localStorage, chunk-level resume, `getUploadSessions()` |
| Session isolation on sign-out | Done | `signOut` clears session + crypto key + sessionStorage |
| Audit logging for auth denials | Done | `auth:denied` entries with action and detail |
| Sign-in/sign-out audit entries | Done | `auth:sign-in` and `auth:sign-out` actions logged |
| Read-only roles truly read-only E2E | Done | E2E test: Auditor blocked on all mutations |
| Cross-tenant document isolation | Done | E2E test: tenant-a docs invisible after user switch |
| 553 tests, all >90% coverage gates | Done | 265 unit + 288 API tests, all thresholds met |

## Architecture

```
src/layers/
  domain-rules/           Pure functions, no I/O, no framework imports
    auth.js               Roles, permissions, scope enforcement, sessions
    member.js             Member entity, tier rules, risk detection
    coupon.js             Fixed values ($5/$10/$20), one-time lock, strict expiration
    document.js           Chunking, preview types, watermarks, share links, scope metadata
    operations.js         Check-in rules, cert workflows, notifications
    analytics.js          Attendance metrics, quality scoring, CSV builder
    compliance.js         Config validation, masking, audit entries, backup rules
    tenant.js             Tenant entity, filtering
    validators.js         Input validation (tenant ID, email, plan)

  application-services/   Orchestration — calls domain-rules + persistence-adapters
    auth-service.js       Sign-in/out, PBKDF2 key derivation, authorize(), session mgmt
    member-service.js     CRUD with at-rest encryption, tier changes, risk controls
    coupon-service.js     Issue with expiration validation, redeem (one-time lock)
    document-service.js   Resumable chunked upload, scope-aware access, share links
    operations-service.js Auth-gated events, check-ins, certifications
    analytics-service.js  Metrics, quality scoring, CSV/Excel export
    compliance-service.js Auth-gated config/encryption/audit/backup
    tenant-service.js     Auth-gated tenant CRUD
    settings-service.js   Auth-gated storage introspection + confirmed destructive wipe

  persistence-adapters/   Browser API isolation — never imported by UI
    local-storage-adapter.js   localStorage with key-prefix isolation
    indexeddb-adapter.js       IndexedDB for document chunks + metadata + shares
    crypto-adapter.js          PBKDF2 key derivation + AES-256-GCM encrypt/decrypt
    audit-log-adapter.js       Immutable append-only audit log
    export-adapter.js          Blob/FileSaver CSV + Excel XML export
    seed-loader.js             Vite build-time imports of seed data

  ui/                     Svelte 5 components — imports only from application-services
    router.js             Hash-based SPA router (no dependencies)
    components/           NavRail, Layout, MemberDrawer, RiskOverrideModal, etc.
    pages/                Dashboard, Members, Documents, Operations, Analytics,
                          Compliance, Tenants, Keys, Settings, Login, NotFound
```

**Layer rule**: each layer may only import from the layer(s) below it.
UI imports from application-services only. Application-services import from
domain-rules and persistence-adapters. Domain-rules import nothing.
Persistence-adapters import nothing (except other adapters).

## Seed Data

All seed data lives in `seed/` and is bundled at build time via Vite imports
(no runtime network requests):

| File | Contents |
|------|----------|
| `tenants.json` | 3 tenants (Acme, Globex, Initech) |
| `users.json` | 6 users across 2 tenants, 4 roles |
| `members.json` | 8 members with varied tiers, points, risk flags |
| `coupons.json` | 4 coupons ($5/$10/$20) with mixed redeemed/active states |
| `events.json` | 4 events across 2 tenants with field template refs |
| `checkins.json` | 5 check-in records (on-time, late, missed) |
| `certifications.json` | 2 certs with multi-step approvals and trace logs |
| `field-templates.json` | Configurable event field schemas |
| `config.json` | Versioned signed app config (thresholds, limits, weights) |
| `signing-keys/` | Per-tenant local signing keys |

## Container Configuration

All configuration is embedded in source files and Dockerfiles. There are:

- **No `.env` files** — zero environment variable loading
- **No external API calls** — all data is local (localStorage, IndexedDB, seed)
- **No absolute paths** — all paths are relative
- **No CDN or network dependencies** — offline-first via service worker

| Config | Location |
|--------|----------|
| Vite build | `vite.config.js` |
| Svelte preprocessor | `svelte.config.js` |
| Nginx SPA fallback + caching | `nginx/nginx.conf` |
| Multi-stage Docker build | `Dockerfile` |
| Test container | `Dockerfile.test` |
| Service ports (4173, 8080) | `docker-compose.yml` |
| App config (thresholds, limits) | `seed/config.json` |

## Project Structure

```
.
├── docker-compose.yml        # app:4173 + proxy:8080
├── Dockerfile                # Multi-stage: build -> preview -> proxy
├── Dockerfile.test           # Test runner container
├── run_tests.sh              # One-click test execution in Docker
├── package.json              # Dependencies and scripts
├── vite.config.js            # Vite + Svelte plugin
├── vitest.config.unit.js     # Unit test config (90% coverage gates)
├── vitest.config.api.js      # API test config (90% coverage gates)
├── index.html                # SPA entry point
├── nginx/nginx.conf          # Production proxy config
├── public/
│   ├── favicon.svg
│   └── sw.js                 # Service worker (offline caching)
├── seed/                     # Build-time bundled seed data (12 files)
├── src/
│   ├── main.js               # Entry point + SW registration
│   ├── App.svelte            # Root: login gate + router
│   └── layers/               # 4-layer architecture (44 source files)
├── unit_tests/               # 14 test files, 265 tests
└── api_tests/                # 10 test files, 288 tests
```
