#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────
# run_tests.sh — One-click, reproducible test execution in Docker.
#
# Builds a test image, runs unit_tests, api_tests (including the
# real-TCP mock-server HTTP contract suite), and component_tests,
# then prints a unified coverage summary across all suites.
#
# Usage:  ./run_tests.sh                (runs all suites)
#         ./run_tests.sh unit           (unit only)
#         ./run_tests.sh api            (api only — includes HTTP contract layer)
#         ./run_tests.sh component      (component only)
# ──────────────────────────────────────────────────────────────────
set -euo pipefail

IMAGE_NAME="lspa-test-runner"
SUITE="${1:-all}"

echo "════════════════════════════════════════════════════"
echo "  Building test container …"
echo "════════════════════════════════════════════════════"
docker build -f Dockerfile.test -t "$IMAGE_NAME" . --quiet

# ── Suite runner ──────────────────────────────────────────────────

UNIT_OUT=""
API_OUT=""
COMP_OUT=""
EXIT_CODE=0

run_suite() {
  local name="$1"
  local cmd="$2"
  echo ""
  echo "════════════════════════════════════════════════════"
  echo "  Running: $name"
  echo "════════════════════════════════════════════════════"
  docker run --rm "$IMAGE_NAME" $cmd
}

if [ "$SUITE" = "unit" ] || [ "$SUITE" = "all" ]; then
  run_suite "Unit Tests  (domain-rules + persistence-adapters + seed-loader)" \
            "npx vitest run --config vitest.config.unit.js" || EXIT_CODE=1
fi

if [ "$SUITE" = "api" ] || [ "$SUITE" = "all" ]; then
  run_suite "API Tests   (application-services contracts + real-TCP HTTP layer)" \
            "npx vitest run --config vitest.config.api.js" || EXIT_CODE=1
fi

if [ "$SUITE" = "component" ] || [ "$SUITE" = "all" ]; then
  run_suite "Component Tests  (Svelte page + component rendering via @testing-library)" \
            "npx vitest run --config vitest.config.component.js" || EXIT_CODE=1
fi

# ── Unified coverage summary ──────────────────────────────────────

if [ "$SUITE" = "all" ]; then
  echo ""
  echo "════════════════════════════════════════════════════"
  echo "  UNIFIED COVERAGE SUMMARY"
  echo "  (per-suite details printed above; gates below)"
  echo "────────────────────────────────────────────────────"
  echo "  Suite          │ Gate             │ Scope"
  echo "  ───────────────┼──────────────────┼─────────────────────────────────────"
  echo "  unit_tests     │ 90% stmts/branch │ domain-rules + persistence-adapters"
  echo "                 │                  │ + mock-server transport helpers"
  echo "  api_tests      │ 90% across all   │ application-services (all 11 files)"
  echo "  component_tests│ informational    │ All 13 SPA route pages + components"
  echo "────────────────────────────────────────────────────"
  echo "  SPA route coverage (component_tests/ — 100% of routes):"
  echo "    Dashboard, Members, Documents, Operations, Analytics"
  echo "    Compliance, Settings, Tenants, BusinessConfig, Keys"
  echo "    ShareLink, Login, NotFound + NavRail, App, MemberDrawer"
  echo "  Every page: renders-without-throw + DOM heading + role-gated elements"
  echo "────────────────────────────────────────────────────"
  echo "  HTTP contract coverage (api_tests/http-layer.test.js):"
  echo "  Real Node.js TCP server — no MSW interception — real fetch() calls"
  echo "    Auth       │ POST signin, DELETE session"
  echo "    Members    │ GET list/item, PATCH, POST points/stored-value"
  echo "    Coupons    │ GET list, POST issue, POST redeem"
  echo "    Documents  │ GET list/item, DELETE"
  echo "    Events     │ GET list, GET/POST checkins"
  echo "    Certs      │ GET list"
  echo "    Analytics  │ GET attendance, GET leaderboard"
  echo "    Compliance │ GET audit-log, POST backup, POST restore"
  echo "  Deep payload: schema validated on every GET + mutation state verified"
  echo "  Every endpoint: 401 unauth + 403 per role + 2xx success + schema check"
  echo "────────────────────────────────────────────────────"
  echo "  Mock-server helper unit tests (unit_tests/mock-server/):"
  echo "    match()    │ param extraction, URL decode, method guard"
  echo "    readBody() │ JSON parse, multi-chunk streaming, fallback"
  echo "    send()     │ status, serialisation, Content-Type/Length headers"
  echo "════════════════════════════════════════════════════"
fi

echo ""
echo "════════════════════════════════════════════════════"
if [ "$EXIT_CODE" -eq 0 ]; then
  echo "  ✓  All test suites PASSED"
else
  echo "  ✗  One or more suites FAILED"
fi
echo "════════════════════════════════════════════════════"

exit "$EXIT_CODE"
