# Questions / Clarifications Record

This file records prompt areas that were not fully explicit and the implementation decisions used.

## 1) Encryption passphrase source and key-sharing model
- Prompt ambiguity:
  - "use Web Crypto with an app passphrase" does not fully specify whether passphrase is per-user, per-installation, or global.
- Decision used:
  - Key derivation uses a stable app passphrase path in crypto service, with per-installation salt, to keep tenant data decryptable for authorized users on the same device session model.

## 2) Immutable audit logs in a browser-only app
- Prompt ambiguity:
  - "immutable" is strict wording, but browser local persistence cannot provide hardware-grade tamper proofing.
- Decision used:
  - Implement append-only adapter semantics (write-only append API, no update/delete methods exposed in service layer), plus encrypted backup export for resilience.

## 3) External share links in offline-first mode
- Prompt ambiguity:
  - "external share links" conflicts with no internet dependency unless interpreted as locally validated tokens in app context.
- Decision used:
  - Implement tokenized share-link objects with expiration (24h) and open-count (max 10), validated by local service logic.

## 4) Full-text metadata search definition
- Prompt ambiguity:
  - "full-text metadata search" does not define exact searchable fields or indexing requirements.
- Decision used:
  - Implement case-insensitive metadata search over filename, mime type, tags, and member ID.

## 5) Configurable leaderboards scope
- Prompt ambiguity:
  - Prompt requires configurable leaderboards but does not define dimensions, ranking formulas, or persistence expectations.
- Decision used:
  - Implement core attendance metrics and export first; leaderboard configurability treated as an extension point in analytics layer.

## 6) Auto-degradation trigger persistence behavior
- Prompt ambiguity:
  - "until acknowledged" does not specify whether acknowledgment is session-only or persistent.
- Decision used:
  - Persist acknowledgment in local lightweight storage to avoid repetitive warning lock states across refreshes.

## 7) Role scope granularity for all entities
- Prompt ambiguity:
  - Prompt states tenant/role/location/team enforcement but does not list whether every entity (including certifications/templates) must always include location/team.
- Decision used:
  - Enforce scope where entity carries location/team context; tenant + role checks used on entities lacking full scope metadata.

## 8) "No online payments" in business config simulation
- Prompt ambiguity:
  - Required payment methods are listed, but behavior for authorization/capture/reconciliation is unspecified.
- Decision used:
  - Implement recording/simulation-only payment configuration with no live gateway integration.
