# Reports export bucket

CSV exports are written to a private Cloud Storage bucket named by the `REPORTS_BUCKET` parameter.

- Uniform bucket-level access, public access prevention enforced.
- Object versioning off; soft delete retention 0 days.
- Lifecycle rule: delete objects older than **2 days**. This is a backstop only (Legal L13-7). The cleanup job deletes at 24 hours, pages through every export, and writes a destruction audit entry for each deletion first; a 1-day rule could delete a file before its record exists.
- Only the Functions service account may read or write. Downloads use v4 signed URLs of at most 15 minutes.
- Object path: `exports/{org}/{unit}/{fileId}.csv`.
