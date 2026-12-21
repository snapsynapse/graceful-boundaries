# INTENT

Status: Authoritative for the Graceful Boundaries standard.
Project status: Inactive (repostatus.org), as of 2026-12-10.
Scope: Standards-level strategy for this component. Portfolio-level strategy lives in the PAICE Foundation INTENT. Where this document and a higher-scope document disagree, the higher scope wins for portfolio questions and this document wins for standard-level questions.

## Inactive scope

Keep the public specification, checker, Action, examples, schemas, badges and domain usable at 1.5.9. The repository stays unarchived. Maintenance is discretionary. No further releases, monitoring schedule or response deadline are planned. Keep private security reporting and automated checks available. Reconsider changes only for a concrete security, compatibility or implementation need.

The [roadmap](docs/roadmap.md) records deferred ideas. The [maintenance record](ops/maintenance.md) separates remaining owner decisions from delivered work.

## What this standard is

Graceful Boundaries specifies how services communicate operational limits to humans and autonomous agents. The three requirements are proactive discovery (limits readable before they are hit), structured refusal (when a limit is exceeded, the response explains what happened, which limit applies, when to retry, and why), and constructive guidance (the refusal includes a useful next step).

The specification is transport-agnostic but provides concrete HTTP conventions. It defines six conformance states (N/A and Levels 0 through 4) and ships an executable conformance checker at `evals/check.js`.

## Why it exists

A vague `429` can prompt blind retries. A vague `403` can prompt unnecessary credential changes. PAICE agents needed a way to distinguish a temporary limit from a refusal that requires a different action. Siteline needed a testable contract for publishing those limits. The [benchmark design](docs/benchmark.md) describes how to measure the effect on caller behavior.

## Design invariants

These are the non-negotiable commitments of the standard. Changing any of them is a major-version decision.

1. The conformance ladder is additive and honest. Each level adds capability without weakening prior levels. A consumer reading "Level 3" can assume Level 0, 1, 2 also hold. Reordering levels is a major version.
2. Structured refusal fields are stable. `error`, `detail`, `why`, `limit`, `retryAfterSeconds`, `cachedResultUrl`, `alternativeEndpoint`, `upgradeUrl` are normative names. Renaming any of them is a major version.
3. Transport-agnostic by intent, HTTP-concrete by example. The spec defines an abstract response class model and gives HTTP-specific bindings. New transports (gRPC, WebSocket close codes, etc.) extend by binding, not by re-spec.
4. Limits are discoverable, not secret. A Level 2+ service exposes a limits discovery endpoint. Hiding limits as anti-abuse measure breaks the spec; design fair limits and publish them.
5. Constructive guidance is honest. `alternativeEndpoint` MUST point to a working alternative. `cachedResultUrl` MUST point to a usable cached result. Pointing callers at dead ends is a Level 3 violation.
6. Proactive headers do not replace structured refusal. Level 4 adds RateLimit headers on success responses; it does not remove the obligation to send structured bodies on refusal.

## Scope boundaries

In scope: the response class model, the structured refusal body, the limits discovery endpoint, the proactive header set, the constructive guidance fields, the HTML refusal binding, the dedup-response binding, and the conformance ladder.

Out of scope: rate-limit enforcement algorithms (token bucket, sliding window, etc.), authentication or authorization decisions about whether to enforce a limit, billing or upgrade flows beyond pointing at them, multi-tenancy isolation, transport-layer security, and any aspect of fairness or quota allocation policy. The standard says how to communicate a limit; it does not say what the limit should be.

## Conformance philosophy

The conformance ladder is additive. Each level is testable in isolation against the eval suite. A conformant verifier (`evals/check.js`) is the conformance target; any implementation that passes the eval suite is conformant. No central registry, no oracle, no hosted-only verifier as root of trust.

Siteline (https://siteline.to/) is the retired Level 4 reference. See the [dated evidence](docs/adoption-evidence.md). The spec ships a 342-test suite covering response classes, agentic surfaces, action boundaries, refusals, discovery, proactive headers, HTML refusal, and security cases.

## Admission criteria for changes

A proposed change is admitted only if it satisfies all of the following:

1. It does not weaken a design invariant without an explicit, documented justification.
2. It updates `spec.md`, `evals/`, the test suite, and `CHANGELOG.md` in the same change.
3. It records a `CHANGELOG.md` entry and, for normative changes, follows SemVer.
4. It does not introduce a central registry, an oracle, a single point of trust, or a dependency on one hosted service.
5. It preserves the offline reference checks or explains any approved change in expected behavior. Siteline has retired. Its historical declaration is no longer a release gate.

## Adoption and outreach gates

Adoption work must remain evidence-led and must not turn unanswered directory proposals into unsolicited pull requests.

- The open scoping issues in `marmelab/awesome-rest#208` and `yosriady/awesome-api-devtools#191` remain the authority for those directories. Submit a listing pull request only after a maintainer confirms fit.
- Do not submit Graceful Boundaries to autonomous-agent project lists unless the target explicitly accepts protocols, specifications, or agent-facing infrastructure. `e2b-dev/awesome-ai-agents` remains deferred unless that fit is established.
- An IETF HTTPAPI implementation-experience note, RFC 9457 ecosystem outreach, Show HN launch, and agent-framework documentation pull requests each require Sam's explicit approval before any external send or submission.
- Public performance or retry-reduction claims require the reproducible comparative benchmark defined in `docs/adoption-validation.md`.

## Relationship to other PAICE standards

- **HardGuard25**: Limit identifiers in GB-formatted responses MAY use HardGuard25 for the human-facing portion when an ID will be read aloud or transcribed.
- **GuideCheck**: GB ships a GuideCheck-conformant `assistant-guide.txt` for bounded contributor work. Assistant-facing contributor guidance follows GuideCheck profile 2.0.0, with `exec-sha256` pins on `package.json` and `evals/check.js`.
- **Skill Provenance**: The `graceful-boundaries-audit` skill (SKILL.md at repo root) is governed by Skill Provenance. See "Exceptions to Repo Standards" below for the layout exception.
- **Siteline**: The historical Level 4 reference service has retired. Preserve the recorded observations.
- **Turnfile**: Out of scope; GB is transport-level limit communication, Turnfile is peer collaboration.

## Exceptions to Repo Standards

Per `0_Across/Repo Standards.md`, the following deviations are recorded:

- **GitHub Pages root publication, proposed temporary exception.** The current `docs/` directory lacks the full site. Switching the source directly would break the domain and machine-readable routes. The maintainer owns the decision to retain root publication or stage a separate migration as described in [maintenance](ops/maintenance.md). Until then, keep private material out of tracked files. Crawler exclusions leave public files accessible.

- **Root SKILL.md instead of `skills/<bundle>/SKILL.md`**. Graceful Boundaries is the canonical home for the `graceful-boundaries-audit` skill and `graceful-boundaries-builder` via `SKILL-builder.md`. Repo Standards v0.4 codifies this root-level "skill IS the repo" pattern as valid. The entry remains here as a recorded layout declaration, not an open exception.
- **llms.txt is link-heavy, not fully comprehensive standalone**. Resolved 2026-09-23: no exception. `llms.txt` stays a navigation index, and `llms-full.txt` is generated from `spec.md`, `CONFORMANCE.md`, the implementation guide, the RFC 9457 profile, and the JSON Schemas by `scripts/build-llms-full.js`. The source files remain authoritative; the test suite fails when the generated copy drifts. An exception was rejected because the Repo Standards criterion requires a standalone comprehensive `llms.txt`, and "the spec is served separately" doesn't meet it for readers that can't follow links.
- **Single CC-BY-4.0 LICENSE was used for all content historically**. As of 2026-06-03, split into `LICENSE` (MIT, for code) and `LICENSE-SPEC` (CC BY 4.0, for spec text) to match the hardguard25 pattern. Re-licensing applies prospectively; prior commits remain under CC-BY-4.0 per their git history.

## Changelog

- 2026-12-21. Prepared 1.5.9 locally as the final planned patch. Preserve the Inactive status, historical adoption evidence and private reporting route. Publication remains a separate decision.
- 2026-12-21. Prepared the Inactive reference at 1.5.8, with a manual retirement check and no planned expansion. The December 10 status declaration governs the earlier maintenance direction.
- 2026-11-17: Maintainer direction (recorded 2026-11-24 from a temporary handoff): maintenance-only for the existing specification and checker; expansion is need-gated. No normative expansion, registry push, outreach, or feature program follows from maintenance status. Each release, publication, settings change, or outreach step keeps its own approval.
- 2026-11-08: Migrated the assistant guide to GuideCheck profile 2.0.0 with two execution pins, the unpinned test files disclosed (maintainer decision). Applied the reviewed GitHub settings proposal and added Dependabot, CodeQL, and non-publishing Scorecard workflows.
- 2026-09-23 — Resolved the `llms-full.txt` exception by generating it from authoritative sources with a drift test. Added an RFC 9116 `security.txt` listing GitHub private vulnerability reporting (enabled the same day) and security@paice.work, matching `SECURITY.md`.
- 2026-08-28 — Migrated durable adoption and outreach gates from temporary handoffs. Added the reproducible benchmark prerequisite and preserved unanswered maintainer threads as the authority for directory follow-up.
- 2026-08-28 — Reconciled conformance/test counts and closed the root-level skill-layout question against Repo Standards v0.4.
- 2026-06-03 — Initial INTENT.md per `0_Across/Repo Standards.md` v0.3 layout matrix. Recorded license-split, root-SKILL.md, and llms.txt-comprehensiveness exceptions.
