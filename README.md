# Graceful Boundaries

[![Project Status: Inactive – The project has reached a stable, usable state but is no longer being actively developed; support/maintenance will be provided as time allows.](https://www.repostatus.org/badges/latest/inactive.svg)](https://www.repostatus.org/#inactive)

APIs that return vague `429`, `403`, and `500` responses make autonomous agents retry blindly. Graceful Boundaries grades those responses and names the smallest fix.

[![License: CC-BY-4.0 spec, MIT code](https://img.shields.io/badge/License-CC--BY--4.0%20spec%20%7C%20MIT%20code-lightgrey.svg)](#license)
[![Version](https://img.shields.io/badge/version-1.5.8-blue.svg)](CHANGELOG.md)
[![Tests](https://img.shields.io/github/actions/workflow/status/snapsynapse/graceful-boundaries/test.yml?label=tests)](https://github.com/snapsynapse/graceful-boundaries/actions)
[![ClawHub](https://img.shields.io/badge/ClawHub-audit%20skill-blue)](https://clawhub.ai/snapsynapse/skills/graceful-boundaries)

## Grade any API in 10 seconds

Literal
```bash
npx graceful-boundaries check https://siteline.to
```
Verified against the live reference implementation:
```text
Limits Discovery:
  /api/limits: FOUND (6 endpoints, well-formed: true, cacheable: true)
  /.well-known/limits: NOT FOUND (404)

Confirmed conformance level: Level 4

Next step: none. Level 4 is the highest conformance level.
```
The checker has no runtime dependencies. A failed check reports what is missing, gives you the smallest change that raises the level, and includes a pasteable example. Use `--json` for the same result in CI or agent workflows.

## Add the check to CI

Replace: `FULL_COMMIT_SHA` -> the 40-character commit SHA of the release you reviewed, from its tag on the [releases page](https://github.com/snapsynapse/graceful-boundaries/releases)
Replace: `https://staging.your-service.example` -> the deployed service URL to check

Customize
```yaml
- uses: snapsynapse/graceful-boundaries@FULL_COMMIT_SHA
  with:
    url: https://staging.your-service.example
    min-level: "2"
```
This fails the job when the deployed service falls below Level 2. Levels 2 and 4 are confirmable passively; Levels 1 and 3 require observing a live refusal.

A full commit SHA cannot be repointed, so the job always runs the code you reviewed. `snapsynapse/graceful-boundaries@v1` also works and follows the latest 1.x release; it is a moving tag, so use it only where that convenience is worth more than a fixed version.

Graceful Boundaries is also an open specification. Its fields are [RFC 9457 Problem Details extension members](docs/rfc9457-profile.md), so an API that already emits `application/problem+json` can adopt it without replacing its error pipeline.

## Who this is for

API and service operators, plus the agent builders calling them, who need operational limits expressed in a way autonomous callers can act on.

## What problem it solves

Services signal limits with status codes that agents cannot interpret, so agents retry blindly and the waste compounds. Graceful Boundaries defines proactive discovery, structured refusal, and constructive guidance for those limits.

## Canonical URL

https://gracefulboundaries.dev/

## The problem

Every unclear response generates follow-up traffic. A vague `429` causes blind retries. A vague `403` causes re-attempts with different credentials. A generic `500` causes indefinite retries. When autonomous agents are the caller, the waste compounds: agents retry faster, probe more systematically, and lack the human judgment to know when to stop.

Most services enforce rate limits but communicate them poorly. A `429 Too Many Requests` with `Retry-After: 60` tells a retry loop what to do. It doesn't tell an autonomous agent whether to retry, use a cached result, try a different endpoint, or inform the human. It doesn't tell a developer what the limits are before they hit them. It doesn't tell anyone *why* the limit exists.

## What Graceful Boundaries does

The specification addresses three gaps that existing standards cover separately but no specification combines:

1. **Proactive discovery** -- limits are machine-readable before they are hit
2. **Structured refusal** -- every non-success response explains what happened, why, and what to do next
3. **Constructive guidance** -- refusals include a useful next step, not just a block

This applies to **every HTTP error class**, not just rate limits. A `400` explains the validation rule and its security rationale. A `404` tells you whether the resource never existed or expired, and offers a creation path. A `500` names the affected subsystem and suggests a retry window. Every non-success response MUST include `error`, `detail`, and `why`.

**Read the full specification:** **[spec.md](spec.md)**

## See it in action

These examples use [Siteline](https://siteline.to/), a Level 4 conformant reference implementation.

**Discover limits before hitting them:**

```bash
curl -s https://siteline.to/api/limits | jq '{service, limits: .limits.scan}'
```

```json
{
  "service": "Siteline",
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

```bash
curl -s 'https://siteline.to/api/result?id=example.com' \
  -D - -o /dev/null 2>&1 | grep ratelimit
```

```
ratelimit: limit=60, remaining=59, reset=60
ratelimit-policy: 60;w=60
```

A caller seeing `remaining=1` self-throttles before the next request. A caller seeing `remaining=59` knows it has budget.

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

Run the checker directly via npx (no install, no dependencies):

```bash
npx graceful-boundaries check https://siteline.to     # Level 4 — proactive headers
npx graceful-boundaries check https://google.com      # Level 0 — no conformance
npx graceful-boundaries check https://your-service.com --json
npx graceful-boundaries check https://your-service.com --min-level 2   # nonzero exit below Level 2
npx graceful-boundaries check https://your-service.com --check-cloaking
```

Exit codes: `0` check completed, `1` invalid arguments or URL, `2` confirmed level below `--min-level`, `3` service unreachable or redirecting to another origin. Neither gets a conformance level; they are not reported as Level 0. A base URL with a username, password, query string, or fragment is refused with exit code `1`.

The checker treats the service it checks as untrusted. It stays on the origin you give it: cross-origin redirects are reported, not followed (a plain-http URL that redirects to https on the same host is checked on https, and the report says so), and it probes only `GET` and `HEAD` endpoints declared as plain paths, at most 10 of them. Each request times out after 15 seconds, a run after 120 seconds, and response bodies over 1 MB are refused. Human-readable and `--json` output escape control characters, so text from the service cannot rewrite a terminal or issue CI workflow commands.

![Checker output: Siteline confirms Level 4, Google confirms Level 0](imgs/checker-demo.svg)

Or clone and run from the project root with `node evals/check.js <url>`. Run the unit test suite (335 tests, no dependencies):

```bash
npm test
```

### Gate conformance in CI

The repo doubles as a composite GitHub Action. Add a job that fails when your deployed service drops below its declared level:

```yaml
- uses: snapsynapse/graceful-boundaries@v1
  with:
    url: https://staging.your-service.com
    min-level: "2"
```

`@v1` is a moving tag. To run a fixed version, replace `v1` with the full commit SHA of a release, as shown in [Add the check to CI](#add-the-check-to-ci).

Levels 2 and 4 are confirmable passively and make reliable CI gates; Levels 1 and 3 require observing a live refusal (see [CONFORMANCE.md](CONFORMANCE.md)). An unreachable URL also fails the job.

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

Verify the guide before asking an assistant to follow it. Use the hosted verifier at [guidecheck.org/verify](https://guidecheck.org/verify) or a conformant local verifier. The guide declares GuideCheck profile 2.0.0 and `verifier-conformance: human-verifiable-assistant-guide-verifier >=2.0.0, <3.0.0`:

```bash
python3 /path/to/guidecheck/scripts/guidecheck_cli.py verify assistant-guide.txt
```

The guide pins `package.json` and `evals/check.js` with `exec-sha256`; see [docs/agentic-surfaces.md](docs/agentic-surfaces.md) for what the pins cover.

The committed root copy and the well-known copy must remain byte-identical.

The current GuideCheck implementation and all agent-facing repository surfaces are documented in [docs/agentic-surfaces.md](docs/agentic-surfaces.md). Current verification: GuideCheck reference verifier 2.0.0 (profile 2.0.0), achieved Level 3, guide SHA-256 `ebcf01b715f25c924ee7569bac97e20db5b5e3595aa50d8b24e95dc4d319b77e`, with 0 blocking findings and 0 warnings.

## Which level should you target?

- **No API or agentic surface?** Declare `not-applicable` — takes 5 minutes.
- **API with rate limits?** Start at **Level 1** (structured refusals). This is the minimum useful level.
- **Agents call your API?** Target **Level 2** (add discovery) so agents learn the rules before breaking them.
- **Want to reduce 429 traffic?** Target **Level 3** (constructive guidance) — offer cached results and alternatives instead of bare refusals.
- **High-traffic API with agent callers?** Target **Level 4** (proactive headers) — callers self-throttle before hitting limits.

For a step-by-step walkthrough with code samples, see the **[implementation guide](docs/implementation-guide.md)**.

## Adopt in an afternoon

The shortest path from "read the spec" to "conformant service":

1. **Copy a middleware example** -- dependency-free Level 2 implementations (Level 4 with one flag) for [Express, FastAPI, Cloudflare Workers, and Hono](examples/middleware/).
2. **Copy the nearest limits.json** -- complete discovery responses for a [SaaS API, free scanner, LLM API, and content site](examples/limits/).
3. **Validate your body shapes** -- published [JSON Schemas](schema/) for refusals, 429s, and the discovery endpoint, served at `https://gracefulboundaries.dev/schema/`. Importable into OpenAPI and CI validators; run the checker for origin-aware SC-6 URL safety and conformance.
4. **Verify** -- `npx graceful-boundaries check https://your-service.example`, then gate it in CI with the GitHub Action above.
5. **Declare** -- add yourself to [ADOPTERS.md](ADOPTERS.md) and embed a [conformance badge](ADOPTERS.md#badges).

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

[Siteline](https://siteline.to/) is a Level 4 conformant implementation. Its discovery endpoint documents six limited endpoints. Verify it:

```bash
npx graceful-boundaries check https://siteline.to
```

Services implementing the spec are listed in [ADOPTERS.md](ADOPTERS.md), which also covers how to add yours and embed a conformance badge.

The [adoption validation plan](docs/adoption-validation.md) defines the evidence required before deferred fields or extensions are promoted. Registered services are rechecked weekly, with point-in-time JSON results retained as workflow artifacts rather than presented as certification.

## Security

The specification includes a [threat model and security audit](SECURITY-AUDIT.md) covering rate limit calibration attacks, security posture disclosure, validation oracles, content cloaking via agent-signaling headers, action boundary risks, untrusted machine-readable guidance, and other considerations (SC-1 through SC-16), all addressed in the spec.

## Sponsor

Graceful Boundaries is free and open. If your team relies on this spec, consider [sponsoring its development](https://github.com/sponsors/snapsynapse) to keep it maintained and evolving. See [SPONSORS.md](SPONSORS.md).

## Citation

Use [CITATION.cff](CITATION.cff) for the preferred versioned specification citation. [Citation guidance](docs/citation.md) explains the specification/code license split and archive scope.

## License

The specification and documentation are CC-BY-4.0. The checker and reference code are MIT licensed. See [LICENSE-SPEC](LICENSE-SPEC) and [LICENSE](LICENSE).

## About

Graceful Boundaries is a [PAICE.work](https://paice.work/) project. PAICE.work PBC is a public benefit corporation dedicated to enabling safer and more effective People+AI collaboration. We believe that clear, honest communication between services and their callers (human or AI agent) is foundational to trustworthy AI infrastructure. This specification is part of that mission.

The patterns in this spec emerged from building [Siteline](https://siteline.to/), an AI agent readiness scanner, where the quality of the refusal matters as much as the enforcement.

The conformance audit skill is available on **[ClawHub](https://clawhub.ai/snapsynapse/skills/graceful-boundaries)**.

See also: **[GuideCheck](https://guidecheck.org/)** -- human-verifiable assistant guides, and **[Skill Provenance](https://skillprovenance.dev/)** -- version identity that travels with agent skill bundles. Also PAICE.work projects.
