#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────
# run_tests.sh — One-click, reproducible test execution in Docker.
#
# Builds a test image, installs dependencies inside the container,
# runs unit_tests then api_tests with coverage gates, and exits
# non-zero on ANY failure.
#
# Usage:  ./run_tests.sh           (runs both suites)
#         ./run_tests.sh unit      (unit only)
#         ./run_tests.sh api       (api only)
# ──────────────────────────────────────────────────────────────────
set -euo pipefail

IMAGE_NAME="lspa-test-runner"
SUITE="${1:-all}"

echo "════════════════════════════════════════════════════"
echo "  Building test container …"
echo "════════════════════════════════════════════════════"
docker build -f Dockerfile.test -t "$IMAGE_NAME" . --quiet

run_suite() {
  local name="$1"
  local cmd="$2"
  echo ""
  echo "════════════════════════════════════════════════════"
  echo "  Running: $name"
  echo "════════════════════════════════════════════════════"
  docker run --rm "$IMAGE_NAME" $cmd
}

EXIT_CODE=0

if [ "$SUITE" = "unit" ] || [ "$SUITE" = "all" ]; then
  run_suite "Unit Tests (domain-rules + persistence-adapters)" \
            "npx vitest run --config vitest.config.unit.js" || EXIT_CODE=1
fi

if [ "$SUITE" = "api" ] || [ "$SUITE" = "all" ]; then
  run_suite "API Tests (application-services contracts)" \
            "npx vitest run --config vitest.config.api.js" || EXIT_CODE=1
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
