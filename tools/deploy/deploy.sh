#!/usr/bin/env bash
# Deploy. The import-bucket check is a required step: if the live bucket's settings are wrong
# (versioning, soft delete, lifecycle, CORS) nothing is deployed (T-54 (5), T-61).
set -euo pipefail
: "${IMPORT_BUCKET:?Set IMPORT_BUCKET to the import bucket name}"
cd "$(dirname "$0")/../.."
pnpm check
pnpm deploy:check-import-bucket --bucket "$IMPORT_BUCKET"
firebase deploy --config platform/firebase/firebase.json --only firestore,storage,functions
