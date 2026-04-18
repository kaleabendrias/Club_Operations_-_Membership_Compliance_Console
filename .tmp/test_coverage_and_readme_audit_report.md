# Test Coverage Audit

Audit mode: static inspection only (no execution).

Project type detection:
- README declaration found: "Project type: Web Application" in repo/README.md:3.
- Normalized type used for this audit: web.

## Backend Endpoint Inventory

Source of truth used: repo/api_tests/mock-server.js route matcher branches.

1. POST /api/auth/signin (repo/api_tests/mock-server.js:61)
2. DELETE /api/auth/session (repo/api_tests/mock-server.js:68)
3. GET /api/members (repo/api_tests/mock-server.js:74)
4. GET /api/members/:id (repo/api_tests/mock-server.js:80)
5. PATCH /api/members/:id (repo/api_tests/mock-server.js:87)
6. POST /api/members/:id/points (repo/api_tests/mock-server.js:96)
7. POST /api/members/:id/stored-value (repo/api_tests/mock-server.js:105)
8. GET /api/members/:id/coupons (repo/api_tests/mock-server.js:114)
9. POST /api/members/:id/coupons (repo/api_tests/mock-server.js:120)
10. POST /api/coupons/:id/redeem (repo/api_tests/mock-server.js:129)
11. GET /api/documents (repo/api_tests/mock-server.js:138)
12. GET /api/documents/:id (repo/api_tests/mock-server.js:144)
13. DELETE /api/documents/:id (repo/api_tests/mock-server.js:151)
14. GET /api/events (repo/api_tests/mock-server.js:159)
15. GET /api/events/:id/checkins (repo/api_tests/mock-server.js:165)
16. POST /api/events/:id/checkins (repo/api_tests/mock-server.js:171)
17. GET /api/certifications (repo/api_tests/mock-server.js:180)
18. GET /api/analytics/attendance (repo/api_tests/mock-server.js:186)
19. GET /api/analytics/leaderboard (repo/api_tests/mock-server.js:193)
20. GET /api/compliance/audit-log (repo/api_tests/mock-server.js:200)
21. POST /api/compliance/backup (repo/api_tests/mock-server.js:207)
22. POST /api/compliance/restore (repo/api_tests/mock-server.js:215)

Total endpoints: 22

## API Test Mapping Table

All HTTP endpoint coverage evidence comes from repo/api_tests/http-layer.test.js.

| Endpoint | Covered | Test type | Test files | Evidence |
|---|---|---|---|---|
| POST /api/auth/signin | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:142 |
| DELETE /api/auth/session | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:167 |
| GET /api/members | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:180 |
| GET /api/members/:id | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:209 |
| PATCH /api/members/:id | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:238 |
| POST /api/members/:id/points | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:275 |
| POST /api/members/:id/stored-value | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:308 |
| GET /api/members/:id/coupons | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:336 |
| POST /api/members/:id/coupons | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:354 |
| POST /api/coupons/:id/redeem | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:391 |
| GET /api/documents | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:424 |
| GET /api/documents/:id | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:446 |
| DELETE /api/documents/:id | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:459 |
| GET /api/events | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:484 |
| GET /api/events/:id/checkins | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:507 |
| POST /api/events/:id/checkins | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:524 |
| GET /api/certifications | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:556 |
| GET /api/analytics/attendance | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:580 |
| GET /api/analytics/leaderboard | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:605 |
| GET /api/compliance/audit-log | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:639 |
| POST /api/compliance/backup | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:672 |
| POST /api/compliance/restore | yes | true no-mock HTTP | repo/api_tests/http-layer.test.js | describe at repo/api_tests/http-layer.test.js:706 |

## API Test Classification

1. True No-Mock HTTP
- repo/api_tests/http-layer.test.js
- Evidence:
	- Real server bootstrap via startMockServer at repo/api_tests/http-layer.test.js:17.
	- Real TCP server implemented with node:http createServer in repo/api_tests/mock-server.js:11 and handler route branches starting at repo/api_tests/mock-server.js:61.
	- Real fetch requests in helper functions at repo/api_tests/http-layer.test.js:121, 130, 137, 138.
	- No vi.mock/jest.mock/sinon.stub markers in repo/api_tests/http-layer.test.js.

2. HTTP with Mocking
- None detected in API test suite.
- Evidence: no vi.mock/jest.mock/sinon.stub matches under repo/api_tests/**/*.js.

3. Non-HTTP (unit/integration without HTTP)
- repo/api_tests/auth-service.test.js (describe at repo/api_tests/auth-service.test.js:9)
- repo/api_tests/member-service.test.js (describe at repo/api_tests/member-service.test.js:10)
- repo/api_tests/coupon-service.test.js (describe at repo/api_tests/coupon-service.test.js:8)
- repo/api_tests/document-service.test.js (describe at repo/api_tests/document-service.test.js:16)
- repo/api_tests/operations-service.test.js (describe at repo/api_tests/operations-service.test.js:12)
- repo/api_tests/analytics-service.test.js (describe at repo/api_tests/analytics-service.test.js:11)
- repo/api_tests/compliance-service.test.js (describe at repo/api_tests/compliance-service.test.js:11)
- repo/api_tests/business-config-service.test.js (describe at repo/api_tests/business-config-service.test.js:11)
- repo/api_tests/settings-service.test.js (describe at repo/api_tests/settings-service.test.js:7)
- repo/api_tests/tenant-service.test.js (describe at repo/api_tests/tenant-service.test.js:9)
- repo/api_tests/encryption-at-rest.test.js (describe at repo/api_tests/encryption-at-rest.test.js:13)
- repo/api_tests/security-e2e.test.js (E2E describes starting repo/api_tests/security-e2e.test.js:22)

## Mock Detection

API-path mocking findings:
- No API-path mocking detected in repo/api_tests/http-layer.test.js and repo/api_tests/mock-server.js.

Repository-level mocking findings (outside true HTTP path, still relevant to test strategy):
- vi.mock('svelte', ...) in repo/component_tests/setup.js:6.
	- What is mocked: svelte module entrypoint for component test runtime.
- vi.spyOn(...) usage in unit adapter tests:
	- repo/unit_tests/persistence-adapters/local-storage-adapter.test.js:53
	- repo/unit_tests/persistence-adapters/export-adapter.test.js:12, 18, 19, 31, 37, 38

Interpretation:
- These mocks do not invalidate true no-mock HTTP endpoint classification because they are not in the API execution path.

## Coverage Summary

- Total endpoints: 22
- Endpoints with HTTP tests: 22
- Endpoints with true no-mock HTTP tests: 22

Computed metrics:
- HTTP coverage % = 22 / 22 = 100.0%
- True API coverage % = 22 / 22 = 100.0%

## Unit Test Summary

Backend unit tests:
- Test files present under:
	- repo/unit_tests/domain-rules/
	- repo/unit_tests/persistence-adapters/
	- repo/unit_tests/application-services/
	- repo/unit_tests/mock-server/
- Modules covered (evidence from file names and describe blocks):
	- Services: preferences-service (repo/unit_tests/application-services/preferences-service.test.js:4)
	- Domain rules: analytics/member/coupon/document/operations/compliance/tenant/validators/leaderboard (e.g., repo/unit_tests/domain-rules/analytics.test.js:23)
	- Repositories/adapters: audit-log/indexeddb/local-storage/crypto/export/seed-loader (e.g., repo/unit_tests/persistence-adapters/audit-log-adapter.test.js:5)
	- Auth/guards/middleware behavior through API/UI tests:
		- auth-service API tests at repo/api_tests/auth-service.test.js:9
		- route guard behavior at repo/ui_tests/route-guards.test.js:47
- Important backend modules not directly unit-tested as isolated modules:
	- repo/api_tests/mock-server.js handler branch logic is covered via HTTP tests, but no dedicated isolated unit test suite for handler function itself.

Frontend unit tests (strict check):
- Frontend test files detected:
	- repo/component_tests/*.test.js (15 files)
	- repo/ui_tests/*.test.js (5 files)
- Frameworks/tools detected:
	- Vitest: repo/vitest.config.component.js, repo/vitest.config.ui.js
	- @testing-library/svelte render usage in component tests (e.g., repo/component_tests/App.test.js:10, repo/component_tests/Members.test.js:15)
	- Svelte plugin in test config: repo/vitest.config.component.js:2
- Evidence tests target frontend components/modules:
	- Imports of real Svelte pages/components from src in component tests (e.g., repo/component_tests/Analytics.test.js:5, repo/component_tests/NavRail.test.js:4, repo/component_tests/MemberDrawer.test.js:4)
	- Render of imported components (e.g., repo/component_tests/App.test.js:10)
- Components/modules covered:
	- Root: App.svelte
	- Pages: Dashboard, Members, Documents, Operations, Analytics, Compliance, Settings, Tenants, BusinessConfig, Keys, ShareLink, Login
	- Components: NavRail, MemberDrawer
	- Route/security logic: ui_tests/route-guards.test.js and ui_tests/component-security.test.js
- Important frontend modules not directly tested as standalone components:
	- repo/src/layers/ui/components/AlertBanner.svelte
	- repo/src/layers/ui/components/DocumentPreview.svelte
	- repo/src/layers/ui/components/Layout.svelte
	- repo/src/layers/ui/components/RiskOverrideModal.svelte

Mandatory verdict:
- Frontend unit tests: PRESENT

Cross-layer observation:
- Testing is not backend-heavy only; both backend service logic and frontend component/rendering logic have explicit suites.

## API Observability Check

Observability verdict: strong.

Evidence:
- Endpoint method + path explicitly encoded in describe titles for each route in repo/api_tests/http-layer.test.js:142-706.
- Request input is explicit in helper calls and per-test payloads, e.g. post('/api/members/mbr-001/points', { delta: 100 }) at repo/api_tests/http-layer.test.js:295.
- Response checks include status and payload schema/content assertions, e.g. assertSessionSchema/assertMemberSchema/assertAttendanceSchema and status checks throughout repo/api_tests/http-layer.test.js.

## Tests Check

Depth and sufficiency:
- Success paths: present across all 22 endpoints (status 2xx checks in repo/api_tests/http-layer.test.js).
- Failure paths: explicit 401/403/404/422 assertions for most routes (same file).
- Auth/permissions: strong coverage through role-based checks across admin/frontdesk/coach/auditor in repo/api_tests/http-layer.test.js and repo/api_tests/security-e2e.test.js.
- Validation/edge cases: present (bad IDs, malformed backup JSON, duplicate/invalid domain operations).
- Integration boundaries: HTTP contract suite plus service-level API suites provide layered verification.

Potential weaknesses:
- Some endpoint tests assert status without deep body schema in failure branches (acceptable but less diagnostic).
- No dedicated standalone backend server binary; HTTP tests exercise the test server wrapper (repo/api_tests/mock-server.js), not a production server artifact.

run_tests.sh compliance:
- Docker-based execution path confirmed in repo/run_tests.sh (docker build and docker run commands).
- No local package install requirement in script.

## End-to-End Expectations

Type applied: web (not fullstack).

Assessment:
- Full FE<->BE E2E is not strictly applicable because architecture declares a browser-resident SPA with virtual HTTP contract testing.
- Compensation present: strong API contract tests + broad frontend/component tests + role/security E2E service tests.

## Test Coverage Score (0-100)

Score: 92

## Score Rationale

- +40: Endpoint coverage completeness (22/22 HTTP endpoints covered).
- +20: True no-mock HTTP route execution via real TCP loopback.
- +16: Strong auth/role/failure-path testing depth.
- +10: Broad frontend component/render coverage.
- +6: Unit coverage breadth across domain and adapters.
- -0: No critical mock-overuse detected on API HTTP path.
- -4: Missing direct standalone tests for some shared UI components.
- -2: HTTP layer is a test harness server wrapper rather than a production server entrypoint.

## Key Gaps

1. Shared UI components lacking direct tests:
	 - AlertBanner.svelte, DocumentPreview.svelte, Layout.svelte, RiskOverrideModal.svelte.
2. No isolated tests for mock-server handler function itself (coverage is integration-style via HTTP suite).

## Confidence & Assumptions

- Confidence: high.
- Assumptions:
	- Endpoint inventory source is repo/api_tests/mock-server.js, consistent with repo/docs/api-spec.md scope statement.
	- No hidden server/router outside inspected files defines additional HTTP endpoints.

Final test audit verdict: PASS (with non-critical gaps).

---

# README Audit

Audit target: repo/README.md

## Hard Gate Evaluation

1. Formatting
- PASS: structured headings, tables, fenced blocks, readable ordering.

2. Startup instructions (web/fullstack gate)
- PASS: includes docker-compose up in repo/README.md:15.

3. Access method
- PASS: URL and ports provided (repo/README.md:22-25).

4. Verification method
- PASS: step-by-step verification flow provided (repo/README.md:90 onward).

5. Environment rules (no runtime installs/manual setup)
- PASS: explicitly prohibits local npm install/run (repo/README.md:35).
- PASS: container-only workflow stated in multiple sections.

6. Demo credentials (auth present)
- PASS: username/password/role table present in repo/README.md:39 onward.
- PASS: roles covered: Administrator, Front Desk Staff, Coach, Auditor.

## Engineering Quality Assessment

- Tech stack clarity: strong (Svelte, Vitest, Docker, Nginx, layered architecture described).
- Architecture explanation: strong and explicit layer boundaries.
- Testing instructions: strong; command matrix and suite descriptions provided.
- Security/roles: detailed and role-by-role.
- Workflows/presentation: comprehensive, arguably oversized but still coherent.

## High Priority Issues

- None.

## Medium Priority Issues

1. Project type token is not in strict canonical set literal form.
	 - Found: "Web Application" at repo/README.md:3.
	 - Strict canonical set expected by prompt: backend/fullstack/web/android/ios/desktop.
	 - Classification is still inferable as web, so this is not a hard-gate failure.

## Low Priority Issues

1. README includes a very large acceptance checklist that mixes implementation claims with usage guidance, reducing auditability by readers.

## Hard Gate Failures

- None.

## README Verdict

PASS

Final README audit verdict: PASS.
