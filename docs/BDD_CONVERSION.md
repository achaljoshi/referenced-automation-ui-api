# BDD conversion traceability — referenced-automation-ui-api

Phase 0 (2026-12-20), branch `muse/bdd-only`. One row per plain `*.spec.ts` under `tests/` at the Phase 0 baseline.
Categories per BDD_ONLY_CONVERSION_PLAN §2: A convert · B convert via internal steps · C meta/guard · D regenerate · E merge/delete (candidate — only after the line-by-line coverage check in that repo's phase).
`UNCERTAIN` in a row means the classification or approach genuinely needs a decision in that repo's phase — it is not a guess dressed up as a fact.

**Inventory: 8 plain specs, 8 existing feature files.** Category totals: A=1, B=1, C=2, D=3, E=1.

Existing features: `features/hybrid-login.feature`, `features/mocked-profile.feature`, `features/order-to-cash-trace.feature`, `features/order-to-cash.feature`, `features/remote-host.feature`, `features/sap-sales-order.feature`, `features/saved-login.feature`, `features/session-validation.feature`

| Spec | Cat | Existing feature coverage | Target feature / steps | Disposition |
|---|---|---|---|---|
| `tests/apiMethods.spec.ts` (29 lines) | E | Partial-to-yes: single test demos ApiClient+MockServer+steps exports, all exercised by hybrid features | features/mocked-profile.feature / hybrid-login.feature | Candidate E — coverage check in Phase 3; if the export-surface assertion is not scenario-covered, becomes B (utils-contract style feature) |
| `tests/converters.spec.ts` (46 lines) | D | N/A — generated-output guard | Drift guard over generated api/ui outputs: becomes a guard over generated FEATURES (D3) | Regenerate/re-point after api+ui converters emit BDD |
| `tests/envDocs.spec.ts` (439 lines) | C | N/A — meta/guard | features/framework-compliance.feature (D1) | Convert to compliance feature (D1) |
| `tests/generated/api/auth.spec.ts` (89 lines) | D | N/A — generated output | Regenerate via converted api-curl-to-playwright as feature | Regenerate; delete plain output |
| `tests/generated/ui/profile-and-dashboard.spec.ts` (37 lines) | D | N/A — generated output | Regenerate via converted ui-codegen-to-playwright as feature | Regenerate; delete plain output |
| `tests/sapHelpers.spec.ts` (34 lines) | A | Partial: sap-sales-order.feature uses SAP helpers end-to-end but does not isolate these two helpers | Extend features/sap-sales-order.feature with helper scenarios (byControlId, waitForUI5Ready) | Convert |
| `tests/utilsMethods.spec.ts` (20 lines) | B | None | New features/utils-contract.feature | Convert via internal steps |
| `tests/windowsDocs.spec.ts` (262 lines) | C | N/A — meta/guard | features/framework-compliance.feature (D1) | Convert to compliance feature (D1) |

Notes: test counts were extracted statically; specs that generate cases dynamically report 0 extracted `test()` calls and are flagged in their row. No spec has been converted yet — this table is the Phase 0 deliverable and the checklist for this repo's conversion phase.
