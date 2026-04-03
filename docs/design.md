# Design Document

## Project
Club Operations & Membership Compliance Console (offline-first Svelte SPA)

## Objective
Provide a browser-only console for multi-location club operations covering member lifecycle, document workflows, operations tracking, analytics, compliance, and role-based security controls.

## Architecture Overview
- UI Framework: Svelte SPA with hash-based routing and responsive layout.
- Layering:
  - `src/layers/domain-rules`: pure business rules (auth, members, coupons, documents, operations, analytics, compliance).
  - `src/layers/application-services`: orchestration and authorization checks.
  - `src/layers/persistence-adapters`: IndexedDB, localStorage, crypto, export, signature, audit adapters.
  - `src/layers/ui`: pages/components/router.
- Persistence:
  - IndexedDB for structured business data (members, docs metadata/chunks, configs, check-ins, logs-backed entities).
  - localStorage for lightweight preferences and selected session/UI state.

## Key Functional Areas
1. Authentication and Roles
- Roles: Administrator, Front Desk Staff, Coach, Auditor.
- Local username/password validation.
- Route-level and feature-level permission checks.

2. Membership Management
- Searchable member table (name, DOB, ID type, tier, status, balances).
- Drawer-based profile updates.
- Tier controls and points/stored-value balance adjustment.
- Coupon issue/redeem with fixed amounts ($5/$10/$20), MM/DD/YYYY expiration, one-time redemption lock.
- Risk flags and blacklist controls with admin override modal for blocked redemptions.

3. Document and Attachment Management
- Chunked upload (default 5 MB chunks) up to 500 MB.
- Resumable upload via persisted upload-session state.
- Version increment on re-upload.
- Tags and metadata search.
- In-app preview for supported formats (PDF, PNG/JPG, TXT, CSV); unsupported types are download-only.
- Watermarked download text includes member/user ID plus timestamp.
- Share links model 24h expiry and max-open limits.

4. Operations Center
- Event templates and check-in rules (late/missed thresholds, max one check-in per class).
- Notification template rendering for local output.
- Certification workflow with step approvals/rejections and trace logs.

5. Analytics and Data Quality
- Attendance metrics by class/member.
- Export to CSV/Excel through browser download APIs.
- Data-quality scoring and threshold alerts.
- Degradation mode tracking and acknowledgment state for constrained reporting behavior.

6. Compliance and Security
- Sensitive field encryption at rest using Web Crypto adapter.
- UI masking for sensitive values in restricted views.
- Append-only audit log adapter.
- Encrypted backup/restore with compatibility checks.
- Signed config import workflow for local hot updates.

## Non-Functional Constraints
- Works offline in browser context.
- No mandatory external backend.
- Local build/test runnable via npm scripts.

## Risks / Notes
- Certification scope filtering should include location/team explicitly in addition to tenant for strict scope parity.
- Share-link external consumption flow should be exposed as a dedicated UI route for complete user journey validation.
