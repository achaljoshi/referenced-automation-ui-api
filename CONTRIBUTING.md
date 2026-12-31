# Contributing to referenced-automation-ui-api

The shared rules (tests with negative controls, no hard waits, no secrets, ADRs, review checklist, deprecation policy) are in
[`referenced-automation-utils/docs/governance/CONTRIBUTING.md`](../referenced-automation-utils/docs/governance/CONTRIBUTING.md).
Release and upgrade steps: [`RELEASING.md`](../referenced-automation-utils/docs/governance/RELEASING.md). Decisions: [`docs/adr`](../referenced-automation-utils/docs/adr/README.md).

## Before you push
```bash
npm run lint && npm run typecheck && npm test && npm run security
```
Windows PowerShell 5.1 has no `&&` (PowerShell 7 and cmd.exe do): run the four commands one per line (a `;` would carry on after a failure):
```powershell
npm run lint
npm run typecheck
npm test
npm run security
```
`npm test` runs `bddgen` first (it generates the Gherkin tests into `.features-gen/`).

## Reading a new environment variable
Document it in `.env.example` (the same block as the others: what it is for, `Read from`, `Values`, `Default | Required | Secret`, `Example`) and add a row to the README "Configuration reference" table. A secret also goes into `.env.local.example`. `features/framework-compliance.feature` fails until the code, `.env.example`, the table and `.env.local.example` agree. In docs, show an environment variable for bash AND PowerShell (`$env:NAME = "value"; npx playwright test`); the same compliance feature fails on a POSIX-only snippet.

Update `CHANGELOG.md`. This repo is in the chain `utils` -> `api`/`ui` -> `sap` -> `ui-api`: nothing depends on this repo.

## BDD-only tests (family rule, decided 2026-12-20; scope corrected 2026-12-29)

This repo is one of the three **consumer repos** in the `referenced-automation-*` family
(`api`, `ui`, `ui-api`): **every test in this repo must be a playwright-bdd test** — a
`.feature` file plus step definitions (`features/`, `features/steps/`). Plain
Playwright `*.spec.ts` tests are not allowed here. This repo is also the family's top
consumer, so it is where the SAP and SAS behaviour scenarios live (the SAS ones under
`features/sas/`, the SAP ones as the `sap-*.feature` scenarios), with steps importing
the `sap`/`sas` packages: a consumer of `sap`/`sas` necessarily has `ui` + `api` too,
and hosting those features in `api` or `ui` would create dependency cycles.

- New tests are written as scenarios from the start. Do not add a plain `*.spec.ts`.
- Support code is not a test and is unaffected: `tests/support/**`, step definitions, and
  `tests/auth.setup.ts` stay as plain TypeScript.
- Framework-internal behaviour is tested through scenarios too, using internal step
  vocabulary — not by keeping a plain spec "just for the library".
- Converters and recorders in the consumer repos must generate `.feature` + steps, never
  specs. (The converters in the utility repos generate `.feature` files too — that is
  their product, for consumers to run.)
- The **utility repos** (`utils`, `sap`, `sas`) are **exempt** from this rule: they hold
  each system's functions and test them with plain unit specs, and have no BDD. Do not
  "fix" that.
- History: the plain specs that existed when this rule was decided are inventoried in
  `docs/BDD_CONVERSION.md` with a category, a target feature and the completed outcome for
  every file. The plain-spec projects have been removed from `playwright.config.ts`; the
  only projects are `setup` (for `tests/auth.setup.ts`) and `bdd`.
