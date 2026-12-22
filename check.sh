#!/bin/sh
# Builds the core and its proofs, renders it, and runs every check. Used by CI as well.
set -e
cd "$(dirname "$0")/core"
lake build
lake exe render typescript ../typescript/src/core.ts
lake exe traces 1 30 60 | gzip -n -9 > ../conformance/traces.jsonl.gz
cd ../typescript
npx tsc --noEmit
npm test
