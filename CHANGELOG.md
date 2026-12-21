# Changelog

All notable changes to the Graceful Boundaries specification.

This project follows [Semantic Versioning](https://semver.org/). The version number reflects the specification, not any implementation.

## Unreleased

## [1.5.9] - 2026-12-21

This is the final planned patch. It preserves the conformance levels, required fields and dependency-free checker. Version 1.5.8 remains the first release with the request-origin protections.

### Security and reliability

- Added a fail-closed publisher signature check before the npm workflow reads release checksums or extracts the archive. The inline verifier pins the already recorded public signing key and does not require a new verifier in prior tag checkouts. Two regression tests exercise verification order and the signed 1.5.8 manifest with changed, missing and invalid inputs.
- Clarified the public 1.5.8 upgrade guidance, the checker's network isolation limits and trusted-proxy configuration for the middleware examples.
- Documented Inactive status and the 1.5.9 reference paths. Replaced scheduled adopter monitoring with a manual Siteline retirement check and retained six scheduled Siteline reports from November 9 through December 15.
- Updated the builder skill to version 3 for the GuideCheck CLI invocation. The specification describes Siteline as historical. Normative requirements are unchanged.
- Fixed an exception in the exported `sanitizeForDisplay` helper when a value cannot be converted to text. The checker uses a fixed placeholder and keeps the existing escaping and length limits. Extended the display regression test and updated the checker pin in guide 2.0.7.
- Enabled strict mode in the checker and CLI. Guide 2.0.9 pins the checker and package metadata for 1.5.9. CI treats Node deprecations as errors.
- Added offline coverage of passive Level 4, content variants, the retired service, reporting links and strict mode. The Node suite now has 342 tests. Three separate Python checks exercise the FastAPI example.
- Clarified how to report problems, contribute code under MIT and contribute prose under CC BY 4.0.

## [1.5.8] - 2026-12-03

### Security
- The checker no longer lets the service it checks steer its requests. It used to follow redirects to any host and build probe URLs by joining the base URL to each declared `endpoint` unchecked, so a limits document could send requests to loopback or private addresses (`"endpoint": "@internal.example/..."` changes the request host) and a non-JSON body there was partly echoed in the report. The checker now follows only same-origin redirects, probes only endpoints that are plain same-origin paths declared `GET` or `HEAD`, and reports parse failures with a fixed message. A URL whose discovery paths all redirect to another origin gets no level and exit code 3, with the origin to rerun against. The one exception is a plain-http URL whose host redirects to its own https origin on default ports: the checker checks the https origin instead and records the requested URL as `upgradedFrom` in the report.
- Checker requests are bounded: 15 seconds per request, 120 seconds per run, 1 MB per response body, and 10 probed endpoints. Before this a slow or oversized response, or a limits document listing thousands of endpoints, could hold a CI job open.
- Human-readable checker output escapes control and bidirectional formatting characters and truncates long lines. Limit keys and endpoint strings from the checked service were printed raw, which allowed terminal escape sequences and, in GitHub Actions, forged workflow commands such as `::error::`. `--json` output now escapes DEL, C1 controls, line separators, and bidirectional formatting characters as `\uXXXX`. `JSON.stringify` escapes only C0 controls and passed the rest through raw, including the single-byte terminal escape introducer U+009B. The parsed report is unchanged. Unexpected errors are printed through the same escaping.
- `publish.yml` rejects release tarballs with entries outside `package/`, with empty, `.` or `..` path segments, with duplicate entries, or with links. npm strips the first path component of every entry whatever its name, so a tarball carrying `other/evals/check.js` beside the genuine `package/` tree passed the byte comparison against the tag and still installed the other file. The checks live in `scripts/verify-release-tarball.sh`, which also rejects entry names that are not printable ASCII or contain a backslash. `npm test` runs the script against twelve crafted tarballs and a real `npm pack` tarball, so the logic runs under GNU tar in CI and bsdtar on macOS before any release depends on it.
- The checker refuses base URLs that contain a username or password, a query string, or a fragment. Credentials were echoed in logs and in the report's `target` field, and a query string swallowed every path the checker appended. The refusal does not repeat the credentials.
- The Hono middleware example no longer takes caller identity from a header the caller controls. It used `CF-Connecting-IP`, then the first `X-Forwarded-For` entry, so off Cloudflare a client could send a new value on each request and never reach the limit. `gracefulBoundaries()` now requires `clientAddress` (the connection's address) or `trustProxy` (`"cloudflare"`, or the number of trusted reverse proxies, which selects that entry from the right of `X-Forwarded-For`) and throws without one. This changes the example's configuration.
- All four middleware examples bound their counter store and enforce every published rule. Counters were never removed, so each new caller address grew the map without limit; expired counters are now swept once a minute and at most `maxTrackedKeys` (default 10,000) are kept, oldest dropped first. Only the first rule in a limit's `limits` array was enforced while the limits endpoint published all of them; every rule is now counted, and a refusal describes the rule with the longest wait. The FastAPI example also takes a lock around its counter update. The Workers usage example no longer repeats the requested path in a refusal's `detail`.
- `action.yml` locates the checker through `$GITHUB_ACTION_PATH` instead of interpolating `${{ github.action_path }}` into the script, CodeQL also analyzes the `actions` language, and the README shows a full-commit-SHA pin as the first way to use the Action, with the moving `@v1` tag as the convenience form.
- 40 tests cover these (335 tests). `evals/test-security.js` runs the checker against a stubbed `fetch`, fuzzes the output escaping and probe-URL rules as properties, asserts request and body timeouts fire, and repeats the redirect case over real loopback sockets (skipped, visibly, where listening on a port is not permitted; never in CI). A static guard fails if the checker gains a print or `fetch` call outside the guarded functions. `evals/test-middleware-examples.js` now exercises the Hono and Workers examples as well as Express: forged forwarding headers, the counter cap, and multi-rule enforcement. Release-surface tests run the tarball script and fail on any `${{ }}` expression inside a workflow or action `run` script. The unit test count now includes `testAsync` cases, and a test file that exits before printing its summary fails.

### Fixed
- Checker parsers no longer throw on malformed service responses found by fuzzing. `checkRefusalBody` threw on bodies that parse to a non-object (for example `1e309`, which becomes `Infinity`) and on non-string `why`, `error`, or `detail`. `checkLimitsBody` and discovery threw on `null` or non-object limit entries, so the CLI reported a present but malformed discovery endpoint as not found. These inputs are now reported as malformed.
- `checkHtmlRefusal` no longer takes quadratic time on hostile HTML. Its `/<link\b[^>]*>/gi` scan rescanned to the end of the input from every unclosed `<link` start: 50 KB took about 600 ms, 100 KB about 2.4 s, and 200 KB about 10 s. A hostile service could stall the checker with one large 429 page. A linear scan (`findLinkTags`, exported) selects exactly the tags the regex did and handles 10 MB in a few milliseconds. The existing 50 KB fuzz budget had been running at about 60% of its limit and failed once in local testing. Two regression tests cover it (295 tests): a 200 KB scaling test, and a differential test against the former regex.

### Added
- `.github/workflows/publish.yml` publishes to npm through trusted publishing (OIDC, with provenance) instead of a maintainer token. It runs when a GitHub Release is published, or on demand for an existing release tag, behind a maintainer-approved `npm` environment limited to `v*` tags. It publishes the release's own tarball only after the tarball matches the release `SHA256SUMS` and every file in it matches the tagged source.
- A dependency-free, seeded fuzz harness in `evals/test-security.js` covering every checker function that parses untrusted input, with a per-case time budget and 50 KB repetition cases. `GB_FUZZ_SEED` and `GB_FUZZ_ITERATIONS` reproduce or extend a run. Three regression tests pin the crashes it found (290 tests).
- Three release-surface tests (293 tests). The audit skill must not reference repository paths outside its ClawHub bundle, which would have caught the 1.5.7 scan warning. Every workflow, not only `test.yml` and adopter revalidation, must pin actions to commit SHAs, disable persisted checkout credentials, keep top-level permissions read-only, and request only its reviewed write scopes. `npm pack --dry-run` must produce exactly the declared package files, with npm's normalized `repository.url`.

### Changed
- Assistant guide 2.0.3 updates only the `run-live-checker` pin for the new `evals/check.js` bytes.
- Assistant guide 2.0.4 updates only the `run-live-checker` pin for the linear `checkHtmlRefusal` scan. GuideCheck reference verifier 2.0.0 reports Level 3, 0 blocking findings, 0 warnings.
- Assistant guide 2.0.5 updates only the `run-live-checker` pin for the checker's network, URL, and output hardening.
- Assistant guide 2.0.6 updates the `run-unit-tests` pin for the release's `package.json` and declares `applies-to: graceful-boundaries 1.5.8`. GuideCheck reference verifier 2.0.0 reports Level 3.
- `SECURITY-AUDIT.md` adds a section on risks to tools that evaluate services (T-1: the checker as a client of an untrusted service), outside the SC series and without new specification requirements.
- The audit skill (`SKILL.md` version 6) no longer references files outside its audit-only ClawHub bundle. The optional checker runs as `npx graceful-boundaries check <url> --json` instead of `node evals/check.js`, and spec references link the hosted specification. ClawHub's 1.5.7 scan warned about the missing files. `MANIFEST.yaml` carries the new hash.

### Notes
- No normative specification changes. Conformance levels, required fields, and response classes are unchanged.
- Checker behavior changes: a target whose discovery paths all redirect to another origin (for example a www host redirecting to its apex) now gets no level and exit code 3 instead of being followed; rerun against the origin the report names. A plain-http URL that redirects to its own https origin is checked on https and reported with `upgradedFrom`. Base URLs with a username, password, query string, or fragment are refused with exit code 1. At most 10 declared endpoints are probed per run.
- Middleware example changes: the Hono example throws unless it is given `clientAddress` or `trustProxy`; anyone who copied it must add one. All four examples now enforce every rule in a limit and cap their counter store at `maxTrackedKeys` (default 10,000).
- The GitHub Action's `@v1` tag moves to this release once it is published. Pin a full commit SHA from a verified release for immutable execution.

## [1.5.7] - 2026-11-08

### Added
- `.github/dependabot.yml` for weekly GitHub Actions version updates, a CodeQL JavaScript/TypeScript workflow, and an OpenSSF Scorecard workflow that uploads SARIF to code scanning without publishing results or showing a badge. All actions are pinned to full commit SHAs.
- A test that fails when the assistant guide's `exec-sha256` pins no longer match `package.json` or `evals/check.js` (277 tests).
- `llms-full.txt`, generated by `npm run build:llms-full` from `spec.md`, `CONFORMANCE.md`, the implementation guide, the RFC 9457 profile, and the JSON Schemas, with a drift test. Linked from `llms.txt` and the landing page.
- Retained weekly Siteline revalidation reports from 2026-10-12 through 2026-11-02 under `ops/adoption/siteline/`, recorded with hashes in `docs/adoption-evidence.md`, before their 30-day workflow artifacts expire.
- RFC 9116 `/.well-known/security.txt` listing GitHub private vulnerability reporting (now enabled) and security@paice.work, with a test for required fields, expiry, and agreement with `SECURITY.md`.

### Fixed
- The checker no longer slows to seconds or minutes on hostile HTML or refusal text. Three regular expressions in `evals/check.js` backtracked polynomially (CodeQL `js/polynomial-redos`): the `<link rel="alternate">` match in `checkHtmlRefusal`, the time-unit check on refusal `detail`, and script removal in the `--check-cloaking` text comparison. On 50 KB inputs they took 3.6 s, 8.8 s, and 26 s; they now take a few milliseconds. Script and style removal now runs in one linear pass, also recognizes end tags with whitespace or attributes such as `</script >` (CodeQL `js/bad-tag-filter`), and treats an unterminated script as running to the end of the document.
- The vendored search validators decoded `&amp;` before other entities, so `&amp;lt;` became `<` instead of `&lt;` (CodeQL `js/double-escaping`). They are re-vendored from the search-audit skill's v9 templates, which decode in a single pass and also handle `&apos;` and numeric references.
- Release-consistency tests escape the package version fully when building regular expressions (CodeQL `js/incomplete-sanitization`).
- `SECURITY.md` pointed reporters to GitHub private vulnerability reporting while it was disabled for this repository. Reporting is now enabled, and `SECURITY.md` also names security@paice.work as a fallback.
- The README, release checklist, `AGENTS.md`, and `CLAUDE.md` told contributors to verify the profile 0.3.0 assistant guide with a current GuideCheck checkout, which reported Level 2 under a later named-script rule. They now match the guide's declared profile and verifier range (2.0.0 after the migration below).

### Changed
- Assistant guide 2.0.1 updates the `run-live-checker` pin for the new `evals/check.js` bytes. Eight regression tests cover the fixes above (285 tests).
- The assistant guide moves to GuideCheck profile 2.0.0 (guide 2.0.0). It reaches Level 3 with GuideCheck reference verifier 2.0.0 by pinning `package.json` (for `npm test`) and `evals/check.js` (for the live check) with `exec-sha256`, and adds official-sources and public-information-safety sections. The `evals/test-*.js` files that `npm test` runs are not pinned; the guide and `docs/agentic-surfaces.md` disclose this. Any change to `package.json` or `evals/check.js` now requires a guide update.
- Adopter revalidation artifacts are retained for 90 days instead of 30.
- GitHub Actions updated to CodeQL `v4.39.3`, setup-node `v7.1.0`, and upload-artifact `v7.0.2`, all pinned to full SHAs. Dependabot now groups CodeQL action updates into one PR and other action updates into another.
- `docs/agentic-surfaces.md` records the guide 2.0.0 verification, what the execution pins cover, and the guide 1.1.2 history under both verifiers.
- `docs/roadmap.md` and `ops/maintenance.md` mark the 1.5.5 and 1.5.6 maintenance tranche delivered, add the assistant-guide modernization decision to the queue, and record the Siteline enablement rescan (7/16, up from 5/16).

### Notes
- No normative specification changes. Conformance levels, required fields, and response classes are unchanged. Checker results are unchanged except that `--check-cloaking` now ignores script and style text that the previous version kept (end tags with whitespace or attributes, and unterminated elements).
- The assistant guide's `exec-sha256` pins bind `package.json` and `evals/check.js`; contributors changing either must update the guide.

## [1.5.6] - 2026-09-23

### Fixed
- The checker no longer reports an invalid or unreachable target as Level 0. A malformed or non-HTTP URL is rejected before any network access with exit code 1. When every discovery request fails before an HTTP response arrives, the report assigns no level (`conformanceLevel: null`, `reachable: false`, `nextStep: null`) and exits with code 3. `--min-level` gates and the GitHub Action therefore still fail, with an accurate reason.
- Next-step `guideUrl` and `example` are now absolute GitHub URLs. Heading anchors resolve on the rendered guide, and the example resolves for `npx` users, whose package does not include `examples/`.
- Discovery results keep the real HTTP status when a response body is not JSON, and the report shows it as `HTTP <status>, <error>`.
- Usage text shows `npx graceful-boundaries check` when run through the npm entry point.
- The landing page no longer widens beyond a phone viewport, and its Siteline examples match what Siteline serves.

### Added
- `validateBaseUrl` and `isUnreachable` are exported from `evals/check.js`, with offline tests, including a loopback refused-connection test.
- The JSON report includes `reachable`.

### Notes
- No normative specification changes. Conformance levels, required fields, and response classes are unchanged. JSON consumers that assumed `conformanceLevel` is always a number or `"not-applicable"` should handle `null` for unreachable targets.

## [1.5.5] - 2026-09-07

### Fixed
- ClawHub upload generation now contains exactly `SKILL.md` and the derived `MANIFEST.yaml`. Rebuilds remove stale card and builder files; ClawHub generates `skill-card.md` after publication.
- Corrected the ClawHub consumer manifest to disclose the publisher's already accepted MIT-0 distribution grant, with the canonical CC-BY-4.0 text and MIT code licenses retained as source metadata. The 1.5.4 changelog's statement that MIT-0 was unsupported was incorrect; its published entry is preserved below.
- Normalized npm `repository.url` to `git+https://github.com/snapsynapse/graceful-boundaries.git`.

### Changed
- Updated both repository workflows to immutable release SHAs for checkout 7.0.1, setup-node 7.0.0, and upload-artifact 7.0.1, with Node 24, explicit read-only permissions, bounded jobs, and no persisted checkout credentials or automatic npm cache.
- Documented signed future commits and release tags, and verification of the intentionally moving `v1` Action pointer separately from immutable releases.

### Added
- Specification-first citation metadata and archive-scope guidance.
- A dated trust review, adoption evidence ledger, and comparative caller benchmark design for the next validation phase.

### Notes
- No normative specification or checker behavior changes. Conformance levels, required fields, and response classes are unchanged.

## [1.5.4] - 2026-08-28

### Added
- The checker derives and reports the single smallest change that raises a service's confirmed conformance level. Human output gains a `Next step` block with the target level, an anchored implementation-guide link, an example file, and a pasteable snippet; `--json` gains a `nextStep` object carrying the same content, including a `verifiable` flag that is `false` when the next level requires observing a live refusal.
- `deriveNextStep` is exported from `evals/check.js`.
- `evals/test-next-step.js` — offline tests for next-step derivation.
- Search index policy and contract: `ops/search-indexing.md`, `search-audit.config.json`, and vendored `scripts/check-search.mjs` and `scripts/check-production-search.mjs`. The offline lane runs in CI after `npm test`; the production lane is release-triggered.
- URL-only adopter registration issue template. The checker verifies the available evidence, so registration no longer requires a pull request.
- Reproducible comparative caller benchmark protocol for future retry-reduction and agent-behavior claims.
- Reproducible ClawHub consumer-package builder and tracked audit-skill card. The generated artifact contains only `SKILL.md`, its derived manifest, and the card.
- Concrete before-and-after security examples for SC-2 through SC-6.

### Changed
- Reordered the README around the npx checker and CI path, linked RFC 9457 compatibility at the first specification mention, and added a verified Level 4 output sample.
- Added a literal before-and-after comparison to the RFC 9457 compatibility profile.
- Expanded npm discovery metadata with rate-limit, Problem Details, AI-agent, and retry terms and aligned the package description with the checker-first entry point.
- Moved durable adoption and outreach approval gates from temporary handoffs into `INTENT.md`.
- Recorded the evidence-gated design path for stack-specific checker guidance instead of guessing a service stack from HTTP headers.
- Reconciled completed roadmap items, existing `windowResetAt` support, current test counts, and the Repo Standards v0.4 root-skill layout decision.
- HTML sitemap membership is now reserved for canonical HTML search targets. `sitemap.xml` lists only `https://gracefulboundaries.dev/`. The specification remains published and crawlable at `https://gracefulboundaries.dev/spec.md` but is no longer declared a search index target, because it is served as raw Markdown and cannot carry a canonical link element or JSON-LD. Nothing was removed from the site.
- Aligned the homepage's sitemap `lastmod`, `article:modified_time`, and JSON-LD `dateModified`, which had drifted to three different dates. `lastmodAgreementPaths` now locks the agreement against regression.
- Limits discovery results carry `errors` alongside `warnings`, so a malformed discovery endpoint names the specific fields to fix instead of returning generic advice.
- The 1.5.3 release eval requiring the spec URL in the sitemap is inverted to enforce the new index policy, and now asserts the sitemap lists exactly the canonical HTML search targets.

### Fixed
- Removed the roadmap-only `agentCapable` reservation from the published schema. The schema remains permissive for service-defined extension fields, but no longer presents an unadmitted field as part of the vocabulary.
- Replaced the drift-prone ClawHub install-count badge with a stable audit-skill badge and made repository-root ClawHub packaging fail closed to `SKILL.md` only.
- Removed transient `prepared-not-published` status from generated ClawHub manifests and tied consumer versions and hashes to repository release metadata.
- Corrected the ClawHub skill card from an unsupported MIT-0 claim to the repository's CC-BY-4.0 text and MIT embedded-code license split.

### Notes
- No normative spec changes. Conformance levels, required fields, and response classes are unchanged.

## [1.5.3] - 2026-07-21

### Fixed
- Replaced the undeployed `https://gracefulboundaries.dev/spec` URL with the live `https://gracefulboundaries.dev/spec.md` endpoint across the provenance manifest, release checklist, published schemas, and middleware examples.
- Added the canonical spec endpoint to `sitemap.xml` and refreshed sitemap modification dates.
- Extended release-contract evals to reject stale canonical spec URLs and require sitemap coverage.

### Notes
- No normative spec or checker behavior changes.

## [1.5.2] - 2026-07-21

### Added
- Release-contract evals that enforce version agreement across published surfaces and verify Skill Provenance hashes.
- Weekly and manually triggered adopter revalidation with retained JSON checker evidence.
- Structured issue forms for adoption reports, checker discrepancies, and implementation feedback.
- An adoption validation plan with measurable evidence targets and decision gates for future normative changes.

### Changed
- Updated the roadmap to mark the unknown-limit fallback and agent compliance runner as shipped work.
- Documented the two-phase offline and live validation workflow for contributors.
- Aligned release metadata, test counts, licensing copy, and social descriptions across public and agent-facing surfaces.

### Notes
- No normative spec changes. The Level 1 through Level 4 conformance model is unchanged.
- This release restores reproducible package and stable GitHub Action release channels after the action-only 1.5.1 tag did not contain matching npm/spec version metadata.

## [1.5.1] - 2026-06-23

### Changed
- Shortened the composite GitHub Action metadata description so the `action.yml` release metadata satisfies GitHub Marketplace's 125-character description limit.

### Notes
- No normative spec changes. This is a Marketplace packaging patch for the existing 1.5 adoption tooling.

## [1.5.0] - 2026-06-09

### Added
- **npm/npx distribution**: `bin/cli.js` entry point so the checker runs as `npx graceful-boundaries check <url>` with no clone or install. `files` whitelist keeps the package at ~35 kB.
- **`--min-level N` checker flag**: exits nonzero when the confirmed level is below the threshold, making the checker usable as a CI gate.
- **Published JSON Schemas** (`schema/`): `refusal.schema.json`, `refusal-429.schema.json`, and `limits.schema.json` (JSON Schema 2020-12), served at `https://gracefulboundaries.dev/schema/`. Required fields and enums are test-enforced to match the checker's validation rules.
- **Drop-in middleware examples** (`examples/middleware/`): dependency-free Level 2 implementations (Level 4 with one flag) for Express, FastAPI, Cloudflare Workers, and Hono, each with a README and production notes. The Express example is exercised by unit tests.
- **Worked limits.json examples** (`examples/limits/`): complete discovery responses for a SaaS API, free scanner, token-metered LLM API, and scraping-sensitive content site. All schema-validated in tests.
- **Composite GitHub Action** (`action.yml`): `uses: snapsynapse/graceful-boundaries@v1` runs the checker against a URL with a `min-level` input for CI conformance gates.
- **RFC 9457 compatibility profile** (`docs/rfc9457-profile.md`): expressing Graceful Boundaries fields as Problem Details extension members so `application/problem+json` APIs can adopt without changing content type.
- **Agent compliance suite** (`evals/test-agent-behavior.js`): fixtures and a `runAgentComplianceSuite(handler)` runner validating agent-side handling — retryAfterSeconds as a minimum, cached-result preference, off-origin guidance URL rejection (SC-6), instruction-like guidance text ignored (SC-16), malformed retry values, header-only fallbacks, and proactive-header self-throttling.
- **Adopter registry and badges**: `ADOPTERS.md` with a checker-verified registry policy, plus shields.io endpoint JSON at `badges/level-{1..4}.json` and `badges/not-applicable.json`.
- Checker demo image (`imgs/checker-demo.svg`) showing real Level 4 vs Level 0 output.

### Changed
- Unit test suite expanded from 200 to 250 tests (12 files): new `test-schemas.js`, `test-middleware-examples.js`, and `test-agent-behavior.js`.
- `evals/check.js` now exports `main` and accepts `--min-level`.
- README gains "Adopt in an afternoon" (middleware, examples, schemas, CI gate, badges) and npx-first evaluation instructions.
- `docs/agentic-surfaces.md` inventories the new machine-readable surfaces (schemas, badges, npx CLI, GitHub Action, agent compliance suite) with trust boundaries.

### Notes
- No normative spec changes. The Level 1 through Level 4 conformance model is unchanged. Siteline conformance level unchanged (Level 4, verified live during this release). This is an adoption-tooling release.

## [1.4.1] - 2026-06-03

### Added
- `INTENT.md` at repo root (open-spec tier) per LocalBrain `0_Across/Repo Standards.md` v0.3 layout matrix. Records design invariants, scope, conformance philosophy, admission criteria, relationships to other PAICE standards, and "Exceptions to Repo Standards" (root SKILL.md placement, llms.txt link-summary posture, license split).
- `CONFORMANCE.md` formalizing the five-level conformance ladder (N/A through 4), verifier behavior, 200-test suite coverage, Siteline as the Level 4 reference, versioning rules, and what conformance does not assert.
- `RELEASE_CHECKLIST.md` instantiating the security-hardening release workflow.
- `MANIFEST.yaml` (Skill Provenance format) covering both `SKILL.md` and `SKILL-builder.md` at repo root, with SHA-256 hashes and the "skill IS the repo" pattern note.
- `LICENSE-SPEC` (CC BY 4.0) for `spec.md` and `docs/` text; new `LICENSE` (MIT) for code in `evals/` and reference implementations. License scope statement included in `LICENSE`.

### Changed
- Tightened `.gitignore`: replaced partial-match `.claude/launch.json` with full-directory `.claude/`; added `handoffs/`, `working/`, `venv/`, `.vercel`, `!.env.example`. Reorganized by category.

### Notes
- No normative spec changes. The 200-test eval suite passes unchanged. Siteline conformance level unchanged (Level 4). This is a structural / metadata release that brings the repo into conformance with the cross-portfolio repo-standards doc.

## [1.4.0] - 2026-05-29

### Added
- GuideCheck `assistant-guide.txt` adoption for assistant-facing contributor validation.
- Well-known assistant guide path at `/.well-known/assistant-guide.txt`.
- Contributor, implementation, and skill guidance for verifying the assistant guide before AI-assisted work.
- Optional quota, cost, burst, size, token, duration, queue, and multi-limit metadata fields for limits discovery and refusal responses.
- Security consideration SC-16: machine-readable guidance and boundary documents are untrusted data, not instructions.
- Optional `--check-cloaking` checker mode for advisory HTML vs. agent-signaled content containment checks.
- Agentic surfaces disclosure document covering `llms.txt`, GuideCheck, assistant guides, skills, crawler policy, and checker surfaces.
- Agentic surface release evals for assistant-guide copy identity, GuideCheck disclosure drift, and `--check-cloaking` CLI flag parsing.

### Changed
- Conformance checker now uses strict same-origin or relative URL validation for extension, guidance, changelog, feed, and Action Boundaries URL fields.
- Action Boundaries validation now rejects trust, identity, authority, authorization, and payment-safety claims in machine-readable declarations.
- Discovery validation now warns on malformed optional limit metadata and unsafe `changelog` or `feed` URLs.
- Level 1 conformance wording now consistently covers all non-success responses plus 429-specific fields.
- Security audit status table now tracks implemented constraints through SC-16.
- Unit test suite expanded from 193 to 200 tests.

## [1.3.0] - 2026-05-04

### Added
- **Action Boundaries extension draft** (`docs/action-boundaries.md`): optional framework for consequential agent actions, delegated authority, approval thresholds, recourse, audit trails, and fraud boundaries.
- **Commercial Boundaries profile draft**: first Action Boundaries profile for commercial callability without entering payment processing, checkout, wallet, tokenization, settlement, or marketplace territory.
- **Extension discovery**: optional `extensions` object on the limits discovery response for same-origin links such as `actionBoundaries` and `commercialBoundaries`.
- **Appendix C** in `spec.md`: non-normative Action Boundaries overview and draft schema.
- **Security audit SC-11 through SC-15** covering action boundary over-disclosure, agent intent as authority, recourse URL manipulation, audit log privacy leakage, and declared boundary vs. verified trust.
- **Action Boundaries examples** (`docs/action-boundaries-examples.md`): ecommerce purchase, SaaS subscription change, and account provisioning examples.
- Unit tests for extension discovery validation, Action Boundaries schema validation, Commercial Boundaries schema validation, SC-11 through SC-15, and extension conformance-level neutrality.

### Changed
- Conformance checker now enforces required refusal field types, snake_case `error` values, integer `retryAfterSeconds`, safe machine-actionable guidance URLs, and the full discovery schema.
- Conformance checker now validates optional extension discovery links as relative or same-origin URLs when present.
- Conformance checker now exports an optional Action Boundaries document validator.
- Unit test suite expanded from 141 to 173 tests.

## [1.2.0] - 2026-04-08

### Added
- **Appendix B: Guidance for Autonomous Implementers** in spec.md. Imperative-voice guidance for agents building services (B.1) and consuming them (B.2). Non-normative, same as Appendix A.
- **Builder skill** (`SKILL-builder.md`): fires when agents scaffold APIs or add error handling, injecting Graceful Boundaries patterns into generated code. Distinct from the audit skill which inspects live URLs.
- **CLAUDE.md snippet** on the landing page: copy-pasteable block for project AI context files that tells coding assistants to apply the spec automatically.
- **Landing page** at gracefulboundaries.dev with dark mode, mobile support, and OG/Twitter meta tags.
- **CHANGELOG.md** for version history tracking.
- **Conformance checker now validates Level 4**: probes documented endpoints for proactive `RateLimit` headers.

### Changed
- Checker output refined: "At least Level 2" instead of overstating confirmed level; "trigger a 429" note only appears when relevant.
- Spec explicitly requires `snake_case` for the `error` field.
- All project URLs updated to reference gracefulboundaries.dev.
- README includes clone/cd instructions and shows siteline.to (Level 4) vs google.com (Level 0) as examples.
- Version badge links to CHANGELOG.md.

## [1.1.0] - 2025-05-15

Based on implementation feedback from Siteline's Level 4 conformance work.

### Changed
- **`why` field elevated to MUST** for all non-success response classes (Input, Not Found, Availability), not just rate limits. Previously RECOMMENDED.

### Added
- **HTML 429 machine-accessibility**: `<meta name="retry-after">` and `<link rel="alternate" type="application/json">` guidance for HTML endpoints.
- **`changelog` and `feed` fields** (optional) on the limits discovery response, so agents can detect limit changes.
- **`returnsCached` boolean** (optional) on `resource-dedup` limit entries in the discovery response.
- `checkResponseBody()` validator for all non-success response classes.
- `checkHtmlRefusal()` validator for HTML 429 pages.
- Non-normative Appendix A: edge runtime implementation notes.
- 27 new tests (131 total across 7 files).

## [1.0.0] - 2025-05-01

First stable release.

### Added
- Five conformance levels: N/A, 0, 1 (Structured Refusal), 2 (Discoverable), 3 (Constructive), 4 (Proactive).
- Six response classes: Limit, Input, Access, Not Found, Availability, Success.
- Security considerations SC-1 through SC-9.
- Conformance checker (`evals/check.js`) with 104 unit tests.
- Siteline as Level 4 reference implementation.
- Implementation guide with code samples for each level.

## Assistant guide revisions

### [assistant-guide 1.1.2] - 2026-09-23

### Changed
- Updated the contributor guide's reviewed applicability to the exact `graceful-boundaries` 1.5.6 package without changing its GuideCheck 0.3.0 profile or verifier range.

### [assistant-guide 1.1.1] - 2026-09-08

### Changed
- Updated the contributor guide's reviewed applicability to the exact `graceful-boundaries` 1.5.5 package without changing its GuideCheck 0.3.0 profile or verifier range.
