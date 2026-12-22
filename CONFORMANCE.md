# Conformance

Graceful Boundaries defines five conformance levels plus a "no agentic surface" baseline. The [specification](spec.md) defines the requirements. The CLI reports observable signals. The test suite exercises the reference implementation.

## Levels

| Level | Key requirement |
|---|---|
| N/A | No agentic interaction surface — the service does not expose an HTTP API or agentic surface that callers consume programmatically |
| 0 | Limits exist but are not described per the spec — operational behavior only, no normative response bodies |
| 1 | All non-success responses include `error`, `detail`, `why`. 429 responses also include `limit` and `retryAfterSeconds`. |
| 2 | Level 1 + a structured limits document. The checker tries `/api/limits` and `/.well-known/limits` by default. |
| 3 | Level 2 + constructive guidance fields where applicable: `cachedResultUrl`, `alternativeEndpoint`, `upgradeUrl`. Guidance MUST be honest (point at working alternatives, not dead ends). |
| 4 | Level 3 + proactive `RateLimit` headers on success responses, using the [project convention](spec.md#4-proactive-limit-headers-recommended) |

Levels 1 through 4 are cumulative. N/A is a separate declaration.

## Verifier

The reference checker is [evals/check.js](evals/check.js). Run it from the repository root.

Replace: https://your-service.example -> a service origin you are authorized to check
Replace: /custom-limits -> its discovery path if it differs from the default paths
Customize
```bash
node evals/check.js https://your-service.example
node evals/check.js https://your-service.example --json
node evals/check.js https://your-service.example --limits-path /custom-limits
```

A passive result of 2 indicates well-formed discovery. A result of 4 adds observed proactive headers. Neither establishes the behavior of refusal responses. Check Levels 1 and 3 separately using operator-provided responses or controlled fixtures. Do not force a live refusal.

A consistent `not-applicable` declaration has an empty limits object. Level 0 means the reachable target did not demonstrate valid discovery. An unreachable service or cross-origin discovery redirect gets no level and exit code 3. A `--min-level` gate compares the passive result with the requested minimum.

## Test suite

`evals/` ships 342 tests across 13 files:

| File | Coverage |
|---|---|
| `test-conformance.js` | End-to-end level checks |
| `test-response-classes.js` | Response class structure |
| `test-refusal.js` | Refusal body shape (`error`, `detail`, `why`, `limit`, `retryAfterSeconds`) |
| `test-discovery.js` | Limits discovery endpoint |
| `test-action-boundaries.js` | Action boundary fields |
| `test-agentic-surfaces.js` | Agent-facing surface inventory, ClawHub and npm package contents, workflow action pinning and permissions |
| `test-proactive-headers.js` | Level 4 proactive headers |
| `test-html-refusal.js` | HTML refusal binding |
| `test-security.js` | Security-case responses (SC-1 through SC-16) |
| `test-schemas.js` | Published JSON Schemas vs spec examples, worked limits examples, and checker agreement |
| `test-middleware-examples.js` | Drop-in middleware examples emit conformant bodies |
| `test-agent-behavior.js` | Agent-side compliance fixtures (retry, guidance, SC-6, SC-16) |
| `test-next-step.js` | Next-step derivation (smallest change that raises the confirmed level) |

Run all: `npm test`. No npm dependencies — vanilla Node.js.

## Reference checks

The [offline fixture](evals/fixtures/reference-service.js) exercises discovery and proactive headers through the checker. Run it with the security suite from the repository root.

Literal
```bash
node evals/test-security.js
```
The test expects passive Level 4 and no observed refusal. It does not establish adoption or prove how a deployed service handles refusals.

[Siteline](https://siteline.to/) is a historical example. Its December 21, 2026 check returned Level 0. The manual retirement check verifies the recorded 410 and 404 responses. A changed response needs review. No live Level 4 service is required for a release.

## Independent verifiers

Anyone may build an independent verifier. Compare its results with the [specification](spec.md) and the shared fixtures in [evals](evals/). The [project site](https://gracefulboundaries.dev/) documents how to run the checker locally.

## What conformance does not assert

- **Safety.** Conformance verifies form. It does not assert that the service is benign, well-operated, or appropriate for any use case.
- **Fairness.** Conformance does not evaluate whether the limit values are reasonable, only whether they are communicated correctly.
- **Availability.** Conformance does not measure uptime, latency, or operational quality.
- **Authorization correctness.** Conformance does not validate that the service's authorization decisions are correct, only that refusals are well-formed.

## Reporting findings

When `evals/check.js` reports a level lower than claimed, file a finding in the service operator's issue tracker with the failing test output. The eval suite produces machine-readable JSON via `--json` for inclusion in tickets.

## Versioning

Conformance is versioned with the spec. A service claiming "Level 3 conformance" SHOULD specify the spec version (e.g. "Level 3 against Graceful Boundaries 1.4.1"). Major spec version increments require re-evaluation; minor and patch versions are backward-compatible.
