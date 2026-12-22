# Graceful Boundaries for Hono

This example serves discovery, structured rate-limit refusals and proactive headers. Verify your service’s other error paths and guidance before declaring Level 4.

## Install

Copy [graceful-boundaries.js](graceful-boundaries.js) into your project. No dependencies.

## Wire it up

```js
import { Hono } from "hono";
import { getConnInfo } from "hono/bun"; // or hono/deno, hono/cloudflare-workers, @hono/node-server/conninfo
import { gracefulBoundaries } from "./graceful-boundaries.js";

const gb = gracefulBoundaries({
  service: "My API",
  description: "What this service does.",
  conformance: "level-4",
  proactiveHeaders: true,
  clientAddress: (c) => getConnInfo(c).remote.address,
  limits: {
    search: {
      endpoint: "/api/search",
      method: "GET",
      limits: [{
        type: "ip-rate",
        maxRequests: 60,
        windowSeconds: 3600,
        description: "60 searches per IP per hour.",
      }],
      why: "Rate limits keep this free service available for everyone.",
    },
  },
});

const app = new Hono();
app.get("/api/limits", gb.limitsHandler);
app.get("/api/search", gb.protect("search"), (c) => c.json({ results: [] }));

export default app;
```

## Structured non-429 refusals

```js
app.get("/api/result", (c) => {
  const item = store.get(c.req.query("id"));
  if (!item) {
    return gb.refuse(c, 404, {
      error: "result_not_found",
      detail: "No result exists for that id. It may have expired.",
      why: "Results are kept for 30 days after creation.",
    });
  }
  return c.json(item);
});
```

## Verify

Replace: https://your-service.example -> the authorized service origin
Customize
```bash
npx graceful-boundaries check https://your-service.example
```

## Production notes

- Counters are in-memory: per-process on Node/Bun/Deno, per-isolate and per-colo on Workers. Back `take()` with Redis, KV + Durable Objects, or Cloudflare's Rate Limiting binding for real enforcement.
- Caller identity is required configuration. `gracefulBoundaries()` throws unless you pass `clientAddress` or `trustProxy`, because a limiter keyed on a header the caller controls can be bypassed by changing that header on each request.
  - `clientAddress: (c) => getConnInfo(c).remote.address` uses the connection's own address. This is the default choice.
  - `trustProxy: "cloudflare"` uses `CF-Connecting-IP`. Use it only when every request arrives through Cloudflare, as on Workers.
  - `trustProxy: 1` (or the number of reverse proxies you run) uses that entry from the right of `X-Forwarded-For`. Entries further left are supplied by the caller and are never used.
- The in-memory store is for demonstration. It is bounded: expired counters are swept once a minute and at most `maxTrackedKeys` (default 10,000) are kept, with the oldest dropped first. A caller who can rotate through many addresses can therefore reset counters; enforce real limits in a shared store keyed on a network prefix.
- Every rule in a limit's `limits` array is enforced, each as a per-caller request count over its window. On refusal the response describes the rule with the longest wait. Rule types that mean something other than a request count (cost, concurrency, dedup) need their own enforcement before you publish them.
- Check [discovery](https://gracefulboundaries.dev/schema/limits.schema.json), [refusal](https://gracefulboundaries.dev/schema/refusal.schema.json) and [429](https://gracefulboundaries.dev/schema/refusal-429.schema.json) bodies against the published schemas.
