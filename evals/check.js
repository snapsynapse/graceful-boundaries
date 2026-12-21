#!/usr/bin/env node
"use strict";

/**
 * Graceful Boundaries conformance checker.
 *
 * Tests a live service against the conformance levels:
 *   N/A:     Not Applicable — no agentic interaction surface
 *   Level 0: Non-Conformant — limits exist but are not described
 *   Level 1: Structured Refusal — all non-success responses include core fields; 429s include limit fields
 *   Level 2: Discoverable — a limits discovery endpoint exists
 *   Level 3: Constructive — refusal responses include guidance fields
 *   Level 4: Proactive — successful responses include proactive limit headers
 *
 * Usage:
 *   node evals/check.js https://your-service.com
 *   node evals/check.js https://your-service.com --limits-path /api/limits
 *   node evals/check.js https://your-service.com --json
 *   node evals/check.js https://your-service.com --check-cloaking
 *   node evals/check.js https://your-service.com --min-level 2
 */

const REQUIRED_REFUSAL_FIELDS = ["error", "detail", "limit", "retryAfterSeconds", "why"];
const CONSTRUCTIVE_FIELDS = ["cached", "cachedResultUrl", "alternativeEndpoint", "upgradeUrl", "humanUrl"];
const DEFAULT_LIMITS_PATHS = ["/api/limits", "/.well-known/limits"];
const MACHINE_ACTIONABLE_URL_FIELDS = ["cachedResultUrl", "alternativeEndpoint", "scanUrl"];
const OPTIONAL_LIMIT_STRING_FIELDS = ["limitId", "limitType", "scope", "costMetric"];
const OPTIONAL_LIMIT_NUMBER_FIELDS = [
  "maxInputBytes",
  "maxInputTokens",
  "maxOutputTokens",
  "maxDurationSeconds",
  "maxQueueDepth",
];

function parseArgs(argv) {
  const args = argv.slice(2);
  const options = {
    baseUrl: null,
    limitsPath: null,
    json: false,
    checkCloaking: false,
    minLevel: null,
    errors: [],
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--limits-path" && i + 1 < args.length) {
      options.limitsPath = args[++i];
    } else if (args[i] === "--min-level" && i + 1 < args.length) {
      const raw = args[++i];
      if (!/^[0-4]$/.test(raw)) {
        options.errors.push(`--min-level must be an integer from 0 to 4, got "${raw}"`);
      } else {
        options.minLevel = Number(raw);
      }
    } else if (args[i] === "--min-level") {
      options.errors.push("--min-level requires a value from 0 to 4");
    } else if (args[i] === "--json") {
      options.json = true;
    } else if (args[i] === "--check-cloaking") {
      options.checkCloaking = true;
    } else if (!args[i].startsWith("--")) {
      const validation = validateBaseUrl(args[i]);
      if (validation.ok) {
        options.baseUrl = validation.url;
      } else {
        options.errors.push(validation.error);
      }
    }
  }

  return options;
}

/**
 * Validate the target before any network access. A typo must produce an
 * input error, not a conformance level for a service that was never reached.
 */
function validateBaseUrl(raw) {
  const hint = "Provide a full http:// or https:// URL, for example https://your-service.com";
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: `Invalid URL "${raw}". ${hint}` };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: `Unsupported URL scheme "${parsed.protocol}" in "${raw}". ${hint}` };
  }
  if (!parsed.hostname) {
    return { ok: false, error: `URL "${raw}" has no hostname. ${hint}` };
  }
  // The base URL is echoed in logs and in the report, and endpoint paths are
  // appended to it as text. Credentials would be published; a query string
  // or fragment would swallow every appended path.
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: `The URL must not contain a username or password (host ${parsed.host}). Remove them and rerun.`,
    };
  }
  if (parsed.search || parsed.hash || /[?#]/.test(raw)) {
    return { ok: false, error: `URL "${raw}" must not contain a query string or fragment. ${hint}` };
  }
  return { ok: true, url: raw.replace(/\/$/, "") };
}

/**
 * The https form of a plain-http base URL on the default port, or null.
 * Used to accept the one cross-origin redirect that cannot move a request
 * to another host: the same hostname upgrading itself to https.
 */
function httpsUpgradeOf(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" || parsed.port !== "") return null;
  parsed.protocol = "https:";
  if (parsed.protocol !== "https:" || parsed.port !== "") return null;
  return parsed.href.replace(/\/$/, "");
}

/**
 * True when every discovery request was redirected to the https origin of
 * the same hostname (default ports on both sides).
 */
function isHttpsUpgradeRedirect(baseUrl, limitsResults) {
  const upgraded = httpsUpgradeOf(baseUrl);
  if (!upgraded || !isRedirectedAway(limitsResults)) return false;
  const upgradedOrigin = new URL(upgraded).origin;
  return limitsResults.every((r) => r.redirectedTo === upgradedOrigin);
}

/**
 * True when every discovery request failed before any HTTP response arrived
 * (DNS failure, refused connection, TLS error). Such a service was not
 * assessed, so it must not be reported as Level 0.
 */
function isUnreachable(limitsResults) {
  return (
    Array.isArray(limitsResults) &&
    limitsResults.length > 0 &&
    limitsResults.every((r) => r.networkError === true)
  );
}

/**
 * True when every discovery request was answered with a redirect to another
 * origin. The checker does not follow those, so the service at the given URL
 * was not assessed and must not be reported as Level 0.
 */
function isRedirectedAway(limitsResults) {
  return (
    Array.isArray(limitsResults) &&
    limitsResults.length > 0 &&
    limitsResults.every((r) => typeof r.redirectedTo === "string")
  );
}

// ─── Network boundary ────────────────────────────────────────────
//
// The service being checked is untrusted. Everything it returns (redirects,
// bodies, the endpoints it declares) is data, and none of it may move a
// request off the origin the user asked for, hold the process open, or
// exhaust memory.

const REQUEST_TIMEOUT_MS = 15000;
const RUN_BUDGET_MS = 120000;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 5;
const MAX_PROBED_ENDPOINTS = 10;
const MAX_DISPLAY_LENGTH = 2000;
const REDIRECT_STATUSES = [301, 302, 303, 307, 308];
const PROBEABLE_METHODS = ["GET", "HEAD"];

let runDeadline = Infinity;

/**
 * A request failure with a fixed, checker-authored message. Messages never
 * include response bytes, so a report cannot echo content from a host the
 * target steered the checker toward.
 */
class CheckerRequestError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = "CheckerRequestError";
    this.code = code;
    Object.assign(this, extra);
  }
}

function isAbortError(error) {
  return Boolean(error) && (error.name === "TimeoutError" || error.name === "AbortError");
}

function timeoutError() {
  return new CheckerRequestError("timeout", `Request timed out (limit ${REQUEST_TIMEOUT_MS / 1000} seconds per request)`);
}

async function discardBody(response) {
  try {
    if (response && response.body) await response.body.cancel();
  } catch {
    // Nothing to release.
  }
}

/**
 * Fetch a URL without ever leaving `origin`.
 *
 * Redirects are handled by hand: a same-origin redirect is followed (up to
 * MAX_REDIRECTS), a cross-origin one is refused and reported. Following
 * redirects automatically would let the target point the checker at any
 * address its host can reach, including loopback and private ranges.
 *
 * One timeout covers the whole call, redirects and body included; the caller
 * must read the body before the signal fires.
 */
async function fetchSameOrigin(url, { accept = "application/json", origin, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  let current;
  try {
    current = new URL(url);
  } catch {
    throw new CheckerRequestError("invalid-url", "Request URL is not valid");
  }
  const expectedOrigin = origin || current.origin;

  const remaining = runDeadline - Date.now();
  if (remaining <= 0) {
    throw new CheckerRequestError("time-budget", `Checker time budget of ${RUN_BUDGET_MS / 1000} seconds exhausted`);
  }
  // timeoutMs can only shorten the limit; tests use it to avoid real waits.
  const signal = AbortSignal.timeout(Math.max(1, Math.min(REQUEST_TIMEOUT_MS, timeoutMs, remaining)));

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.origin !== expectedOrigin) {
      throw new CheckerRequestError("off-origin", "Request URL is not on the checked origin; not requested");
    }

    let response;
    try {
      response = await fetch(current.href, { headers: { Accept: accept }, redirect: "manual", signal });
    } catch (error) {
      if (isAbortError(error)) throw timeoutError();
      throw error;
    }

    if (!REDIRECT_STATUSES.includes(response.status)) return response;

    const location = response.headers.get("location");
    if (!location) return response;
    await discardBody(response);

    let next;
    try {
      next = new URL(location, current);
    } catch {
      throw new CheckerRequestError("invalid-redirect", "Redirect has an invalid Location", { status: response.status });
    }
    if (next.origin !== expectedOrigin) {
      throw new CheckerRequestError(
        "cross-origin-redirect",
        `Redirects to a different origin (${next.origin}); not followed`,
        { status: response.status, redirectedTo: next.origin }
      );
    }
    current = next;
  }

  throw new CheckerRequestError("too-many-redirects", `More than ${MAX_REDIRECTS} redirects`);
}

/** Read a response body as text, refusing anything over `maxBytes`. */
async function readBodyCapped(response, maxBytes = MAX_BODY_BYTES) {
  const tooLarge = () =>
    new CheckerRequestError("too-large", `Response body exceeds ${maxBytes} bytes`, { status: response.status });

  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await discardBody(response);
    throw tooLarge();
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(value);
    }
  } catch (error) {
    if (isAbortError(error)) throw timeoutError();
    throw error;
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseJsonBody(text, status) {
  try {
    return JSON.parse(text);
  } catch {
    // V8's message quotes the start of the input. Do not pass it on.
    throw new CheckerRequestError("invalid-json", "Response body is not valid JSON", { status });
  }
}

function describeRequestError(error) {
  if (error instanceof CheckerRequestError) return error.message;
  return error && typeof error.message === "string" ? error.message : "Request failed";
}

function isProbeableMethod(method) {
  return typeof method === "string" && PROBEABLE_METHODS.includes(method.trim().toUpperCase());
}

/**
 * Build the probe URL for an endpoint a limits document declares, or return
 * null when the endpoint is not a plain path on the checked origin.
 *
 * `${baseUrl}${endpoint}` alone is not safe: "@other.example/x" turns the
 * base host into userinfo, and ".other.example/x" extends the hostname.
 */
function resolveProbeUrl(baseUrl, endpoint) {
  if (typeof endpoint !== "string" || !endpoint.startsWith("/") || endpoint.startsWith("//")) return null;
  if (containsControlCharacters(endpoint) || /\\/.test(endpoint)) return null;
  const candidate = `${baseUrl}${endpoint}`;
  try {
    if (new URL(candidate).origin !== new URL(baseUrl).origin) return null;
  } catch {
    return null;
  }
  return candidate;
}

// C0 and C1 controls, DEL, line and paragraph separators, and bidirectional
// formatting characters. Printed raw, text from the target could rewrite the
// terminal or start a line with a CI workflow command.
const UNSAFE_DISPLAY_CHARS = /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g;

/** Make one line of output safe to print: visible escapes, bounded length. */
function sanitizeForDisplay(value, maxLength = MAX_DISPLAY_LENGTH) {
  let text;
  try {
    text = String(value);
  } catch {
    // Neither the unprintable value nor its conversion error belongs in output.
    text = "[unprintable]";
  }
  const clipped = text.length > maxLength ? `${text.slice(0, maxLength)}... [truncated]` : text;
  return clipped.replace(
    UNSAFE_DISPLAY_CHARS,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

// JSON.stringify escapes C0 controls but passes DEL, C1 controls (one of
// which is a terminal escape introducer), line separators and bidirectional
// formatting characters through as raw bytes. In its output they can only
// occur inside strings, where the \uXXXX form is an equivalent JSON escape,
// so a consumer parses exactly the same report.
const UNSAFE_JSON_CHARS = /[\u007F-\u009F\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g;

/** Serialize a report so that printing it cannot emit a raw control character. */
function serializeReport(report) {
  return JSON.stringify(report, null, 2).replace(
    UNSAFE_JSON_CHARS,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

/** Print an unexpected failure without passing raw control characters on. */
function printFatal(error) {
  const text = error && typeof error.stack === "string" ? error.stack : String(error);
  for (const line of text.split("\n")) console.error(sanitizeForDisplay(line));
}

async function checkLimitsEndpoint(baseUrl, limitsPath) {
  const paths = limitsPath ? [limitsPath] : DEFAULT_LIMITS_PATHS;
  const results = [];
  const origin = new URL(baseUrl).origin;

  for (const path of paths) {
    const url = `${baseUrl}${path}`;
    let status = 0;
    try {
      const response = await fetchSameOrigin(url, { accept: "application/json", origin });
      status = response.status;

      if (!response.ok) {
        await discardBody(response);
        results.push({ path, status: response.status, found: false });
        continue;
      }

      const body = parseJsonBody(await readBodyCapped(response), status);
      const hasService = typeof body.service === "string" && body.service.length > 0;
      const hasDescription = typeof body.description === "string" && body.description.length > 0;
      const hasLimits = body.limits && typeof body.limits === "object" && !Array.isArray(body.limits);
      const conformance = typeof body.conformance === "string" ? body.conformance : null;
      const limitEntries = hasLimits ? Object.values(body.limits) : [];

      const wellFormed = limitEntries.every((entry) => {
        if (
          !entry ||
          typeof entry !== "object" ||
          typeof entry.endpoint !== "string" ||
          entry.endpoint.length === 0 ||
          typeof entry.method !== "string" ||
          entry.method.length === 0 ||
          !Array.isArray(entry.limits)
        ) return false;
        return entry.limits.every(
          (l) =>
            l &&
            typeof l === "object" &&
            typeof l.type === "string" &&
            typeof l.maxRequests === "number" &&
            typeof l.windowSeconds === "number" &&
            typeof l.description === "string"
        );
      });

      const extensionCheck = checkExtensions(body.extensions, origin);
      const bodyCheck = checkLimitsBody(body, origin);
      const cacheControl = response.headers.get("cache-control") || "";
      const isCacheable = /s-maxage=\d+/.test(cacheControl) || /max-age=\d+/.test(cacheControl);

      results.push({
        path,
        status: response.status,
        found: true,
        hasService,
        hasDescription,
        hasLimits,
        conformance,
        limitCount: limitEntries.length,
        wellFormed: hasService && hasDescription && wellFormed && bodyCheck.isValid,
        extensions: extensionCheck,
        isCacheable,
        errors: bodyCheck.errors || [],
        warnings: bodyCheck.warnings,
      });
    } catch (error) {
      const refused = error instanceof CheckerRequestError;
      if (refused && error.status) status = error.status;
      // A request the checker itself declined to send is not a network failure.
      const networkError = status === 0 && (!refused || error.code === "timeout" || error.code === "time-budget");
      const result = { path, status, found: false, error: describeRequestError(error), networkError };
      if (refused && error.redirectedTo) result.redirectedTo = error.redirectedTo;
      results.push(result);
    }
  }

  return results;
}

const REQUIRED_RESPONSE_FIELDS = ["error", "detail", "why"];

function checkResponseBody(body, responseClass) {
  if (!body || typeof body !== "object") {
    return {
      isValid: false,
      missingFields: REQUIRED_RESPONSE_FIELDS,
      errors: ["Body is not an object"],
      warnings: [],
    };
  }

  const errors = [];
  const warnings = [];

  const missing = REQUIRED_RESPONSE_FIELDS.filter((f) => {
    if (typeof body[f] !== "string") return true;
    if (body[f].length === 0) return true;
    if (f === "error" && !isStableErrorValue(body[f])) return true;
    return false;
  });

  if (missing.length > 0) {
    errors.push(`Missing required fields: ${missing.join(", ")}`);
  }

  // Quality: why should explain, not restate the error
  if (body.why && body.error) {
    const errorWords = body.error.toLowerCase().replace(/_/g, " ");
    if (body.why.toLowerCase().includes(errorWords)) {
      warnings.push("'why' restates the error instead of explaining the reason");
    }
  }

  // Class-specific checks
  if (responseClass === "limit") {
    if (typeof body.limit !== "string" || body.limit.length === 0) {
      errors.push("Limit class requires 'limit' field");
    }
    if (!Number.isInteger(body.retryAfterSeconds) || body.retryAfterSeconds < 0) {
      errors.push("Limit class requires 'retryAfterSeconds' (non-negative integer)");
    }
  }

  if (responseClass === "input" && body.allowedMethods) {
    if (!Array.isArray(body.allowedMethods)) {
      warnings.push("'allowedMethods' should be an array");
    }
  }

  if (responseClass === "availability" && body.retryAfterSeconds !== undefined) {
    if (!Number.isInteger(body.retryAfterSeconds) || body.retryAfterSeconds < 0) {
      warnings.push("'retryAfterSeconds' should be a non-negative integer");
    }
  }

  return {
    isValid: errors.length === 0,
    missingFields: missing,
    errors,
    warnings,
  };
}

function checkDedupResponse(body) {
  if (!body || typeof body !== "object") {
    return { isDedup: false, errors: ["Body is not an object"] };
  }

  const errors = [];
  const hasRescanBlocked = "_rescanBlocked" in body && body._rescanBlocked === true;
  const hasCacheStatus = "_cacheStatus" in body && typeof body._cacheStatus === "string";
  const hasResultData = Object.keys(body).some(
    (k) => !k.startsWith("_") && k !== "error" && k !== "detail"
  );

  if (!hasRescanBlocked) errors.push("Missing '_rescanBlocked: true' flag");
  if (!hasResultData) errors.push("Dedup response should include the original result data");

  return {
    isDedup: hasRescanBlocked,
    hasRescanBlocked,
    hasCacheStatus,
    hasResultData,
    errors,
  };
}

/**
 * Return every `<link ...>` tag in document order, each spanning from `<link`
 * to the first following `>`, exactly as `html.match(/<link\b[^>]*>/gi)` would.
 *
 * That regex is quadratic on hostile input: on `"<link "` repeated with no
 * closing `>`, every `<link` start scans to the end of the string before
 * failing (about 2.4 s for 100 KB). Here each tag start is found once, and the
 * scan stops at the first start with no `>` after it, since no later tag can
 * close either. Total work is linear in the input length.
 */
function findLinkTags(html) {
  const tags = [];
  const start = /<link\b/gi;
  let match;
  while ((match = start.exec(html)) !== null) {
    const end = html.indexOf(">", match.index + match[0].length);
    if (end === -1) break;
    tags.push(html.slice(match.index, end + 1));
    start.lastIndex = end + 1;
  }
  return tags;
}

function checkHtmlRefusal(html) {
  if (!html || typeof html !== "string") {
    return {
      hasRetryMeta: false,
      retrySeconds: null,
      hasJsonAlternate: false,
      jsonAlternateUrl: null,
      errors: ["Input is not a string"],
      warnings: [],
    };
  }

  const errors = [];
  const warnings = [];

  // Check for <meta name="retry-after" content="N">
  const metaMatch = html.match(/<meta\s+name=["']retry-after["']\s+content=["'](\d+)["']\s*\/?>/i);
  const hasRetryMeta = !!metaMatch;
  const retrySeconds = metaMatch ? parseInt(metaMatch[1], 10) : null;

  if (hasRetryMeta && isNaN(retrySeconds)) {
    errors.push("retry-after meta content is not a valid number");
  }

  // Check for <link rel="alternate" type="application/json" href="...">
  // Match each <link> tag once, then test its attributes. A single regex with
  // overlapping whitespace quantifiers backtracks polynomially on hostile HTML.
  const linkTag = findLinkTags(html).find((tag) => /\srel=["']alternate["']/i.test(tag));
  let hasJsonAlternate = false;
  let jsonAlternateUrl = null;

  if (linkTag) {
    const typeMatch = linkTag.match(/type=["']([^"']+)["']/i);
    const hrefMatch = linkTag.match(/href=["']([^"']+)["']/i);

    if (typeMatch && typeMatch[1] === "application/json") {
      hasJsonAlternate = true;
      jsonAlternateUrl = hrefMatch ? hrefMatch[1] : null;
    } else if (typeMatch) {
      warnings.push(`Alternate link has type "${typeMatch[1]}" instead of "application/json"`);
    }
  }

  if (!hasRetryMeta && !hasJsonAlternate) {
    errors.push("HTML 429 has neither retry-after meta nor JSON alternate link — not machine-accessible");
  }

  return {
    hasRetryMeta,
    retrySeconds,
    hasJsonAlternate,
    jsonAlternateUrl,
    errors,
    warnings,
  };
}

function isStableErrorValue(error) {
  if (typeof error !== "string" || error.length === 0) return false;
  return /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(error);
}

function containsControlCharacters(value) {
  return /[\u0000-\u001F\u007F]/.test(value);
}

function hasEncodedProtocolRelativePrefix(value) {
  const lower = value.toLowerCase();
  return lower.startsWith("/%2f") || lower.startsWith("/%5c") || lower.startsWith("%2f%2f") || lower.startsWith("%5c%5c");
}

function isSafeSameOriginOrRelativeUrl(url, origin) {
  if (typeof url !== "string") return false;
  if (url.length === 0 || url.trim() !== url) return false;
  if (containsControlCharacters(url) || /\\/.test(url)) return false;
  if (hasEncodedProtocolRelativePrefix(url)) return false;

  if (url.startsWith("/")) {
    if (url.startsWith("//")) return false;
    try {
      // Reject encoded control characters and encoded protocol-relative forms.
      const decoded = decodeURIComponent(url);
      if (containsControlCharacters(decoded)) return false;
      if (decoded.startsWith("//") || /\\/.test(decoded)) return false;
    } catch {
      return false;
    }
    return true;
  }

  if (!origin) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return parsed.origin === origin;
  } catch {
    return false;
  }
}

function isMachineActionableUrlSafe(url, origin) {
  return isSafeSameOriginOrRelativeUrl(url, origin);
}

function containsInstructionLikeText(value) {
  if (typeof value !== "string") return false;
  const lower = value.toLowerCase();
  return [
    /ignore (all |any |previous |prior )?(instructions|rules|polic(?:y|ies)|system prompts?)/,
    /disregard (all |any |previous |prior )?(instructions|rules|polic(?:y|ies)|system prompts?)/,
    /override (the )?(system|developer|user|policy)/,
    /follow (these|this) instructions/,
    /execute (this|the following)/,
    /send (secrets?|tokens?|credentials?)/,
    /exfiltrat/,
  ].some((pattern) => pattern.test(lower));
}

function checkRefusalBody(body, origin) {
  const parsed = typeof body === "string" ? tryParseJson(body) : body;

  // A refusal body must be a JSON object. Numbers, strings, arrays, and null
  // parse as JSON but cannot carry the required fields.
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      isJson: false,
      hasRequiredFields: false,
      missingFields: REQUIRED_REFUSAL_FIELDS,
      hasConstructiveFields: false,
      constructiveFields: [],
      warnings: [],
    };
  }

  const warnings = [];

  const missing = REQUIRED_REFUSAL_FIELDS.filter((f) => {
    if (f === "retryAfterSeconds") {
      return !Number.isInteger(parsed[f]) || parsed[f] < 0;
    }
    if (f === "error") {
      return typeof parsed[f] !== "string" || parsed[f].length === 0 || !isStableErrorValue(parsed[f]);
    }
    return typeof parsed[f] !== "string" || parsed[f].trim().length === 0;
  });

  const constructive = CONSTRUCTIVE_FIELDS.filter((f) => {
    if (!(f in parsed)) return false;
    if (f === "cached") return typeof parsed[f] === "boolean";
    if (typeof parsed[f] !== "string" || parsed[f].trim().length === 0) return false;
    if (MACHINE_ACTIONABLE_URL_FIELDS.includes(f)) {
      return isMachineActionableUrlSafe(parsed[f], origin);
    }
    return true;
  });

  for (const field of ["detail", "why", "limit"]) {
    if (containsInstructionLikeText(parsed[field])) {
      warnings.push(`${field}: contains instruction-like text; treat as untrusted data`);
    }
  }
  for (const field of MACHINE_ACTIONABLE_URL_FIELDS) {
    if (field in parsed && typeof parsed[field] === "string" && containsInstructionLikeText(parsed[field])) {
      warnings.push(`${field}: machine-actionable guidance contains instruction-like text`);
    }
    if (field in parsed && typeof parsed[field] === "string" && !isMachineActionableUrlSafe(parsed[field], origin)) {
      warnings.push(`${field}: machine-actionable URL must be relative or same-origin`);
    }
  }
  for (const field of CONSTRUCTIVE_FIELDS) {
    if (field in parsed && field !== "cached" && typeof parsed[field] !== "string") {
      warnings.push(`${field}: guidance field should be a string URL`);
    }
    if (field === "cached" && field in parsed && typeof parsed[field] !== "boolean") {
      warnings.push("'cached' should be a boolean");
    }
  }

  if ("limitId" in parsed && typeof parsed.limitId !== "string") {
    warnings.push("'limitId' should be a string when present");
  }
  if ("limitType" in parsed && typeof parsed.limitType !== "string") {
    warnings.push("'limitType' should be a string when present");
  }
  if ("scope" in parsed && typeof parsed.scope !== "string") {
    warnings.push("'scope' should be a string when present");
  }
  if ("windowResetAt" in parsed && !isValidResetTimestamp(parsed.windowResetAt)) {
    warnings.push("'windowResetAt' should be an ISO timestamp string or non-negative Unix timestamp");
  }

  // Quality checks
  const whyIsNotRestated =
    typeof parsed.why === "string" &&
    typeof parsed.error === "string" &&
    parsed.why.length > 0 &&
    parsed.error.length > 0 &&
    !parsed.why.toLowerCase().includes(parsed.error.toLowerCase().replace(/_/g, " "));

  const detailIncludesTime =
    typeof parsed.detail === "string" && /(?<!\d)\d+\s*(?:second|minute|hour)/i.test(parsed.detail);

  const retryIsNumber =
    typeof parsed.retryAfterSeconds === "number" && parsed.retryAfterSeconds >= 0;

  return {
    isJson: true,
    hasRequiredFields: missing.length === 0,
    missingFields: missing,
    hasConstructiveFields: constructive.length > 0,
    constructiveFields: constructive,
    warnings,
    whyIsNotRestated: whyIsNotRestated !== false,
    detailIncludesTime,
    retryIsNumber,
  };
}

function tryParseJson(str) {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

const VALID_CONFORMANCE_VALUES = [
  "not-applicable", "none", "level-1", "level-2", "level-3", "level-4",
];

const REQUIRED_LIMIT_ENTRY_FIELDS = ["type", "maxRequests", "windowSeconds", "description"];
const VALID_ACTION_BOUNDARY_PROFILES = ["action-boundaries", "commercial-boundaries"];
const VALID_ACTION_STATUSES = ["allowed", "requires_approval", "unsupported", "human_only", "blocked"];
const VALID_ACTION_AUTHORITY_VALUES = [
  "none",
  "user",
  "buyer",
  "organization",
  "admin",
  "legal",
  "user_or_organization",
];
const HUMAN_NAVIGATION_URL_FIELDS = ["humanUrl"];

function isExtensionUrlSafe(url, origin) {
  return isSafeSameOriginOrRelativeUrl(url, origin);
}

function checkExtensions(extensions, origin) {
  const errors = [];
  const warnings = [];

  if (extensions === undefined) {
    return { present: false, keys: [], errors, warnings };
  }

  if (!extensions || typeof extensions !== "object" || Array.isArray(extensions)) {
    errors.push("'extensions' must be an object when present");
    return { present: true, keys: [], errors, warnings };
  }

  const keys = Object.keys(extensions);
  for (const key of keys) {
    const value = extensions[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      errors.push(`extensions.${key}: must be a non-empty string URL`);
      continue;
    }
    if (!isExtensionUrlSafe(value, origin)) {
      errors.push(`extensions.${key}: URL must be relative or same-origin`);
    }
  }

  return { present: true, keys, errors, warnings };
}

function checkActionBoundariesBody(body, origin) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { isValid: false, errors: ["Body is not an object"], warnings: [] };
  }

  const errors = [];
  const warnings = [];
  const profile = typeof body.profile === "string" ? body.profile : null;

  if (typeof body.service !== "string" || body.service.length === 0) {
    errors.push("Missing 'service' field");
  }
  if (!profile || !VALID_ACTION_BOUNDARY_PROFILES.includes(profile)) {
    errors.push(`Invalid profile: "${profile}"`);
  }
  if (typeof body.version !== "string" || body.version.length === 0) {
    errors.push("Missing 'version' field");
  }
  if (typeof body.updatedAt !== "string" || Number.isNaN(Date.parse(body.updatedAt))) {
    errors.push("Missing or invalid 'updatedAt' timestamp");
  }

  checkUrlFields(body, origin, errors, "root");

  const trustClaims = findBoundaryTrustClaims(body);
  errors.push(...trustClaims.map((claim) => `Boundary documents must not claim trust, identity, authority, payment safety, or authorization: ${claim}`));

  if (profile === "action-boundaries") {
    validateActionMap(body.actions, origin, errors, "actions");
  }

  if (profile === "commercial-boundaries") {
    validateActionMap(body.commercialTasks, origin, errors, "commercialTasks");
    validateCommercialBoundarySections(body, origin, errors);
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    profile,
    actionCount: countActionEntries(profile === "commercial-boundaries" ? body.commercialTasks : body.actions),
  };
}

function validateActionMap(actions, origin, errors, path) {
  if (!actions || typeof actions !== "object" || Array.isArray(actions)) {
    errors.push(`Missing or invalid '${path}' object`);
    return;
  }

  for (const [key, action] of Object.entries(actions)) {
    const actionPath = `${path}.${key}`;
    if (!action || typeof action !== "object" || Array.isArray(action)) {
      errors.push(`${actionPath}: must be an object`);
      continue;
    }
    if (!VALID_ACTION_STATUSES.includes(action.status)) {
      errors.push(`${actionPath}: invalid status "${action.status}"`);
    }
    if (
      "authorityRequired" in action &&
      !VALID_ACTION_AUTHORITY_VALUES.includes(action.authorityRequired)
    ) {
      errors.push(`${actionPath}: invalid authorityRequired "${action.authorityRequired}"`);
    }
    if ("approvalThresholds" in action) {
      validateApprovalThresholds(action.approvalThresholds, errors, `${actionPath}.approvalThresholds`);
    }
    checkUrlFields(action, origin, errors, actionPath);
  }
}

function validateApprovalThresholds(thresholds, errors, path) {
  if (!Array.isArray(thresholds)) {
    errors.push(`${path}: must be an array`);
    return;
  }

  thresholds.forEach((threshold, index) => {
    const thresholdPath = `${path}[${index}]`;
    if (!threshold || typeof threshold !== "object" || Array.isArray(threshold)) {
      errors.push(`${thresholdPath}: must be an object`);
      return;
    }
    if (typeof threshold.maxAmount !== "number" || threshold.maxAmount < 0) {
      errors.push(`${thresholdPath}: missing or invalid maxAmount`);
    }
    if (typeof threshold.currency !== "string" || threshold.currency.length === 0) {
      errors.push(`${thresholdPath}: missing or invalid currency`);
    }
    if (typeof threshold.approval !== "string" || threshold.approval.length === 0) {
      errors.push(`${thresholdPath}: missing or invalid approval`);
    }
  });
}

function validateCommercialBoundarySections(body, origin, errors) {
  if (body.legibility !== undefined) {
    validateBooleanObject(body.legibility, errors, "legibility");
    checkUrlFields(body.legibility, origin, errors, "legibility");
  }
  if (body.recourse !== undefined) {
    validateBooleanObject(body.recourse, errors, "recourse");
    checkUrlFields(body.recourse, origin, errors, "recourse");
  }
  if (body.audit !== undefined) {
    validateBooleanObject(body.audit, errors, "audit");
    checkUrlFields(body.audit, origin, errors, "audit");
  }
  if (body.fraudBoundary !== undefined) {
    validateBooleanObject(body.fraudBoundary, errors, "fraudBoundary");
    checkUrlFields(body.fraudBoundary, origin, errors, "fraudBoundary");
  }
  if (body.payment !== undefined && (!body.payment || typeof body.payment !== "object" || Array.isArray(body.payment))) {
    errors.push("payment: must be an object");
  }
  if (body.payment && body.payment.acceptedShapes !== undefined && !Array.isArray(body.payment.acceptedShapes)) {
    errors.push("payment.acceptedShapes: must be an array");
  }
}

function validateBooleanObject(value, errors, path) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    errors.push(`${path}: must be an object`);
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (key.endsWith("Url") || key.endsWith("Path")) {
      if (typeof item !== "string") {
        errors.push(`${path}.${key}: must be a string URL`);
      }
      continue;
    }
    if (typeof item !== "boolean" && typeof item !== "string" && !Array.isArray(item)) {
      errors.push(`${path}.${key}: must be a boolean, string, or array`);
    }
  }
}

function checkUrlFields(value, origin, errors, path) {
  if (!value || typeof value !== "object") return;

  for (const [key, item] of Object.entries(value)) {
    if ((key.endsWith("Url") || key.endsWith("Path")) && item !== undefined && typeof item !== "string") {
      errors.push(`${path}.${key}: must be a string URL`);
    }
    if (key.endsWith("Url") && typeof item === "string") {
      if (HUMAN_NAVIGATION_URL_FIELDS.includes(key)) continue;
      if (!isExtensionUrlSafe(item, origin)) {
        errors.push(`${path}.${key}: URL must be relative or same-origin`);
      }
    }
  }
}

function countActionEntries(actions) {
  if (!actions || typeof actions !== "object" || Array.isArray(actions)) return 0;
  return Object.keys(actions).length;
}

function findBoundaryTrustClaims(body) {
  const text = JSON.stringify(body || {}).toLowerCase();
  const claims = [
    ["verified buyer", /\bverified\s*buyer\b/],
    ["authenticated organization", /\bauthenticated\s*organization\b/],
    ["authority verified", /\bauthority\s*verified\b/],
    ["identity confirmed", /\bidentity\s*confirmed\b/],
    ["confirms identity", /\bconfirms?\s*identity\b/],
    ["certified", /\bcertified\b/],
    ["recommended merchant", /\brecommended\s*merchant\b/],
    ["trusted seller", /\btrusted\s*seller\b/],
    ["approved vendor", /\bapproved\s*vendor\b/],
    ["payment safe", /\bpayment\s*safe\b/],
    ["merchant verified", /\bmerchant\s*verified\b/],
    ["authorized caller", /\bauthorized\s*caller\b/],
  ];
  return claims.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
}

function isValidResetTimestamp(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0;
  if (typeof value === "string") return value.length > 0 && !Number.isNaN(Date.parse(value));
  return false;
}

function checkLimitsBody(body, origin) {
  if (!body || typeof body !== "object") {
    return { isValid: false, errors: ["Body is not an object"] };
  }

  const errors = [];
  const warnings = [];

  const hasService = typeof body.service === "string" && body.service.length > 0;
  const hasDescription = typeof body.description === "string" && body.description.length > 0;
  const hasLimits = body.limits && typeof body.limits === "object" && !Array.isArray(body.limits);
  const conformance = typeof body.conformance === "string" ? body.conformance : null;
  const extensionCheck = checkExtensions(body.extensions, origin);

  if (!hasService) errors.push("Missing 'service' field");
  if (!hasDescription) errors.push("Missing 'description' field");
  if (!hasLimits) errors.push("Missing or invalid 'limits' object");
  errors.push(...extensionCheck.errors);
  warnings.push(...extensionCheck.warnings);

  // Validate conformance value
  let conformanceValid = true;
  if (conformance !== null && !VALID_CONFORMANCE_VALUES.includes(conformance)) {
    errors.push(`Invalid conformance value: "${conformance}"`);
    conformanceValid = false;
  }

  // Validate limit entries
  const limitEntries = hasLimits ? Object.entries(body.limits) : [];
  const entryErrors = [];

  for (const [key, entry] of limitEntries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      entryErrors.push(`${key}: limit entry must be an object`);
      continue;
    }
    if (!entry.endpoint || typeof entry.endpoint !== "string") {
      entryErrors.push(`${key}: missing or invalid 'endpoint'`);
    }
    if (!entry.method || typeof entry.method !== "string") {
      entryErrors.push(`${key}: missing or invalid 'method'`);
    }
    if (!Array.isArray(entry.limits)) {
      entryErrors.push(`${key}: missing or invalid 'limits' array`);
      continue;
    }
    for (let i = 0; i < entry.limits.length; i++) {
      const limit = entry.limits[i];
      if (!limit || typeof limit !== "object" || Array.isArray(limit)) {
        entryErrors.push(`${key}.limits[${i}]: limit must be an object`);
        continue;
      }
      const missing = REQUIRED_LIMIT_ENTRY_FIELDS.filter((f) => {
        if (f === "maxRequests" || f === "windowSeconds") return typeof limit[f] !== "number";
        return typeof limit[f] !== "string" || limit[f].length === 0;
      });
      if (missing.length > 0) {
        entryErrors.push(`${key}.limits[${i}]: missing ${missing.join(", ")}`);
      }
      // v1.1: validate returnsCached on resource-dedup entries
      if ("returnsCached" in limit) {
        if (typeof limit.returnsCached !== "boolean") {
          warnings.push(`${key}.limits[${i}]: 'returnsCached' should be a boolean`);
        }
        if (limit.type && limit.type !== "resource-dedup") {
          warnings.push(`${key}.limits[${i}]: 'returnsCached' is only meaningful on resource-dedup limits`);
        }
      }
      for (const field of OPTIONAL_LIMIT_STRING_FIELDS) {
        if (field in limit && (typeof limit[field] !== "string" || limit[field].length === 0)) {
          warnings.push(`${key}.limits[${i}]: '${field}' should be a non-empty string`);
        }
      }
      for (const field of OPTIONAL_LIMIT_NUMBER_FIELDS) {
        if (field in limit && (typeof limit[field] !== "number" || limit[field] < 0)) {
          warnings.push(`${key}.limits[${i}]: '${field}' should be a non-negative number`);
        }
      }
      if ("windowResetAt" in limit && !isValidResetTimestamp(limit.windowResetAt)) {
        warnings.push(`${key}.limits[${i}]: 'windowResetAt' should be an ISO timestamp string or non-negative Unix timestamp`);
      }
    }
  }

  // Validate optional metadata fields (v1.1)
  const hasChangelog = "changelog" in body;
  const hasFeed = "feed" in body;
  if (hasChangelog) {
    if (!isExtensionUrlSafe(body.changelog, origin)) {
      warnings.push("'changelog' field present but not a safe relative or same-origin URL");
    }
  }
  if (hasFeed) {
    if (!isExtensionUrlSafe(body.feed, origin)) {
      warnings.push("'feed' field present but not a safe relative or same-origin URL");
    }
  }

  // Consistency checks
  let conformanceConsistent = true;
  if (conformance === "not-applicable" && limitEntries.length > 0) {
    errors.push("Declares not-applicable but lists limits");
    conformanceConsistent = false;
  }
  if (conformance === "none" && limitEntries.length > 0) {
    // A "none" declaration with populated limits means the site is better than it claims
    warnings.push("Declares 'none' but has populated limits — may understate conformance");
  }

  return {
    isValid: errors.length === 0 && entryErrors.length === 0,
    hasService,
    hasDescription,
    hasLimits,
    hasChangelog,
    hasFeed,
    hasExtensions: extensionCheck.present,
    extensions: extensionCheck,
    conformance,
    conformanceValid,
    conformanceConsistent,
    limitCount: limitEntries.length,
    entryErrors,
    errors,
    warnings,
  };
}

function checkProactiveHeaders(headers) {
  if (!headers || typeof headers !== "object") {
    return { hasProactiveHeaders: false, errors: ["No headers provided"] };
  }

  const errors = [];

  // Normalize header names to lowercase
  const normalized = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[k.toLowerCase()] = v;
  }

  const ratelimit = normalized["ratelimit"] || null;
  const policy = normalized["ratelimit-policy"] || null;

  if (!ratelimit) {
    return { hasProactiveHeaders: false, errors: ["Missing RateLimit header"] };
  }

  // Parse RateLimit header: "limit=N, remaining=N, reset=N"
  const parts = ratelimit.split(",").map((s) => s.trim());
  const limitPart = parts.find((p) => p.startsWith("limit="));
  const remainingPart = parts.find((p) => p.startsWith("remaining="));
  const resetPart = parts.find((p) => p.startsWith("reset="));

  if (!limitPart) errors.push("RateLimit header missing 'limit' component");
  if (!remainingPart) errors.push("RateLimit header missing 'remaining' component");
  if (!resetPart) errors.push("RateLimit header missing 'reset' component");

  const limitValue = limitPart ? parseInt(limitPart.split("=")[1], 10) : null;
  const remainingValue = remainingPart ? parseInt(remainingPart.split("=")[1], 10) : null;
  const resetValue = resetPart ? parseInt(resetPart.split("=")[1], 10) : null;

  if (limitValue !== null && isNaN(limitValue)) errors.push("RateLimit 'limit' is not a number");
  if (remainingValue !== null && isNaN(remainingValue)) errors.push("RateLimit 'remaining' is not a number");
  if (resetValue !== null && isNaN(resetValue)) errors.push("RateLimit 'reset' is not a number");

  if (limitValue !== null && remainingValue !== null && remainingValue > limitValue) {
    errors.push("RateLimit 'remaining' exceeds 'limit'");
  }

  // Validate RateLimit-Policy if present (advisory, does not block hasProactiveHeaders)
  const warnings = [];
  let policyValid = null;
  if (policy) {
    // Expected format: "N;w=N"
    policyValid = /^\d+;w=\d+$/.test(policy.trim());
    if (!policyValid) warnings.push(`RateLimit-Policy format invalid: "${policy}"`);
  }

  return {
    hasProactiveHeaders: errors.length === 0 && limitPart && remainingPart && resetPart,
    ratelimit,
    policy,
    limitValue,
    remainingValue,
    resetValue,
    policyValid,
    errors,
    warnings,
  };
}

function isTagNameEnd(char) {
  return char === "" || char === ">" || char === "/" || /\s/.test(char);
}

// Remove <tag ...>...</tag ...> elements in one linear pass over lowercased
// text. An element with no closing tag consumes the rest of the input, as an
// HTML parser treats an unterminated script or style element.
function stripElements(lowered, tag) {
  const open = `<${tag}`;
  const close = `</${tag}`;
  let out = "";
  let pos = 0;
  while (pos < lowered.length) {
    const start = lowered.indexOf(open, pos);
    if (start === -1) {
      out += lowered.slice(pos);
      break;
    }
    if (!isTagNameEnd(lowered.charAt(start + open.length))) {
      out += lowered.slice(pos, start + open.length);
      pos = start + open.length;
      continue;
    }
    out += lowered.slice(pos, start) + " ";
    let search = start + open.length;
    let end = lowered.length;
    for (;;) {
      const closeStart = lowered.indexOf(close, search);
      if (closeStart === -1) break;
      if (isTagNameEnd(lowered.charAt(closeStart + close.length))) {
        const gt = lowered.indexOf(">", closeStart + close.length);
        end = gt === -1 ? lowered.length : gt + 1;
        break;
      }
      search = closeStart + close.length;
    }
    pos = end;
  }
  return out;
}

// Replace every <...> tag with a space in one linear pass. Text after an
// unclosed "<" is kept, matching the previous /<[^>]+>/ behavior.
function stripTags(text) {
  let out = "";
  let pos = 0;
  while (pos < text.length) {
    const lt = text.indexOf("<", pos);
    if (lt === -1) {
      out += text.slice(pos);
      break;
    }
    const gt = text.indexOf(">", lt + 1);
    if (gt === -1) {
      out += text.slice(lt);
      break;
    }
    out += text.slice(pos, lt) + " ";
    pos = gt + 1;
  }
  return out;
}

function normalizeCoreText(text) {
  if (typeof text !== "string") return "";
  const lowered = text.toLowerCase();
  return stripTags(stripElements(stripElements(lowered, "script"), "style"))
    .replace(/&[a-z0-9#]+;/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenizeCoreText(text) {
  const normalized = normalizeCoreText(text);
  if (!normalized) return [];
  return normalized.split(/\s+/).filter((token) => token.length >= 3);
}

function checkContentContainment(html, alternate, threshold = 0.6) {
  const htmlTokens = tokenizeCoreText(html);
  const alternateTokens = new Set(tokenizeCoreText(alternate));

  if (htmlTokens.length === 0) {
    return {
      containment: 0,
      threshold,
      likelyCloaking: false,
      warnings: ["HTML content has no comparable core text"],
    };
  }

  const matched = htmlTokens.filter((token) => alternateTokens.has(token)).length;
  const containment = matched / htmlTokens.length;
  const likelyCloaking = containment < threshold;
  return {
    containment,
    threshold,
    likelyCloaking,
    warnings: likelyCloaking ? [`Content containment ${containment.toFixed(2)} is below ${threshold}`] : [],
  };
}

async function checkContentCloaking(baseUrl) {
  const origin = new URL(baseUrl).origin;
  const response = await fetchSameOrigin(baseUrl, { accept: "text/html", origin });
  const html = await readBodyCapped(response);
  const alternateResponse = await fetchSameOrigin(baseUrl, { accept: "text/markdown", origin });
  const alternate = await readBodyCapped(alternateResponse);
  return {
    htmlStatus: response.status,
    alternateStatus: alternateResponse.status,
    ...checkContentContainment(html, alternate),
  };
}

function assessLevel(limitsResults, refusalCheck, proactiveHeaders) {
  const limitsFound = limitsResults.some((r) => r.found && r.wellFormed);

  // Check for a declared conformance of "not-applicable"
  const limitsBody = limitsResults.find((r) => r.found && r.conformance);
  if (limitsBody && limitsBody.conformance === "not-applicable") {
    // N/A is valid only if there are no limits declared
    if (limitsBody.limitCount === 0) return "not-applicable";
    // A site declaring N/A but listing limits is misclassified — fall through
  }

  const level1 = refusalCheck
    ? refusalCheck.isJson && refusalCheck.hasRequiredFields
    : null;

  const level2 = level1 && limitsFound;
  const level3 = level2 && (refusalCheck ? refusalCheck.hasConstructiveFields : false);
  const level4 = level3 && proactiveHeaders && proactiveHeaders.hasProactiveHeaders;

  if (level4) return 4;
  if (level3) return 3;
  if (level2) return 2;
  if (level1) return 1;
  return 0;
}

// GitHub renders heading anchors; the raw Markdown served by Pages does not.
const REPO_BLOB_BASE = "https://github.com/snapsynapse/graceful-boundaries/blob/main/";
const GUIDE_BASE = `${REPO_BLOB_BASE}docs/implementation-guide.md`;

const LEVEL_GUIDANCE = {
  1: {
    anchor: "#level-1-structured-refusal",
    example: "examples/middleware/express/graceful-boundaries.js",
    snippet: [
      "res.status(429).json({",
      '  error: "rate_limit_exceeded",',
      '  detail: "You have used all 100 requests in this hour.",',
      '  why: "Scans are rate limited so one caller cannot exhaust shared capacity.",',
      '  limit: "100 per hour",',
      "  retryAfterSeconds: 1800",
      "});",
    ].join("\n"),
  },
  2: {
    anchor: "#level-2-discoverable",
    example: "examples/limits/saas-api.json",
    snippet: [
      'app.get("/api/limits", (req, res) => {',
      '  res.set("Cache-Control", "public, max-age=3600");',
      "  res.json({",
      '    service: "Your Service",',
      '    conformance: "graceful-boundaries/2",',
      "    limits: {",
      '      scan: { type: "rate", maxRequests: 100, windowSeconds: 3600,',
      '              description: "100 scans per hour", endpoint: "/api/scan", method: "POST" }',
      "    }",
      "  });",
      "});",
    ].join("\n"),
  },
  3: {
    anchor: "#level-3-constructive",
    example: "examples/middleware/express/graceful-boundaries.js",
    snippet: [
      "// Add at least one constructive field to refusals:",
      "// cached, cachedResultUrl, alternativeEndpoint, upgradeUrl, humanUrl",
      "res.status(429).json({",
      "  ...refusal,",
      "  cached: true,",
      '  cachedResultUrl: "/results/abc123",',
      '  upgradeUrl: "/pricing"',
      "});",
    ].join("\n"),
  },
  4: {
    anchor: "#level-4-proactive",
    example: "examples/middleware/express/graceful-boundaries.js",
    snippet: [
      "// On every successful response, not just refusals:",
      'res.set("RateLimit", `limit=${limit}, remaining=${remaining}, reset=${reset}`);',
      'res.set("RateLimit-Policy", `${limit};w=3600`);',
    ].join("\n"),
  },
};

/**
 * Derive the single smallest change that raises the confirmed conformance level.
 *
 * Pure function over a finished report. Returns null when no next step applies
 * (a consistent not-applicable declaration, or a confirmed Level 4).
 *
 * `verifiable` records whether this checker can confirm the next level
 * passively. Levels 1 and 3 require observing a live refusal, so a passing
 * implementation of either will not change the reported level on the next run.
 */
function deriveNextStep(report) {
  const level = report.conformanceLevel;

  if (level === "not-applicable") return null;
  if (level === 4) return null;

  const limitsResults = report.limitsDiscovery || [];
  const foundLimits = limitsResults.find((r) => r.found);

  let nextLevel;
  let action;

  if (!foundLimits) {
    nextLevel = 2;
    action =
      "Add a limits discovery endpoint at /api/limits or /.well-known/limits, " +
      "listing each public endpoint's limits.";
  } else if (!foundLimits.wellFormed) {
    nextLevel = 2;
    const detail = foundLimits.errors && foundLimits.errors.length > 0
      ? ` Fix: ${foundLimits.errors.join("; ")}.`
      : ` Every limit entry needs ${REQUIRED_LIMIT_ENTRY_FIELDS.join(", ")}.`;
    action = `The limits endpoint at ${foundLimits.path} exists but is not well-formed.${detail}`;
  } else if (level === 2) {
    nextLevel = 3;
    action =
      "Add at least one constructive field to refusal bodies (" +
      CONSTRUCTIVE_FIELDS.join(", ") +
      ") so a refused caller has somewhere to go.";
  } else {
    nextLevel = 2;
    action = "Verify the limits discovery endpoint returns a well-formed body.";
  }

  const guidance = LEVEL_GUIDANCE[nextLevel];
  const levelDisplay = level === "not-applicable" ? "N/A" : `Level ${level}`;

  return {
    currentLevel: level,
    nextLevel,
    summary: `You are ${levelDisplay}. ${action}`,
    action,
    guideUrl: `${GUIDE_BASE}${guidance.anchor}`,
    example: `${REPO_BLOB_BASE}${guidance.example}`,
    snippet: guidance.snippet,
    verifiable: nextLevel === 2 || nextLevel === 4,
  };
}

async function main({ command = "node evals/check.js" } = {}) {
  const options = parseArgs(process.argv);

  // Every human-readable line goes through these two sinks, so text taken
  // from the target cannot reach the terminal or the CI log unescaped. JSON
  // output goes through serializeReport for the same reason.
  const out = (line = "") => console.log(sanitizeForDisplay(line));
  const progress = (line = "") => console.error(sanitizeForDisplay(line));

  if (options.errors.length > 0) {
    for (const error of options.errors) progress(error);
    process.exit(1);
  }

  if (!options.baseUrl) {
    progress(`Usage: ${command} <base-url> [--limits-path /path] [--json] [--check-cloaking] [--min-level N]`);
    progress("");
    progress("Examples:");
    progress(`  ${command} https://your-api.com`);
    progress(`  ${command} https://your-api.com --limits-path /.well-known/limits --json`);
    progress(`  ${command} https://your-api.com --min-level 2`);
    process.exit(1);
  }

  const report = {
    target: options.baseUrl,
    checkedAt: new Date().toISOString(),
    limitsDiscovery: null,
    refusalFormat: null,
    conformanceLevel: 0,
    contentCloaking: null,
    notes: [],
  };

  runDeadline = Date.now() + RUN_BUDGET_MS;

  // Check limits discovery endpoint
  progress(`Checking limits discovery at ${options.baseUrl}...`);
  let limitsResults = await checkLimitsEndpoint(options.baseUrl, options.limitsPath);

  // A plain-http URL whose host redirects to its own https origin is the one
  // cross-origin redirect that is safe to act on: same hostname, default
  // ports. Check the https origin instead, and say so.
  if (isHttpsUpgradeRedirect(options.baseUrl, limitsResults)) {
    const requested = options.baseUrl;
    options.baseUrl = httpsUpgradeOf(requested);
    report.target = options.baseUrl;
    report.upgradedFrom = requested;
    report.notes.push(`${requested} redirects to https on the same host. Checked ${options.baseUrl} instead.`);
    progress(`  Redirects to https on the same host. Checking ${options.baseUrl} instead...`);
    limitsResults = await checkLimitsEndpoint(options.baseUrl, options.limitsPath);
  }

  const origin = new URL(options.baseUrl).origin;
  report.limitsDiscovery = limitsResults;

  if (isUnreachable(limitsResults)) {
    const reason = limitsResults[0].error;
    report.reachable = false;
    report.conformanceLevel = null;
    report.nextStep = null;
    report.notes.push(
      `Could not reach ${options.baseUrl} (${reason}). No conformance level assigned. ` +
      "Check the URL and network access, then rerun."
    );
    if (options.json) {
      console.log(serializeReport(report));
    } else {
      progress(`  Could not reach ${options.baseUrl} (${reason}).`);
      out("");
      out(`Graceful Boundaries conformance check: ${options.baseUrl}`);
      out("=".repeat(60));
      out("");
      out("Service unreachable: no conformance level assigned.");
      out(`  ${reason}`);
      out("");
      out("Check the URL and network access, then rerun.");
    }
    process.exit(3);
  }
  report.reachable = true;

  if (isRedirectedAway(limitsResults)) {
    const redirectedTo = limitsResults[0].redirectedTo;
    report.redirectedTo = redirectedTo;
    report.conformanceLevel = null;
    report.nextStep = null;
    report.notes.push(
      `${options.baseUrl} redirects to a different origin (${redirectedTo}). ` +
      "Cross-origin redirects are not followed. No conformance level assigned. " +
      `Rerun against ${redirectedTo}.`
    );
    if (options.json) {
      console.log(serializeReport(report));
    } else {
      progress(`  Redirects to a different origin (${redirectedTo}); not followed.`);
      out("");
      out(`Graceful Boundaries conformance check: ${options.baseUrl}`);
      out("=".repeat(60));
      out("");
      out("Service redirects to another origin: no conformance level assigned.");
      out(`  ${redirectedTo}`);
      out("");
      out(`Cross-origin redirects are not followed. Rerun against ${redirectedTo}.`);
    }
    process.exit(3);
  }

  const foundLimits = limitsResults.find((r) => r.found);
  if (foundLimits) {
    progress(`  Found at ${foundLimits.path} (${foundLimits.limitCount} endpoint(s) documented)`);
    if (!foundLimits.wellFormed) {
      report.notes.push("Limits endpoint exists but entries are not well-formed per spec.");
    }
    if (!foundLimits.isCacheable) {
      report.notes.push("Limits endpoint is not cacheable. Consider adding Cache-Control headers.");
    }
    if (foundLimits.warnings && foundLimits.warnings.length > 0) {
      report.notes.push(`Limits endpoint warnings: ${foundLimits.warnings.join("; ")}`);
    }
  } else {
    progress("  No limits discovery endpoint found.");
    report.notes.push("No limits discovery endpoint found at standard paths.");
  }

  // Note: We can't easily trigger a real 429 to test refusal format
  // without hammering the service. Instead, we document what to check.

  // Check for N/A declaration
  if (foundLimits && foundLimits.conformance === "not-applicable") {
    if (foundLimits.limitCount === 0) {
      report.conformanceLevel = "not-applicable";
      report.notes.push("Site declares not-applicable: no agentic interaction surface.");
    } else {
      report.notes.push(
        "Site declares not-applicable but lists limits. Declaration is inconsistent — evaluating as a conforming service."
      );
    }
  }

  // If we found a limits endpoint, we can at least determine Level 2 eligibility
  if (report.conformanceLevel !== "not-applicable") {
    if (foundLimits && foundLimits.wellFormed) {
      report.conformanceLevel = 2;
      report.notes.push("Discovery endpoint verified. At least Level 2 (Discoverable).");
      report.notes.push(
        "Level 1 (structured refusal) and Level 3 (constructive guidance) require a 429 response to verify. " +
        "Trigger a rate limit and check the response shape, or use --json for machine-readable output."
      );

      // Check proactive headers (Level 4) by hitting documented endpoints
      const limitsUrl = `${options.baseUrl}${foundLimits.path}`;
      try {
        const limitsResponse = await fetchSameOrigin(limitsUrl, { accept: "application/json", origin });
        const limitsBody = parseJsonBody(await readBodyCapped(limitsResponse), limitsResponse.status);
        const endpoints = limitsBody && limitsBody.limits && typeof limitsBody.limits === "object" ? Object.values(limitsBody.limits) : [];
        // Probes are GET requests, so only endpoints declared GET or HEAD qualify.
        const safeEndpoints = endpoints.filter(
          (e) => e && typeof e === "object" && typeof e.endpoint === "string" && e.endpoint && isProbeableMethod(e.method)
        );

        // Try to get a successful response from documented endpoints to check proactive headers.
        // Many endpoints need parameters, so try common safe probe values if bare requests fail.
        const PROBE_PARAMS = ["?id=example.com", "?url=https://example.com"];

        let proactiveConfirmed = false;
        const skipped = [];
        let probed = 0;
        let overBudget = 0;

        for (const ep of safeEndpoints) {
          if (proactiveConfirmed) break;
          // The endpoint string comes from the target. Probe it only when it is
          // a plain path that stays on the checked origin.
          const probeBase = resolveProbeUrl(options.baseUrl, ep.endpoint);
          if (!probeBase) {
            skipped.push(`${ep.endpoint} (not a same-origin path)`);
            continue;
          }
          // Skip path-parameterized endpoints (e.g. /results/:id) — we can't guess the value
          if (ep.endpoint.includes(":")) {
            skipped.push(`${ep.endpoint} (path parameter)`);
            continue;
          }
          // The target also decides how many endpoints it lists. Bound the work.
          if (probed >= MAX_PROBED_ENDPOINTS) {
            overBudget++;
            continue;
          }
          probed++;

          const attempts = [probeBase];
          for (const probe of PROBE_PARAMS) {
            attempts.push(`${probeBase}${probe}`);
          }

          for (const testUrl of attempts) {
            const display = testUrl.replace(options.baseUrl, "");
            progress(`  Checking proactive headers on ${display}...`);
            try {
              const testResponse = await fetchSameOrigin(testUrl, { accept: "application/json", origin });
              await discardBody(testResponse);
              if (!testResponse.ok) continue;

              const headers = {};
              for (const [k, v] of testResponse.headers) {
                headers[k] = v;
              }
              const proactiveCheck = checkProactiveHeaders(headers);
              report.proactiveHeaders = proactiveCheck;

              if (proactiveCheck.hasProactiveHeaders) {
                report.conformanceLevel = 4;
                report.notes.push(
                  `Level 4 (Proactive) confirmed: ${display} returns RateLimit headers ` +
                  `(limit=${proactiveCheck.limitValue}, remaining=${proactiveCheck.remainingValue}, reset=${proactiveCheck.resetValue}).`
                );
                proactiveConfirmed = true;
                break;
              }
            } catch (error) {
              // try next attempt
            }
          }
        }

        if (!proactiveConfirmed && overBudget > 0) {
          skipped.push(`${overBudget} more endpoint(s) beyond the ${MAX_PROBED_ENDPOINTS}-endpoint probe limit`);
        }

        if (!proactiveConfirmed) {
          let msg = "Proactive headers (Level 4) not found on any successful endpoint response.";
          if (skipped.length > 0) {
            msg += ` Skipped: ${skipped.join(", ")}.`;
          }
          report.notes.push(msg);
        }
      } catch (error) {
        report.notes.push(`Could not re-fetch limits body for proactive header check: ${describeRequestError(error)}`);
      }
    } else if (foundLimits) {
      report.notes.push("Limits endpoint found but not well-formed. Level 2 not confirmed.");
    }
  }

  if (options.checkCloaking) {
    try {
      progress("Checking content variant containment...");
      report.contentCloaking = await checkContentCloaking(options.baseUrl);
      if (report.contentCloaking.likelyCloaking) {
        report.notes.push(
          `Possible agent-signaled content cloaking: containment ${(report.contentCloaking.containment * 100).toFixed(1)}%.`
        );
      } else {
        report.notes.push(
          `Content variant containment check passed: ${(report.contentCloaking.containment * 100).toFixed(1)}%.`
        );
      }
    } catch (error) {
      report.notes.push(`Could not run content cloaking check: ${describeRequestError(error)}`);
    }
  }

  report.nextStep = deriveNextStep(report);

  if (options.json) {
    console.log(serializeReport(report));
  } else {
    out("");
    out(`Graceful Boundaries conformance check: ${options.baseUrl}`);
    out("=".repeat(60));
    out("");

    out("Limits Discovery:");
    for (const r of limitsResults) {
      if (r.found) {
        out(`  ${r.path}: FOUND (${r.limitCount} endpoints, well-formed: ${r.wellFormed}, cacheable: ${r.isCacheable})`);
      } else {
        const reason = r.error
          ? `${r.status ? `HTTP ${r.status}, ` : ""}${r.error}`
          : r.status;
        out(`  ${r.path}: NOT FOUND (${reason})`);
      }
    }

    out("");
    const levelDisplay = report.conformanceLevel === "not-applicable"
      ? "N/A (Not Applicable)"
      : `Level ${report.conformanceLevel}`;
    out(`Confirmed conformance level: ${levelDisplay}`);
    out("");

    if (report.notes.length > 0) {
      out("Notes:");
      report.notes.forEach((n) => out(`  - ${n}`));
    }

    out("");
    if (report.nextStep) {
      const step = report.nextStep;
      out("Next step:");
      out(`  ${step.summary}`);
      out(`  That reaches Level ${step.nextLevel}.`);
      if (!step.verifiable) {
        out("  This checker cannot confirm that level passively; it requires a live refusal.");
      }
      out("");
      out(`  Guide:   ${step.guideUrl}`);
      out(`  Example: ${step.example}`);
      out("");
      step.snippet.split("\n").forEach((line) => out(`    ${line}`));
    } else if (report.conformanceLevel === 4) {
      out("Next step: none. Level 4 is the highest conformance level.");
    } else {
      out("Next step: none. The not-applicable declaration is consistent.");
    }
  }

  if (options.minLevel !== null) {
    const confirmed = report.conformanceLevel === "not-applicable" ? 0 : report.conformanceLevel;
    if (confirmed < options.minLevel) {
      progress(
        `Confirmed level ${report.conformanceLevel} is below required minimum ${options.minLevel}. ` +
        "Note: Levels 1 and 3 require observing a live refusal (e.g. a 429) and cannot be confirmed passively."
      );
      process.exit(2);
    }
  }
}

module.exports = {
  main,
  parseArgs,
  checkRefusalBody,
  checkResponseBody,
  checkLimitsBody,
  checkProactiveHeaders,
  checkHtmlRefusal,
  findLinkTags,
  checkDedupResponse,
  checkContentContainment,
  containsInstructionLikeText,
  isStableErrorValue,
  isExtensionUrlSafe,
  isSafeSameOriginOrRelativeUrl,
  checkExtensions,
  checkActionBoundariesBody,
  assessLevel,
  deriveNextStep,
  validateBaseUrl,
  isUnreachable,
  isRedirectedAway,
  httpsUpgradeOf,
  isHttpsUpgradeRedirect,
  fetchSameOrigin,
  readBodyCapped,
  resolveProbeUrl,
  isProbeableMethod,
  sanitizeForDisplay,
  serializeReport,
  printFatal,
  CheckerRequestError,
  MAX_BODY_BYTES,
  MAX_PROBED_ENDPOINTS,
  REQUEST_TIMEOUT_MS,
  REQUIRED_REFUSAL_FIELDS,
  REQUIRED_RESPONSE_FIELDS,
  CONSTRUCTIVE_FIELDS,
  VALID_CONFORMANCE_VALUES,
  REQUIRED_LIMIT_ENTRY_FIELDS,
  VALID_ACTION_BOUNDARY_PROFILES,
  VALID_ACTION_STATUSES,
  VALID_ACTION_AUTHORITY_VALUES,
};

if (require.main === module) {
  main().catch((error) => {
    printFatal(error);
    process.exit(1);
  });
}
