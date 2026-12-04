/**
 * Graceful Boundaries middleware for Hono (Workers, Node, Deno, Bun).
 *
 * Drop-in Level 2 conformance (Level 4 with proactiveHeaders: true):
 *   - structured refusals on 429 (error, detail, limit, retryAfterSeconds, why)
 *   - limits discovery handler for /api/limits
 *   - optional RateLimit / RateLimit-Policy headers on success
 *
 * No dependencies. In-memory fixed-window counters — per-process /
 * per-isolate, for demonstration. Back `take()` with a shared store for
 * real enforcement and for multi-instance deployments.
 *
 * Caller identity is never read from request headers unless you say which
 * proxy to trust. Pass one of:
 *   - clientAddress: (c) => string   the address of the connection, from your
 *     runtime adapter, e.g. (c) => getConnInfo(c).remote.address with
 *     getConnInfo from "hono/bun", "hono/deno", "hono/cloudflare-workers" or
 *     "@hono/node-server/conninfo".
 *   - trustProxy: "cloudflare"       use CF-Connecting-IP. Only when every
 *     request arrives through Cloudflare (always true on Workers).
 *   - trustProxy: N                  N trusted reverse proxies sit in front
 *     of the app; use the Nth X-Forwarded-For entry from the right.
 * Any other header value is chosen by the caller. A limiter keyed on it can
 * be bypassed by sending a different value on each request.
 *
 * Spec: https://gracefulboundaries.dev/spec.md
 * Schemas: https://gracefulboundaries.dev/schema/
 *
 * Usage:
 *   import { Hono } from "hono";
 *   import { gracefulBoundaries } from "./graceful-boundaries.js";
 *
 *   import { getConnInfo } from "hono/bun"; // or your runtime's adapter
 *
 *   const gb = gracefulBoundaries({
 *     service: "My API",
 *     description: "What this service does.",
 *     conformance: "level-2",
 *     clientAddress: (c) => getConnInfo(c).remote.address,
 *     limits: {
 *       search: {
 *         endpoint: "/api/search",
 *         method: "GET",
 *         limits: [{
 *           type: "ip-rate",
 *           maxRequests: 60,
 *           windowSeconds: 3600,
 *           description: "60 searches per IP per hour.",
 *         }],
 *         why: "Rate limits keep this free service available for everyone.",
 *       },
 *     },
 *   });
 *
 *   const app = new Hono();
 *   app.get("/api/limits", gb.limitsHandler);
 *   app.get("/api/search", gb.protect("search"), (c) => c.json({ results: [] }));
 */

const SWEEP_INTERVAL_MS = 60000;

export function gracefulBoundaries(config) {
  const {
    service,
    description,
    conformance,
    limits,
    proactiveHeaders = false,
    clientAddress,
    trustProxy = false,
    maxTrackedKeys = 10000,
  } = config;
  const windows = new Map(); // key -> { count, resetAt }, oldest first
  let lastSweep = 0;

  const trustsCloudflare = trustProxy === "cloudflare";
  const trustedHops = Number.isInteger(trustProxy) && trustProxy > 0 ? trustProxy : 0;
  if (trustProxy !== false && !trustsCloudflare && trustedHops === 0) {
    throw new Error('trustProxy must be false, "cloudflare", or a positive number of trusted proxies.');
  }
  if (clientAddress !== undefined && typeof clientAddress !== "function") {
    throw new Error("clientAddress must be a function that returns the connection address.");
  }
  if (!clientAddress && trustProxy === false) {
    throw new Error(
      "Set clientAddress or trustProxy. Without one there is no caller identity that the caller cannot forge."
    );
  }

  if (!Number.isInteger(maxTrackedKeys) || maxTrackedKeys < 1) {
    throw new Error("maxTrackedKeys must be a positive integer.");
  }

  // Keep the counter map bounded. Expired entries are swept at most once a
  // minute, and at capacity the oldest entry is dropped. Without this every
  // new caller address adds an entry that is never removed, and the rate
  // limiter becomes a way to exhaust memory. Dropping the oldest entry means
  // a caller who can mint unlimited addresses can reset counters: enforce
  // real limits in a shared store, keyed on a network prefix.
  function makeRoom(now) {
    if (now - lastSweep >= SWEEP_INTERVAL_MS) {
      lastSweep = now;
      for (const [key, entry] of windows) {
        if (now >= entry.resetAt) windows.delete(key);
      }
    }
    while (windows.size >= maxTrackedKeys) {
      windows.delete(windows.keys().next().value);
    }
  }

  function take(bucketKey, maxRequests, windowSeconds, now) {
    const entry = windows.get(bucketKey);
    if (!entry || now >= entry.resetAt) {
      windows.delete(bucketKey);
      makeRoom(now);
      windows.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
      return { allowed: true, remaining: maxRequests - 1, resetSeconds: windowSeconds };
    }
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);
    if (entry.count >= maxRequests) return { allowed: false, remaining: 0, resetSeconds };
    entry.count++;
    return { allowed: true, remaining: maxRequests - entry.count, resetSeconds };
  }

  // Every rule in entry.limits is published by the limits endpoint, so every
  // rule is enforced: each as a per-caller request count over its window.
  function entryFor(limitKey) {
    const entry = limits[limitKey];
    if (!entry) throw new Error(`Unknown limit key: ${limitKey}`);
    if (!Array.isArray(entry.limits) || entry.limits.length === 0) {
      throw new Error(`Limit "${limitKey}" declares no rules.`);
    }
    for (const rule of entry.limits) {
      if (!(rule.maxRequests > 0) || !(rule.windowSeconds > 0)) {
        throw new Error(`Limit "${limitKey}" has a rule without positive maxRequests and windowSeconds.`);
      }
    }
    return entry;
  }

  // The rule that decides the response: on refusal the one with the longest
  // wait, otherwise the one with the least remaining.
  function governs(candidate, current) {
    if (!current) return true;
    if (!candidate.allowed) return current.allowed || candidate.resetSeconds > current.resetSeconds;
    return current.allowed && candidate.remaining < current.remaining;
  }

  // Count the request against every rule. A request refused by one rule
  // still counts against the others.
  function takeAll(limitKey, rules, caller, now) {
    let governing = null;
    rules.forEach((rule, index) => {
      const result = take(`${limitKey}:${index}:${caller}`, rule.maxRequests, rule.windowSeconds, now);
      const candidate = { rule, ...result };
      if (governs(candidate, governing)) governing = candidate;
    });
    return governing;
  }

  // Address reported by a proxy the operator has declared trusted, or null.
  // With N trusted proxies, the Nth entry from the right of X-Forwarded-For
  // is the last one written by a trusted hop; everything to its left was
  // supplied by the caller.
  function forwardedAddress(c) {
    if (trustsCloudflare) return c.req.header("CF-Connecting-IP") || null;
    if (trustedHops > 0) {
      const hops = (c.req.header("X-Forwarded-For") || "")
        .split(",")
        .map((hop) => hop.trim())
        .filter(Boolean);
      return hops.length >= trustedHops ? hops[hops.length - trustedHops] : null;
    }
    return null;
  }

  // Callers with no resolvable address share one bucket. That fails closed:
  // they are limited together rather than not at all.
  function callerKey(c) {
    return forwardedAddress(c) || (clientAddress ? clientAddress(c) : null) || "unknown";
  }

  function limitsHandler(c) {
    const body = { service, description, limits: {} };
    if (conformance) body.conformance = conformance;
    for (const [key, entry] of Object.entries(limits)) {
      body.limits[key] = { endpoint: entry.endpoint, method: entry.method, limits: entry.limits };
      if (entry.note) body.limits[key].note = entry.note;
    }
    c.header("Cache-Control", "public, s-maxage=300");
    return c.json(body);
  }

  function protect(limitKey) {
    const entry = entryFor(limitKey);

    return async (c, next) => {
      const result = takeAll(limitKey, entry.limits, callerKey(c), Date.now());
      const rule = result.rule;

      if (proactiveHeaders) {
        c.header("RateLimit", `limit=${rule.maxRequests}, remaining=${result.remaining}, reset=${result.resetSeconds}`);
        c.header("RateLimit-Policy", `${rule.maxRequests};w=${rule.windowSeconds}`);
      }

      if (result.allowed) {
        await next();
        return;
      }

      c.header("Retry-After", String(result.resetSeconds));
      const refusal = {
        error: "rate_limit_exceeded",
        detail: `${rule.description} Try again in ${result.resetSeconds} seconds.`,
        limit: rule.description.replace(/\.$/, ""),
        retryAfterSeconds: result.resetSeconds,
        why: entry.why || "Rate limits keep the service available for everyone and prevent abuse.",
      };
      if (entry.alternativeEndpoint) refusal.alternativeEndpoint = entry.alternativeEndpoint;
      if (entry.upgradeUrl) refusal.upgradeUrl = entry.upgradeUrl;
      if (entry.humanUrl) refusal.humanUrl = entry.humanUrl;
      return c.json(refusal, 429);
    };
  }

  /** Structured non-429 refusal. Requires error, detail, and why. */
  function refuse(c, status, body) {
    if (!body.error || !body.detail || !body.why) {
      throw new Error("Graceful Boundaries refusals require error, detail, and why.");
    }
    return c.json(body, status);
  }

  return { limitsHandler, protect, refuse };
}
