# Verification — Rules catalog (`docs/rules/rules.yaml`), 2026-12-15

Built by the Inspection team (Claude Sonnet). Verifier: fresh session, Claude Sonnet, read only.

| Round | Result |
| --- | --- |
| 1 | 339 rules; numbers accurate; no superseded rule active. Missing: all rules from decisions P-22–P-24, T-13, T-14; stale "not covered" lists; 5 compound rules; 4 untestable; 1 duplicate; 2 privacy rules under-rated. **Needs rework.** |
| — | CTO overruled a blanket exemption of UX/A11Y/DOC from the critical-rule test check: every critical rule now needs an automated proof of the right kind (manual sign-off only for DOC where automation is impossible). |
| 2 | All round-1 findings resolved. 368 rules (367 active: 181 critical, 150 major, 36 minor; 1 retired). One fix: legal-gate rules R-DOC-013..015 needed an automated check → set to `ci-check` (+ manual) by the CTO. **Approve.** |

Accepted minor: the yaml header comment and README both list not-yet-designed rules; kept in step manually.
