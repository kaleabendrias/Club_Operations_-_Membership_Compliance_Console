# audit_report-1 Fix Check

## Scope
- Source of issues checked: [.tmp/audit_report-1.md](.tmp/audit_report-1.md)
- Method: static-only verification (no runtime, no tests executed)
- Objective: determine whether each listed issue is fixed or not fixed

## Summary
- Total issues checked: 8
- Fixed: 8
- Partially fixed: 0
- Not fixed: 0

## Issue-by-Issue Status

| # | Issue from audit_report-1.md | Status | Evidence |
|---|---|---|---|
| 1 | Certification scope does not enforce location/team parity | Fixed | Certification model now includes location/team fields: [repo/seed/certifications.json](repo/seed/certifications.json#L5), [repo/seed/certifications.json](repo/seed/certifications.json#L6). Certification service authorization uses cert objects (scope-aware): [repo/src/layers/application-services/operations-service.js](repo/src/layers/application-services/operations-service.js#L233), [repo/src/layers/application-services/operations-service.js](repo/src/layers/application-services/operations-service.js#L247), [repo/src/layers/application-services/operations-service.js](repo/src/layers/application-services/operations-service.js#L299). |
| 2 | Business-config capability not exposed as user workflow in SPA | Fixed | Route and page are wired: [repo/src/App.svelte](repo/src/App.svelte#L30). Nav entry exists: [repo/src/layers/ui/components/NavRail.svelte](repo/src/layers/ui/components/NavRail.svelte#L17). Page exists and calls import flow: [repo/src/layers/ui/pages/BusinessConfig.svelte](repo/src/layers/ui/pages/BusinessConfig.svelte#L31). |
| 3 | Backup serialization may leak non-array tenant-mixed data | Fixed | Explicit sanitizer implemented for arrays/objects with neutral-key allowlist: [repo/src/layers/application-services/compliance-service.js](repo/src/layers/application-services/compliance-service.js#L23), [repo/src/layers/application-services/compliance-service.js](repo/src/layers/application-services/compliance-service.js#L31), [repo/src/layers/application-services/compliance-service.js](repo/src/layers/application-services/compliance-service.js#L174). Upload sessions are tenant-namespaced: [repo/src/layers/application-services/document-service.js](repo/src/layers/application-services/document-service.js#L33), [repo/src/layers/application-services/document-service.js](repo/src/layers/application-services/document-service.js#L34). |
| 4 | External share-link consumption is service-only, not routed UI flow | Fixed | Public share route is present: [repo/src/App.svelte](repo/src/App.svelte#L42), [repo/src/App.svelte](repo/src/App.svelte#L62). Share page exists and resolves token via service: [repo/src/layers/ui/pages/ShareLink.svelte](repo/src/layers/ui/pages/ShareLink.svelte#L22). |
| 5 | Full-text metadata search narrowed to limited fields | Fixed | Query matcher now includes uploadedBy and uploadedAt in addition to prior fields: [repo/src/layers/domain-rules/document.js](repo/src/layers/domain-rules/document.js#L77), [repo/src/layers/domain-rules/document.js](repo/src/layers/domain-rules/document.js#L84), [repo/src/layers/domain-rules/document.js](repo/src/layers/domain-rules/document.js#L85). |
| 6 | Configurable leaderboard requirement not implemented | Fixed | Leaderboard domain + service + UI wiring exists: [repo/src/layers/domain-rules/leaderboard.js](repo/src/layers/domain-rules/leaderboard.js#L12), [repo/src/layers/application-services/analytics-service.js](repo/src/layers/application-services/analytics-service.js#L121), [repo/src/layers/application-services/analytics-service.js](repo/src/layers/application-services/analytics-service.js#L125), [repo/src/layers/ui/pages/Analytics.svelte](repo/src/layers/ui/pages/Analytics.svelte#L58), [repo/src/layers/ui/pages/Analytics.svelte](repo/src/layers/ui/pages/Analytics.svelte#L118). |
| 7 | Notifications rendered but no print/export operation exposed | Fixed | Operations UI includes Print and Export actions for notifications: [repo/src/layers/ui/pages/Operations.svelte](repo/src/layers/ui/pages/Operations.svelte#L183), [repo/src/layers/ui/pages/Operations.svelte](repo/src/layers/ui/pages/Operations.svelte#L190). |
| 8 | README test scope inconsistent with npm test command | Fixed | README now states all three suites and includes UI test command/counts: [repo/README.md](repo/README.md#L210), [repo/README.md](repo/README.md#L213), [repo/README.md](repo/README.md#L220). Script matches in package.json: [repo/package.json](repo/package.json#L13). |

## Final Conclusion
- Based on static code/documentation evidence, all issues listed in [.tmp/audit_report-1.md](.tmp/audit_report-1.md) are fixed.
- Boundary note: this is a static check only. Runtime behavior remains Manual Verification Required.
