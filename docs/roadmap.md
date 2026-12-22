# Roadmap

## Inactive at 1.5.9

Version 1.5.9 is the final planned patch. No further release or feature work is scheduled. The [maintenance record](../ops/maintenance.md) covers distribution and security follow-up. The specification, CLI, Action and examples remain available. A concrete security or compatibility issue can justify a targeted fix.

| Proposal | Disposition |
|---|---|
| New fields, multiple budgets and agent hints | Deferred. Reopen only for repeated implementation problems that existing guidance cannot address. |
| Action and Commercial Boundaries | Keep the drafts optional. Require two implementers to validate the fields and threat model before reconsidering. |
| Adoption study and outreach | Paused. The [ledger](adoption-evidence.md) records one portfolio service and no independent registered adopter. A repeated check of Siteline counts once. |
| Retry reduction | Unmeasured. The [benchmark](benchmark.md) is a design. It provides no basis for a performance claim. |
| Tutorial, expanded examples and stack-specific advice | Deferred. Keep the [implementation guide](implementation-guide.md), [worked examples](../examples/) and [conformance guide](../CONFORMANCE.md) available. |
| DOI and external program enrollment | Outside the sunset scope. Keep [citation metadata](citation.md) and the existing approval gates in [INTENT](../INTENT.md). |

The proposals below preserve design context. Only [spec.md](../spec.md) defines requirements.

## Optional draft for Action Boundaries

Graceful Boundaries 1.3 introduced optional extension discovery and a non-normative Action Boundaries draft. The core Level 1 through Level 4 conformance model remains unchanged.

Action Boundaries covers consequential agent actions that need more than rate-limit communication:

- Delegated authority
- Human approval thresholds
- Recourse paths
- Audit trails
- Fraud and abuse boundaries
- Human escalation

Commercial Boundaries is the first Action Boundaries profile. It focuses on whether buyer agents can safely understand, evaluate, transact, modify, cancel, and resolve commercial relationships. It is deliberately positioned underneath payment processors, checkout protocols, wallets, tokenization, fraud networks, and settlement systems.

The draft lives in [action-boundaries.md](action-boundaries.md). It should remain optional until real implementers validate the field names and threat model.

## Deferred proposal for Expanded Limit Taxonomy

### Quota and cost-based limits

Graceful Boundaries 1.4 adds optional metadata for common quota, cost, size, token, duration, burst, and queue constraints. Future work should validate these fields against real deployments and decide whether any should become required for specific profiles.

**Proposed new limit types:**

| Type | Meaning |
|---|---|
| `quota` | Fixed allocation per billing period (distinct from windowed rate limits) |
| `cost-limit` | Resource-based limits where each request consumes variable units (e.g., tokens, credits) |
| `burst-rate` | Allowance for short spikes beyond the window constraint (e.g., "100/hour but max 5/second") |

**Proposed discovery fields:**

```json
{
  "type": "quota",
  "maxRequests": 1000000,
  "windowSeconds": 2592000,
  "description": "1M tokens per month",
  "costMetric": "tokens"
}
```

**Current status:** Added as optional metadata in 1.4. The request-per-window model still covers the majority of real-world rate limits, and quota or cost metadata should stay optional until adoption validates the field names.

## Deferred proposal for Multi-Limit Interactions

### Cascade limit disclosure

Many services enforce limits at multiple levels (global, per-key, per-endpoint). Graceful Boundaries 1.4 adds optional `limitId`, `limitType`, `scope`, and `windowResetAt` fields, but future versions may need richer per-limit state for large-scale implementations.

**Proposed refusal field:**

```json
{
  "error": "rate_limit_exceeded",
  "limitType": "ip-rate",
  "limit": "60 requests per IP per minute",
  "retryAfterSeconds": 30,
  "detail": "Wait 30 seconds before retrying.",
  "why": "Per-client limits preserve shared capacity."
}
```

The `limitType` field tells agents which specific limit was exceeded, enabling smarter retry decisions (e.g., "wait for IP window" vs. "the whole service is saturated").

### Multiple limits in proactive headers

When an endpoint enforces multiple overlapping limits, Graceful Boundaries 1.4 clarifies that `RateLimit: remaining=N` should report the most constraining active limit. Future work may define an extension for reporting multiple simultaneous budgets.

**Why deferred:** These are advanced scenarios that matter at scale but add complexity for initial adopters. The specification covers the common case (one primary limit per endpoint).

## Deferred proposal for Agent-Oriented Enhancements

### Stack-specific next-step guidance

The checker currently emits a generic Express snippet with a direct link to all middleware examples. A future checker release may accept an explicit stack selection and return the matching Express, FastAPI, Hono, or Workers example.

Do not infer a server stack from weak or absent HTTP headers. Stack-specific output should require an explicit CLI option or positive evidence, retain the generic fallback, and add offline tests for every supported mapping.

### Agent-capable endpoint flag

The discovery endpoint doesn't signal which endpoints are designed for machine consumption vs. human-only. An `agentCapable: false` flag would let agents skip endpoints they shouldn't call.

```json
{
  "endpoint": "/admin/dashboard",
  "method": "GET",
  "agentCapable": false,
  "limits": [{
    "type": "ip-rate",
    "maxRequests": 60,
    "windowSeconds": 60,
    "description": "60 requests per IP per minute."
  }]
}
```

**Why deferred:** Adds complexity before adoption justifies it. Services can signal this through authentication requirements and documentation today.

### Request context in 429 responses

When an agent processing a batch gets a 429, it does not know by how much the request exceeded the active limit. A future optional field such as `limitExceededBy` could help agents adjust batch strategy. Graceful Boundaries 1.4 already provides `windowResetAt` for reset timing.

**Why deferred:** The current `retryAfterSeconds` field handles the common case. These fields are optimizations for high-volume batch agents.

## Documentation

The documentation includes security examples for SC-2 through SC-6 and the offline and live evaluation procedures. `llms-full.txt` is generated from the specification sources; see `INTENT.md`.

## Completed

- Graceful Boundaries 1.4 defined conservative fallback guidance for unknown limit types that carry `maxRequests` and `windowSeconds`.
- Graceful Boundaries 1.5 added the agent compliance runner in `evals/test-agent-behavior.js`.
- Graceful Boundaries 1.5.2 documented the offline repository and live deployed-service validation lanes.
- Graceful Boundaries 1.5.4 added concrete before-and-after security examples for SC-2 through SC-6.
- Graceful Boundaries 1.5.5 corrected ClawHub upload and licensing metadata, refreshed CI action pins and runtimes, and added citation and trust/adoption evidence.
- Graceful Boundaries 1.5.6 stopped reporting invalid or unreachable targets as Level 0 and made next-step guide and example links resolve outside a checkout.
- Graceful Boundaries 1.5.7 removed polynomial regular expressions from the checker, migrated the assistant guide to GuideCheck 2.0.0, and added CodeQL, Scorecard, and Dependabot.
- Graceful Boundaries 1.5.8 kept the checker on the origin it evaluates, bounded and escaped its runs, hardened the middleware examples, and verified release tarball structure before npm publication.

## Non-Goals

These have been considered and intentionally excluded:

- **Level 5 for content integrity.** Content integrity (SC-9) is a cross-cutting concern, not a higher conformance level. A site can have perfect rate limit communication while cloaking content, or honest content while lacking proactive headers. It's a principle, not a level.
- **Mandating specific CDN behavior.** The spec addresses trust violations, not technology choices. Markdown conversion is useful; content cloaking is the problem.
- **Mandating specific detection thresholds.** The 60% containment threshold is implementation guidance, not a normative requirement. Different contexts may need different thresholds.
