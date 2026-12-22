# Agent Contributor Protocol

Guidelines for AI agents working on the Graceful Boundaries repository.

## Repository structure

| Path | Role |
|------|------|
| `spec.md` | Source of truth. All normative requirements live here. |
| `evals/check.js` | Live conformance checker and shared validation library. |
| `evals/test-*.js` | Unit tests (342 tests across 13 files). |
| `schema/` | Published JSON Schemas; must stay in sync with spec.md and check.js (enforced by test-schemas.js). |
| `examples/` | Drop-in middleware and worked limits.json examples; covered by tests. |
| `bin/cli.js` | npx entry point wrapping check.js. |
| `action.yml` | Composite GitHub Action wrapping check.js. |
| `ADOPTERS.md` | Adopter registry and badge endpoints (badges/*.json). |
| `SECURITY-AUDIT.md` | Threat model (SC-1 through SC-16). |
| `docs/implementation-guide.md` | Level-by-level code samples. |
| `SKILL.md` | Audit skill (inspects live URLs). |
| `SKILL-builder.md` | Builder skill (generates code in projects). |
| `assistant-guide.txt` | GuideCheck assistant guide for bounded contributor work. |
| `docs/agentic-surfaces.md` | Inventory and disclosure for agent-facing surfaces. |
| `index.html` | Landing page for gracefulboundaries.dev. |
| `sitemap.xml` | Canonical HTML search targets only. Membership is governed by `ops/search-indexing.md`; do not add machine or document surfaces. |
| `ops/search-indexing.md` | Search index policy, validation lanes, and console action ledger. |
| `scripts/check-search.mjs` | Offline search contract. Runs in CI after `npm test`. |
| `scripts/verify-release-tarball.sh` | Structural checks on a release tarball. Called by `publish.yml`; `npm test` runs it against crafted tarballs. |
| `CHANGELOG.md` | Version history. Append-only. |

## Before making changes

1. Read `spec.md` — understand the conformance levels and response classes.
2. Read `SECURITY-AUDIT.md` — understand the threat model. Any spec change that affects security considerations requires updating the audit.
3. Read the existing tests in `evals/` — understand what's already covered.

## After making changes

1. Run `npm test` — all 342 tests must pass.
2. If you changed `spec.md`: update `CHANGELOG.md` with the change.
3. If you added new spec requirements: add corresponding tests in `evals/`.
4. If you changed the checker (`evals/check.js`): use `node evals/check.js https://siteline.to` as a retirement check. Expect Level 0 with discovery responses 410 and 404. Use the offline fixture for positive Level 4 evidence.
5. If you changed `package.json` or `evals/check.js`: update the matching `exec-sha256` pin in `assistant-guide.txt` (`npm test` fails until you do), then follow step 6.
6. If you changed `assistant-guide.txt`: verify it with a GuideCheck verifier inside the guide's declared `verifier-conformance` range (`>=2.0.0, <3.0.0`) and keep the root and `/.well-known/assistant-guide.txt` copies byte-identical.
7. If you changed `index.html`: verify the page renders correctly.

## Key rules

- **RFC 2119 language**: the spec uses MUST, SHOULD, MAY per RFC 2119. Use them precisely.
- **`error` field**: always `snake_case` — lowercase alphanumeric and underscores only.
- **All error classes** (400, 401, 403, 404, 429, 500, 503) MUST include `error`, `detail`, and `why`.
- **No external dependencies**: the eval suite is vanilla Node.js. Do not add npm packages.
- **Tests use `test(name, fn)` with `assert(condition, message)`**: no test framework.
- **Security-sensitive changes**: if a change could affect what information is disclosed in error responses, review SC-1 through SC-16 and update SECURITY-AUDIT.md.

## Version bumping

- **PATCH** (1.5.x): typo fixes, documentation clarifications, test additions.
- **MINOR** (1.x.0): new spec sections, new conformance checker features, new skills.
- **MAJOR** (x.0.0): breaking changes to required fields, conformance level definitions, or response format.

Follow [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for version surfaces, citations, execution pins, generated text and signed assets. Rebuild from the final reviewed commit after any change to the README or skill files.

## Files outside the spec bundle

These files are repo infrastructure, not part of the specification:
- `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`
- `index.html`, `CNAME`, `.nojekyll`, `imgs/`
- `.github/`, `.claude/`, `.gitignore`, `.gitattributes`
- `.well-known/assistant-guide.txt`
- `package.json` (metadata only — no runtime dependencies)
