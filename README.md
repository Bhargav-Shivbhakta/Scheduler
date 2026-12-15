# Scheduler

A general scheduling platform for universities. First use case: **exam proctoring** —
professors post exams, ISAs claim proctoring slots, check in with a personal code, and the
department sees coverage and hours in one place.

**Status:** Phase 1 (foundations). No application code yet: the system design pack is
verified and waiting for approval.

Start here:

- `HANDOFF.md` — what this is, where it stands, what is blocked, how to resume.
- `CLAUDE.md` — rules for AI agents working in this repo.
- `docs/` — product spec, architecture, decisions, verification, data, process.

| Folder | Holds |
| --- | --- |
| `docs/product/` | Product rules (Plan & Spec) |
| `docs/architecture/` | System design pack, diagrams |
| `docs/decisions/` | Decision log |
| `docs/verification/` | Independent verification reports |
| `docs/data/` | Data analyses (no real personal data) |
| `docs/process/` | Teams, workflow, documentation standards |
| `docs/history/` | Session records |

Planned code layout (Phase 2 onward): `apps/web/`, `packs/<usecase>/`, `engines/<name>/`,
`platform/firebase/`, `tools/`.
