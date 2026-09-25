# Archive Report: elite-commerce-mvp

**Verdict**: FULL ARCHIVE
**Date**: 2026-09-25
**Mode**: openspec
**Change folder**: moved to `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`

## Verification Gate

- `verify-report.md` verdict: **PASS WITH NOTES**, 0 blockers, 0 critical findings.
- Requirements 30/30 and scenarios 35/35 covered by automated tests on revision `78f79e1`.
- All 34 tasks in `tasks.md` are complete; none were marked complete without a passing test or a reviewed artifact.

## Archived Capabilities (synced to `openspec/specs/`)

| Domain | File | Status | Requirements |
|---|---|---|---|
| order-lifecycle | `openspec/specs/order-lifecycle/spec.md` | Created | 5 |
| topups | `openspec/specs/topups/spec.md` | Created | 4 |
| print-jobs | `openspec/specs/print-jobs/spec.md` | Created | 4 |
| catalog | `openspec/specs/catalog/spec.md` | Created | 2 |
| payments | `openspec/specs/payments/spec.md` | Created | 3 |
| agent-channel | `openspec/specs/agent-channel/spec.md` | Created | 5 |
| admin-console | `openspec/specs/admin-console/spec.md` | Created | 5 |
| guided-discovery | `openspec/specs/guided-discovery/spec.md` | Created | 2 |

No main spec existed before this change, so no delta was destructive.

## Carried Forward to the Pilot (not blockers)

1. Run the Bimóvil smoke test on the shop PC against the real form and adjust `BIMOVIL_SELECTORS` if needed.
2. Point `ELITE_CONNECTOR_URL` at the shop's Elite Intel and confirm the first synced transaction.
3. Exercise the print dialog (SumatraPDF) and DOCX conversion (LibreOffice) on the shop PC.
4. Add a timing test for the 30 s resend of unacknowledged dispatches.
5. Replace reference plans and print rates with the owner's real values from the admin console.
