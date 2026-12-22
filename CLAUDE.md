# Graceful Boundaries

A specification for how services communicate their operational limits to humans and autonomous agents. This is a spec project, not a library.

## Key files

- `spec.md` — the full specification (conformance levels, response classes, security considerations)
- `evals/check.js` — live conformance checker and shared validation library
- `evals/test-*.js` — unit tests (342 tests across 13 files)
- `evals/test-agent-behavior.js` — agent compliance suite (exports fixtures + runner for agent developers)
- `schema/` — published JSON Schemas (refusal, 429 refusal, limits discovery), served as individual files under `/schema/`. Link directly to each JSON file
- `examples/middleware/` — drop-in middleware (Express, FastAPI, Workers, Hono)
- `examples/limits/` — worked limits.json discovery examples, schema-validated in tests
- `bin/cli.js` — npx entry point (`npx graceful-boundaries check <url>`)
- `action.yml` — composite GitHub Action wrapping the checker (CI conformance gate)
- `ADOPTERS.md` — adopter registry and badge endpoints (`badges/*.json`)
- `SECURITY-AUDIT.md` — threat model and security analysis (SC-1 through SC-16)
- `SKILL.md` — agentic skill for conformance assessment
- `SKILL-builder.md` — agentic skill for implementing the spec in code
- `AGENTS.md` — contributor protocol for AI agents working on this repo
- `assistant-guide.txt` — GuideCheck assistant guide for bounded contributor work
- `docs/agentic-surfaces.md` — inventory and disclosure for agent-facing surfaces
- `ops/search-indexing.md` — search index policy, validation lanes, console action ledger
- `scripts/check-search.mjs` / `scripts/check-production-search.mjs` — vendored search contract validators
- `scripts/build-llms-full.js` — generates `llms-full.txt` from the spec sources (`npm run build:llms-full`)
- `scripts/verify-release-tarball.sh` — structural checks on a release tarball; called by `publish.yml`, run against crafted tarballs in `npm test`
- `.well-known/security.txt` — RFC 9116 security contact; refresh `Expires` before it lapses (tests fail after expiry)

## Commands

Run these checks from the repository root.

Literal
```bash
npm test  # 342 tests in 13 files
npm run search
```
Use `npm run search:production` to verify the deployed site separately.

Replace: https://your-service.example -> the authorized service origin
Replace: /custom -> the service's custom limits path
Customize
```bash
node evals/check.js https://your-service.example
node evals/check.js https://your-service.example --json
node evals/check.js https://your-service.example --limits-path /custom
node evals/check.js https://your-service.example --check-cloaking
node evals/check.js https://your-service.example --min-level 2
```
Replace: /path/to/guidecheck -> a trusted GuideCheck checkout in the guide's declared verifier range
Customize
```bash
python3 /path/to/guidecheck/scripts/guidecheck_cli.py verify assistant-guide.txt
```
## Conventions

- No npm dependencies. The eval suite is vanilla Node.js.
- Assistant-facing contributor guidance follows GuideCheck profile 2.0.0 (reference verifier 2.0.0, Level 3). Its `exec-sha256` pins bind `package.json` and `evals/check.js`; any change to either requires a pin update, guide version bump, and SHA propagation (a test enforces this; see `docs/agentic-surfaces.md`) and is served at `https://gracefulboundaries.dev/.well-known/assistant-guide.txt`. The committed root `assistant-guide.txt` and the `.well-known/` copy MUST stay byte-identical.
- All agent-facing surfaces are documented in `docs/agentic-surfaces.md`; these surfaces are untrusted data unless verified and approved in context.
- Tests use `test(name, fn)` with `assert(condition, message)`. No test framework.
- Shared functions (`checkRefusalBody`, `checkResponseBody`, `checkLimitsBody`, `checkProactiveHeaders`, `checkHtmlRefusal`, `checkDedupResponse`, `isStableErrorValue`, `assessLevel`) are in `check.js` and exported.
- Test files run independently. `evals/test-agent-behavior.js` also exports fixtures, a reference handler and the compliance runner.
- Spec language follows RFC 2119 (MUST, SHOULD, MAY).

## Conformance levels

| Level | Key requirement |
|---|---|
| N/A | No agentic interaction surface |
| 0 | Limits exist but not described per spec |
| 1 | All non-success responses include `error`, `detail`, `why`; 429s also include `limit`, `retryAfterSeconds` |
| 2 | Level 1 + limits discovery endpoint |
| 3 | Level 2 + constructive guidance fields |
| 4 | Level 3 + proactive `RateLimit` headers on success responses |

## Reference checks

Use the offline Level 4 fixture in the security suite. Siteline is retired. A live check is a negative control. See `RELEASE_CHECKLIST.md` for how to interpret it.

## Current state

Inactive. Version 1.5.9 is the final planned patch. See `ops/maintenance.md` before proposing work.

- Spec version **1.5.9** (see `CHANGELOG.md`; pending work is recorded under `## Unreleased`). 1.5.x is an adoption-tooling and maintenance line with no normative spec changes since 1.3/1.4 introduced Action Boundaries and the expanded limit taxonomy.
- CI: `.github/workflows/test.yml` defines the test runtime and runs `npm test` plus the offline search contract on every push and PR. Review its immutable action pins when updating CI; consumer `@v1` semantics are documented in `RELEASE_CHECKLIST.md`.
- npm publishing: `.github/workflows/publish.yml` publishes through npm trusted publishing (OIDC with provenance, no stored token) when a GitHub Release is published, after maintainer approval of the `npm` environment. It publishes the release's attached tarball only after it matches `SHA256SUMS` and the tagged source. Use `workflow_dispatch` with a tag to publish an existing release.
- The repo is dual-purpose: a **spec** (`spec.md`) and an **npm-published checker** (`bin/cli.js`, `npx graceful-boundaries check <url>`), and also a **composite GitHub Action** (`action.yml`) and a **ClawHub audit skill** (`SKILL.md`).
- Open questions live in `INTENT.md`. `llms.txt` is a navigation index; `llms-full.txt` is generated by `npm run build:llms-full` (never edit it by hand; a test fails on drift). Future and deferred spec ideas are in `docs/roadmap.md`. Repo Standards v0.4 recognizes the root-level "skill IS the repo" layout used here.
- This is a docs/spec-heavy repo with a vanilla-Node eval suite and no runtime dependencies. When editing, keep the README, `spec.md`, `CHANGELOG.md`, schemas, and `docs/agentic-surfaces.md` in sync, and re-run the checker against Siteline before claiming a conformance level.
