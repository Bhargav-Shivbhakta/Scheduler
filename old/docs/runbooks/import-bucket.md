# Runbook: the import bucket

Raw spreadsheets uploaded for import live in one dedicated bucket (`IMPORT_BUCKET`). They hold ISA names and emails, so a deleted file must really be gone. Decisions: T-54, T-61.

## 1. Required bucket settings

The committed config is `platform/firebase/import-bucket.json`. The check `pnpm deploy:check-import-bucket` fails on any difference that matters:

| Setting | Value | Why |
|---|---|---|
| Object versioning | off | no hidden old copy after delete |
| Soft delete | 0 seconds | a delete is final |
| Lifecycle | `Delete` at 7 days or less | backstop for an upload nobody used |
| Uniform bucket-level access | on | no per-object ACLs |
| Public access prevention | enforced | never public |
| CORS | see section 2 | browser upload only |

CI runs the check with `--dry-run` against the committed file. **The deploy script (`tools/deploy/deploy.sh`) runs it against the live bucket (`--bucket "$IMPORT_BUCKET"`) before `firebase deploy`, and refuses to run without `IMPORT_BUCKET`.** Do not deploy by another route.

Apply the config to a new bucket:

```
gcloud storage buckets update gs://$IMPORT_BUCKET --versioning-disabled --soft-delete-duration=0 \
  --lifecycle-file=<(jq '.lifecycle' platform/firebase/import-bucket.json) \
  --cors-file=<(jq '.cors' platform/firebase/import-bucket.json)
```

## 2. CORS

The browser uploads with a signed PUT link, so the bucket needs CORS. The rule must name only the app's own https origins (replace `https://scheduler.example.edu` in the committed file with the real origins before go-live), allow method `PUT` only, and expose only `Content-Type` and `x-goog-content-length-range`. A wildcard origin, any other method or any other header fails the check.

## 3. Functions: never enable heap or debug snapshots (Legal L-8)

Import functions hold raw files and parsed rows in memory. Never turn on heap snapshots, debug snapshots, profiler heap capture or verbose request logging on any function that imports `engines/import`. Check this in the Cloud Functions settings before each go-live and after any platform change.

## 4. Temporary holds follow legal holds

A legal hold covering imports (category `imports`, `enrollment`, `all`, or none) must stop the bucket lifecycle rule from deleting the raw file, because lifecycle rules do not look at our holds. So:

- At upload, if a hold already covers the unit or subject, `startImport` sets a GCS **temporary hold** on the object at once.
- The hourly job `importObjectHolds` lists the bucket, sets a temporary hold on every object covered by an active hold, and releases it when the hold ends. Each change writes an audit entry (`import.objectHeld`, `import.objectReleased`). If holds cannot be read, objects are treated as held.
- An object with no hold that is 6 days old is deleted by the job, with a destruction record, one day before the lifecycle rule would delete it.
- The engine releases a hold on an object just before it deletes it itself, and audits that.

If the job fails it logs `ALERT import hold sync failed`. Fix it the same day; until it runs, a new hold is not yet on older objects.

## 5. Unblocking a blocked unit

Due roster removals run per unit. After 3 failures for one unit and term the unit is **blocked** (audit `import.removalsBlocked`, log `ALERT import removals blocked`); other units keep running. To unblock: find and fix the cause (check the log line and the audit entry), then delete the document `orgs/{orgId}/units/{unitId}/removalState/{termId}` (Firestore console, by a person with ops access; record it in the ops log). The next daily run retries the unit.

Jobs deferred by a hold or unreadable holds come back on their own (1 hour, doubling to 24 hours). Nothing to do.

## 6. Records-request export

For a legal or records request that needs import history: export the audit entries for the unit (`import.*` actions) and the destruction records (`orgs/{orgId}/destructionRecords`). They hold counts, times and hashed file names only, never names, emails or IDs. The write-once export tool is a go-live item in `HANDOFF.md`; until it exists, ask the CTO to run the export and record the request.
