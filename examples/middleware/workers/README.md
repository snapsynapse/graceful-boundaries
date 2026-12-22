# Graceful Boundaries for Cloudflare Workers

This example serves discovery and structured rate-limit refusals. The binding does not return exact remaining capacity or reset time. Leave proactive headers off unless you can supply measured values to `gb.success()`.

## Install

Copy [graceful-boundaries.js](graceful-boundaries.js) into your Worker. No dependencies.

## Wire it up

```js
import { gracefulBoundaries } from "./graceful-boundaries.js";

const gb = gracefulBoundaries({
  service: "My API",
  description: "What this service does.",
  conformance: "level-2",
  limits: {
    search: {
      endpoint: "/api/search",
      method: "GET",
      limits: [{
        type: "ip-rate",
        maxRequests: 60,
        windowSeconds: 60,
        description: "60 searches per IP per minute at each Cloudflare location.",
      }],
      why: "Rate limits keep this free service available for everyone.",
    },
  },
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/limits") return gb.limitsResponse();
    if (url.pathname === "/api/search") {
      const refusal = await gb.check("search", request, env.SEARCH_LIMITER);
      if (refusal) return refusal;
      return gb.success(Response.json({ results: [] }), "search");
    }
    return gb.refuse(404, {
      error: "not_found",
      detail: "No route matches that path.",
      why: "Only documented endpoints are served. See /api/limits.",
    });
  },
};
```

## Counting backends

- **Cloudflare Rate Limiting binding** (recommended): declare in `wrangler.toml` and pass as the third argument to `check()`. Counting is per location. The [binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) accepts 10 or 60 seconds. Keep both the limit and period aligned with discovery. Replace the example namespace ID with one reserved for this rule.
```toml
[[ratelimits]]
name = "SEARCH_LIMITER"
namespace_id = "1001"
simple = { limit = 60, period = 60 }
```
- **Fallback Map**: used automatically when no binding is passed. Best-effort only — isolates are ephemeral and per-colo. Fine for demos, not for enforcement. It is bounded: expired counters are swept once a minute and at most `maxTrackedKeys` (default 10,000) are kept, oldest dropped first.
- **Several rules on one limit**: every rule in a limit's `limits` array is enforced. Pass an array of bindings in the same order as the rules; a rule with no binding uses the fallback Map. On refusal the response describes the rule with the longest wait.
- **Caller identity**: callers are keyed on `CF-Connecting-IP`, which Cloudflare sets on every request to a Worker. Do not reuse this file on a runtime where a client can send that header itself.
- **Durable Object**: for strict global counting, route `take()` through a DO keyed by caller.

## Verify

Replace: https://your-service.example -> the authorized service origin
Customize
```bash
npx graceful-boundaries check https://your-service.example
```

The spec's Appendix A covers edge runtime considerations (jitter, per-colo counting): https://gracefulboundaries.dev/spec.md
