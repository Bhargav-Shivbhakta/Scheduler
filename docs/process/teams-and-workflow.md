# Teams and workflow

## Teams

| Team | Lead / models | Responsible for |
| --- | --- | --- |
| Leadership | CEO: Bhargav. CTO: Claude Opus | Product decisions, priorities, approvals (CEO); architecture, engine boundaries, task specs, technical sign-off (CTO) |
| Development | Claude Sonnet builders; Claude Haiku for small tasks | Engines, packs and screens, one task at a time; small refactors, formatting |
| Verification | Claude Opus for critical code, Claude Sonnet for routine code — always a fresh session | Reviewing every task against its spec; tests that try to break it; approve or send back |
| Cybersecurity | Claude Opus | Threat model, security-rule design and review, tenant-isolation tests, dependency scanning, pre-release audit, HECVAT answers |
| Legal and compliance | Claude Opus, fresh session, reviews every new feature; a human lawyer approves | FERPA and data agreements, accessibility (VPAT), privacy policy and terms, breach plan, state-by-state checks |
| Data | Claude Sonnet; Claude Haiku for clean-up | Data model, import templates and checks, migrations, test data, forecasts and reports |
| Design | Claude Sonnet | Design system, screen designs, accessibility checks, consistency |
| Inspection | Claude Sonnet maintains the rules catalog; Claude Opus inspects critical rules, fresh session | `docs/rules/rules.yaml` (every rule with an ID), the Rule Inspector in CI, the traceability report, and a spot-check before every phase gate that tests really prove each rule |
| Documentation | Claude Sonnet (Haiku for formatting) | Keeps the repo complete enough to resume with no chat: `HANDOFF.md`, `CLAUDE.md`, `docs/`, changelog, decision log, verification records |

Critical code (always Opus verification): sign-in, tenant isolation, security rules, claim/drop/hold
transactions, check-in codes, billing.

## Task lifecycle

1. **Spec** — CTO writes the task: goal, rules from the Plan & Spec it implements, files it
   may touch, tests that prove it, definition of done.
2. **Build** — a build agent on its own branch; code + tests; CI must pass.
3. **Verify** — fresh-session verifier reads the spec and the diff, writes tests that try to
   break it, reports findings with severity (Critical / Major / Minor) and a verdict.
4. **Fix** — back to build until the verifier approves. Disagreements go to the CEO.
5. **Inspect** — the Rule Inspector confirms every rule the task touches has a passing, tagged test; rule statuses in `docs/rules/rules.yaml` move forward.
6. **Legal review** — the Legal team checks the feature against privacy (FERPA, state law), employment, accessibility, communications, IP and contract rules, and records the result in `docs/legal/reviews/`. An open High risk blocks the feature.
7. **Record** — verification report in `docs/verification/`; decisions in `docs/decisions/`.
8. **CEO review** — on staging; approval recorded; then merge and deploy.

## Token efficiency

- Each agent gets only its task spec and the files it touches.
- Specs and decision records are the shared memory between agents.
- A verifier never reviews code from its own session.
- Escalate to Opus only when a Sonnet agent fails the same task twice.

## Working style requested by the CEO

- Keep a task running until the CEO says stop, wait or end; work on the next thing in parallel.
- Fast, but nothing rushed or unverified: "flawless" is the bar.
- Minimal effort for professors, ISAs and admins in every design choice.
