/**
 * Graceful Boundaries helper for Cloudflare Workers.
 *
 * Drop-in Level 2 conformance (Level 4 with proactiveHeaders: true):
 *   - structured refusals on 429 (error, detail, limit, retryAfterSeconds, why)
 *   - limits discovery response for /api/limits
 *   - optional RateLimit / RateLimit-Policy headers on success
 *
 * Counting uses Cloudflare's Rate Limiting binding when provided (per-colo),
 * or falls back to an in-isolate Map (best-effort only — isolates are
 * ephemeral). For strict global counting use a Durable Object.
 *
 * Callers are keyed on CF-Connecting-IP, which Cloudflare sets on every
 * request to a Worker. Do not run this file on a runtime where a client can
 * send that header itself.
 *
 * Spec: https://gracefulboundaries.dev/spec.md
 * Schemas: https://gracefulboundaries.dev/schema/
 *
 * Usage (module Worker):
 *
 *   import { gracefulBoundaries } from "./graceful-boundaries.js";
 *
 *   const gb = gracefulBoundaries({
 *     service: "My API",
 *     description: "What this service does.",
 *     conformance: "level-2",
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
 *   export default {
 *     async fetch(request, env) {
 *       const url = new URL(request.url);
 *       if (url.pathname === "/api/limits") return gb.limitsResponse();
 *       if (url.pathname === "/api/search") {
 *         const refusal = await gb.check("search", request, env.SEARCH_LIMITER);
 *         if (refusal) return refusal;
 *         return gb.success(Response.json({ results: [] }), "search");
 *       }
 *       return gb.refuse(404, {
 *         error: "not_found",
 *         detail: "No route matches that path.",
 *         why: "Only documented endpoints are served. See /api/limits.",
 *       });
 *     },
 *   };
 */

const SWEEP_INTERVAL_MS = 60000;

export function gracefulBoundaries(config) {
  const { service, description, conformance, limits, proactiveHeaders = false, maxTrackedKeys = 10000 } = config;
  const windows = new Map(); // fallback counter: key -> { count, resetAt }, oldest first
  let lastSweep = 0;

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

  function fallbackTake(bucketKey, maxRequests, windowSeconds, now) {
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

  function limitsResponse() {
    const body = { service, description, limits: {} };
    if (conformance) body.conformance = conformance;
    for (const [key, entry] of Object.entries(limits)) {
      body.limits[key] = { endpoint: entry.endpoint, method: entry.method, limits: entry.limits };
      if (entry.note) body.limits[key].note = entry.note;
    }
    return Response.json(body, { headers: { "Cache-Control": "public, s-maxage=300" } });
  }

  function rateLimitHeaders(rule, remaining, resetSeconds) {
    return {
      RateLimit: `limit=${rule.maxRequests}, remaining=${remaining}, reset=${resetSeconds}`,
      "RateLimit-Policy": `${rule.maxRequests};w=${rule.windowSeconds}`,
    };
  }

  /**
   * Returns null when allowed, or a 429 Response when limited.
   * Pass a Cloudflare Rate Limiting binding as `limiter` for real counting,
   * or an array of bindings in the same order as the limit's rules. A rule
   * with no binding uses the in-isolate fallback. Every rule is counted; a
   * request refused by one rule still counts against the others.
   */
  async function check(limitKey, request, limiter) {
    const entry = entryFor(limitKey);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const limiters = Array.isArray(limiter) ? limiter : [limiter];
    const now = Date.now();

    let result = null;
    for (const [index, candidateRule] of entry.limits.entries()) {
      const key = `${limitKey}:${index}:${ip}`;
      let outcome;
      if (limiters[index]) {
        const { success } = await limiters[index].limit({ key });
        // The binding doesn't expose remaining/reset; report conservatively.
        outcome = { allowed: success, remaining: success ? 1 : 0, resetSeconds: candidateRule.windowSeconds };
      } else {
        outcome = fallbackTake(key, candidateRule.maxRequests, candidateRule.windowSeconds, now);
      }
      const candidate = { rule: candidateRule, ...outcome };
      if (governs(candidate, result)) result = candidate;
    }
    const rule = result.rule;

    if (result.allowed) return null;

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

    const headers = { "Retry-After": String(result.resetSeconds) };
    if (proactiveHeaders) Object.assign(headers, rateLimitHeaders(rule, 0, result.resetSeconds));
    return Response.json(refusal, { status: 429, headers });
  }

  /**
   * Stamp proactive headers onto a success response (Level 4). The headers
   * describe the limit's first rule; pass `remaining` and `resetSeconds`
   * when you track them.
   */
  function success(response, limitKey, remaining, resetSeconds) {
    if (!proactiveHeaders) return response;
    const rule = entryFor(limitKey).limits[0];
    const out = new Response(response.body, response);
    const headers = rateLimitHeaders(
      rule,
      remaining ?? rule.maxRequests,
      resetSeconds ?? rule.windowSeconds
    );
    for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
    return out;
  }

  /** Structured non-429 refusal. Requires error, detail, and why. */
  function refuse(status, body) {
    if (!body.error || !body.detail || !body.why) {
      throw new Error("Graceful Boundaries refusals require error, detail, and why.");
    }
    return Response.json(body, { status });
  }

  return { limitsResponse, check, success, refuse };
}
