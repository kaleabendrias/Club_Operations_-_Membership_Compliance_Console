# API Specification (Frontend Service Layer)

This project is a pure frontend SPA; API below refers to internal application-service contracts used by UI pages/components.

## Authentication Service
File: `src/layers/application-services/auth-service.js`

- `signIn(username, password) -> Promise<{ session, error }>`
- `signOut() -> void`
- `getSession() -> session | null`
- `checkPermission(action) -> boolean`
- `checkScope(entity) -> boolean`
- `authorize(action, entity) -> { allowed, reason }`
- `currentPermissions() -> string[]`
- `getSigningKey(tenantId) -> { key, error }`
- `listKeyIds() -> string[]`

## Member Service
File: `src/layers/application-services/member-service.js`

- `getMembers() -> Promise<Member[]>`
- `searchMembers(query) -> Promise<Member[]>`
- `getMemberById(id) -> Promise<{ member, error }>`
- `updateMemberProfile(id, updates) -> Promise<{ ok, error }>`
- `changeMemberTier(id, newTier) -> Promise<{ ok, error }>`
- `adjustPoints(id, delta) -> Promise<{ ok, error }>`
- `adjustStoredValue(id, delta, adminOverride=false) -> Promise<{ ok, error, riskFlags?, blacklisted? }>`
- `checkMemberRisk(id) -> Promise<{ blocked, flags, blacklisted }>`
- `setBlacklisted(id, blacklisted) -> Promise<{ ok, error }>`
- `setRiskFlags(id, flags) -> Promise<{ ok, error }>`
- `resetMembers() -> Promise<void>`

## Coupon Service
File: `src/layers/application-services/coupon-service.js`

- `getCouponsForMember(memberId) -> Promise<Coupon[]>`
- `issueCoupon(memberId, value, expiration) -> Promise<{ ok, coupon?, error }>`
- `redeemCoupon(couponId, adminOverride=false) -> Promise<{ ok, error, riskFlags?, blacklisted? }>`
- `resetCoupons() -> Promise<void>`

## Document Service
File: `src/layers/application-services/document-service.js`

- `uploadDocument(file, opts, onProgress) -> Promise<{ ok, doc?, resumed?, error }>`
- `getUploadSessions() -> Promise<UploadSession[]>`
- `listDocuments(query='') -> Promise<DocumentMeta[]>`
- `getDocument(docId) -> Promise<DocumentMeta|null>`
- `downloadDocument(docId) -> Promise<{ blob, meta?, watermark?, error }>`
- `previewDocument(docId) -> Promise<{ url, mimeType?, fileName?, error }>`
- `createDocShareLink(docId) -> Promise<{ link, error }>`
- `openShareLink(token) -> Promise<{ docId, error }>`
- `updateDocTags(docId, tags) -> Promise<{ ok, error }>`
- `deleteDocument(docId) -> Promise<{ ok, error }>`

## Operations Service
File: `src/layers/application-services/operations-service.js`

- `getEvents() -> Promise<Event[]>`
- `getEventById(id) -> Promise<Event|null>`
- `getFieldTemplates() -> Promise<Record<string, Template>>`
- `getFieldTemplate(name) -> Promise<Template|null>`
- `getCheckins(eventId) -> Promise<Checkin[]>`
- `getAllCheckins() -> Promise<Checkin[]>`
- `performCheckIn(eventId, memberId, checkInTime) -> Promise<{ ok, checkin?, error }>`
- `markMissed(eventId, memberId) -> Promise<{ ok, checkin?, error }>`
- `renderNotification(templateKey, data) -> string | null`
- `getCertifications(memberId?) -> Promise<Certification[]>`
- `getCertById(certId) -> Promise<Certification|null>`
- `approveStep(certId, stepIndex, notes) -> Promise<{ ok, error }>`
- `rejectStep(certId, stepIndex, notes) -> Promise<{ ok, error }>`
- `resetOperationsData() -> Promise<void>`

## Analytics Service
File: `src/layers/application-services/analytics-service.js`

- `getAttendanceMetrics(filters?) -> Promise<Metrics|null>`
- `getAttendanceByClass() -> Promise<Row[]>`
- `getAttendanceByMember() -> Promise<Row[]>`
- `getDataQuality() -> Promise<Quality|null>`
- `getAlerts() -> Promise<Alert[]>`
- `isDegraded() -> Promise<boolean>`
- `acknowledgeDegradation() -> void`
- `getEffectiveRangeDays() -> Promise<number>`
- `exportAttendanceCsv() -> Promise<void>`
- `exportAttendanceExcel() -> Promise<void>`
- `exportClassCsv() -> Promise<void>`
- `exportClassExcel() -> Promise<void>`

## Compliance Service
File: `src/layers/application-services/compliance-service.js`

- `getConfig() -> Promise<Config>`
- `importConfig(jsonString) -> Promise<{ ok, error }>`
- `getMaskedValue(fieldName, value) -> string`
- `getSensitiveFields() -> string[]`
- `encryptField(plaintext) -> Promise<{ iv?, ciphertext?, error? }>`
- `decryptField(iv, ciphertext) -> Promise<{ plaintext, error }>`
- `getAuditLog() -> AuditEntry[]`
- `getFullAuditLog() -> AuditEntry[]`
- `getAuditLogCount() -> number`
- `createBackup() -> Promise<{ backup, error }>`
- `restoreBackup(backupJson) -> Promise<{ ok, error }>`

## Settings and Preferences
Files:
- `src/layers/application-services/settings-service.js`
- `src/layers/application-services/preferences-service.js`

- `listStorageKeys() -> Promise<string[]>`
- `clearAllStorage(confirmed=false) -> Promise<{ ok, error }>`
- `getPref(key, fallback) -> any`
- `setPref(key, value) -> void`
- `resetPrefs() -> void`
