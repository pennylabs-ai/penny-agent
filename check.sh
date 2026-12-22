#!/usr/bin/env bash
# Builds the core, checks its proofs, renders the SDK's copy of it, and runs every test.
# Run it after any change in core/. What it regenerates belongs in the same commit.
set -euo pipefail
cd "$(dirname "$0")"
stored=conformance/traces.jsonl.gz
fresh=$(mktemp)
trap 'rm -f "$fresh"' EXIT

echo "- the Lean core and its proofs"
(cd core && lake build --quiet)
penny=core/.lake/build/bin

echo "- the generated TypeScript core"
(cd core && lake exe render typescript ../typescript/src/core.ts)

echo "- the stored traces"
"$penny/traces" 1 30 60 > "$fresh"
gzip -dc "$stored" 2>/dev/null | cmp -s - "$fresh" || gzip -n -9 < "$fresh" > "$stored"

echo "- types, the code in the docs, and tests"
(cd typescript && npm run --silent check && npm test --silent)

seed=${SEED:-$(date +%s)}
echo "- new random conversations, in Lean and in TypeScript (SEED=$seed)"
"$penny/traces" "$seed" 200 80 | node typescript/test/replay.ts | head -1
