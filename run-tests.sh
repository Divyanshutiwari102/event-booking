#!/usr/bin/env bash
#
# run-tests.sh — Run both test suites (backend + frontend) with coverage
# and save a readable combined report to test-report.txt at the repo root.
#
# Usage: ./run-tests.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPORT="$ROOT/test-report.txt"
: > "$REPORT"

{
  echo "=============================================="
  echo " Event Booking — Test Report"
  echo " Generated: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "=============================================="
  echo

  echo "--- Backend (NestJS + Jest + Supertest) ---"
  ( cd "$ROOT/backend" && npm test -- --coverage )
  echo

  echo "--- Frontend (React + Vitest + React Testing Library) ---"
  ( cd "$ROOT/frontend" && npx vitest run --passWithNoTests --coverage )
  echo

  echo "Report saved to $REPORT"
} 2>&1 | tee "$REPORT"