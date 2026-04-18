# Virtual HTTP API Specification

This document defines the request/response schemas for every endpoint in
`api_tests/http-layer.test.js`. The endpoints are served by the in-process
mock server (`api_tests/mock-server.js`) which wraps the real application-service
layer, providing a genuine TCP network boundary without a separate backend process.

---

## Auth

### `POST /api/auth/signin`
**Body:** `{ username: string, password: string }`

**200 Session schema**
```json
{
  "userId":   "string (non-empty)",
  "username": "string (non-empty)",
  "name":     "string (non-empty)",
  "role":     "string (non-empty)",
  "tenantId": "string (non-empty)"
}
```
**401** — invalid credentials

---

### `DELETE /api/auth/session`
**204** — session cleared, no body

---

## Members

### `GET /api/members`
**200 Member[] schema** — each item:
```json
{
  "id":         "string",
  "firstName":  "string",
  "lastName":   "string",
  "tier":       "Standard | Plus | Premium",
  "status":     "Active | Inactive | Suspended",
  "points":     "number",
  "storedValue":"number",
  "blacklisted":"boolean",
  "riskFlags":  "string[]",
  "tenantId":   "string"
}
```
**401** — unauthenticated

---

### `GET /api/members/:id`
**200** — single Member (same schema as above, plus `idNumber`, `dob`, `idType`)
**401** — unauthenticated  
**404** — member not found or outside tenant scope

---

### `PATCH /api/members/:id`
**Body:** partial member fields (`firstName`, `lastName`, `dob`, `idType`, `status`, `idNumber`)

**200** `{ ok: true, error: null }`  
**401** — unauthenticated  
**403** — missing `member:write`  
**422** `{ error: string }` — validation failure

---

### `POST /api/members/:id/points`
**Body:** `{ delta: number }`

**200** `{ ok: true, error: null }`  
**401** — unauthenticated  
**403** — missing `balance:adjust`  
**422** `{ error: string }` — e.g. points would go below zero

---

### `POST /api/members/:id/stored-value`
**Body:** `{ delta: number, adminOverride?: boolean }`

**200** `{ ok: true, error: null }`  
**401** — unauthenticated  
**403** — missing `balance:adjust`  
**422** `{ error: string }` — e.g. risk block or tier limit exceeded

---

## Coupons

### `GET /api/members/:id/coupons`
**200 Coupon[]** — each item:
```json
{
  "id":         "string",
  "memberId":   "string",
  "value":      "number",
  "expiration": "string (MM/DD/YYYY)",
  "redeemed":   "boolean",
  "tenantId":   "string"
}
```
**401** — unauthenticated

---

### `POST /api/members/:id/coupons`
**Body:** `{ value: 5|10|20, expiration: "MM/DD/YYYY" }`

**201** `{ ok: true, coupon: Coupon }`  
**401** — unauthenticated  
**403** — missing `coupon:issue`  
**422** `{ error: string }`

---

### `POST /api/coupons/:id/redeem`
**Body:** `{ adminOverride?: boolean }`

**200** `{ ok: true, coupon: Coupon }`  
**401** — unauthenticated  
**403** — missing `coupon:redeem`  
**422** `{ error: string }` — expired, already redeemed, or risk block

---

## Documents

### `GET /api/documents`
**200 DocumentMeta[]** — each item:
```json
{
  "id":       "string",
  "fileName": "string",
  "mimeType": "string",
  "size":     "number",
  "version":  "number",
  "tenantId": "string"
}
```
**401** — unauthenticated

---

### `GET /api/documents/:id`
**200** — single DocumentMeta  
**401** — unauthenticated  
**404** — not found or outside scope

---

### `DELETE /api/documents/:id`
**204** — deleted, no body  
**401** — unauthenticated  
**403** — missing `document:write`  
**404** — not found

---

## Events & Check-ins

### `GET /api/events`
**200 Event[]** — each item has `id`, `name`, `date`, `startTime`, `endTime`, `tenantId`  
**401** — unauthenticated

---

### `GET /api/events/:id/checkins`
**200 CheckIn[]** — each item has `id`, `eventId`, `memberId`, `status`, `time`  
**401** — unauthenticated

---

### `POST /api/events/:id/checkins`
**Body:** `{ memberId: string, time: "HH:MM" }`

**201** `{ ok: true, checkin: CheckIn }`  
**401** — unauthenticated  
**403** — missing `ops:checkin`  
**422** `{ error: string }` — duplicate check-in or member not in scope

---

## Certifications

### `GET /api/certifications`
**200 Certification[]** — each item has `id`, `memberId`, `steps`, `status`, `tenantId`  
**401** — unauthenticated

---

## Analytics

### `GET /api/analytics/attendance`
**200** `{ total: number, onTimeRate: number, lateRate: number, missedRate: number }`  
**401** — unauthenticated  
**403** — missing `analytics:read`

---

### `GET /api/analytics/leaderboard`
**200** `Array<{ memberId: string, memberName: string, score: number, rank: number }>`  
**401** — unauthenticated  
**403** — missing `analytics:read`

---

## Compliance

### `GET /api/compliance/audit-log`
**200 AuditEntry[]** — each item has `id`, `action`, `userId`, `tenantId`, `timestamp`, `detail`  
**401** — unauthenticated  
**403** — missing `audit:view`

---

### `POST /api/compliance/backup`
**200** `{ ok: true, backup: { version: number, tenantId: string, createdAt: string, ... } }`  
**401** — unauthenticated  
**403** — missing `compliance:backup`

---

### `POST /api/compliance/restore`
**Body:** `{ backupJson: string }`

**200** `{ ok: true }`  
**401** — unauthenticated  
**403** — missing `compliance:backup`  
**422** `{ error: string }` — malformed backup or decryption failure
