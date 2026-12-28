import { loadRepoFiles } from './files';
import { formatViolation, runChecks } from './run-checks';

const violations = runChecks(loadRepoFiles(process.cwd()));
for (const v of violations) console.error(formatViolation(v));
if (violations.length > 0) {
  console.error(`lint-rules: ${violations.length} violation(s)`);
  process.exitCode = 1;
} else {
  console.log('lint-rules: no violations');
}
