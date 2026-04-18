# Fix Check Report for audit_report-2.md (Static-Only)

Date: 2026-04-18

## Overall Result
All 7 issues listed in audit_report-2.md are fixed based on current static code evidence.

Summary: 7 fixed, 0 not fixed.

---

## Scope and Method
- Static verification only.
- No runtime execution, no Docker, no tests run.
- Compared each issue from audit_report-2.md against current source state.

---

## Issue-by-Issue Verification

### 1) Role model deviation: Coach granted mutation privileges
Status: Fixed

Evidence:
- src/layers/domain-rules/auth.js:31 now has ops:checkin only for Administrator and Front Desk Staff.
- src/layers/domain-rules/auth.js:32 now has ops:cert-approve only for Administrator.

Conclusion:
- Coach mutation privilege expansion identified earlier has been removed.

---

### 2) Object-level authorization gap in check-in mutations
Status: Fixed

Evidence:
- src/layers/application-services/operations-service.js:138 adds member lookup and tenant validation in performCheckIn.
- src/layers/application-services/operations-service.js:144 applies scope check against target member in performCheckIn.
- src/layers/application-services/operations-service.js:206 adds member lookup and tenant validation in markMissed.
- src/layers/application-services/operations-service.js:212 applies scope check against target member in markMissed.

Conclusion:
- Check-in write paths now enforce target member object authorization.

---

### 3) Backup restore did not restore audit log data
Status: Fixed

Evidence:
- src/layers/application-services/compliance-service.js:186 still includes auditLog in backup payload.
- src/layers/application-services/compliance-service.js:248 now restores audit log entries during restoreBackup.

Conclusion:
- Backup/restore now includes restoration of tenant audit log entries.

---

### 4) ID masking requirement not implemented as specified
Status: Fixed

Evidence:
- src/layers/domain-rules/member.js:26 introduces idNumber in member model.
- seed/members.json:11 (and subsequent records) now contains idNumber values.
- src/layers/domain-rules/compliance.js:58 includes idNumber in SENSITIVE_FIELDS.
- src/layers/domain-rules/compliance.js:72 applies last-4 style masking for idNumber.
- src/layers/application-services/member-service.js:29 always masks idNumber in applyMaskingPolicy.
- src/layers/ui/components/MemberDrawer.svelte:209 renders ID Number field from masked member payload.

Conclusion:
- Sensitive ID number is now modeled and masked in line with the prior finding.

---

### 5) Authorization-denial logging inconsistent vs stated policy
Status: Fixed

Evidence:
- src/layers/application-services/business-config-service.js:49 logs auth:denied on importBusinessConfig denial.
- src/layers/application-services/document-service.js:340 logs auth:denied on updateDocTags denial.
- src/layers/application-services/analytics-service.js:136 logs auth:denied on saveLeaderboardSettings denial.
- src/layers/application-services/compliance-service.js:162 and src/layers/application-services/compliance-service.js:210 log auth:denied for backup create/restore denials.

Conclusion:
- Previously identified missing denial-log paths are now instrumented.

---

### 6) Coverage-gate documentation mismatch
Status: Fixed

Evidence:
- README.md:222 now states unit thresholds as 90/90/90 and functions 88, and API all 90.
- vitest.config.unit.js:21 still sets functions threshold to 88 (matching README).

Conclusion:
- Documentation now matches configured unit/API coverage thresholds.

---

### 7) Stale internal comment on audit-log storage location
Status: Fixed

Evidence:
- src/layers/application-services/compliance-service.js:3 comment now states config and audit log are both in IndexedDB.

Conclusion:
- The stale storage-location comment has been corrected.

---

## Final Check Conclusion
Based on static evidence, all issues recorded in audit_report-2.md are resolved in the current repository state.