# Graceful Boundaries

[![Project Status: Inactive – The project has reached a stable, usable state but is no longer being actively developed; support/maintenance will be provided as time allows.](https://repostatus.org/badges/latest/inactive.svg)](https://repostatus.org/#inactive)

Graceful Boundaries defines how APIs publish limits and explain refusals. The checker reports what a caller can observe and suggests the next change.

**Inactive.** Version 1.5.9 is the final planned patch. The [specification](spec.md), examples and [published releases](https://github.com/snapsynapse/graceful-boundaries/releases) remain available. Maintenance is discretionary. [Report security issues privately](SECURITY.md).

[![License: CC-BY-4.0 spec, MIT code](https://img.shields.io/badge/License-CC--BY--4.0%20spec%20%7C%20MIT%20code-lightgrey.svg)](#license)
[![Version](https://img.shields.io/badge/version-1.5.9-blue.svg)](CHANGELOG.md)
[![Tests](https://img.shields.io/github/actions/workflow/status/snapsynapse/graceful-boundaries/test.yml?label=tests)](https://github.com/snapsynapse/graceful-boundaries/actions)
[![ClawHub](https://img.shields.io/badge/ClawHub-audit%20skill-blue)](https://clawhub.ai/snapsynapse/skills/graceful-boundaries)

[![Watch Graceful Boundaries for the record on YouTube](https://i.ytimg.com/vi/k292Bc5umGU/mqdefault.jpg)](https://youtube.com/watch?v=k292Bc5umGU)

[Watch *Graceful Boundaries: for the record*](https://youtube.com/watch?v=k292Bc5umGU) (2:38, December 2026). The video shows how Siteline published limits, what a caller could learn from a refusal and why the project became inactive. The Siteline demonstration is historical.

## Check a service

Use Node.js 18 or later. The command runs the latest published [npm checker](https://npmjs.com/package/graceful-boundaries). For the exact checker in this checkout, run `node evals/check.js` with the same service origin. See [Add the check to CI](#add-the-check-to-ci) for a fixed source revision.

Replace: https://your-service.example -> the service origin you are authorized to check
Customize
```bash
npx graceful-boundaries@latest check https://your-service.example
```
The checker has no runtime dependencies. When it can assess the service, it suggests how to reach the next level. Use `--json` for the same result in CI or agent workflows.

## Add the check to CI

Replace: `https://staging.your-service.example` -> the deployed service URL to check
Customize
```yaml
- uses: snapsynapse/graceful-boundaries@c5c3bba1669c97cb074e6ffac41c1d8f97c06fcd # 1.5.9 source
  with:
    url: https://staging.your-service.example
    min-level: "2"
```
The job fails below Level 2 or if the service is unreachable. A passive check can observe discovery and proactive headers. It cannot verify the Level 1 and 3 refusal requirements without seeing a refusal.

The example pins the 1.5.9 Action and checker source. The convenience tag `snapsynapse/graceful-boundaries@v1` can move.

Graceful Boundaries is also an open specification. Its fields are [RFC 9457 Problem Details extension members](docs/rfc9457-profile.md), so an API that already emits `application/problem+json` can adopt it without replacing its error pipeline.

## Who this is for

API and service operators, plus the agent builders calling them, who need operational limits expressed in a way autonomous callers can act on.

## The problem

A `429` with `Retry-After: 60` tells a caller when to retry. Should it wait, use a cached result, or ask a person to intervene? A structured response can explain the constraint and identify a usable alternative. The effect on retry volume is [unmeasured](docs/benchmark.md).

## What Graceful Boundaries does

The specification combines three capabilities.

1. **Proactive discovery** -- limits are machine-readable before they are hit
2. **Structured refusal** -- every non-success response explains what happened, why, and what to do next
3. **Constructive guidance** -- refusals include a useful next step, not just a block

Every non-success response MUST include `error`, `detail`, and `why`. Explain the constraint without disclosing private resource existence or internal controls. See the [security examples](SECURITY-AUDIT.md).

**Read the full specification:** **[spec.md](spec.md)**

## See it in action

These examples show how [Siteline](https://siteline.to/) communicated limits before retirement. Its API no longer returns these responses.

**Discover limits before hitting them:**

```json
{
  "service": "Siteline",
  "description": "Website readiness scanner.",
  "limits": {
    "scan": {
      "endpoint": "/api/scan",
      "method": "GET",
      "limits": [
        {
          "type": "ip-rate",
          "maxRequests": 10,
          "windowSeconds": 3600,
          "description": "10 scans per IP per hour."
        }
      ]
    }
  }
}
```

**Structured refusal with constructive guidance** (when a rate limit is exceeded):

```json
{
  "error": "rate_limit_exceeded",
  "detail": "You can run up to 10 scans per hour. Try again in 2400 seconds.",
  "limit": "10 scans per IP per hour",
  "retryAfterSeconds": 2400,
  "why": "Siteline is a free service. Rate limits keep it available for everyone and prevent abuse.",
  "alternativeEndpoint": "/api/result?id=example.com"
}
```

The caller knows the limit, when to retry, *why* the limit exists, and where to get the result without waiting.

**Every error class is self-explanatory**, not just 429s:

```json
{
  "error": "invalid_input",
  "detail": "Siteline scans public websites only. Provide a URL with a publicly resolvable hostname.",
  "why": "The scanner needs a public http or https URL with a resolvable hostname.",
  "field": "url",
  "expected": "A public URL on standard web ports."
}
```

An agent reading this `400` knows which field failed, why it was rejected, and what input is accepted, so it can fix the input. Without `why`, it would blindly retry with different URLs.

**Proactive headers on successful responses:**

```
ratelimit: limit=60, remaining=59, reset=60
ratelimit-policy: 60;w=60
```

A caller seeing `remaining=1` can delay the next request. A caller seeing `remaining=59` knows it has budget.

For more examples, see **[docs/curl-examples.md](docs/curl-examples.md)**.

## Conformance levels

Services self-declare a conformance level. The eval suite validates the claim.

| Level | What it requires |
|---|---|
| **N/A: Not Applicable** | No API endpoints, rate limits, or agentic interaction surface. |
| **Level 0: Non-Conformant** | Limits exist but are not described per this specification. |
| **Level 1: Structured Refusal** | All non-success responses include `error`, `detail`, and `why`. All `429`s add `limit` and `retryAfterSeconds`. |
| **Level 2: Discoverable** | Level 1 + a limits discovery endpoint. |
| **Level 3: Constructive** | Level 2 + refusal responses include constructive guidance when applicable. |
| **Level 4: Proactive** | Level 3 + successful responses include proactive limit headers. |

## Evaluate conformance

Run the checker with Node.js 18 or later. Use a service you are authorized to check.

Replace: https://your-service.example -> the deployed service origin
Customize
```bash
npx graceful-boundaries@latest check https://your-service.example --json
npx graceful-boundaries@latest check https://your-service.example --min-level 2
npx graceful-boundaries@latest check https://your-service.example --check-cloaking
```

| Exit | Meaning |
|---|---|
| 0 | The check completed and any requested minimum was met. |
| 1 | Invalid arguments or origin. Omit credentials, query strings and fragments. |
| 2 | The observed result fell below `--min-level`. |
| 3 | The service was unreachable or redirected discovery to a different origin. No level was assigned. |

The checker treats the service it checks as untrusted. It stays on the origin you give it: cross-origin redirects are reported, not followed (a plain-http URL that redirects to https on the same host is checked on https, and the report says so), and it probes only `GET` and `HEAD` endpoints declared as plain paths, at most 10 of them. Each request times out after 15 seconds, a run after 120 seconds, and response bodies over 1 MB are refused. Human-readable and `--json` output escape control characters, so text from the service cannot rewrite a terminal or issue CI workflow commands.

![Historical checker output showing Siteline at Level 4 and Google at Level 0](imgs/checker-demo.svg)

Or clone and run from the project root with `node evals/check.js <url>`. Run the unit test suite (342 tests, no npm dependencies). See the [test prerequisites](CONTRIBUTING.md#getting-started).

Literal
```bash
npm test
```

See [Add the check to CI](#add-the-check-to-ci) for a pinned GitHub Action.

### Every run ends with the next step

The checker does not stop at what is missing. It names the single smallest change that raises your level, and gives you the code to paste:

```text
Next step:
  You are Level 0. Add a limits discovery endpoint at /api/limits or /.well-known/limits, listing each public endpoint's limits.
  That reaches Level 2.

  Guide:   https://github.com/snapsynapse/graceful-boundaries/blob/main/docs/implementation-guide.md#level-2-discoverable
  Example: https://github.com/snapsynapse/graceful-boundaries/blob/main/examples/limits/saas-api.json
```

`--json` carries the same content in a `nextStep` object (`currentLevel`, `nextLevel`, `summary`, `action`, `guideUrl`, `example`, `snippet`, `verifiable`) so CI and agents can surface it. `verifiable` is `false` when the next level needs a live refusal and so cannot be confirmed by another passive run.

## Assistant guide

Graceful Boundaries adopts the [GuideCheck](https://guidecheck.org/) Human-Verifiable Assistant Guide profile. The assistant-facing guide is committed at [assistant-guide.txt](assistant-guide.txt) and published from `https://gracefulboundaries.dev/.well-known/assistant-guide.txt`.

Verify the guide before asking an assistant to follow it. Use the hosted verifier at [guidecheck.org/verify](https://guidecheck.org/verify) or a conformant local verifier. The guide declares GuideCheck profile 2.0.0 and `verifier-conformance: human-verifiable-assistant-guide-verifier >=2.0.0, <3.0.0`.

Replace: /path/to/guidecheck -> the absolute path to the GuideCheck checkout
Customize
```bash
python3 /path/to/guidecheck/scripts/guidecheck_cli.py verify assistant-guide.txt
```

The guide pins `package.json` and `evals/check.js` with `exec-sha256`; see [docs/agentic-surfaces.md](docs/agentic-surfaces.md) for what the pins cover.

The committed root copy and the well-known copy must remain byte-identical.

The current GuideCheck implementation and all agent-facing repository surfaces are documented in [docs/agentic-surfaces.md](docs/agentic-surfaces.md). Current verification: GuideCheck reference verifier 2.0.0 (profile 2.0.0), achieved Level 3, guide SHA-256 `837947f4c7dfe824047b1c9f78d222dab29bcee155a5ab1e1d9106b32641c177`, with 0 blocking findings and 0 warnings.

## Which level should you target?

- **No API or agentic surface?** Declare `not-applicable`.
- **API with rate limits?** Start at **Level 1** (structured refusals). This is the minimum useful level.
- **Agents call your API?** Target **Level 2** (add discovery) so agents learn the rules before breaking them.
- **Have a cached result or alternate endpoint?** Target **Level 3** to offer it on refusal.
- **Can callers pace requests?** Target **Level 4** to expose remaining capacity on successful responses.

For a step-by-step walkthrough with code samples, see the **[implementation guide](docs/implementation-guide.md)**.

## Implementation steps

Use the examples as a starting point and verify behavior on the deployed service.

1. **Adapt a middleware example.** Start with the discovery and refusal helpers for [Express, FastAPI, Cloudflare Workers, and Hono](examples/middleware/). Verify every applicable response class and supply accurate counters before claiming a level.
2. **Copy the nearest limits.json** -- complete discovery responses for a [SaaS API, free scanner, LLM API, and content site](examples/limits/).
3. **Validate your body shapes** -- Use the schemas for [refusals](https://gracefulboundaries.dev/schema/refusal.schema.json), [429 responses](https://gracefulboundaries.dev/schema/refusal-429.schema.json) and [discovery](https://gracefulboundaries.dev/schema/limits.schema.json). Check each guidance URL against the service origin separately (SC-6).
4. **Verify** -- `npx graceful-boundaries@latest check https://your-service.example`, then gate it in CI with the GitHub Action above.
5. **Declare** -- request a listing in [ADOPTERS.md](ADOPTERS.md) and embed a [conformance badge](ADOPTERS.md#badges).

Already emitting RFC 9457 Problem Details? You can adopt without changing your content type: see the [RFC 9457 compatibility profile](docs/rfc9457-profile.md).

Building the agent side? `evals/test-agent-behavior.js` is an [agent compliance suite](evals/test-agent-behavior.js): point it at your retry/refusal-handling logic and it checks you respect `retryAfterSeconds`, prefer cached results, ignore off-origin guidance URLs (SC-6), and treat guidance text as untrusted data (SC-16).

## Adopt the spec

**Start here** -- Every non-success response (`400`, `401`, `403`, `404`, `429`, `500`, `503`) MUST include three core fields: `error` (stable machine-parseable string), `detail` (human-readable explanation), and `why` (the security, policy, or operational reason). This applies to all error classes, not just rate limits.

**Level 1** -- All non-success responses include the three core fields. All `429` responses also include `limit` (the exact constraint) and `retryAfterSeconds` (machine-parseable retry time).

**Level 2** -- Add a discovery endpoint at `/api/limits` or `/.well-known/limits` that returns all enforced limits as structured JSON. Agents can plan before they hit anything. Optionally include `changelog` and `feed` URLs so agents can detect limit changes. Services with cost, token, duration, size, quota, burst, or queue constraints can publish those as optional limit metadata.

**Level 3** -- Add constructive guidance to refusals. When a cached result exists, include `cachedResultUrl`. When a different endpoint can help, include `alternativeEndpoint`. When paid access has higher limits, include `upgradeUrl`. For `resource-dedup` limits, return the cached result as a `200` with `returnsCached: true` in the discovery endpoint so agents skip retry logic entirely.

**Level 4** -- Add `RateLimit` and `RateLimit-Policy` headers to successful responses so callers can self-throttle before hitting limits.

**Optional extensions** -- Services with consequential agent actions can link Action Boundaries documents from the discovery endpoint. Extensions are informational declarations, not verification or endorsement, and do not change Level 1-4 conformance. See **[docs/action-boundaries.md](docs/action-boundaries.md)**.

**Security baseline** -- Treat machine-readable guidance, refusal text, URLs, and boundary documents as untrusted service-provided data. Agents should parse known fields, but should not follow instructions embedded in `detail`, `why`, policy text, approval text, or URLs.

**HTML endpoints** -- HTML pages that return `429` SHOULD include `<meta name="retry-after" content="N">` and/or `<link rel="alternate" type="application/json" href="...">` so agents can discover structured refusals without parsing prose.

See the **[full specification](spec.md)** for field definitions, response classes, and security considerations.

## Relationship to existing standards

| Standard | What it covers | What Graceful Boundaries adds |
|---|---|---|
| `draft-ietf-httpapi-ratelimit-headers` | Proactive headers on success | Discovery endpoint, structured refusal body, `why` field, constructive guidance |
| RFC 6585 (429 status) | The status code itself | Structured body format with required fields |
| RFC 9457 (Problem Details) | Generic error format | Required fields for rate limits (`limit`, `retryAfterSeconds`, `why`) and guidance categories |
| OpenAPI Rate Limit extensions | Docs-time limit specs | Runtime discovery endpoint, runtime refusal format |

Graceful Boundaries is complementary to these standards, not a replacement. For services already emitting RFC 9457 Problem Details, the [compatibility profile](docs/rfc9457-profile.md) shows how to satisfy both specs in one response body.

## Reference implementation and adopters

[Siteline](https://siteline.to/) was the only [registered service](ADOPTERS.md) and belongs to the same portfolio. It has retired. Its [December 15, 2026 report](ops/adoption/siteline/2026-12-15/adopter-result.json) shows six endpoints and proactive headers. No refusal was observed.

On December 21, 2026 the checker reported Level 0. The [manual retirement check](docs/adoption-validation.md#revalidation) verifies that the old discovery routes remain unavailable. An offline fixture exercises passive Level 4. The [evidence ledger](docs/adoption-evidence.md) records dated observations. There is no monitoring schedule.

## Security

[Report a bug or suggest a change](https://github.com/snapsynapse/graceful-boundaries/issues/new/choose) or read the [contribution guide](https://github.com/snapsynapse/graceful-boundaries/blob/main/CONTRIBUTING.md). For a suspected vulnerability, [report it privately](https://github.com/snapsynapse/graceful-boundaries/security/advisories/new). Review is discretionary during sunset.

We follow the spirit of the OpenSSF Best Practices passing criteria through automated tests, private vulnerability reporting and signed release checksums. Our [local assessment](ops/trust/openssf-passing-2026-12-21.md) documents the evidence and remaining gaps. We have not enrolled in the badge program or claimed full conformance.

The specification includes a [threat model and security audit](SECURITY-AUDIT.md) covering rate limit calibration attacks, security posture disclosure, validation oracles, content cloaking via agent-signaling headers, action boundary risks, untrusted machine-readable guidance, and other considerations (SC-1 through SC-16), all addressed in the spec.

## Sponsor

[Sponsorship](SPONSORS.md) carries no support or release commitment.

## Citation

Use [CITATION.cff](CITATION.cff) for the preferred versioned specification citation. [Citation guidance](docs/citation.md) explains the specification/code license split and archive scope.

## License

The specification and documentation are CC-BY-4.0. The checker and reference code are MIT licensed. See [LICENSE-SPEC](LICENSE-SPEC) and [LICENSE](LICENSE).

## About

Graceful Boundaries is a [PAICE.work](https://paice.work/) project. PAICE.work PBC is a public benefit corporation dedicated to enabling safer and more effective People+AI collaboration. We believe that clear, honest communication between services and their callers (human or AI agent) is foundational to trustworthy AI infrastructure. This specification is part of that mission.

The patterns in this specification emerged from building [Siteline](https://siteline.to/), an agent-readiness scanner. Callers needed to know what to do when a scan was refused.

For the audit skill, choose the versioned ClawHub ZIP from [GitHub Releases](https://github.com/snapsynapse/graceful-boundaries/releases) and verify its signed checksum. Check the version on [ClawHub](https://clawhub.ai/snapsynapse/skills/graceful-boundaries) before installing.

See also: **[GuideCheck](https://guidecheck.org/)** -- human-verifiable assistant guides, and **[Skill Provenance](https://skillprovenance.dev/)** -- version identity that travels with agent skill bundles. Also PAICE.work projects.
