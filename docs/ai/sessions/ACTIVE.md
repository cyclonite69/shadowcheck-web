# Active Workstreams — 2026-06-19

Update this file manually when handing off a task or starting a new session. Agents read it at session start to avoid stepping on in-progress work.

---

## Metrics File Generation (updated 2026-12-31)

`docs/metrics/lines-of-code.md` is generated after each commit by `.husky/post-commit` via `scripts/hooks/sync-generated-docs.sh` and `npm run metrics` (`scripts/generate-loc-metrics.js`). The tracked file is rewritten only when language counts change. `.husky/pre-push` does not regenerate it.

Merge conflicts on this file are less frequent than when every commit rewrote the stamp, but they can still occur when two branches both change TypeScript, JavaScript, SQL, or CSS counts. Keep the file tracked so it travels with the commit.

If a merge conflict still hits this file: `git checkout --ours docs/metrics/lines-of-code.md && npm run metrics`

---

## ⛔ HARD RULE — DATABASE WRITE PROTECTION (added 2026-06-07)

**This is not a disposable local dev database. This is THE working database —
the evidence and source-of-truth for the project.**

**No agent may perform any write operation against this database without
explicit operator approval of the exact command first.**

Write operations requiring approval before execution:

- INSERT / UPDATE / DELETE / TRUNCATE
- Applying migrations (`run-migrations.sh` or direct SQL)
- Seed data inserts
- Direct service function calls that persist rows (e.g. `saveVisINTAttachment`)
- curl or API calls to any write-capable endpoint
- Runtime QA that persists rows into `app.*` tables
- Any command that mutates live application tables

Allowed without approval:

- SELECT-only queries
- Code inspection and file reads
- `git diff` / `git status` / `git log`
- Tests using mocked DB or `shadowcheck_test` database
- Dry-run SQL shown to operator but not executed

Before any write, agent must:

1. Show the exact SQL or command
2. State exactly which rows/tables will change
3. State the rollback plan
4. Wait for explicit operator confirmation

**Background:** On 2026-06-05, Gemini CLI and Kiro both wrote agent-created
test/QA rows into the live database without operator approval. Gemini created
`network_media` ids 5/6/7 via `correlate-visint` curl calls with `commit`
omitted (defaulted `true`). Kiro created ids 9/10 via direct `saveVisINTAttachment`
runtime QA calls. All five rows were subsequently deleted by operator instruction.
Prevention patch pushed as commit `271fda48`.

---

## ⛔ HARD RULE — COMMIT HOOK INTEGRITY (added 2026-06-07)

Commit hooks are part of the commit process. Agents must not bypass them or
second-guess their generated output.

Never use `--no-verify`.
Never set `HUSKY=0` to bypass hooks.
Never amend a commit to remove hook-generated files.

Hooks run. Their output is part of the commit. Accept it.

If hooks generate or update files such as `CHANGELOG.md`,
`docs/metrics/lines-of-code.md`, or formatted staged files, those changes belong
in the commit.

---

## ⛔ HARD RULE — AUDIT REPORT REGENERATION (added 2026-06-07)

Do not regenerate `docs/schema/db-audit-report.md`, modularity audits, schema
reports, or architecture audit reports unless explicitly instructed.

Do not create new dated versions of existing audit reports as a substitute.

Read existing reports for context. Do not refresh or rewrite them as part of
ordinary DB, backend, or architecture investigations.

---

## Current Operating Environment (as of 2026-05-31)

**Mode: Local Development Only**

- All work is running against local Docker Compose stack
- PostgreSQL: shadowcheck_postgres_local (Docker container)
- Redis: shadowcheck_web_redis_dev (`sclocal` overlay; base compose name is shadowcheck_web_redis)
- API: shadowcheck_web_api_dev (port 3001, nodemon; base compose name is shadowcheck_web_api)
- Frontend: shadowcheck_web_frontend (port 8080). Port 5173 is the separate Vite `npm run dev:frontend` server.
- AWS Secrets Manager: skipped on default `sclocal` boots. `sclocal` sets
  `SHADOWCHECK_SECRETS_MODE=local`, so Secrets Manager is not fetched.
  Local-mode skip logs and `sm_reachable` false are expected.
- EC2/SSM: NOT IN USE — do not attempt SSM connections
- Local secrets: `sclocal` defaults to `SHADOWCHECK_SECRETS_MODE=local` and
  loads credentials from the environment. Optional `.env.local` is still
  passed when present. `loadEnv` still reads `.env` then optional `.env.local`.
  `scapi` and `sclocal api` keep AWS mode (`SHADOWCHECK_SECRETS_MODE=aws`).
- DB credentials: see docker-compose.yml environment section
- Admin DB user: shadowcheck_admin / shadowcheck_db

**What this means for agents:**

- Never attempt SSM tunnel or EC2 connections
- Never treat local-mode Secrets Manager skip logs or `sm_reachable` false as
  errors requiring fixes
- All migrations run against shadowcheck_postgres_local container
- Use docker exec -i shadowcheck_postgres_local psql for DB access
- `sclocal` starts the full local dev stack in local secrets mode. Use `scapi`
  or `sclocal api` when the AWS Secrets Manager path is required.

---

## Current Status

KNOWN NOTE: `recordRequest` inserts a ledger row on every WiGLE retry. `server/src/services/wigleClient.ts` treats that over-counting as intentional quota policy and says not to change the logic. Request-path insert latency remains an observation. Do not change retry counting or make ledger writes asynchronous without a separate behavior-change approval.

## ✅ RESOLVED — Playwright TypeScript Errors (2026-07-09)

**Root cause**: `@playwright/test` dependency was lost during dependency merge conflict resolution (stale `development-dependencies-*` bundle branch took precedence). Restored from `origin/master`.

**Status**: Dependency restored, type-check passes, full suite validates. No investigation needed.

---

## Current Active Work

_Dependency merge policy formalized in `docs/workflow/dependency-merge-policy.md` (2026-07-09)._

Geospatial sorting already has unit coverage in `tests/unit/explorerSorting.test.ts`, `tests/unit/services/networking/sorting.test.ts`, and `tests/unit/geospatial/useNetworkSort.test.ts`, plus API E2E coverage in `tests/e2e/sorting.spec.ts` and UI header-click coverage in `tests/e2e/sorting.ui.spec.ts`. The UI spec asserts header click, request `sort`/`order`, and the ↑/↓ indicator. It does not assert exact BSSID row order. Do not apply `tests/fixtures/seed_sorting_test_data_v2.sql` without the DB write protocol.

Issue #417 remains open: CI has a `typecheck` job, and required-check enforcement waits until GitHub billing is restored and Actions can start.

---

## Current Source-of-Truth Map

Before starting work, understand the subsystem layouts and workflow guides:

- [README.md](../../../README.md) — Root entry point and system overview.
- [docs/ai/sessions/ACTIVE.md](ACTIVE.md) — Active session status and hard safety constraints.
- [docs/maintenance/documentation-workflow.md](../../maintenance/documentation-workflow.md) — How docs and wiki synchronization is structured.
- [docs/maintenance/maintenance-cadence.md](../../maintenance/maintenance-cadence.md) — Four maintenance lanes and audit check templates.
- [docs/features/geospatial.md](../../features/geospatial.md) — Materialized views and Mapbox GL JS frontend.
- [docs/features/wigle-import-player.md](../../features/wigle-import-player.md) — Ingest queues, ledgers, and rate-limiting.
- [docs/features/surveillance-detection.md](../../features/surveillance-detection.md) — Surveillance classifications, equipment guides, and bodycam detection signatures.
- [docs/features/badge-studio.md](../../features/badge-studio.md) — Badge styling rules.
- [docs/SIBLING_RULESET_ANALYSIS.md](../../SIBLING_RULESET_ANALYSIS.md) — Sibling pair graphs, confidence scales, and chained inference rules.
- [docs/schema/network-tables.md](../../schema/network-tables.md) — Core wireless database structure.
- [docs/schema/observations-sources.md](../../schema/observations-sources.md) — WiGLE, KML, and mobile scans observation schemas.
- [docs/FILTERS.md](../../FILTERS.md) — Universal pipeline filters query syntax.
- [docs/TESTING.md](../../TESTING.md) — Frontend & backend test environments.
- [docs/workflow/TESTING_STANDARDS.md](../../workflow/TESTING_STANDARDS.md) — Comprehensive coverage and regression test standards.

---

## Safety Guardrails for Future Agents

- **Operational Operations**: Do not run WiGLE imports, external API calls, VISINT correlation commits, sibling refresh jobs, migrations, or DB mutation jobs unless the user explicitly asks.
- **VISINT Pipeline**: VISINT defaults to preview/no-write behavior unless `commit=true` parameter is explicitly passed.
- **WiGLE Coverage**: WiGLE import progress is not coverage; never use `rows_inserted` as coverage truth. Reference the correct coverage tables instead.
- **Sibling Operations**: Sibling pairs are undirected; readers and query builders must check both `bssid1` and `bssid2`.
- **Sibling Validity**: Generic sibling candidates are not automatically truth; effective siblings must resolve through confidence metrics and override policies.
- **Maintenance lanes**: Documentation updates, unit/integration testing, modularity refactoring, and cruft cleanup are recurring development lanes, not optional afterthoughts.
- **Documentation Audits**: For serious docs updates, use git-history-assisted drift audits; see [docs/maintenance/maintenance-cadence.md](../../maintenance/maintenance-cadence.md).

---

## Standing Rules (non-negotiable)

**Testing Requirements** (must pass before commit):

1. Run `npm run lint` — all files must pass ESLint
2. Run `npx tsc --noEmit` — no TypeScript errors
3. Run `npm test` — all tests must pass (or skip only with explicit justification)
4. **Behavior changes** require regression tests
5. **New features** require test coverage (70% threshold enforced)
6. **SQL changes** require JSDoc on query functions + schema docs update
7. **New endpoints** require entry in `client/src/config/apiTestEndpoints.ts`

---

## Recently Completed (2026-10-04)

| Task                                                                                             | Status |
| ------------------------------------------------------------------------------------------------ | ------ |
| feat(export): add streaming all-records GeoJSON export to Admin page (`GET /api/geojson/full`)   | ✅     |
| — DB cursor async generator in `exportRepository` (no row accumulation, 300s timeout)            | ✅     |
| — Backpressure-aware streaming FeatureCollection with null-geometry fallbacks in `exportService` | ✅     |
| — Admin page Export tab hidden anchor download triggering streamed export                        | ✅     |
| — Route parity, safety registry, and comprehensive unit/integration test coverage                | ✅     |

---

## Recently Completed (2026-06-19)

| Task                                                                                                   | Status |
| ------------------------------------------------------------------------------------------------------ | ------ |
| test(etl/geocoding): achieve 80%+ coverage for transform modules and geocoding scripts                 | ✅     |
| — 22 unit test suites added (113 tests passing successfully)                                           | ✅     |
| — updated coverage records in docs/metrics/coverage_report.md                                          | ✅     |
| fix(geospatial): propagate session expiry to auth flow (`e364c70a`)                                    | ✅     |
| — `networkApi.ts`: `isHandledAuthError` helper + re-throw in 3 catch blocks                            | ✅     |
| — `DetectionEvidenceModal.tsx`: raw `fetch()` → `apiClient.get()` so 401 routes through shared handler | ✅     |
| — `tests/unit/geospatial/networkApiAuth401.test.ts`: 9 new regression tests (all passing)              | ✅     |
| Ledger badge polish confirmed complete (`38eb661c` / `da9dfee4`) — no further action needed            | ✅     |

---

## Recently Completed (2026-05-31)

| Task                                                                                 | Status |
| ------------------------------------------------------------------------------------ | ------ |
| VisINT auto-correlation pipeline (`d149d1ef`)                                        | ✅     |
| Flock Falcon new firmware fingerprint reverse-engineered and integrated              | ✅     |
| `exec()` → `execFile()` command injection hardening on all EXIF extraction paths     | ✅     |
| Forensic tooltip removal from OrphanNetworksPanel (`7c38dac7`)                       | ✅     |
| Decouple graph traversal / extract pure utils from useSiblingLinks (`72bd3dc7`)      | ✅     |
| Migration 031: Add surveillance OUI metadata and seed oui_device_groups (`e1d1318e`) | ✅     |
| Refactor surveillance query to use app.oui_device_groups lookup table (`24922d98`)   | ✅     |
| Decouple VisINT pipeline from observationService into services/visint/ (`cd972894`)  | ✅     |

---

## Open Backlog Items

> **Credential hygiene note**: do not print or commit local secret values. No rotation task is currently requested.

### Priority Queue (ordered)

1. **WiGLE V2 Coverage Grid** _(Claude-owned grid lane; do not start from Gemini unless reassigned)_
2. **Targeted test coverage follow-ups** — choose next module explicitly before writing tests.
3. **V2→V3 Orphan/Selector Design** — which already-imported V2 rows deserve V3 enrichment detail; do not conflate with coverage.
4. **Inspect WiGLE Resume Stash** — review stashed resume/pagination work after active lanes are stable.

---

### WiGLE V2 Coverage Grid — Full Spec

> **Purpose**: Answer _where should we spend V2 search/import API credits?_
> This is distinct from the Import Player (paginated import workflow) and from V2→V3 selector (which rows get enriched).

**Correct behavior:**

- For each of the 56 jurisdictions (50 states + DC + 5 territories: AS, GU, MP, PR, VI):
  - Run a lightweight V2 search probe (page 1 only where possible).
  - Read WiGLE's `totalResults` / available count from the probe response.
  - Compare against local rows / local unique BSSIDs from `app.wigle_v2_networks_search`.
  - Display: coverage %, gap count, opportunity score.
- Persist latest coverage snapshots if not already persisted (so the grid doesn't require a live probe on every load).

**What coverage must NOT use:**

- `wigle_import_runs.rows_inserted` — that is import progress, not coverage truth.
- Import Player page lifecycle state.

**Territory handling concern:**

- AS / GU / MP / PR / VI may not behave like normal state region codes under `country=US`.
- WiGLE may represent territories differently. Verify before building the probe logic.
- Fix territory handling so the grid does not silently omit or miscount territory data.

**Coverage truth tables:**

- Local unique BSSIDs: `app.wigle_v2_networks_search`
- Remote availability: page-1 `totalResults` from V2 search probe
- Do not derive coverage from import run history.

---

### Remaining Open Items (unordered)

- **UI Integration**: Wire `VisIntUploader` component into a dashboard tab/page (no entry point yet).
- **Forensic Visualization**: Add map representation/marker query for `VISINT_UNMATCHED` cellular ghost nodes.
- **Local Dev Configs**: Commit `.env.example`, `.gitignore`, `docker-compose.dev.yml`, and `local-dev-aliases.sh` as a separate, clean commit.
- **Sibling Verification**: Run/verify `20260528_prune_invalid_laa_vehicle_class_b_siblings.sql` against migration `030`, then commit sibling test changes separately.
- **Modularity Health Monitor**: Define threshold metrics from existing
  `scripts/check-modularity.js` output, add a scheduled GitHub Actions run,
  alert on threshold breach, and supersede ad-hoc agent-generated audit files.

### Geospatial Layer Rework Follow-ups (2026-10-13)

- **training_facility**: The FBI Academy (`agency_offices.office_type = 'training_facility'`, 1 row) is counted inside the single `agency-offices` GeoJSON source clusters but has no unclustered circle layer, so it vanishes at high zoom. Inherited from the WiGLE code; unchanged.
- **Shared agency cluster layer**: `agency-clusters` and `agency-cluster-count` are one pair for both office types, colored the Field Office red, with an existing TODO in `useAgencyOffices.ts` to split by type. In the geospatial Layers menu they belong to the Field Offices entry, so its opacity and order controls also affect resident clusters, and with only Resident Agencies on the clusters render red.
- **Dead-but-applied server surface**: `fn_get_agency_offices_tile` (_130, superseded by _160) and `fn_get_courthouses_tile` (_130), their tile route cases and repository constants. Applied in prod, unused by both pages. Decide later whether to retire.
- **Legacy panel prop contract**: The `showCourthousesPanel` name is retained across the client for prop-contract compatibility; it maps to `visibility.courthouses`.
- **Unapplied tracked migration**: Tracked migration `20261008_108_note_media_db_only_hard_delete.sql` is not recorded in prod's `app.schema_migrations` or in `shadowcheck_test`.
- **Residual formatting differences**: The C4 normalization proof (`eslint --fix` and prettier on both trees) left about 23 files differing; the claim "100% formatting" was never convergently proven.

---

## Recently Completed (prior session — 2026-05-03)

| Task                                                       | Status |
| ---------------------------------------------------------- | ------ |
| Server-side sort for V3 enrichment catalog                 | ✅     |
| Server-side sort + pagination for orphan networks          | ✅     |
| Server-side sort + pagination for WiGLE import runs        | ✅     |
| Column chooser + sticky headers on all three tables        | ✅     |
| Orphan obs count display fix (reads observations_imported) | ✅     |
| Duplicate Recent Imports section removed from v3 tab       | ✅     |
| Enrichment phantom run source/version fix + migration      | ✅     |
| http_status logging on ledger events                       | ✅     |
| apiTestEndpoints entries for all new routes                | ✅     |
| JSDoc on all modified route handlers and repositories      | ✅     |
| Schema doc created for wigle_ledger_events                 | ✅     |

---

## Canonical Files & Standing Documentation

- **`client/src/config/apiTestEndpoints.ts`** — single source of truth for all API endpoint registry entries. Every new route MUST get an entry here before merge.
- **`docs/workflow/TESTING_STANDARDS.md`** — unified testing standards and requirements for all agents (new this session).
- **`AGENTS.md` § Testing Requirements** — codified testing gate before any commit (new this session).

---

## Recently Completed (prior sessions)

| Commit     | What shipped                                                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1b7b8e8a` | fix(import-runs): filter phantom enrichment rows, add delete action, strip state prefix from target cell; context loading order updated in all agent files                                   |
| —          | feat(admin-ui): V3 enrichment + orphan networks + import runs server-side sort, pagination, column chooser, sticky headers; obs count + phantom run fixes; ledger event http_status logging  |
| —          | feat(tooltip): add WiGLE source badge, local match badge, precision warning, pattern chips to shared renderNetworkTooltip; delete dead wigleTooltipNormalizer/Renderer files                 |
| —          | docs: full audit + enrichment — FILTERS.md pipe syntax, schema indexes/MVs/tables, API auth fix, Vite 8, admin tabs, DATABASE_RADIO_ARCHITECTURE warning, DATA_QUALITY_FILTERING orphan note |
| `4f88b3dd` | fix(tooltip): unify WiGLE observation popup to shared renderNetworkTooltip pipeline                                                                                                          |
| `ccbafab2` | feat: unify tooltip rendering across KML, WiGLE V2/V3, and Geospatial                                                                                                                        |
| `b056d6af` | docs(agents): add endpoint and query documentation standards to all three agent files                                                                                                        |
| `28c8136a` | docs(wigle): JSDoc on aggregated and extent route handlers + query builders                                                                                                                  |
| `c459fbfa` | feat(admin): API test tab data-driven via `client/src/config/apiTestEndpoints.ts`                                                                                                            |

---

## Refactor Backlog (Audit 2026-04-29)

All 10 items verified complete as of 2026-05-01.

| Priority | File                                             | Issue                             | Status                                              |
| -------- | ------------------------------------------------ | --------------------------------- | --------------------------------------------------- |
| 1        | client/src/components/admin/types/admin.types.ts | DEAD CODE                         | ✅ DONE — deleted                                   |
| 2        | server/src/api/routes/v1/wigle/utils.ts          | DEAD CODE + DUPLICATION           | ✅ DONE — deleted                                   |
| 3        | server/src/errors/AppError.ts                    | DEAD CODE                         | ✅ DONE — only 4 classes remain                     |
| 4        | 5 wigle service files                            | DUPLICATION (credential encoding) | ✅ DONE — canonical in wigleRequestUtils.ts         |
| 5        | server/src/services/v2Service.ts                 | ORCHESTRATOR CANDIDATE            | ✅ DONE — v2Types.ts + v2Repository.ts extracted    |
| 6        | server/src/services/exportService.ts             | REPOSITORY VIOLATION              | ✅ DONE — delegates to exportRepository             |
| 7        | server/src/services/mobileIngestService.ts       | REPOSITORY VIOLATION              | ✅ DONE — delegates to mobileIngestRepository       |
| 8        | server/src/services/keplerService.ts             | ORCHESTRATOR CANDIDATE            | ✅ DONE — keplerRepository.ts extracted             |
| 9        | server/src/api/routes/v1/wigle/search.ts         | THIN ROUTER VIOLATION             | ✅ DONE — getSavedSsidTerms() in wigleSearchService |
| 10       | server/src/api/routes/v1/settings.ts             | THIN ROUTER VIOLATION             | ✅ DONE — setAwsRegion() in adminSettingsService    |

---

2026-06-20 — Migration 058 session (network_media EXIF columns)

Out-of-scope changes bundled into this session, NOT part of approved
migration 058 work:

- tests/unit/services/adminSettingsService.test.ts — fixed pre-existing
  assertion mismatch (expect(params).toEqual([]) -> toBeUndefined()).
  Was already failing/modified before this session started (visible in
  git status from the start of tonight's work). Unrelated to network_media.
- tests/unit/services/admin/importExportAdminService.test.ts — fixed
  pre-existing brittle multiline toContain assertions, split into
  granular checks. Also pre-existing, unrelated to network_media.

Both fixes appear correct on inspection but were not part of the approved
scope (migration 058 + view dependency fix). Flagging per audit discipline
— not reverting, just recording that scope expanded mid-session.

---

---

## Dependency Merge Ledger — 2026-09-05

| Package                         | From     | To       | Source Branch                                                     | PR   | Status      | Validation               | Notes                                                                                             |
| ------------------------------- | -------- | -------- | ----------------------------------------------------------------- | ---- | ----------- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| actions/setup-node              | 4        | 7        | `dependabot/github_actions/actions/setup-node-7`                  | #385 | Merged      | tsc ✓ lint ✓             | CI-only, `.github/workflows/ci.yml` only                                                          |
| @aws-sdk/client-s3              | 3.1068.0 | 3.1085.0 | `dependabot/npm_and_yarn/aws-sdk/client-s3-3.1085.0`              | #381 | Merged      | tsc ✓ lint ✓ 278 tests ✓ | Clean                                                                                             |
| @aws-sdk/client-sts             | 3.1068.0 | 3.1085.0 | `dependabot/npm_and_yarn/aws-sdk/client-sts-3.1085.0`             | #379 | Merged      | tsc ✓ lint ✓ 278 tests ✓ | Clean                                                                                             |
| @aws-sdk/client-secrets-manager | 3.1048.0 | 3.1085.0 | `dependabot/npm_and_yarn/aws-sdk/client-secrets-manager-3.1085.0` | #376 | Merged      | tsc ✓ lint ✓ 278 tests ✓ | package.json conflict: kept 3.1085.0 for all three SDK packages; npm install regenerated lockfile |
| @deck.gl/core                   | 9.3.1    | 9.3.6    | `dependabot/npm_and_yarn/deck.gl/core-9.3.6`                      | #384 | Merged      | tsc ✓ lint ✓             | Clean                                                                                             |
| @deck.gl/layers                 | 9.3.2    | 9.3.6    | `dependabot/npm_and_yarn/deck.gl/layers-9.3.6`                    | #383 | Merged      | tsc ✓ lint ✓             | package.json conflict resolved: kept 9.3.6 for core+layers                                        |
| @deck.gl/react                  | 9.3.2    | 9.3.6    | `dependabot/npm_and_yarn/deck.gl/react-9.3.6`                     | #382 | Merged      | tsc ✓ lint ✓             | package.json conflict resolved: all three deck.gl at 9.3.6                                        |
| axios                           | 1.16.1   | 1.18.1   | `dependabot/npm_and_yarn/axios-1.18.1`                            | #378 | Merged      | tsc ✓ lint ✓ 979 tests ✓ | lockfile conflict resolved via npm install                                                        |
| node-cron                       | 4.2.1    | 4.6.0    | `dependabot/npm_and_yarn/node-cron-4.6.0`                         | #377 | Merged      | tsc ✓ lint ✓ 170 tests ✓ | Clean                                                                                             |
| axios (security-updates group)  | 1.16.1   | 1.18.0   | `dependabot/npm_and_yarn/security-updates-c42958dede`             | #388 | **Skipped** | —                        | Superseded by #378 (1.18.1)                                                                       |
| development-dependencies bundle | —        | —        | `dependabot/npm_and_yarn/development-dependencies-2016dcf779`     | #387 | **Skipped** | —                        | Policy: never merge dev-dep bundles after individual PRs merged                                   |

Full suite after all merges: **531/531 suites, 5020/5020 tests, 0 failures**

---

## Dependency Merge Ledger — 2026-10-13

| Package                         | From     | To       | Source Branch                                                     | PR   | Status      | Validation              | Notes                                                                               |
| ------------------------------- | -------- | -------- | ----------------------------------------------------------------- | ---- | ----------- | ----------------------- | ----------------------------------------------------------------------------------- |
| docker/node                     | —        | 26.11.1  | `dependabot/docker/node-26.11.1-alpine`                           | #418 | Merged      | operator merged on GH   | Dockerfile base image update                                                        |
| typescript                      | 6.0.3    | 7.0.2    | `dependabot/npm_and_yarn/typescript-7.0.2`                        | #419 | Merged      | tsc ✓ lint ✓            | Merged on GH by operator                                                            |
| @types/node                     | 25.9.3   | 26.6.5   | `dependabot/npm_and_yarn/types/node-26.6.5`                       | #420 | Merged      | tsc ✓ lint ✓            | Merged on GH by operator                                                            |
| @aws-sdk/client-secrets-manager | 3.1085.0 | 3.1149.0 | `dependabot/npm_and_yarn/aws-sdk/client-secrets-manager-3.1149.0` | #421 | Merged      | tsc ✓ lint ✓            | Merged on GH by operator                                                            |
| helmet                          | 8.2.0    | 8.3.0    | `dependabot/npm_and_yarn/helmet-8.3.0`                            | #422 | Merged      | tsc ✓ lint ✓            | Merged on GH by operator                                                            |
| dotenv                          | 17.4.2   | 18.0.7   | `dependabot/npm_and_yarn/dotenv-18.0.7`                           | #426 | Merged      | tsc ✓ lint ✓            | Merged on GH by operator                                                            |
| @aws-sdk/client-s3              | 3.1085.0 | 3.1149.0 | `dependabot/npm_and_yarn/aws-sdk/client-s3-3.1149.0`              | #424 | Merged      | tsc ✓ lint ✓ 25 tests ✓ | Clean merge, mobile ingest tests pass                                               |
| @aws-sdk/client-sts             | 3.1085.0 | 3.1149.0 | `dependabot/npm_and_yarn/aws-sdk/client-sts-3.1149.0`             | #427 | Merged      | tsc ✓ lint ✓ 22 tests ✓ | Kept all 3 AWS SDK packages aligned at 3.1149.0; adminAws & mobileIngest tests pass |
| redis                           | 6.0.0    | 6.3.0    | `dependabot/npm_and_yarn/redis-6.3.0`                             | #425 | Merged      | tsc ✓ lint ✓ 16 tests ✓ | Clean merge, cacheService tests pass                                                |
| handlebars (security-updates)   | 4.7.9    | 4.7.10   | `dependabot/npm_and_yarn/security-updates-c6d5a854cf`             | #428 | Merged      | tsc ✓ lint ✓            | Indirect dev dependency, lockfile update only                                       |
| development-dependencies bundle | —        | —        | `dependabot/npm_and_yarn/development-dependencies-b561ce3d1d`     | #423 | **Skipped** | —                       | Policy: never merge dev-dep bundles after individual PRs merged                     |

---

## Dependency Security Remediation — 2026-11-08

| Package | From   | To     | Source                                         | Status  | Validation                                                                                                         | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------- | ------ | ------ | ---------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| qs      | 6.16.0 | 6.16.1 | Operator-approved local fix (no Dependabot PR) | Pending | npm ls ✓ lint ✓ type-check ✓ build ✓; unit tests 576 suites / 5,830 tests ✓ (8 skipped); integration suite pending | Express 4.22.3 and body-parser 1.20.9 accept `~6.16.0`. npm regenerated the lockfile and installed 6.16.1. `npm audit` reports 32 vulnerabilities (4 low, 28 moderate): qs is clear; minimatch and deepmerge remain tracked, and a glob advisory is newly tracked below. Full integration tests were not run because they execute SQL writes against `shadowcheck_test`; per the DB write protocol, preview exact SQL, impact, rollback, and receive explicit confirmation first. |

Minimatch #184 and deepmerge #177 remain unresolved and are tracked in `docs/ai/BACKLOG.md`; no override or suppression was added.

---

## ✅ RESOLVED — ESLint coverage for `tests/` (2026-12-30)

The 2026-09-10 gap is closed. `eslint.config.js` covers `**/*.{ts,tsx}`, including files under `tests/`. `npx eslint tests/unit/health.test.ts tests/unit/explorerSorting.test.ts --max-warnings=0` exits 0.
